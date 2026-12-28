import React, { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ImageUp,
  QrCode,
  RefreshCw,
  ScanLine,
  SwitchCamera,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';

export interface MingleQrPayload {
  v: number;
  app: 'mingle';
  uid: string;
  email: string;
  displayName: string;
  token: string;
  issuedAt: number;
}

export function encodeMingleQrUrl(payload: MingleQrPayload): string {
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  bytes.forEach((b) => {
    bin += String.fromCharCode(b);
  });
  const b64 = btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const baseUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://minglewavechat.com/';
  return `${baseUrl}?mingleQr=${encodeURIComponent(b64)}`;
}

export function parseMingleQrPayload(raw: string): MingleQrPayload | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const tryDecodeB64 = (b64url: string): MingleQrPayload | null => {
    try {
      const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
      const bin = atob(b64 + pad);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const text = new TextDecoder().decode(bytes);
      const obj = JSON.parse(text) as Partial<MingleQrPayload>;
      if (obj.app === 'mingle' && typeof obj.email === 'string' && obj.email.includes('@')) {
        return {
          v: obj.v || 1,
          app: 'mingle',
          uid: obj.uid || '',
          email: obj.email,
          displayName: obj.displayName || 'MingleWaveChat User',
          token: obj.token || '',
          issuedAt: obj.issuedAt || Date.now(),
        };
      }
      return null;
    } catch {
      return null;
    }
  };

  try {
    if (trimmed.includes('mingleQr=')) {
      const url = new URL(trimmed.startsWith('http') ? trimmed : `https://minglewavechat.com/?${trimmed.split('?')[1] || trimmed}`);
      const param = url.searchParams.get('mingleQr');
      if (param) return tryDecodeB64(param);
    }
  } catch {
    // Try other formats
  }

  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as Partial<MingleQrPayload>;
      if (obj.app === 'mingle' && typeof obj.email === 'string') {
        return {
          v: obj.v || 1,
          app: 'mingle',
          uid: obj.uid || '',
          email: obj.email,
          displayName: obj.displayName || 'MingleWaveChat User',
          token: obj.token || '',
          issuedAt: obj.issuedAt || Date.now(),
        };
      }
    } catch {
      return null;
    }
  }

  return tryDecodeB64(trimmed);
}

interface QrCodeModalProps {
  mode: 'settings' | 'login';
  initialTab?: 'qr' | 'scan';
  account?: {
    uid: string;
    email: string;
    displayName: string;
    photoURL: string;
  };
  onQrLogin: (payload: MingleQrPayload) => Promise<void> | void;
  onClose: () => void;
}

export const QrCodeModal: React.FC<QrCodeModalProps> = ({
  mode,
  initialTab = mode === 'login' ? 'scan' : 'qr',
  account,
  onQrLogin,
  onClose,
}) => {
  const [tab, setTab] = useState<'qr' | 'scan'>(mode === 'login' ? 'scan' : initialTab);
  const [qrTokenSeed, setQrTokenSeed] = useState(() =>
    Math.random().toString(36).slice(2, 10)
  );
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scannedResult, setScannedResult] = useState<MingleQrPayload | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [copiedEmail, setCopiedEmail] = useState(false);
  const [manualQrText, setManualQrText] = useState('');
  const [showManualInput, setShowManualInput] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastScanTimeRef = useRef<number>(0);

  // Generate QR code image when in "qr" tab
  useEffect(() => {
    if (!account || tab !== 'qr') return;
    const payload: MingleQrPayload = {
      v: 1,
      app: 'mingle',
      uid: account.uid,
      email: account.email,
      displayName: account.displayName,
      token: qrTokenSeed,
      issuedAt: Date.now(),
    };
    const qrString = encodeMingleQrUrl(payload);
    QRCode.toDataURL(qrString, {
      width: 360,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0B1220',
        light: '#FFFFFF',
      },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => setQrDataUrl(''));
  }, [account, qrTokenSeed, tab]);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const handleDecodedString = useCallback(
    async (raw: string) => {
      const parsed = parseMingleQrPayload(raw);
      if (!parsed) {
        setScanError(
          'Not a valid MingleWaveChat login QR code. Please scan a QR generated inside MingleWaveChat Settings.'
        );
        return;
      }
      setScanError(null);
      setScannedResult(parsed);
      stopCamera();
    },
    [stopCamera]
  );

  // Start camera scanner when on "scan" tab
  useEffect(() => {
    if (tab !== 'scan' || scannedResult) {
      stopCamera();
      return;
    }

    let cancelled = false;
    setCameraError(null);
    setScanError(null);

    const startCamera = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError('Camera not available in this browser. Upload a QR image or paste code below.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setCameraActive(true);

        // Optional native BarcodeDetector for fast hardware-accelerated QR decoding on Android/Chrome
        type NativeDetector = {
          detect: (src: HTMLVideoElement | HTMLCanvasElement) => Promise<{ rawValue?: string }[]>;
        };
        const BarcodeDetectorCtor = (
          window as unknown as {
            BarcodeDetector?: new (opts: { formats: string[] }) => NativeDetector;
          }
        ).BarcodeDetector;
        let nativeDetector: NativeDetector | null = null;
        if (BarcodeDetectorCtor) {
          try {
            nativeDetector = new BarcodeDetectorCtor({ formats: ['qr_code'] });
          } catch {
            nativeDetector = null;
          }
        }

        const scanFrame = async (now: number) => {
          if (cancelled || !videoRef.current || !canvasRef.current) return;
          // Throttle to ~10 scans/sec so mobile CPUs stay responsive
          if (now - lastScanTimeRef.current >= 90) {
            lastScanTimeRef.current = now;
            const v = videoRef.current;
            const c = canvasRef.current;
            if (v.readyState >= v.HAVE_CURRENT_DATA && v.videoWidth > 0) {
              // Try native detector first
              if (nativeDetector) {
                try {
                  const found = await nativeDetector.detect(v);
                  const val = found?.[0]?.rawValue;
                  if (val) {
                    void handleDecodedString(val);
                    return;
                  }
                } catch {
                  // Fall through to jsQR
                }
              }

              // Downscale to max 640px wide for fast, reliable jsQR decoding
              const maxSide = 640;
              const scale = Math.min(1, maxSide / Math.max(v.videoWidth, v.videoHeight));
              c.width = Math.max(160, Math.round(v.videoWidth * scale));
              c.height = Math.max(160, Math.round(v.videoHeight * scale));
              const ctx = c.getContext('2d', { willReadFrequently: true });
              if (ctx) {
                ctx.drawImage(v, 0, 0, c.width, c.height);
                const imgData = ctx.getImageData(0, 0, c.width, c.height);
                const code = jsQR(imgData.data, imgData.width, imgData.height, {
                  inversionAttempts: 'attemptBoth',
                });
                if (code?.data) {
                  void handleDecodedString(code.data);
                  return;
                }
              }
            }
          }
          if (!cancelled) {
            rafRef.current = requestAnimationFrame((t) => {
              void scanFrame(t);
            });
          }
        };

        rafRef.current = requestAnimationFrame((t) => {
          void scanFrame(t);
        });
      } catch {
        if (!cancelled) {
          setCameraError(
            'Camera permission declined or unavailable. Upload a saved QR screenshot or paste the QR link below.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [tab, scannedResult, facingMode, handleDecodedString, stopCamera]);

  const handleUploadQrImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError(null);

    try {
      const bitmap = await createImageBitmap(file);
      const tryDecodeAtScale = (maxSide: number): string | null => {
        const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(120, Math.round(bitmap.width * scale));
        canvas.height = Math.max(120, Math.round(bitmap.height * scale));
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'attemptBoth',
        });
        return code?.data || null;
      };

      const decoded =
        tryDecodeAtScale(1024) ||
        tryDecodeAtScale(640) ||
        tryDecodeAtScale(1600);
      bitmap.close?.();

      if (!decoded) {
        setScanError('Could not detect a QR code in that image. Try cropping closer to the QR code or paste the QR link.');
        return;
      }
      await handleDecodedString(decoded);
    } catch {
      setScanError('Unable to read that image file. Try a PNG/JPG screenshot.');
    }
  };

  const handleCopyQrLink = async () => {
    if (!account) return;
    const payload: MingleQrPayload = {
      v: 1,
      app: 'mingle',
      uid: account.uid,
      email: account.email,
      displayName: account.displayName,
      token: qrTokenSeed,
      issuedAt: Date.now(),
    };
    const qrString = encodeMingleQrUrl(payload);
    try {
      await navigator.clipboard.writeText(qrString);
      setCopiedEmail(true);
      window.setTimeout(() => setCopiedEmail(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = 'minglewavechat-login-qr.png';
    a.click();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-t-3xl sm:rounded-3xl overflow-hidden shadow-2xl border border-black/10 dark:border-white/10 max-h-[92dvh] flex flex-col">
        {/* Header */}
        <header className="px-4 py-3 flex items-center justify-between border-b border-black/10 dark:border-white/10 shrink-0">
          <h2 className="text-base font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
            {mode === 'login' ? 'Scan QR Code to Log In' : 'QR Code'}
          </h2>
          <button
            type="button"
            onClick={() => {
              stopCamera();
              onClose();
            }}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full text-[#657A94] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Close QR screen"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Two Tabs: QR Code & Scan QR Code (shown in Settings) */}
        {mode === 'settings' && (
          <div className="grid grid-cols-2 border-b border-black/10 dark:border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => {
                setScannedResult(null);
                setScanError(null);
                setTab('qr');
              }}
              className={`py-3 text-sm font-semibold flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
                tab === 'qr'
                  ? 'border-[#1682FB] text-[#1668C7] dark:text-[#1682FB]'
                  : 'border-transparent text-[#657A94] dark:text-[#7C92AD]'
              }`}
            >
              <QrCode className="w-4 h-4" />
              <span>QR Code</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setScannedResult(null);
                setScanError(null);
                setTab('scan');
              }}
              className={`py-3 text-sm font-semibold flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
                tab === 'scan'
                  ? 'border-[#1682FB] text-[#1668C7] dark:text-[#1682FB]'
                  : 'border-transparent text-[#657A94] dark:text-[#7C92AD]'
              }`}
            >
              <ScanLine className="w-4 h-4" />
              <span>Scan QR Code</span>
            </button>
          </div>
        )}

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1 pb-safe">
          {tab === 'qr' && account && (
            <div className="flex flex-col items-center text-center space-y-4">
              <div className="flex flex-col items-center gap-1.5">
                <Avatar src={account.photoURL} name={account.displayName} size="lg" />
                <div className="text-base font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                  {account.displayName}
                </div>
                <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                  MingleWaveChat Login QR Code
                </div>
              </div>

              <div className="p-4 rounded-3xl bg-white shadow-sm border border-black/10">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt="MingleWaveChat QR Code"
                    className="w-56 h-56 sm:w-60 sm:h-60 object-contain"
                  />
                ) : (
                  <div className="w-56 h-56 flex items-center justify-center text-xs text-[#657A94]">
                    Generating QR code...
                  </div>
                )}
              </div>

              <p className="text-xs text-[#657A94] dark:text-[#7C92AD] max-w-xs leading-relaxed">
                Scan this QR code or share the QR link on another device to jump straight into login for <span className="font-semibold text-[#0B1220] dark:text-[#EEF4FC]">{account.email}</span>.
              </p>

              <div className="flex items-center gap-2 w-full">
                <button
                  type="button"
                  onClick={handleDownloadQr}
                  disabled={!qrDataUrl}
                  className="flex-1 min-h-[44px] py-2.5 px-3 rounded-full bg-[#3390EC] hover:brightness-110 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Save QR</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyQrLink}
                  className="flex-1 min-h-[44px] py-2.5 px-3 rounded-full bg-[#EFF3F8] dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedEmail ? <Check className="w-4 h-4 text-[#1682FB]" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedEmail ? 'Link Copied' : 'Copy QR Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setQrTokenSeed(Math.random().toString(36).slice(2, 10))
                  }
                  className="min-w-[44px] min-h-[44px] rounded-full bg-[#EFF3F8] dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] flex items-center justify-center cursor-pointer"
                  aria-label="Regenerate QR code"
                  title="Regenerate QR code"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {tab === 'scan' && (
            <div className="flex flex-col items-center space-y-4">
              {scannedResult ? (
                <div className="w-full p-5 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] text-center space-y-3">
                  <CheckCircle2 className="w-10 h-10 text-[#1682FB] mx-auto" />
                  <div>
                    <div className="text-base font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                      {scannedResult.displayName}
                    </div>
                    <div className="flex items-center justify-center gap-2 text-xs text-[#657A94] dark:text-[#7C92AD]">
                      <span className="truncate max-w-[210px]">{scannedResult.email}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(scannedResult.email);
                            setCopiedEmail(true);
                            window.setTimeout(() => setCopiedEmail(false), 1600);
                          } catch {
                            // Ignore clipboard error
                          }
                        }}
                        className="p-1 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-[#1668C7] dark:text-[#1682FB] cursor-pointer shrink-0"
                        aria-label="Copy email"
                      >
                        {copiedEmail ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </div>
                  <p className="text-[11px] text-[#657A94] dark:text-[#7C92AD] leading-relaxed">
                    For security, tapping the button will verify your Google / account and sign you in immediately.
                  </p>
                  {scanError && (
                    <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-[11px] text-red-600 dark:text-red-400 leading-relaxed text-left">
                      {scanError}
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={loggingIn}
                    onClick={async () => {
                      setScanError(null);
                      setLoggingIn(true);
                      try {
                        await onQrLogin(scannedResult);
                      } catch (err) {
                        setScanError(
                          err instanceof Error ? err.message : 'Unable to complete QR login.'
                        );
                      } finally {
                        setLoggingIn(false);
                      }
                    }}
                    className="w-full min-h-[46px] py-2.5 px-5 rounded-full bg-[#3390EC] hover:brightness-110 disabled:opacity-60 text-white font-semibold text-sm cursor-pointer"
                  >
                    {loggingIn ? 'Signing in...' : 'Log in with this QR Code'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScanError(null);
                      setScannedResult(null);
                    }}
                    className="text-xs text-[#1668C7] dark:text-[#1682FB] font-medium hover:underline cursor-pointer"
                  >
                    Scan another QR code
                  </button>
                </div>
              ) : (
                <>
                  <div className="relative w-full max-w-[280px] aspect-square rounded-3xl overflow-hidden bg-[#0E1621] flex items-center justify-center border border-black/10 dark:border-white/10">
                    <video
                      ref={videoRef}
                      playsInline
                      muted
                      className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
                    />
                    <canvas ref={canvasRef} className="hidden" />
                    {cameraActive ? (
                      <>
                        <div className="absolute inset-8 rounded-2xl border-2 border-[#2AABEE] pointer-events-none shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                        <button
                          type="button"
                          onClick={() =>
                            setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))
                          }
                          className="absolute bottom-3 right-3 min-w-[40px] min-h-[40px] rounded-full bg-black/55 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer backdrop-blur-xs"
                          aria-label="Switch camera"
                          title="Switch front/back camera"
                        >
                          <SwitchCamera className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <div className="p-5 text-center space-y-2">
                        <Camera className="w-9 h-9 text-white/60 mx-auto" />
                        <p className="text-xs text-white/80 leading-relaxed">
                          {cameraError || 'Starting camera to scan QR code...'}
                        </p>
                      </div>
                    )}
                  </div>

                  {scanError && (
                    <div className="w-full p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400 text-center">
                      {scanError}
                    </div>
                  )}

                  <p className="text-xs text-[#657A94] dark:text-[#7C92AD] text-center">
                    Point your camera at a MingleWaveChat QR code, pick a saved screenshot, or paste the QR link below.
                  </p>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleUploadQrImage}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[46px] py-2.5 px-4 rounded-full bg-[#EFF3F8] dark:bg-[#233245] hover:bg-[#E4E7EA] dark:hover:bg-[#32434D] text-[#0B1220] dark:text-[#EEF4FC] text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ImageUp className="w-4 h-4 text-[#1682FB]" />
                    <span>Scan QR Image from Device</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowManualInput((v) => !v)}
                    className="text-xs text-[#1668C7] dark:text-[#1682FB] font-semibold hover:underline cursor-pointer"
                  >
                    {showManualInput ? 'Hide paste box' : 'Camera not working? Paste QR Link'}
                  </button>

                  {showManualInput && (
                    <div className="w-full space-y-2">
                      <input
                        type="text"
                        value={manualQrText}
                        onChange={(e) => setManualQrText(e.target.value)}
                        placeholder="Paste ?mingleQr=... link or QR code text"
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleDecodedString(manualQrText)}
                        disabled={!manualQrText.trim()}
                        className="w-full py-2.5 rounded-full bg-[#1682FB] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                      >
                        Verify QR Link
                      </button>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
