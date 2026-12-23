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
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { QrCodeModal, type MingleQrPayload } from './QrCodeModal';
import { apiFetch } from '../lib/api';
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
  onQrLogin: (payload: MingleQrPayload) => Promise<void>;
  pendingQrLogin?: MingleQrPayload | null;
  loading: boolean;
  error: string | null;
  notice?: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onGoogleLogin,
  onGithubLogin,
  onEmailLogin,
  onEmailSignup,
  onForgotPassword,
  onQrLogin,
  pendingQrLogin,
  loading,
  error,
  notice,
}) => {
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [step, setStep] = useState<'form' | 'otp'>('form');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [otpInput, setOtpInput] = useState('');
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [mailDiagNotice, setMailDiagNotice] = useState<string | null>(null);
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

  useEffect(() => {
    if (pendingQrLogin?.email) {
      setEmail(pendingQrLogin.email);
      setAuthMode('signin');
      setStep('form');
    }
  }, [pendingQrLogin]);

  const switchMode = (next: 'signin' | 'signup') => {
    setAuthMode(next);
    setStep('form');
    setOtpInput('');
    setOtpNotice(null);
    setMailDiagNotice(null);
    setFallbackOtp(null);
    setLocalError(null);
    setResetNotice(null);
    localOtpRef.current = null;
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

  const trySendOtpViaEmailJs = async (
    cleanEmail: string,
    purpose: 'login' | 'signup',
    greetingName: string
  ): Promise<{ sent: boolean; error?: string }> => {
    const serviceId = (import.meta.env.VITE_EMAILJS_SERVICE_ID || '').trim();
    const templateId = (import.meta.env.VITE_EMAILJS_TEMPLATE_ID || '').trim();
    const publicKey = (import.meta.env.VITE_EMAILJS_PUBLIC_KEY || '').trim();
    if (!serviceId || !templateId || !publicKey) {
      return { sent: false };
    }

    const code = generateSecureSixDigitOtp();
    try {
      const resp = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          service_id: serviceId,
          template_id: templateId,
          user_id: publicKey,
          template_params: {
            to_email: cleanEmail,
            email: cleanEmail,
            user_email: cleanEmail,
            reply_to: cleanEmail,
            to_name: greetingName || cleanEmail.split('@')[0] || 'there',
            from_name: 'MingleWaveChat',
            app_name: 'MingleWaveChat',
            purpose: purpose === 'login' ? 'email login' : 'account creation',
            otp: code,
            otp_code: code,
            passcode: code,
            code,
          },
        }),
      });
      if (!resp.ok) {
        const errText = (await resp.text()).trim().slice(0, 140);
        return { sent: false, error: errText || `EmailJS HTTP ${resp.status}` };
      }

      localOtpRef.current = {
        email: cleanEmail,
        purpose,
        code,
        expiresAtMs: Date.now() + 10 * 60 * 1000,
        attempts: 0,
      };
      setStep('otp');
      setResendSec(15);
      setFallbackOtp(null);
      setMailDiagNotice(null);
      setOtpNotice(
        `6-digit OTP sent to ${cleanEmail}. Check your inbox or spam folder.`
      );
      return { sent: true };
    } catch (err) {
      return {
        sent: false,
        error: err instanceof Error ? err.message : 'EmailJS request failed',
      };
    }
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
    const greetingName = fullName.trim() || cleanEmail.split('@')[0] || 'there';

    setOtpBusy(true);
    setLocalError(null);
    setOtpNotice(null);
    setMailDiagNotice(null);
    setFallbackOtp(null);
    localOtpRef.current = null;

    const fallbackToStaticEmailOrLocal = async () => {
      const emailJsResult = await trySendOtpViaEmailJs(cleanEmail, purpose, greetingName);
      if (emailJsResult.sent) return;

      issueClientFallbackOtp(cleanEmail, purpose);
      setMailDiagNotice(
        emailJsResult.error
          ? `EmailJS delivery failed (${emailJsResult.error}), so an instant OTP was generated locally.`
          : 'Static host email backend is unavailable without EmailJS, so an instant OTP was generated locally.'
      );
    };

    try {
      const res = await apiFetch('/api/auth/send-otp', {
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
        provider?: string;
        mailReason?: 'not_configured' | 'send_failed';
        mailError?: string;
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

      if (!data || (!res.ok && !data.error)) {
        // Non-JSON response or static-host error (e.g. GitHub Pages 404/HTML or cross-origin redirect)
        await fallbackToStaticEmailOrLocal();
        return;
      }

      if (!res.ok) {
        setLocalError(data.error || 'Could not send OTP right now.');
        return;
      }

      if (data.delivery === 'in_app') {
        const emailJsResult = await trySendOtpViaEmailJs(cleanEmail, purpose, greetingName);
        if (emailJsResult.sent) return;
      }

      setStep('otp');
      setResendSec(15);
      if (data.delivery === 'email' && !data.fallbackCode) {
        setOtpNotice(
          data.message || `6-digit OTP sent to ${cleanEmail}. Check your inbox or spam folder.`
        );
      } else if (data.fallbackCode) {
        setFallbackOtp(data.fallbackCode);
        setOtpNotice(
          data.notice || 'Instant verification OTP issued below. Tap Auto-fill or enter it.'
        );
        if (data.mailReason === 'send_failed' && data.mailError) {
          setMailDiagNotice(`Email error: ${data.mailError}`);
        }
      } else {
        setOtpNotice(
          data.message || `6-digit OTP sent to ${cleanEmail}.`
        );
      }
    } catch {
      // Static hosts (e.g. GitHub Pages) cannot reach auth-protected preview APIs; try EmailJS or local fallback
      await fallbackToStaticEmailOrLocal();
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
          const res = await apiFetch('/api/auth/verify-otp', {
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
      // Return to credentials form so user can fix email/password and see the auth error clearly
      setStep('form');
      setOtpInput('');
      setFallbackOtp(null);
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
    <div className="min-h-[100dvh] relative overflow-y-auto bg-[#071117] dark:bg-[#060D12] flex flex-col items-center justify-center p-4 sm:p-6">
      {/* Atmospheric ambient lighting */}
      <div
        className="pointer-events-none fixed inset-0 overflow-hidden"
        aria-hidden="true"
      >
        <div className="absolute -top-28 -left-24 w-80 h-80 rounded-full bg-[#1682FB]/25 blur-[110px]" />
        <div className="absolute -bottom-32 -right-20 w-96 h-96 rounded-full bg-sky-500/20 blur-[130px]" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[540px] h-[540px] rounded-full bg-blue-900/25 blur-[140px]" />
      </div>

      <div className="relative z-10 w-full max-w-[440px] bg-white/95 dark:bg-[#111B2E]/95 backdrop-blur-xl rounded-[28px] shadow-[0_24px_80px_rgba(0,0,0,0.45)] border border-white/20 dark:border-white/10 overflow-hidden">
        {/* Top Accent Strip */}
        <div className="h-1 w-full bg-gradient-to-r from-[#2AABEE] via-[#1682FB] to-cyan-400" />

        {/* Modern Brand Header */}
        <div className="relative px-6 pt-7 pb-5 text-center bg-gradient-to-b from-[#1682FB]/12 via-transparent to-transparent">
          <div className="relative w-16 h-16 mx-auto mb-3.5">
            <div className="absolute inset-0 rounded-2xl bg-gradient-to-tr from-[#1682FB] to-[#2AABEE] blur-md opacity-55" />
            <div className="relative w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#1668C7] via-[#1682FB] to-[#2AABEE] text-white flex items-center justify-center shadow-lg border border-white/25">
              <MessageCircle className="w-8 h-8 fill-white/20" />
            </div>
          </div>
          <h1 className="text-[22px] font-bold text-[#0B1220] dark:text-white tracking-tight">
            MingleWaveChat
          </h1>
          <p className="text-xs text-[#4D627B] dark:text-[#9FB0BA] mt-1 leading-relaxed">
            Private messaging, HD voice & video calls, and smart AI in Kashmiri, Urdu, Hindi & English.
          </p>
          <div className="mt-3 flex items-center justify-center gap-3 text-[10.5px] font-semibold text-[#1668C7] dark:text-[#2AABEE]">
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Encrypted
            </span>
            <span className="opacity-35">•</span>
            <span className="inline-flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              AI Built-In
            </span>
            <span className="opacity-35">•</span>
            <span className="inline-flex items-center gap-1">
              <QrCode className="w-3.5 h-3.5" />
              QR Sign-In
            </span>
          </div>
        </div>

        <div className="px-5 sm:px-6 pb-6 space-y-4">
          {pendingQrLogin && (
            <div className="p-3.5 rounded-2xl bg-[#1682FB]/12 border border-[#1682FB]/35 text-xs text-[#1668C7] dark:text-[#2AABEE] space-y-1">
              <div className="font-semibold">
                QR Code scanned for {pendingQrLogin.displayName}
              </div>
              <p className="opacity-90">
                Tap Continue below to complete sign-in for {pendingQrLogin.email}.
              </p>
            </div>
          )}

          {/* Segmented Mode Tabs */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-[#E9EDF0] dark:bg-[#0E1621] border border-black/5 dark:border-white/5 gap-1">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              disabled={isBusy}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                authMode === 'signin'
                  ? 'bg-white dark:bg-[#1E2B33] text-[#1668C7] dark:text-[#2AABEE] shadow-sm'
                  : 'text-[#4D627B] dark:text-[#8FA1AB] hover:text-[#0B1220] dark:hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              disabled={isBusy}
              className={`py-2.5 px-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                authMode === 'signup'
                  ? 'bg-white dark:bg-[#1E2B33] text-[#1668C7] dark:text-[#2AABEE] shadow-sm'
                  : 'text-[#4D627B] dark:text-[#8FA1AB] hover:text-[#0B1220] dark:hover:text-white'
              }`}
            >
              Create Account
            </button>
          </div>

          {notice && !displayError && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-700 dark:text-emerald-300 leading-relaxed flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          {displayError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600 dark:text-red-400 leading-relaxed">
              {displayError}
            </div>
          )}

          {resetNotice && (
            <div className="p-3 rounded-xl bg-[#1682FB]/10 border border-[#1682FB]/30 text-xs text-[#1668C7] dark:text-[#2AABEE] leading-relaxed">
              {resetNotice}
            </div>
          )}

          {step === 'form' ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRequestOtp();
              }}
              className="space-y-3"
            >
              {authMode === 'signup' && (
                <div>
                  <label className="block text-[11px] font-semibold text-[#4D627B] dark:text-[#9FB0BA] mb-1.5">
                    Full Name
                  </label>
                  <div className="flex items-center gap-2.5 bg-[#F2F4F6] dark:bg-[#1B2830] border border-black/5 dark:border-white/5 rounded-2xl px-3.5 py-2.5 focus-within:border-[#1682FB] focus-within:ring-2 focus-within:ring-[#1682FB]/25">
                    <User className="w-4 h-4 text-[#1682FB] shrink-0" />
                    <input
                      type="text"
                      maxLength={80}
                      value={fullName}
                      onChange={(e) => {
                        setLocalError(null);
                        setFullName(e.target.value);
                      }}
                      placeholder="Enter your name"
                      className="w-full bg-transparent text-sm text-[#0B1220] dark:text-[#EEF4FC] placeholder:text-[#657A94] dark:placeholder:text-[#7B8E99] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#4D627B] dark:text-[#9FB0BA] mb-1.5">
                  Email Address
                </label>
                <div className="flex items-center gap-2.5 bg-[#F2F4F6] dark:bg-[#1B2830] border border-black/5 dark:border-white/5 rounded-2xl px-3.5 py-2.5 focus-within:border-[#1682FB] focus-within:ring-2 focus-within:ring-[#1682FB]/25">
                  <Mail className="w-4 h-4 text-[#1682FB] shrink-0" />
                  <input
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {
                      setLocalError(null);
                      setEmail(e.target.value);
                    }}
                    placeholder="you@example.com"
                    className="w-full bg-transparent text-sm text-[#0B1220] dark:text-[#EEF4FC] placeholder:text-[#657A94] dark:placeholder:text-[#7B8E99] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-semibold text-[#4D627B] dark:text-[#9FB0BA]">
                    Password
                  </label>
                  {authMode === 'signin' && (
                    <button
                      type="button"
                      onClick={handleResetPasswordClick}
                      disabled={isBusy}
                      className="text-[11px] font-semibold text-[#1668C7] dark:text-[#2AABEE] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2.5 bg-[#F2F4F6] dark:bg-[#1B2830] border border-black/5 dark:border-white/5 rounded-2xl px-3.5 py-2.5 focus-within:border-[#1682FB] focus-within:ring-2 focus-within:ring-[#1682FB]/25">
                  <Lock className="w-4 h-4 text-[#1682FB] shrink-0" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authMode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => {
                      setLocalError(null);
                      setPassword(e.target.value);
                    }}
                    placeholder="Minimum 6 characters"
                    className="w-full bg-transparent text-sm text-[#0B1220] dark:text-[#EEF4FC] placeholder:text-[#657A94] dark:placeholder:text-[#7B8E99] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="text-[#657A94] hover:text-[#0B1220] dark:hover:text-white cursor-pointer"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="w-full min-h-[48px] py-2.5 px-5 rounded-2xl bg-gradient-to-r from-[#1682FB] via-[#009A7A] to-[#1668C7] hover:brightness-110 active:scale-[0.99] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_8px_24px_rgba(0,168,132,0.32)]"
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
                  className="w-full py-1.5 text-center text-xs font-semibold text-[#4D627B] dark:text-[#9FB0BA] hover:text-[#1668C7] dark:hover:text-[#2AABEE] cursor-pointer"
                >
                  Or sign in directly with password
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handleVerifyOtpAndContinue} className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#4D627B] dark:text-[#9DB2CB] bg-[#EFF3F8] dark:bg-[#233245] px-3 py-2 rounded-xl">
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
                  className="text-[#1668C7] dark:text-[#1682FB] font-semibold ml-2 shrink-0 cursor-pointer"
                >
                  Change
                </button>
              </div>

              {otpNotice && (
                <div className="p-3 rounded-xl bg-[#1682FB]/10 border border-[#1682FB]/30 text-xs text-[#1668C7] dark:text-[#2AABEE] space-y-2">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <span className="block">{otpNotice}</span>
                      {mailDiagNotice && (
                        <span className="block text-[11px] opacity-85">
                          {mailDiagNotice}
                        </span>
                      )}
                    </div>
                  </div>
                  {fallbackOtp && (
                    <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#17212B] rounded-lg px-3 py-2 border border-[#1682FB]/30">
                      <span className="font-mono text-base font-bold tracking-[0.25em] text-[#0B1220] dark:text-white">
                        {fallbackOtp}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOtpInput(fallbackOtp)}
                        className="px-2.5 py-1 rounded-full bg-[#1682FB] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Auto-fill
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-[#4D627B] dark:text-[#9DB2CB]">
                    Enter 6-Digit Email OTP
                  </label>
                  <button
                    type="button"
                    disabled={isBusy || resendSec > 0}
                    onClick={handleRequestOtp}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1668C7] dark:text-[#1682FB] disabled:opacity-50 cursor-pointer"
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
                  className="w-full px-4 py-3 text-center text-lg font-mono font-bold tracking-[0.4em] bg-[#EFF3F8] dark:bg-[#233245] rounded-xl text-[#0B1220] dark:text-[#EEF4FC] placeholder:text-[#7C92AD] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />
              </div>

              <button
                type="submit"
                disabled={isBusy || otpInput.replace(/\D/g, '').length !== 6}
                className="w-full min-h-[46px] py-2.5 px-5 rounded-full bg-[#1682FB] hover:bg-[#008F72] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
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
            <span className="text-[11px] font-medium text-[#657A94] dark:text-[#7C92AD]">
              or continue with
            </span>
            <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
          </div>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() =>
                pendingQrLogin ? onQrLogin(pendingQrLogin) : onGoogleLogin()
              }
              disabled={isBusy}
              className="w-full min-h-[46px] py-2.5 px-4 rounded-2xl bg-[#F2F4F6] dark:bg-[#1B2830] hover:bg-[#E7EBEF] dark:hover:bg-[#23333D] border border-black/5 dark:border-white/8 disabled:opacity-60 text-[#0B1220] dark:text-[#EEF4FC] font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-xs"
            >
              <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0 shadow-xs">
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

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={onGithubLogin}
                disabled={isBusy}
                className="min-h-[44px] py-2 px-3 rounded-2xl bg-[#1F242B] hover:bg-[#171B20] border border-white/10 disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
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
                className="min-h-[44px] py-2 px-3 rounded-2xl bg-[#F2F4F6] dark:bg-[#1B2830] hover:bg-[#E7EBEF] dark:hover:bg-[#23333D] border border-black/5 dark:border-white/8 disabled:opacity-60 text-[#0B1220] dark:text-[#EEF4FC] font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4 text-[#1682FB]" />
                <span>QR Login</span>
              </button>
            </div>
          </div>

          <div className="pt-1 flex items-center justify-center gap-1.5 text-[11px] text-[#657A94] dark:text-[#7C92AD]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#1682FB]" />
            <span>Synced securely across phone, web & desktop</span>
          </div>
        </div>
      </div>

      {showQrScanner && (
        <QrCodeModal
          mode="login"
          initialTab="scan"
          onQrLogin={async (payload) => {
            await onQrLogin(payload);
            setShowQrScanner(false);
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
    e.target.value = '';
    if (!file) return;
    setFormError('');
    try {
      const compressed = await compressImageToDataUrl(file, 320, 0.72, 45000);
      setPhotoURL(compressed);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to process image. Please choose another photo.'
      );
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
    <div className="min-h-[100dvh] bg-[#EFF3F8] dark:bg-[#0B1220] flex items-center justify-center p-4 sm:p-8">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-3xl shadow-sm border border-black/5 dark:border-white/10 p-6 space-y-5"
      >
        <div className="text-center">
          <h1 className="text-xl font-bold text-[#1668C7] dark:text-[#1682FB]">
            MingleWaveChat Profile
          </h1>
          <p className="text-xs text-[#657A94] dark:text-[#7C92AD] mt-1">
            Enter your name, unique 10-digit +91 number, and optional photo.
          </p>
        </div>

        <div className="flex justify-center">
          <label className="relative cursor-pointer group">
            <Avatar src={photoURL} name={displayName || 'Me'} size="xl" />
            <span className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#1682FB] text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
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
            <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
              Your name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Type your name here"
              className="w-full px-3 py-2.5 text-sm bg-transparent border-b-2 border-[#1682FB] text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-[#657A94] dark:text-[#7C92AD]">
                Phone number (+91, 10 digits)
              </label>
              <span className="text-[11px] tabular-nums text-[#657A94] dark:text-[#7C92AD]">
                {phoneDigits.length}/10
              </span>
            </div>
            <div className="flex items-center gap-2 bg-[#EFF3F8] dark:bg-[#233245] rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#1682FB]">
              <span className="text-sm font-semibold text-[#1668C7] dark:text-[#1682FB] shrink-0 select-none">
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
                className="w-full bg-transparent text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#657A94] dark:text-[#7C92AD] mb-1">
              About
            </label>
            <input
              type="text"
              maxLength={140}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              className="w-full px-3 py-2.5 text-sm bg-[#EFF3F8] dark:bg-[#233245] rounded-xl text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {ABOUT_PRESETS.slice(0, 4).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setAbout(preset)}
                  className="text-xs px-2.5 py-1 rounded-lg bg-[#EFF3F8] dark:bg-[#233245] text-[#4D627B] dark:text-[#9DB2CB] hover:text-[#0B1220] dark:hover:text-white cursor-pointer"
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
          className="w-full min-h-[48px] py-3 rounded-full bg-[#1682FB] hover:bg-[#008F72] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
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

