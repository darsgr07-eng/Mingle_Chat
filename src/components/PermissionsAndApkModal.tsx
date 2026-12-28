import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  HelpCircle,
  MapPin,
  Mic,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tv2,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { useAppPermissions } from '../hooks/useAppPermissions';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { playIncomingRingtone, stopIncomingRingtone } from '../lib/sound';

interface PermissionsAndApkModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: 'permissions' | 'apk';
}

export const PermissionsAndApkModal: React.FC<PermissionsAndApkModalProps> = ({
  isOpen,
  onClose,
  initialTab = 'permissions',
}) => {
  const [tab, setTab] = useState<'permissions' | 'apk'>(initialTab);
  const {
    permissions,
    checkPermissions,
    requestMicrophone,
    requestCamera,
    requestNotifications,
    requestGeolocation,
    requestAllPermissions,
  } = useAppPermissions();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const [testingMic, setTestingMic] = useState(false);
  const [micAudioLevel, setMicAudioLevel] = useState(0);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [playingSound, setPlayingSound] = useState(false);
  const [grantingAll, setGrantingAll] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTab(initialTab);
      checkPermissions();
    } else {
      stopCameraTest();
      stopMicTest();
      if (playingSound) {
        stopIncomingRingtone();
        setPlayingSound(false);
      }
    }
  }, [isOpen, initialTab, checkPermissions]);

  useEffect(() => {
    return () => {
      stopCameraTest();
      stopMicTest();
      stopIncomingRingtone();
    };
  }, []);

  const stopCameraTest = () => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((t) => t.stop());
      setCameraStream(null);
    }
  };

  const stopMicTest = () => {
    if (micStreamRef.current) {
      micStreamRef.current.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
    setTestingMic(false);
    setMicAudioLevel(0);
  };

  const handleTestCamera = async () => {
    if (cameraStream) {
      stopCameraTest();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 480 }, height: { ideal: 480 } },
      });
      setCameraStream(stream);
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      checkPermissions();
    } catch {
      alert('Camera access was denied or is blocked by your browser settings.');
      checkPermissions();
    }
  };

  const handleTestMic = async () => {
    if (testingMic) {
      stopMicTest();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      setTestingMic(true);

      const audioCtx = new (window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      audioContextRef.current = audioCtx;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      const bufferLength = analyser.frequencyBinCount;
      const dataArray = new Uint8Array(bufferLength);

      const updateMeter = () => {
        if (!micStreamRef.current) return;
        analyser.getByteFrequencyData(dataArray);
        let sum = 0;
        for (let i = 0; i < bufferLength; i++) {
          sum += dataArray[i];
        }
        const avg = sum / bufferLength;
        setMicAudioLevel(Math.min(100, Math.round((avg / 128) * 100)));
        requestAnimationFrame(updateMeter);
      };
      updateMeter();
      checkPermissions();
    } catch {
      alert('Microphone access was denied or is blocked in browser settings.');
      checkPermissions();
    }
  };

  const handleToggleSoundTest = () => {
    if (playingSound) {
      stopIncomingRingtone();
      setPlayingSound(false);
    } else {
      playIncomingRingtone();
      setPlayingSound(true);
      window.setTimeout(() => {
        stopIncomingRingtone();
        setPlayingSound(false);
      }, 5000);
    }
  };

  const handleGrantAll = async () => {
    setGrantingAll(true);
    try {
      await requestAllPermissions();
    } finally {
      setGrantingAll(false);
    }
  };

  const handleCopyAppUrl = () => {
    const url = window.location.href;
    navigator.clipboard?.writeText(url);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2000);
  };

  if (!isOpen) return null;

  const pwabuilderUrl = `https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(
    window.location.origin + window.location.pathname
  )}`;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div
        style={{ maxHeight: 'calc(var(--visual-viewport-height, 100dvh) - 20px)' }}
        className="w-full max-w-lg bg-white dark:bg-[#0B1220] rounded-t-3xl sm:rounded-2xl flex flex-col shadow-2xl border border-black/10 dark:border-white/10 overflow-hidden min-h-0"
      >
        {/* Header */}
        <div className="px-4 py-3.5 bg-[#1668C7] dark:bg-[#17212B] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-6 h-6 text-[#2AABEE]" />
            <div>
              <h2 className="text-base font-bold leading-tight">
                Mobile Permissions & APK Setup
              </h2>
              <p className="text-xs text-white/80 leading-tight">
                Manage mobile device access & install Android APK
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-white/10 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5 text-white" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="px-4 pt-3 pb-2 bg-[#EFF3F8] dark:bg-[#111B2E] border-b border-black/5 dark:border-white/10 flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('permissions')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'permissions'
                ? 'bg-[#1682FB] text-white shadow-xs'
                : 'bg-white dark:bg-[#17212B] text-[#4D627B] dark:text-[#7C92AD] hover:text-[#0B1220]'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>App Permissions</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('apk')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              tab === 'apk'
                ? 'bg-[#1682FB] text-white shadow-xs'
                : 'bg-white dark:bg-[#17212B] text-[#4D627B] dark:text-[#7C92AD] hover:text-[#0B1220]'
            }`}
          >
            <ArrowDownToLine className="w-4 h-4" />
            <span>Install & APK</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-4 overscroll-contain">
          {tab === 'permissions' ? (
            <>
              {/* Summary Banner */}
              <div
                className={`p-4 rounded-2xl border flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 ${
                  permissions.allGranted
                    ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-500/30 text-amber-900 dark:text-amber-200'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {permissions.allGranted ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  ) : (
                    <AlertCircle className="w-6 h-6 text-amber-600 dark:text-amber-400 shrink-0" />
                  )}
                  <div>
                    <div className="text-sm font-bold">
                      {permissions.allGranted
                        ? 'All Mobile Permissions Granted!'
                        : 'Some Permissions Are Missing'}
                    </div>
                    <div className="text-xs opacity-80 mt-0.5">
                      {permissions.allGranted
                        ? 'Microphone, Camera, Location, and Notifications are ready for calls and messaging.'
                        : 'Tap Allow All to enable all mobile hardware permissions in one go.'}
                    </div>
                  </div>
                </div>

                {!permissions.allGranted && (
                  <button
                    type="button"
                    onClick={handleGrantAll}
                    disabled={grantingAll}
                    className="w-full sm:w-auto px-4 py-2 rounded-xl bg-[#3390EC] hover:brightness-110 text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-xs cursor-pointer shrink-0"
                  >
                    {grantingAll ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    <span>Allow All Permissions</span>
                  </button>
                )}
              </div>

              {/* Permission Item: Microphone */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] border border-black/5 dark:border-white/5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-[#1682FB] flex items-center justify-center shrink-0">
                      <Mic className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-2">
                        <span>Microphone</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            permissions.microphone === 'granted'
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : permissions.microphone === 'denied'
                                ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                                : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {permissions.microphone === 'granted'
                            ? 'ALLOWED'
                            : permissions.microphone === 'denied'
                              ? 'BLOCKED'
                              : 'NEEDS ACCESS'}
                        </span>
                      </div>
                      <div className="text-xs text-[#4D627B] dark:text-[#7C92AD]">
                        For voice notes, voice/video calls, and AI Assistant audio.
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleTestMic}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#233245] hover:bg-black/5 text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/10 cursor-pointer"
                    >
                      {testingMic ? 'Stop Test' : 'Test Live'}
                    </button>
                    {permissions.microphone !== 'granted' && (
                      <button
                        type="button"
                        onClick={requestMicrophone}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#3390EC] text-white hover:brightness-110 cursor-pointer"
                      >
                        Allow
                      </button>
                    )}
                  </div>
                </div>

                {testingMic && (
                  <div className="p-2.5 rounded-xl bg-white dark:bg-[#233245] flex items-center gap-3 text-xs">
                    <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                    <span className="font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                      Speak now:
                    </span>
                    <div className="flex-1 h-3 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                      <div
                        style={{ width: `${micAudioLevel}%` }}
                        className="h-full bg-emerald-500 transition-all duration-75"
                      />
                    </div>
                    <span className="text-[10px] font-bold tabular-nums">
                      {micAudioLevel}%
                    </span>
                  </div>
                )}
              </div>

              {/* Permission Item: Camera */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] border border-black/5 dark:border-white/5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/15 text-blue-500 flex items-center justify-center shrink-0">
                      <Video className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-2">
                        <span>Camera</span>
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                            permissions.camera === 'granted'
                              ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                              : permissions.camera === 'denied'
                                ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                                : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {permissions.camera === 'granted'
                            ? 'ALLOWED'
                            : permissions.camera === 'denied'
                              ? 'BLOCKED'
                              : 'NEEDS ACCESS'}
                        </span>
                      </div>
                      <div className="text-xs text-[#4D627B] dark:text-[#7C92AD]">
                        For HD video calling, taking status photos, and QR login.
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={handleTestCamera}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white dark:bg-[#233245] hover:bg-black/5 text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/10 cursor-pointer"
                    >
                      {cameraStream ? 'Close Cam' : 'Preview'}
                    </button>
                    {permissions.camera !== 'granted' && (
                      <button
                        type="button"
                        onClick={requestCamera}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#3390EC] text-white hover:brightness-110 cursor-pointer"
                      >
                        Allow
                      </button>
                    )}
                  </div>
                </div>

                {cameraStream && (
                  <div className="rounded-xl overflow-hidden bg-black aspect-video max-h-48 relative">
                    <video
                      ref={(el) => {
                        videoRef.current = el;
                        if (el && cameraStream) el.srcObject = cameraStream;
                      }}
                      autoPlay
                      playsInline
                      muted
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute top-2 left-2 px-2 py-1 rounded bg-black/60 text-white text-[11px] font-medium flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>Live Camera Feed OK</span>
                    </div>
                  </div>
                )}
              </div>

              {/* Permission Item: Notifications */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] border border-black/5 dark:border-white/5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-purple-500/15 text-purple-500 flex items-center justify-center shrink-0">
                    <Tv2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-2">
                      <span>Notifications</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          permissions.notifications === 'granted'
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : permissions.notifications === 'denied'
                              ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                              : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {permissions.notifications === 'granted'
                          ? 'ACTIVE'
                          : permissions.notifications === 'denied'
                            ? 'BLOCKED'
                            : 'NEEDS SETUP'}
                      </span>
                    </div>
                    <div className="text-xs text-[#4D627B] dark:text-[#7C92AD]">
                      Get instant alerts for incoming voice/video calls & messages.
                    </div>
                  </div>
                </div>

                {permissions.notifications !== 'granted' && (
                  <button
                    type="button"
                    onClick={requestNotifications}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#3390EC] text-white hover:brightness-110 cursor-pointer shrink-0"
                  >
                    Enable
                  </button>
                )}
              </div>

              {/* Permission Item: Location */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] border border-black/5 dark:border-white/5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 flex items-center justify-center shrink-0">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-2">
                      <span>Location</span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                          permissions.geolocation === 'granted'
                            ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                            : permissions.geolocation === 'denied'
                              ? 'bg-red-500/20 text-red-700 dark:text-red-300'
                              : 'bg-gray-500/20 text-gray-700 dark:text-gray-300'
                        }`}
                      >
                        {permissions.geolocation === 'granted'
                          ? 'ENABLED'
                          : permissions.geolocation === 'denied'
                            ? 'BLOCKED'
                            : 'OPTIONAL'}
                      </span>
                    </div>
                    <div className="text-xs text-[#4D627B] dark:text-[#7C92AD]">
                      Required only when you choose to share your location in chat.
                    </div>
                  </div>
                </div>

                {permissions.geolocation !== 'granted' && (
                  <button
                    type="button"
                    onClick={requestGeolocation}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-[#233245] border border-black/10 dark:border-white/10 hover:bg-black/5 cursor-pointer shrink-0"
                  >
                    Grant
                  </button>
                )}
              </div>

              {/* Permission Item: Speaker / Ringtone Test */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] border border-black/5 dark:border-white/5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-teal-500/15 text-teal-600 flex items-center justify-center shrink-0">
                    <Volume2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                      Speaker & Ringtone
                    </div>
                    <div className="text-xs text-[#4D627B] dark:text-[#7C92AD]">
                      Test call ringtone audio output on your mobile speaker.
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleToggleSoundTest}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                    playingSound
                      ? 'bg-red-600 text-white'
                      : 'bg-white dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/10'
                  }`}
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{playingSound ? 'Stop' : 'Play Sound'}</span>
                </button>
              </div>

              {/* Troubleshooting Instructions for Blocked Permissions */}
              <div className="p-4 rounded-2xl bg-blue-50 dark:bg-blue-950/20 border border-blue-500/20 text-xs text-blue-900 dark:text-blue-200 space-y-2">
                <div className="font-bold flex items-center gap-1.5 text-blue-700 dark:text-blue-300">
                  <HelpCircle className="w-4 h-4" />
                  <span>If any permission shows as Blocked on your phone browser:</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 opacity-90 pl-1 leading-relaxed">
                  <li>Tap the <strong>Lock or Tune icon</strong> in your browser address bar.</li>
                  <li>Open <strong>Permissions / Site settings</strong>.</li>
                  <li>Set <strong>Microphone</strong>, <strong>Camera</strong>, and <strong>Notifications</strong> to <strong>Allow</strong>.</li>
                  <li>Refresh the page so calls, voice messages, and camera features work smoothly.</li>
                </ol>
              </div>
            </>
          ) : (
            /* APK & Mobile App Installation Tab */
            <>
              {/* Method 1: Direct 1-Tap Mobile App (WebAPK) */}
              <div className="p-4 rounded-2xl bg-gradient-to-br from-[#1682FB]/15 to-[#1682FB]/5 border border-[#1682FB]/30 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-[#1682FB] text-white flex items-center justify-center shrink-0 shadow-md">
                    <Smartphone className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                      Option 1: Direct Mobile App Install (Android WebAPK)
                    </div>
                    <div className="text-xs text-[#4D627B] dark:text-[#7C92AD] mt-1 leading-relaxed">
                      Android Chrome automatically packages MingleWaveChat into a native WebAPK and installs it on your phone with full-screen app mode and no browser bar.
                    </div>
                  </div>
                </div>

                {isInstalled ? (
                  <div className="p-3 rounded-xl bg-emerald-500/20 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>MingleWaveChat is already installed on your phone!</span>
                  </div>
                ) : isInstallable ? (
                  <button
                    type="button"
                    onClick={install}
                    className="w-full py-3 px-4 rounded-xl bg-[#3390EC] hover:brightness-110 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-md cursor-pointer transition-transform active:scale-98"
                  >
                    <ArrowDownToLine className="w-5 h-5" />
                    <span>Install MingleWaveChat App on Phone</span>
                  </button>
                ) : isIOS ? (
                  <div className="p-3 rounded-xl bg-white dark:bg-[#17212B] text-xs text-[#0B1220] dark:text-[#EEF4FC] space-y-1">
                    <div className="font-semibold text-[#1682FB]">
                      For iPhone / iPad (Safari):
                    </div>
                    <div>1. Tap the <strong>Share</strong> button at the bottom of Safari.</div>
                    <div>2. Scroll down and tap <strong>Add to Home Screen</strong>.</div>
                  </div>
                ) : (
                  <div className="p-3 rounded-xl bg-white dark:bg-[#17212B] text-xs text-[#4D627B] dark:text-[#7C92AD] space-y-1">
                    <div className="font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                      How to install on Android Chrome:
                    </div>
                    <div>
                      Tap the browser <strong>3-dots menu (⋮)</strong> at the top-right corner of Chrome and select <strong>"Install app"</strong> or <strong>"Add to Home screen"</strong>.
                    </div>
                  </div>
                )}
              </div>

              {/* Method 2: PWABuilder 1-Click APK Downloader */}
              <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] border border-black/5 dark:border-white/5 space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-md">
                    <ArrowDownToLine className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                      Option 2: Download Signed .APK File via PWABuilder
                    </div>
                    <div className="text-xs text-[#4D627B] dark:text-[#7C92AD] mt-1 leading-relaxed">
                      Microsoft's official PWABuilder packages this app into a downloadable <strong>.apk</strong> installer file that you can share or install directly on Android devices.
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white dark:bg-[#233245] text-xs text-[#0B1220] dark:text-[#EEF4FC] space-y-1.5">
                  <div className="font-semibold text-indigo-600 dark:text-indigo-400">
                    3 Simple Steps to Download Your APK:
                  </div>
                  <div>1. Click <strong>"Open PWABuilder APK Creator"</strong> below (use your GitHub Pages URL).</div>
                  <div>2. Click <strong>"Package for Stores"</strong> and select <strong>Android</strong>.</div>
                  <div>3. Download the generated zip and install the <strong>.apk</strong> file on your phone.</div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <a
                    href={pwabuilderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm text-center cursor-pointer"
                  >
                    <span>Open PWABuilder APK Creator</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <button
                    type="button"
                    onClick={handleCopyAppUrl}
                    className="py-2.5 px-3 rounded-xl bg-white dark:bg-[#233245] text-xs font-medium text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/10 flex items-center justify-center gap-1 cursor-pointer"
                  >
                    {copiedUrl ? (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedUrl ? 'Copied!' : 'Copy Site URL'}</span>
                  </button>
                </div>
              </div>

              {/* Method 3: GitHub Actions Automated APK Builder */}
              <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] border border-black/5 dark:border-white/5 space-y-2.5">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-zinc-800 text-white flex items-center justify-center shrink-0">
                    <Smartphone className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                      Option 3: Automated GitHub Actions APK Build
                    </div>
                    <div className="text-xs text-[#4D627B] dark:text-[#7C92AD] mt-0.5">
                      Workflow configured at <code>.github/workflows/build-apk.yml</code>.
                    </div>
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-white dark:bg-[#233245] text-xs text-[#4D627B] dark:text-[#9DB2CB] space-y-1">
                  <div>
                    Whenever you push updates to your GitHub repo (<code>darsgr07-eng/Mingle_Chat</code>), GitHub Actions automatically compiles the Android APK artifact under the <strong>Actions</strong> tab.
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-[#EFF3F8] dark:bg-[#111B2E] border-t border-black/10 dark:border-white/10 flex items-center justify-between shrink-0">
          <div className="text-xs text-[#4D627B] dark:text-[#7C92AD]">
            MingleWaveChat v1.2 · WebAPK & Voice Ready
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-full bg-[#3390EC] hover:brightness-110 text-white text-xs font-bold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
