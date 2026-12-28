import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, RefreshCw, ShieldAlert, ShieldCheck } from 'lucide-react';

interface CaptchaWidgetProps {
  verified: boolean;
  onVerifiedChange: (ok: boolean) => void;
  resetSignal?: number;
  disabled?: boolean;
}

type CaptchaMode = 'text' | 'math';

const CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function secureRandomInt(max: number): number {
  if (max <= 0) return 0;
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    const buf = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / max) * max;
    let val = 0;
    do {
      window.crypto.getRandomValues(buf);
      val = buf[0];
    } while (val >= limit);
    return val % max;
  }
  return Math.floor(Math.random() * max);
}

export const CaptchaWidget: React.FC<CaptchaWidgetProps> = ({
  verified,
  onVerifiedChange,
  resetSignal = 0,
  disabled = false,
}) => {
  const [mode, setMode] = useState<CaptchaMode>('text');
  const [userInput, setUserInput] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Keep secret challenge answer strictly in closure ref, never exposed in DOM
  const answerRef = useRef<string>('');
  const attemptsRef = useRef<number>(0);

  const drawChallenge = useCallback((nextMode: CaptchaMode) => {
    let promptText = '';
    let expected = '';

    if (nextMode === 'math') {
      const opPick = secureRandomInt(3);
      if (opPick === 0) {
        const a = 6 + secureRandomInt(19);
        const b = 4 + secureRandomInt(15);
        promptText = `${a} + ${b} = ?`;
        expected = String(a + b);
      } else if (opPick === 1) {
        const a = 15 + secureRandomInt(16);
        const b = 3 + secureRandomInt(11);
        promptText = `${a} - ${b} = ?`;
        expected = String(a - b);
      } else {
        const a = 2 + secureRandomInt(8);
        const b = 2 + secureRandomInt(8);
        promptText = `${a} x ${b} = ?`;
        expected = String(a * b);
      }
    } else {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CAPTCHA_CHARS[secureRandomInt(CAPTCHA_CHARS.length)];
      }
      promptText = code;
      expected = code;
    }

    answerRef.current = expected;
    attemptsRef.current = 0;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 220;
    const h = 60;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Textured paper/slate gradient background
    const isDark = document.documentElement.classList.contains('dark');
    const bg = ctx.createLinearGradient(0, 0, w, h);
    if (isDark) {
      bg.addColorStop(0, '#0F1824');
      bg.addColorStop(0.5, '#172638');
      bg.addColorStop(1, '#101C29');
    } else {
      bg.addColorStop(0, '#EFF4FA');
      bg.addColorStop(0.5, '#E3EDF8');
      bg.addColorStop(1, '#F3F7FC');
    }
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Subtle wavy grid lines
    ctx.strokeStyle = isDark ? 'rgba(106,178,242,0.12)' : 'rgba(51,144,236,0.14)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x + (secureRandomInt(5) - 2), 0);
      ctx.lineTo(x + (secureRandomInt(7) - 3), h);
      ctx.stroke();
    }

    // Interference bezier curves behind text
    const curveColors = isDark
      ? ['rgba(51,144,236,0.45)', 'rgba(16,185,129,0.4)', 'rgba(245,158,11,0.38)']
      : ['rgba(22,130,251,0.38)', 'rgba(5,150,105,0.35)', 'rgba(217,119,6,0.35)'];
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = curveColors[i % curveColors.length];
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, 10 + secureRandomInt(h - 20));
      ctx.bezierCurveTo(
        w * 0.3,
        secureRandomInt(h),
        w * 0.7,
        secureRandomInt(h),
        w,
        10 + secureRandomInt(h - 20)
      );
      ctx.stroke();
    }

    // Render distorted rotated characters
    const glyphs = promptText.split('');
    const paddingX = 16;
    const stepX = (w - paddingX * 2) / Math.max(1, glyphs.length);
    const glyphColors = isDark
      ? ['#E2E8F0', '#7DD3FC', '#6EE7B7', '#FDE68A', '#C4B5FD']
      : ['#0F172A', '#1D4ED8', '#047857', '#B45309', '#6D28D9'];

    glyphs.forEach((ch, idx) => {
      if (ch === ' ') return;
      ctx.save();
      const cx = paddingX + idx * stepX + stepX * 0.5;
      const cy = h * 0.54 + (secureRandomInt(9) - 4);
      const angle = ((secureRandomInt(38) - 19) * Math.PI) / 180;
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      const size = nextMode === 'math' ? 20 + secureRandomInt(4) : 24 + secureRandomInt(5);
      ctx.font = `900 ${size}px "JetBrains Mono", "Space Grotesk", monospace`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = glyphColors[(idx + secureRandomInt(3)) % glyphColors.length];
      ctx.shadowColor = isDark ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.18)';
      ctx.shadowBlur = 2;
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });

    // Interference slash + salt/pepper dots on top
    ctx.strokeStyle = isDark ? 'rgba(248,250,252,0.28)' : 'rgba(15,23,42,0.24)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(8, 12 + secureRandomInt(h - 24));
    ctx.lineTo(w - 8, 12 + secureRandomInt(h - 24));
    ctx.stroke();

    for (let i = 0; i < 65; i++) {
      ctx.fillStyle =
        i % 2 === 0
          ? isDark
            ? 'rgba(255,255,255,0.28)'
            : 'rgba(15,23,42,0.22)'
          : 'rgba(51,144,236,0.35)';
      ctx.fillRect(secureRandomInt(w), secureRandomInt(h), 1.6, 1.6);
    }
  }, []);

  const refreshChallenge = useCallback(
    (nextMode: CaptchaMode = mode) => {
      setUserInput('');
      setStatusError(null);
      onVerifiedChange(false);
      drawChallenge(nextMode);
    },
    [drawChallenge, mode, onVerifiedChange]
  );

  useEffect(() => {
    drawChallenge(mode);
  }, [drawChallenge, mode]);

  useEffect(() => {
    if (resetSignal > 0) {
      refreshChallenge(mode);
    }
  }, [resetSignal, mode, refreshChallenge]);

  const validateValue = (raw: string, explicitSubmit = false) => {
    const clean =
      mode === 'text'
        ? raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 6)
        : raw.replace(/[^\d-]/g, '').slice(0, 4);
    setUserInput(clean);
    setStatusError(null);

    if (clean === answerRef.current) {
      onVerifiedChange(true);
      setStatusError(null);
      return true;
    }

    onVerifiedChange(false);
    const readyToCheck =
      explicitSubmit || (mode === 'text' && clean.length === answerRef.current.length);
    if (readyToCheck && clean.length > 0) {
      attemptsRef.current += 1;
      if (attemptsRef.current >= 3) {
        setStatusError('Wrong CAPTCHA 3 times. Generated a fresh challenge.');
        setUserInput('');
        drawChallenge(mode);
      } else {
        setStatusError('CAPTCHA code does not match. Please try again.');
      }
    }
    return false;
  };

  return (
    <div
      className={`p-3 rounded-2xl border transition-colors space-y-2.5 ${
        verified
          ? 'bg-emerald-500/8 border-emerald-500/35'
          : 'bg-[#F2F4F6] dark:bg-[#1B2830] border-black/[0.06] dark:border-white/[0.08]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#0F1419] dark:text-[#EEF4FC]">
          {verified ? (
            <>
              <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
              <span className="text-emerald-600 dark:text-emerald-400">
                Security CAPTCHA Verified
              </span>
            </>
          ) : (
            <>
              <ShieldAlert className="w-4 h-4 text-[#3390EC] shrink-0" />
              <span>Human Security Check (CAPTCHA)</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              const next: CaptchaMode = mode === 'text' ? 'math' : 'text';
              setMode(next);
              refreshChallenge(next);
            }}
            className="px-2 py-0.5 rounded-lg bg-white/80 dark:bg-[#0E1621] border border-black/10 dark:border-white/10 text-[10px] font-semibold text-[#3390EC] cursor-pointer"
          >
            {mode === 'text' ? 'Math Mode' : 'Code Mode'}
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => refreshChallenge(mode)}
            title="New CAPTCHA"
            aria-label="Refresh CAPTCHA"
            className="w-7 h-7 rounded-lg bg-white/80 dark:bg-[#0E1621] border border-black/10 dark:border-white/10 flex items-center justify-center text-[#3390EC] hover:brightness-110 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <canvas
          ref={canvasRef}
          width={220}
          height={60}
          onClick={() => !disabled && refreshChallenge(mode)}
          title="Tap for a new CAPTCHA image"
          className="w-full sm:w-[196px] h-[54px] rounded-xl border border-black/10 dark:border-white/10 cursor-pointer select-none shrink-0"
        />

        <div className="flex-1 flex items-center gap-1.5">
          <input
            type="text"
            disabled={disabled || verified}
            inputMode={mode === 'math' ? 'numeric' : 'text'}
            autoCapitalize="characters"
            autoComplete="off"
            value={userInput}
            onChange={(e) => validateValue(e.target.value, false)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                validateValue(userInput, true);
              }
            }}
            placeholder={mode === 'math' ? 'Answer' : 'Enter 6 chars'}
            aria-label="Enter CAPTCHA code"
            className="w-full min-w-0 px-3 py-2.5 rounded-xl bg-white dark:bg-[#0E1621] border border-black/10 dark:border-white/10 text-sm font-mono font-bold tracking-widest uppercase text-[#0F1419] dark:text-white placeholder:tracking-normal placeholder:font-sans placeholder:font-normal placeholder:text-xs placeholder:text-[#707579] focus:outline-none focus:border-[#3390EC]"
          />

          {!verified ? (
            <button
              type="button"
              disabled={disabled || userInput.length === 0}
              onClick={() => validateValue(userInput, true)}
              className="px-3 py-2.5 rounded-xl bg-[#3390EC] hover:brightness-110 disabled:opacity-50 text-white text-xs font-bold shrink-0 cursor-pointer"
            >
              Verify
            </button>
          ) : (
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          )}
        </div>
      </div>

      {statusError && (
        <p className="text-[11px] font-medium text-red-600 dark:text-red-400">
          {statusError}
        </p>
      )}
    </div>
  );
};
