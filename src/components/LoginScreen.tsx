import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { QrCodeModal, type MingleQrPayload } from './QrCodeModal';
import { getApiUrl } from '../lib/api';
import {
  extractIndianTenDigits,
  formatIndianPhone,
  isValidIndianTenDigits,
} from '../lib/firebase';
import { ABOUT_PRESETS, compressImageToDataUrl } from '../lib/seedData';
import type { UserAccount } from '../types/whatsapp';

interface LoginScreenProps {
  onGoogleLogin: () => Promise<void>;
  onGithubLogin: () => Promise<void>;
  onEmailLogin: (email: string, password: string) => Promise<void>;
  onEmailSignup: (payload: {
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
  onForgotPassword: (email: string) => Promise<void>;
  onSendPhoneOtp: (phoneDigits: string, recaptchaContainerId: string) => Promise<void>;
  onVerifyPhoneOtp: (otp: string) => Promise<void>;
  onQrLogin: (payload: MingleQrPayload) => Promise<void>;
  pendingQrLogin?: MingleQrPayload | null;
  loading: boolean;
  error: string | null;
}

const PHONE_RECAPTCHA_CONTAINER_ID = 'mingle-phone-recaptcha';

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onGoogleLogin,
  onGithubLogin,
  onEmailLogin,
  onEmailSignup,
  onForgotPassword,
  onSendPhoneOtp,
  onVerifyPhoneOtp,
  onQrLogin,
  pendingQrLogin,
  loading,
  error,
}) => {
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'mobile'>('signin');
  const [step, setStep] = useState<'form' | 'otp'>('form');
  const [mobileStep, setMobileStep] = useState<'phone' | 'otp'>('phone');
  const [mobileDigits, setMobileDigits] = useState('');
  const [mobileOtpInput, setMobileOtpInput] = useState('');
  const [mobileNotice, setMobileNotice] = useState<string | null>(null);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otpInput, setOtpInput] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [fallbackOtp, setFallbackOtp] = useState<string | null>(null);
  const [resendSec, setResendSec] = useState(0);
  const [otpBusy, setOtpBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const localOtpRef = useRef<{
    email: string;
    purpose: 'login' | 'signup';
    code: string;
    expiresAtMs: number;
    attempts: number;
  } | null>(null);

  const generateSecureSixDigitOtp = (): string => {
    if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
      const buf = new Uint32Array(1);
      const limit = Math.floor(0xffffffff / 900000) * 900000;
      let val = 0;
      do {
        window.crypto.getRandomValues(buf);
        val = buf[0];
      } while (val >= limit);
      return String(100000 + (val % 900000));
    }
    return String(100000 + (Date.now() % 900000));
  };

  useEffect(() => {
    if (resendSec <= 0) return;
    const t = window.setTimeout(() => setResendSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendSec]);

  const switchMode = (next: 'signin' | 'signup' | 'mobile') => {
    setAuthMode(next);
    setStep('form');
    setMobileStep('phone');
    setOtpInput('');
    setMobileOtpInput('');
    setOtpNotice(null);
    setMobileNotice(null);
    setFallbackOtp(null);
    setLocalError(null);
    setResetNotice(null);
    localOtpRef.current = null;
  };

  const handleSendSmsOtp = async () => {
    setLocalError(null);
    setMobileNotice(null);
    if (!isValidIndianTenDigits(mobileDigits)) {
      setLocalError('Please enter a valid 10-digit +91 mobile number.');
      return;
    }
    try {
      await onSendPhoneOtp(mobileDigits, PHONE_RECAPTCHA_CONTAINER_ID);
      setMobileStep('otp');
      setResendSec(30);
      setMobileNotice(`6-digit SMS OTP sent to +91 ${mobileDigits}.`);
    } catch {
      // Handled by parent `error` prop
    }
  };

  const handleVerifySmsOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    const clean = mobileOtpInput.replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      setLocalError('Please enter the 6-digit SMS OTP.');
      return;
    }
    try {
      await onVerifyPhoneOtp(clean);
    } catch {
      // Handled by parent `error` prop
    }
  };

  const validateCredentialsForm = (): boolean => {
    setLocalError(null);
    setResetNotice(null);
    const cleanEmail = email.trim().toLowerCase();
    if (authMode === 'signup' && fullName.trim().length < 2) {
      setLocalError('Please enter your full name (minimum 2 characters).');
      return false;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError('Please enter a valid email address.');
      return false;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return false;
    }
    return true;
  };

  const issueClientFallbackOtp = (cleanEmail: string, purpose: 'login' | 'signup') => {
    const code = generateSecureSixDigitOtp();
    localOtpRef.current = {
      email: cleanEmail,
      purpose,
      code,
      expiresAtMs: Date.now() + 10 * 60 * 1000,
      attempts: 0,
    };
    setStep('otp');
    setResendSec(15);
    setFallbackOtp(code);
    setOtpNotice(
      'Instant verification OTP issued below. Tap Auto-fill or enter the 6 digits.'
    );
  };

  const handleRequestOtp = async () => {
    if (!validateCredentialsForm()) return;
    const cleanEmail = email.trim().toLowerCase();
    const purpose: 'login' | 'signup' = authMode === 'signup' ? 'signup' : 'login';

    setOtpBusy(true);
    setLocalError(null);
    setOtpNotice(null);
    setFallbackOtp(null);
    localOtpRef.current = null;

    try {
      const res = await fetch(getApiUrl('/api/auth/send-otp'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          purpose,
          name: fullName.trim(),
        }),
      });
      const raw = await res.text();
      let data: {
        ok?: boolean;
        delivery?: 'email' | 'in_app';
        fallbackCode?: string;
        message?: string;
        notice?: string;
        error?: string;
      } | null = null;
      try {
        data = JSON.parse(raw);
      } catch {
        data = null;
      }

      if (!data) {
        // Non-JSON response (e.g. static host 404/HTML or cross-origin auth redirect)
        issueClientFallbackOtp(cleanEmail, purpose);
        return;
      }

      if (!res.ok) {
        setLocalError(data.error || 'Could not send OTP right now.');
        return;
      }

      setStep('otp');
      setResendSec(15);
      if (data.fallbackCode) {
        setFallbackOtp(data.fallbackCode);
        setOtpNotice(
          data.notice || 'Instant verification OTP issued below. Tap Auto-fill or enter it.'
        );
      } else {
        setOtpNotice(
          data.message || `6-digit OTP sent to ${cleanEmail}.`
        );
      }
    } catch {
      // Static hosts (e.g. GitHub Pages) cannot reach auth-protected preview APIs; issue local fallback OTP
      issueClientFallbackOtp(cleanEmail, purpose);
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtpAndContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateCredentialsForm()) return;
    const cleanEmail = email.trim().toLowerCase();
    const purpose: 'login' | 'signup' = authMode === 'signup' ? 'signup' : 'login';
    const cleanOtp = otpInput.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setLocalError('Please enter the 6-digit verification OTP.');
      return;
    }

    setOtpBusy(true);
    setLocalError(null);
    try {
      const localEntry = localOtpRef.current;
      if (
        localEntry &&
        localEntry.email === cleanEmail &&
        localEntry.purpose === purpose
      ) {
        if (Date.now() > localEntry.expiresAtMs) {
          localOtpRef.current = null;
          setLocalError('OTP expired. Tap Resend OTP to generate a new code.');
          return;
        }
        localEntry.attempts += 1;
        if (localEntry.attempts > 5) {
          localOtpRef.current = null;
          setLocalError('Too many wrong OTP attempts. Tap Resend OTP for a new code.');
          return;
        }
        if (localEntry.code !== cleanOtp) {
          setLocalError('Incorrect OTP code. Please check and try again.');
          return;
        }
        localOtpRef.current = null;
      } else {
        let verifiedOnServer = false;
        try {
          const res = await fetch(getApiUrl('/api/auth/verify-otp'), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: cleanEmail,
              otp: cleanOtp,
              purpose,
            }),
          });
          const raw = await res.text();
          let data: { verified?: boolean; error?: string } | null = null;
          try {
            data = JSON.parse(raw);
          } catch {
            data = null;
          }
          if (!data) {
            setLocalError('Verification service interrupted. Tap Resend OTP to continue.');
            return;
          }
          if (!res.ok || !data.verified) {
            setLocalError(data.error || 'Incorrect or expired OTP. Please try again.');
            return;
          }
          verifiedOnServer = true;
        } catch {
          setLocalError('Network interrupted during OTP check. Tap Resend OTP to continue.');
          return;
        }
        if (!verifiedOnServer) return;
      }

      if (authMode === 'signup') {
        await onEmailSignup({
          name: fullName.trim(),
          email: cleanEmail,
          password,
        });
      } else {
        await onEmailLogin(cleanEmail, password);
      }
    } catch {
      // Auth error message is surfaced via `error` prop from App
    } finally {
      setOtpBusy(false);
    }
  };

  const handleDirectPasswordLogin = async () => {
    if (!validateCredentialsForm()) return;
    try {
      await onEmailLogin(email.trim().toLowerCase(), password);
    } catch {
      // Handled by parent error state
    }
  };

  const handleResetPasswordClick = async () => {
    setLocalError(null);
    setResetNotice(null);
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setLocalError('Enter your email address first to receive a password reset link.');
      return;
    }
    try {
      await onForgotPassword(cleanEmail);
      setResetNotice(`Password reset link sent to ${cleanEmail}. Check inbox or spam.`);
    } catch {
      // Handled via error prop
    }
  };

  const isBusy = loading || otpBusy;
  const displayError = localError || error;

  return (
    <div className="min-h-[100dvh] bg-[#F0F2F5] dark:bg-[#111B21] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md bg-white dark:bg-[#202C33] rounded-3xl shadow-sm border border-black/5 dark:border-white/10 overflow-hidden">
        <div className="bg-[#008069] dark:bg-[#202C33] px-6 pt-6 pb-5 text-center border-b border-black/5 dark:border-white/10">
          <div className="w-14 h-14 rounded-2xl bg-[#25D366] text-white flex items-center justify-center mx-auto mb-3 shadow-md">
            <MessageCircle className="w-8 h-8 fill-white/20" />
          </div>
          <h1 className="text-xl font-bold text-white tracking-tight">
            Welcome to MingleWaveChat
          </h1>
          <p className="text-xs text-white/85 mt-1">
            Voice, video calls & smart messaging in Urdu, Hindi, and English.
          </p>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {pendingQrLogin && (
            <div className="p-3.5 rounded-2xl bg-[#00A884]/10 border border-[#00A884]/30 text-xs text-[#008069] dark:text-[#00A884] space-y-1">
              <div className="font-semibold">
                QR Code scanned for {pendingQrLogin.displayName}
              </div>
              <p className="opacity-90">
                Tap Continue below to complete sign-in for {pendingQrLogin.email}.
              </p>
            </div>
          )}

          {/* Email Login / Create Email / Mobile OTP Mode Tabs */}
          <div className="grid grid-cols-3 p-1 rounded-2xl bg-[#F0F2F5] dark:bg-[#2A3942] gap-1">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              disabled={isBusy}
              className={`py-2 px-2 rounded-xl text-[11.5px] sm:text-xs font-semibold transition-all cursor-pointer truncate ${
                authMode === 'signin'
                  ? 'bg-white dark:bg-[#202C33] text-[#008069] dark:text-[#25D366] shadow-xs'
                  : 'text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white'
              }`}
            >
              Email Login
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              disabled={isBusy}
              className={`py-2 px-2 rounded-xl text-[11.5px] sm:text-xs font-semibold transition-all cursor-pointer truncate ${
                authMode === 'signup'
                  ? 'bg-white dark:bg-[#202C33] text-[#008069] dark:text-[#25D366] shadow-xs'
                  : 'text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white'
              }`}
            >
              Create Email
            </button>
            <button
              type="button"
              onClick={() => switchMode('mobile')}
              disabled={isBusy}
              className={`py-2 px-2 rounded-xl text-[11.5px] sm:text-xs font-semibold transition-all cursor-pointer truncate ${
                authMode === 'mobile'
                  ? 'bg-white dark:bg-[#202C33] text-[#008069] dark:text-[#25D366] shadow-xs'
                  : 'text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white'
              }`}
            >
              Mobile OTP
            </button>
          </div>

          {/* Invisible reCAPTCHA container for Firebase Phone Auth */}
          <div id={PHONE_RECAPTCHA_CONTAINER_ID} />

          {displayError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400 leading-relaxed">
              {displayError}
            </div>
          )}

          {resetNotice && (
            <div className="p-3 rounded-xl bg-[#00A884]/10 border border-[#00A884]/30 text-xs text-[#008069] dark:text-[#25D366] leading-relaxed">
              {resetNotice}
            </div>
          )}

          {authMode === 'mobile' ? (
            mobileStep === 'phone' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendSmsOtp();
                }}
                className="space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-semibold text-[#54656F] dark:text-[#AEBAC1]">
                      Mobile Number (+91)
                    </label>
                    <span className="text-[11px] tabular-nums text-[#667781] dark:text-[#8696A0]">
                      {mobileDigits.length}/10
                    </span>
                  </div>
                  <div className="flex items-center gap-2 bg-[#F0F2F5] dark:bg-[#2A3942] rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#00A884]">
                    <Phone className="w-4 h-4 text-[#00A884] shrink-0" />
                    <span className="text-sm font-semibold text-[#008069] dark:text-[#00A884] shrink-0 select-none">
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      autoComplete="tel-national"
                      value={mobileDigits}
                      onChange={(e) => {
                        setLocalError(null);
                        setMobileDigits(extractIndianTenDigits(e.target.value));
                      }}
                      placeholder="10-digit mobile number"
                      className="w-full bg-transparent text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none tabular-nums"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isBusy || !isValidIndianTenDigits(mobileDigits)}
                  className="w-full min-h-[46px] py-2.5 px-5 rounded-full bg-[#00A884] hover:bg-[#008F72] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Sending SMS OTP...</span>
                    </>
                  ) : (
                    <>
                      <KeyRound className="w-4 h-4" />
                      <span>Send SMS OTP</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleVerifySmsOtpSubmit} className="space-y-3">
                <div className="flex items-center justify-between text-xs text-[#54656F] dark:text-[#AEBAC1] bg-[#F0F2F5] dark:bg-[#2A3942] px-3 py-2 rounded-xl">
                  <span className="truncate font-medium tabular-nums">
                    Number: +91 {mobileDigits}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileStep('phone');
                      setMobileOtpInput('');
                      setMobileNotice(null);
                      setLocalError(null);
                    }}
                    className="text-[#008069] dark:text-[#00A884] font-semibold ml-2 shrink-0 cursor-pointer"
                  >
                    Change
                  </button>
                </div>

                {mobileNotice && (
                  <div className="p-3 rounded-xl bg-[#00A884]/10 border border-[#00A884]/30 text-xs text-[#008069] dark:text-[#25D366] flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{mobileNotice}</span>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-semibold text-[#54656F] dark:text-[#AEBAC1]">
                      Enter 6-Digit SMS OTP
                    </label>
                    <button
                      type="button"
                      disabled={isBusy || resendSec > 0}
                      onClick={handleSendSmsOtp}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-[#00A884] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>{resendSec > 0 ? `Resend (${resendSec}s)` : 'Resend OTP'}</span>
                    </button>
                  </div>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    autoFocus
                    value={mobileOtpInput}
                    onChange={(e) => {
                      setLocalError(null);
                      setMobileOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                    }}
                    placeholder="••••••"
                    className="w-full px-4 py-3 text-center text-lg font-mono font-bold tracking-[0.4em] bg-[#F0F2F5] dark:bg-[#2A3942] rounded-xl text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#8696A0] focus:outline-none focus:ring-2 focus:ring-[#00A884]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={isBusy || mobileOtpInput.replace(/\D/g, '').length !== 6}
                  className="w-full min-h-[46px] py-2.5 px-5 rounded-full bg-[#00A884] hover:bg-[#008F72] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Verifying SMS OTP...</span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="w-4 h-4" />
                      <span>Verify OTP &amp; Sign In</span>
                    </>
                  )}
                </button>
              </form>
            )
          ) : step === 'form' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRequestOtp();
              }}
              className="space-y-3"
            >
              {authMode === 'signup' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#54656F] dark:text-[#AEBAC1] mb-1">
                    Full Name
                  </label>
                  <div className="flex items-center gap-2 bg-[#F0F2F5] dark:bg-[#2A3942] rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#00A884]">
                    <User className="w-4 h-4 text-[#667781] shrink-0" />
                    <input
                      type="text"
                      maxLength={80}
                      value={fullName}
                      onChange={(e) => {
                        setLocalError(null);
                        setFullName(e.target.value);
                      }}
                      placeholder="Enter your name"
                      className="w-full bg-transparent text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#54656F] dark:text-[#AEBAC1] mb-1">
                  Email Address
                </label>
                <div className="flex items-center gap-2 bg-[#F0F2F5] dark:bg-[#2A3942] rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#00A884]">
                  <Mail className="w-4 h-4 text-[#667781] shrink-0" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setLocalError(null);
                      setEmail(e.target.value);
                    }}
                    placeholder="you@example.com"
                    className="w-full bg-transparent text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-[11px] font-semibold text-[#54656F] dark:text-[#AEBAC1]">
                    Password
                  </label>
                  {authMode === 'signin' && (
                    <button
                      type="button"
                      onClick={handleResetPasswordClick}
                      disabled={isBusy}
                      className="text-[11px] font-semibold text-[#008069] dark:text-[#00A884] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2 bg-[#F0F2F5] dark:bg-[#2A3942] rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#00A884]">
                  <Lock className="w-4 h-4 text-[#667781] shrink-0" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setLocalError(null);
                      setPassword(e.target.value);
                    }}
                    placeholder="Minimum 6 characters"
                    className="w-full bg-transparent text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-[#667781] hover:text-[#111B21] dark:hover:text-white cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="w-full min-h-[46px] py-2.5 px-5 rounded-full bg-[#00A884] hover:bg-[#008F72] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
              >
                {otpBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending OTP...</span>
                  </>
                ) : (
                  <>
                    <KeyRound className="w-4 h-4" />
                    <span>
                      {authMode === 'signup'
                        ? 'Send Verification OTP'
                        : 'Send Login OTP'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>

              {authMode === 'signin' && (
                <button
                  type="button"
                  onClick={handleDirectPasswordLogin}
                  disabled={isBusy}
                  className="w-full py-1.5 text-center text-xs font-medium text-[#54656F] dark:text-[#AEBAC1] hover:text-[#008069] dark:hover:text-[#00A884] cursor-pointer"
                >
                  Or sign in directly with password
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handleVerifyOtpAndContinue} className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#54656F] dark:text-[#AEBAC1] bg-[#F0F2F5] dark:bg-[#2A3942] px-3 py-2 rounded-xl">
                <span className="truncate font-medium">
                  Verifying: {email.trim().toLowerCase()}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('form');
                    setOtpInput('');
                    setLocalError(null);
                  }}
                  className="text-[#008069] dark:text-[#00A884] font-semibold ml-2 shrink-0 cursor-pointer"
                >
                  Change
                </button>
              </div>

              {otpNotice && (
                <div className="p-3 rounded-xl bg-[#00A884]/10 border border-[#00A884]/30 text-xs text-[#008069] dark:text-[#25D366] space-y-2">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{otpNotice}</span>
                  </div>
                  {fallbackOtp && (
                    <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#202C33] rounded-lg px-3 py-2 border border-[#00A884]/30">
                      <span className="font-mono text-base font-bold tracking-[0.25em] text-[#111B21] dark:text-white">
                        {fallbackOtp}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOtpInput(fallbackOtp)}
                        className="px-2.5 py-1 rounded-full bg-[#00A884] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Auto-fill
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-[#54656F] dark:text-[#AEBAC1]">
                    Enter 6-Digit Email OTP
                  </label>
                  <button
                    type="button"
                    disabled={isBusy || resendSec > 0}
                    onClick={handleRequestOtp}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-[#00A884] disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>{resendSec > 0 ? `Resend (${resendSec}s)` : 'Resend OTP'}</span>
                  </button>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={otpInput}
                  onChange={(e) => {
                    setLocalError(null);
                    setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                  }}
                  placeholder="••••••"
                  className="w-full px-4 py-3 text-center text-lg font-mono font-bold tracking-[0.4em] bg-[#F0F2F5] dark:bg-[#2A3942] rounded-xl text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#8696A0] focus:outline-none focus:ring-2 focus:ring-[#00A884]"
                />
              </div>

              <button
                type="submit"
                disabled={isBusy || otpInput.replace(/\D/g, '').length !== 6}
                className="w-full min-h-[46px] py-2.5 px-5 rounded-full bg-[#00A884] hover:bg-[#008F72] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying OTP...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>
                      {authMode === 'signup'
                        ? 'Verify OTP & Create Account'
                        : 'Verify OTP & Sign In'}
                    </span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* Divider */}
          <div className="flex items-center gap-3 pt-1">
            <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
            <span className="text-[11px] font-medium text-[#667781] dark:text-[#8696A0]">
              or continue with
            </span>
            <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
          </div>

          <div className="space-y-2">
            <button
              type="button"
              onClick={() =>
                pendingQrLogin ? onQrLogin(pendingQrLogin) : onGoogleLogin()
              }
              disabled={isBusy}
              className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#F0F2F5] dark:bg-[#2A3942] hover:bg-[#E4E7EA] dark:hover:bg-[#32434D] disabled:opacity-60 text-[#111B21] dark:text-[#E9EDEF] font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer"
            >
              <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
              </span>
              <span>
                {pendingQrLogin
                  ? `Continue as ${pendingQrLogin.displayName}`
                  : 'Continue with Google'}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onGithubLogin}
                disabled={isBusy}
                className="min-h-[42px] py-2 px-3 rounded-full bg-[#24292F] hover:bg-[#1B1F23] disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                </svg>
                <span>GitHub</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={() => setShowQrScanner(true)}
                className="min-h-[42px] py-2 px-3 rounded-full bg-[#F0F2F5] dark:bg-[#2A3942] hover:bg-[#E4E7EA] dark:hover:bg-[#32434D] disabled:opacity-60 text-[#111B21] dark:text-[#E9EDEF] font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-[#00A884]" />
                <span>QR Login</span>
              </button>
            </div>
          </div>

          <div className="pt-1 flex items-center justify-center gap-2 text-[11px] text-[#667781] dark:text-[#8696A0]">
            <Sparkles className="w-3.5 h-3.5 text-[#00A884]" />
            <span>Private & synced across phone and desktop</span>
          </div>
        </div>
      </div>

      {showQrScanner && (
        <QrCodeModal
          mode="login"
          initialTab="scan"
          onQrLogin={async (payload) => {
            setShowQrScanner(false);
            await onQrLogin(payload);
          }}
          onClose={() => setShowQrScanner(false)}
        />
      )}
    </div>
  );
};

interface OnboardingProfileScreenProps {
  account: UserAccount;
  onSaveProfile: (updates: {
    displayName: string;
    phone: string;
    about: string;
    photoURL: string;
  }) => Promise<void>;
}

export const OnboardingProfileScreen: React.FC<OnboardingProfileScreenProps> = ({
  account,
  onSaveProfile,
}) => {
  const [displayName, setDisplayName] = useState(account.displayName || '');
  const [phoneDigits, setPhoneDigits] = useState(() =>
    extractIndianTenDigits(account.phone || '')
  );
  const [about, setAbout] = useState(
    account.about || 'Hey there! I am using MingleWaveChat.'
  );
  const [photoURL, setPhotoURL] = useState(account.photoURL || '');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 320, 0.72);
      setPhotoURL(compressed);
    } catch {
      // Ignore invalid image
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!displayName.trim() || saving) return;
    if (!isValidIndianTenDigits(phoneDigits)) {
      setFormError('Please enter an exact 10-digit +91 mobile number.');
      return;
    }

    setSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim().slice(0, 80),
        phone: formatIndianPhone(phoneDigits),
        about: about.trim().slice(0, 140) || 'Available',
        photoURL,
      });
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Could not save profile. Please try another phone number.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#F0F2F5] dark:bg-[#111B21] flex items-center justify-center p-4 sm:p-8">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white dark:bg-[#202C33] rounded-3xl shadow-sm border border-black/5 dark:border-white/10 p-6 space-y-5"
      >
        <div className="text-center">
          <h1 className="text-xl font-bold text-[#008069] dark:text-[#00A884]">
            MingleWaveChat Profile
          </h1>
          <p className="text-xs text-[#667781] dark:text-[#8696A0] mt-1">
            Enter your name, unique 10-digit +91 number, and optional photo.
          </p>
        </div>

        <div className="flex justify-center">
          <label className="relative cursor-pointer group">
            <Avatar src={photoURL} name={displayName || 'Me'} size="xl" />
            <span className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#00A884] text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
              <Camera className="w-4 h-4" />
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              className="hidden"
            />
          </label>
        </div>

        {formError && (
          <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
            {formError}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#008069] dark:text-[#00A884] mb-1">
              Your name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Type your name here"
              className="w-full px-3 py-2.5 text-sm bg-transparent border-b-2 border-[#00A884] text-[#111B21] dark:text-[#E9EDEF] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-[#667781] dark:text-[#8696A0]">
                Phone number (+91, 10 digits)
              </label>
              <span className="text-[11px] tabular-nums text-[#667781] dark:text-[#8696A0]">
                {phoneDigits.length}/10
              </span>
            </div>
            <div className="flex items-center gap-2 bg-[#F0F2F5] dark:bg-[#2A3942] rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#00A884]">
              <span className="text-sm font-semibold text-[#008069] dark:text-[#00A884] shrink-0 select-none">
                +91
              </span>
              <input
                type="tel"
                inputMode="numeric"
                maxLength={10}
                required
                value={phoneDigits}
                onChange={(e) => {
                  setFormError('');
                  setPhoneDigits(extractIndianTenDigits(e.target.value));
                }}
                placeholder="Enter 10-digit number"
                className="w-full bg-transparent text-sm text-[#111B21] dark:text-[#E9EDEF] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#667781] dark:text-[#8696A0] mb-1">
              About
            </label>
            <input
              type="text"
              maxLength={140}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-[#F0F2F5] dark:bg-[#2A3942] rounded-xl text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {ABOUT_PRESETS.slice(0, 4).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAbout(preset)}
                  className="text-xs px-2.5 py-1 rounded-lg bg-[#F0F2F5] dark:bg-[#2A3942] text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving || !displayName.trim() || !isValidIndianTenDigits(phoneDigits)}
          className="w-full min-h-[48px] py-3 rounded-full bg-[#00A884] hover:bg-[#008F72] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Setting up MingleWaveChat...</span>
            </>
          ) : (
            <span>Start MingleWaveChat</span>
          )}
        </button>
      </form>
    </div>
  );
};

