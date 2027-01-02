import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { CaptchaWidget } from './CaptchaWidget';
import { QrCodeModal, type MingleQrPayload } from './QrCodeModal';
import { apiFetch } from '../lib/api';
import {
  extractIndianTenDigits,
  formatIndianPhone,
  isValidIndianTenDigits,
} from '../lib/firebase';
import { ABOUT_PRESETS, compressImageToDataUrl } from '../lib/seedData';
import {
  calculateAgeFromDob,
  loadPendingParentalSetup,
  savePendingParentalSetup,
} from '../lib/suiteStore';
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
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [dob, setDob] = useState<string>(() => loadPendingParentalSetup()?.dob || '');
  const [guardianDob, setGuardianDob] = useState<string>('');
  const [guardianEmail, setGuardianEmail] = useState<string>(() => loadPendingParentalSetup()?.guardianEmail || '');
  const [parentPin, setParentPin] = useState<string>(() => loadPendingParentalSetup()?.parentPin || '');
  const [parentConsentChecked, setParentConsentChecked] = useState<boolean>(
    () => Boolean(loadPendingParentalSetup()?.parentalApproved)
  );
  const [captchaVerified, setCaptchaVerified] = useState(false);
  const [captchaResetNonce, setCaptchaResetNonce] = useState(0);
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

  useEffect(() => {
    if (error) {
      setCaptchaVerified(false);
      setCaptchaResetNonce((n) => n + 1);
    }
  }, [error]);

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

  const calculatedAge = calculateAgeFromDob(dob);
  const needsParentApproval = calculatedAge !== null && calculatedAge < 13;

  const ensureDobAndParentConsent = (): boolean => {
    setLocalError(null);
    setResetNotice(null);
    const age = calculateAgeFromDob(dob);
    if (age === null) {
      setLocalError('Please enter your valid Birth Date (Date of Birth) before continuing.');
      return false;
    }
    if (age < 13) {
      const cleanGuardianEmail = guardianEmail.trim().toLowerCase();
      if (!cleanGuardianEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanGuardianEmail)) {
        setLocalError('Please enter a valid Parent / Guardian email address for safety approval.');
        return false;
      }
      const guardianAge = calculateAgeFromDob(guardianDob);
      if (guardianAge === null || guardianAge < 18) {
        setLocalError(
          `Age requirement (${age} yrs — Under 13): Parent / Guardian (18+) approval and Guardian Date of Birth are required to use this app.`
        );
        return false;
      }
      if (!/^\d{4}$/.test(parentPin.trim())) {
        setLocalError(
          'Please set a 4-digit Parent Control PIN for Parent / Guardian approval.'
        );
        return false;
      }
      if (!parentConsentChecked) {
        setLocalError('Please tick the Parent / Guardian consent checkbox to approve access.');
        return false;
      }
      savePendingParentalSetup({
        dob,
        parentalApproved: true,
        parentPin: parentPin.trim(),
        guardianEmail: cleanGuardianEmail,
      });
      return true;
    }
    savePendingParentalSetup({ dob, parentalApproved: false });
    return true;
  };

  const ensureCaptchaPassed = (): boolean => {
    if (!captchaVerified) {
      setLocalError('Please solve the Human Security CAPTCHA check first.');
      return false;
    }
    return true;
  };

  const validateCredentialsForm = (): boolean => {
    if (!ensureDobAndParentConsent()) return false;
    if (!ensureCaptchaPassed()) return false;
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
    if (!ensureCaptchaPassed()) return;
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
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const showDomainFixCard =
    Boolean(displayError) &&
    Boolean(currentHost) &&
    (displayError?.includes('Authorized Domains') ||
      displayError?.includes('Authorized domains') ||
      displayError?.includes('unauthorized-domain') ||
      displayError?.includes('auth/internal-error'));

  return (
    <div className="fixed inset-0 h-full w-full overflow-y-auto overscroll-y-contain bg-[#F4F4F5] dark:bg-[#0E1621] flex flex-col items-center justify-start py-4 px-3 sm:py-6 sm:px-6">
      <div className="relative z-10 w-full max-w-[420px] shrink-0 bg-white dark:bg-[#17212B] rounded-2xl shadow-[0_8px_32px_rgba(0,0,0,0.08)] dark:shadow-[0_12px_40px_rgba(0,0,0,0.45)] border border-black/[0.06] dark:border-white/[0.07] my-auto">
        {/* Telegram Paper Plane Header */}
        <div className="px-6 pt-4 pb-2.5 text-center">
          <div className="w-12 h-12 mx-auto mb-2 rounded-full bg-[#3390EC] text-white flex items-center justify-center shadow-md shadow-[#3390EC]/25">
            <Send className="w-5 h-5 -ml-0.5 mt-0.5" />
          </div>
          <h1 className="text-[20px] font-bold text-[#0F1419] dark:text-white tracking-tight">
            MingleWaveChat
          </h1>
          <p className="text-[11.5px] text-[#707579] dark:text-[#7F91A4] mt-0.5 leading-snug">
            Fast, encrypted Telegram-style messaging, voice & video calls, and smart AI.
          </p>
        </div>

        <div className="px-4 sm:px-6 pb-5 space-y-2.5">
          {pendingQrLogin && (
            <div className="p-3.5 rounded-xl bg-[#3390EC]/10 border border-[#3390EC]/30 text-xs text-[#3390EC] dark:text-[#6AB2F2] space-y-1">
              <div className="font-semibold">
                QR Code scanned for {pendingQrLogin.displayName}
              </div>
              <p className="opacity-90">
                Tap Continue below to complete sign-in for {pendingQrLogin.email}.
              </p>
            </div>
          )}

          {/* Telegram Clean Underline Tabs */}
          <div className="grid grid-cols-2 border-b border-black/[0.08] dark:border-white/[0.08]">
            <button
              type="button"
              onClick={() => switchMode('signin')}
              disabled={isBusy}
              className={`py-2.5 px-3 text-xs font-bold transition-colors cursor-pointer border-b-2 -mb-px ${
                authMode === 'signin'
                  ? 'border-[#3390EC] text-[#3390EC]'
                  : 'border-transparent text-[#707579] dark:text-[#7F91A4] hover:text-[#0F1419] dark:hover:text-white'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              disabled={isBusy}
              className={`py-2.5 px-3 text-xs font-bold transition-colors cursor-pointer border-b-2 -mb-px ${
                authMode === 'signup'
                  ? 'border-[#3390EC] text-[#3390EC]'
                  : 'border-transparent text-[#707579] dark:text-[#7F91A4] hover:text-[#0F1419] dark:hover:text-white'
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
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-600 dark:text-red-400 leading-relaxed space-y-2.5">
              <div>{displayError}</div>
              {showDomainFixCard && (
                <div className="p-2.5 rounded-lg bg-white/85 dark:bg-[#0E1621]/90 border border-red-500/20 text-[#0B1220] dark:text-[#EEF4FC] space-y-2">
                  <div className="font-semibold text-[11px]">
                    Quick Fix for {currentHost} (Google / GitHub Sign-In):
                  </div>
                  <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md bg-[#F2F4F6] dark:bg-[#17212B] font-mono text-[11px]">
                    <span className="truncate">{currentHost}</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(currentHost).catch(() => undefined);
                        setCopiedDomain(true);
                        window.setTimeout(() => setCopiedDomain(false), 2000);
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#3390EC] text-white text-[10px] font-sans font-semibold shrink-0 cursor-pointer"
                    >
                      {copiedDomain ? (
                        <>
                          <Check className="w-3 h-3" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3 h-3" />
                          <span>Copy Domain</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <a
                      href="https://console.firebase.google.com/project/gen-lang-client-0845555260/authentication/settings"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#3390EC] text-white text-[11px] font-semibold hover:brightness-110"
                    >
                      <span>Open Firebase Authorized Domains</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <span className="text-[10.5px] text-[#657A94] dark:text-[#8FA1AB]">
                      Or sign in immediately with Email & Password above
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}

          {resetNotice && (
            <div className="p-3 rounded-xl bg-[#1682FB]/10 border border-[#1682FB]/30 text-xs text-[#1668C7] dark:text-[#2AABEE] leading-relaxed">
              {resetNotice}
            </div>
          )}

          {step === 'form' && (
            <>
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!ensureDobAndParentConsent() || !ensureCaptchaPassed()) return;
                    void (pendingQrLogin ? onQrLogin(pendingQrLogin) : onGoogleLogin());
                  }}
                  disabled={isBusy}
                  className="w-full min-h-[44px] py-2 px-4 rounded-2xl bg-[#F2F4F6] dark:bg-[#1B2830] hover:bg-[#E7EBEF] dark:hover:bg-[#23333D] border border-black/10 dark:border-white/10 disabled:opacity-60 text-[#0B1220] dark:text-[#EEF4FC] font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-xs"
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

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!ensureDobAndParentConsent() || !ensureCaptchaPassed()) return;
                      void onGithubLogin();
                    }}
                    disabled={isBusy}
                    className="min-h-[42px] py-2 px-3 rounded-2xl bg-[#1F242B] hover:bg-[#171B20] border border-white/10 disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                  >
                    <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                    </svg>
                    <span>GitHub</span>
                  </button>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => {
                      if (!ensureDobAndParentConsent() || !ensureCaptchaPassed()) return;
                      setShowQrScanner(true);
                    }}
                    className="min-h-[42px] py-2 px-3 rounded-2xl bg-[#F2F4F6] dark:bg-[#1B2830] hover:bg-[#E7EBEF] dark:hover:bg-[#23333D] border border-black/10 dark:border-white/10 disabled:opacity-60 text-[#0B1220] dark:text-[#EEF4FC] font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <QrCode className="w-4 h-4 text-[#1682FB]" />
                    <span>QR Login</span>
                  </button>
                </div>

                {(!dob || !captchaVerified) && (
                  <p className="text-center text-[10.5px] text-[#657A94] dark:text-[#7C92AD]">
                    Fill Date of Birth & CAPTCHA below before tapping Google, GitHub, or QR.
                  </p>
                )}
              </div>

              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
                <span className="text-[11px] font-medium text-[#657A94] dark:text-[#7C92AD]">
                  or continue with email
                </span>
                <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
              </div>
            </>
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

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-[11px] font-semibold text-[#4D627B] dark:text-[#9FB0BA]">
                    Date of Birth (Birth Date) *
                  </label>
                  {calculatedAge !== null && (
                    <span
                      className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                        calculatedAge < 13
                          ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      Age: {calculatedAge} yrs {calculatedAge < 13 ? '· Parent Needed' : ''}
                    </span>
                  )}
                </div>
                <input
                  type="date"
                  max={new Date().toISOString().split('T')[0]}
                  value={dob}
                  onChange={(e) => {
                    setLocalError(null);
                    setDob(e.target.value);
                  }}
                  className="w-full bg-[#F2F4F6] dark:bg-[#1B2830] border border-black/5 dark:border-white/5 rounded-2xl px-3.5 py-2.5 text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:border-[#1682FB] focus:ring-2 focus:ring-[#1682FB]/25"
                />
              </div>

              {needsParentApproval && (
                <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-2.5 text-xs">
                  <div className="font-bold text-rose-600 dark:text-rose-400">
                    Age under 13: Parent / Guardian approval required
                  </div>
                  <p className="text-[11px] text-[#4D627B] dark:text-[#9FB0BA] leading-relaxed">
                    Users under 13 cannot use this app without parental permission. Enter a Parent / Guardian email, Date of Birth, and a 4-digit Parent PIN:
                  </p>
                  <div>
                    <label className="block text-[10.5px] font-semibold text-[#4D627B] dark:text-[#9FB0BA] mb-1">
                      Parent / Guardian Email Address *
                    </label>
                    <input
                      type="email"
                      value={guardianEmail}
                      onChange={(e) => {
                        setLocalError(null);
                        setGuardianEmail(e.target.value);
                      }}
                      placeholder="parent@example.com"
                      className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0E1621] border border-black/10 dark:border-white/10 text-xs text-[#0B1220] dark:text-white"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10.5px] font-semibold text-[#4D627B] dark:text-[#9FB0BA] mb-1">
                        Parent / Guardian DOB (18+)
                      </label>
                      <input
                        type="date"
                        max={new Date().toISOString().split('T')[0]}
                        value={guardianDob}
                        onChange={(e) => {
                          setLocalError(null);
                          setGuardianDob(e.target.value);
                        }}
                        className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0E1621] border border-black/10 dark:border-white/10 text-xs text-[#0B1220] dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10.5px] font-semibold text-[#4D627B] dark:text-[#9FB0BA] mb-1">
                        Set 4-Digit Parent PIN
                      </label>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={parentPin}
                        onChange={(e) => {
                          setLocalError(null);
                          setParentPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                        }}
                        placeholder="e.g. 1234"
                        className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0E1621] border border-black/10 dark:border-white/10 text-xs font-mono tracking-widest text-[#0B1220] dark:text-white"
                      />
                    </div>
                  </div>
                  <label className="flex items-start gap-2 text-[11px] font-medium text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={parentConsentChecked}
                      onChange={(e) => {
                        setLocalError(null);
                        setParentConsentChecked(e.target.checked);
                      }}
                      className="mt-0.5 accent-[#3390EC]"
                    />
                    <span>
                      I am the Parent / Guardian and I approve access with Parental Controls and Screen Time limits enabled.
                    </span>
                  </label>
                </div>
              )}

              <CaptchaWidget
                verified={captchaVerified}
                onVerifiedChange={(ok) => {
                  if (ok) setLocalError(null);
                  setCaptchaVerified(ok);
                }}
                resetSignal={captchaResetNonce}
                disabled={isBusy}
              />

              <button
                type="submit"
                disabled={isBusy}
                className="w-full min-h-[46px] py-2.5 px-5 rounded-xl bg-[#3390EC] hover:brightness-110 active:scale-[0.99] disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm"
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
                  className="w-full py-1.5 text-center text-xs font-semibold text-[#3390EC] hover:underline cursor-pointer"
                >
                  Or sign in directly with password
                </button>
              )}
            </form>
          ) : (
            <form onSubmit={handleVerifyOtpAndContinue} className="space-y-3">
              <div className="flex items-center justify-between text-xs text-[#707579] dark:text-[#7F91A4] bg-[#F4F4F5] dark:bg-[#242F3D] px-3 py-2 rounded-xl">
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
                  className="text-[#3390EC] font-semibold ml-2 shrink-0 cursor-pointer"
                >
                  Change
                </button>
              </div>

              {otpNotice && (
                <div className="p-3 rounded-xl bg-[#3390EC]/10 border border-[#3390EC]/25 text-xs text-[#3390EC] dark:text-[#6AB2F2] space-y-2">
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
                    <div className="flex items-center justify-between gap-2 bg-white dark:bg-[#0E1621] rounded-lg px-3 py-2 border border-[#3390EC]/30">
                      <span className="font-mono text-base font-bold tracking-[0.25em] text-[#0F1419] dark:text-white">
                        {fallbackOtp}
                      </span>
                      <button
                        type="button"
                        onClick={() => setOtpInput(fallbackOtp)}
                        className="px-2.5 py-1 rounded-lg bg-[#3390EC] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Auto-fill
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold text-[#707579] dark:text-[#7F91A4]">
                    Enter 6-Digit Email OTP
                  </label>
                  <button
                    type="button"
                    disabled={isBusy || resendSec > 0}
                    onClick={handleRequestOtp}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#3390EC] disabled:opacity-50 cursor-pointer"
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
                  className="w-full px-4 py-3 text-center text-lg font-mono font-bold tracking-[0.4em] bg-[#F4F4F5] dark:bg-[#242F3D] rounded-xl text-[#0F1419] dark:text-white placeholder:text-[#707579] focus:outline-none focus:ring-2 focus:ring-[#3390EC]"
                />
              </div>

              <button
                type="submit"
                disabled={isBusy || otpInput.replace(/\D/g, '').length !== 6}
                className="w-full min-h-[46px] py-2.5 px-5 rounded-xl bg-[#3390EC] hover:brightness-110 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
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

          {step === 'otp' && (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
                <span className="text-[11px] font-medium text-[#657A94] dark:text-[#7C92AD]">
                  or continue with
                </span>
                <div className="h-px flex-1 bg-black/10 dark:bg-white/10" />
              </div>

              <CaptchaWidget
                verified={captchaVerified}
                onVerifiedChange={(ok) => {
                  if (ok) setLocalError(null);
                  setCaptchaVerified(ok);
                }}
                resetSignal={captchaResetNonce}
                disabled={isBusy}
              />

              <button
                type="button"
                onClick={() => {
                  if (!ensureDobAndParentConsent() || !ensureCaptchaPassed()) return;
                  void (pendingQrLogin ? onQrLogin(pendingQrLogin) : onGoogleLogin());
                }}
                disabled={isBusy}
                className="w-full min-h-[44px] py-2 px-4 rounded-2xl bg-[#F2F4F6] dark:bg-[#1B2830] hover:bg-[#E7EBEF] dark:hover:bg-[#23333D] border border-black/10 dark:border-white/10 disabled:opacity-60 text-[#0B1220] dark:text-[#EEF4FC] font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-xs"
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

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!ensureDobAndParentConsent() || !ensureCaptchaPassed()) return;
                    void onGithubLogin();
                  }}
                  disabled={isBusy}
                  className="min-h-[42px] py-2 px-3 rounded-2xl bg-[#1F242B] hover:bg-[#171B20] border border-white/10 disabled:opacity-60 text-white font-semibold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                  </svg>
                  <span>GitHub</span>
                </button>

                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    if (!ensureDobAndParentConsent() || !ensureCaptchaPassed()) return;
                    setShowQrScanner(true);
                  }}
                  className="min-h-[42px] py-2 px-3 rounded-2xl bg-[#F2F4F6] dark:bg-[#1B2830] hover:bg-[#E7EBEF] dark:hover:bg-[#23333D] border border-black/10 dark:border-white/10 disabled:opacity-60 text-[#0B1220] dark:text-[#EEF4FC] font-semibold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <QrCode className="w-4 h-4 text-[#1682FB]" />
                  <span>QR Login</span>
                </button>
              </div>
            </div>
          )}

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
  onGetIdToken?: () => Promise<string>;
  onSaveProfile: (updates: {
    displayName: string;
    phone: string;
    about: string;
    photoURL: string;
    phoneVerified?: boolean;
    phoneVerifiedAtMs?: number;
    dateOfBirth?: string;
    parentalApproved?: boolean;
  }) => Promise<void>;
}

export const OnboardingProfileScreen: React.FC<OnboardingProfileScreenProps> = ({
  account,
  onGetIdToken,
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
  const [dobInput, setDobInput] = useState(
    () => account.dateOfBirth || loadPendingParentalSetup()?.dob || ''
  );
  const [guardianDobInput, setGuardianDobInput] = useState('');
  const [parentPinInput, setParentPinInput] = useState(
    () => loadPendingParentalSetup()?.parentPin || ''
  );
  const [parentConsent, setParentConsent] = useState(
    () => Boolean(account.parentalApproved || loadPendingParentalSetup()?.parentalApproved)
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [waOtpCode, setWaOtpCode] = useState('');
  const [waSentDigits, setWaSentDigits] = useState('');
  const [waVerifiedDigits, setWaVerifiedDigits] = useState(() =>
    account.phoneVerified ? extractIndianTenDigits(account.phone || '') : ''
  );
  const [waVerifiedAtMs, setWaVerifiedAtMs] = useState(account.phoneVerifiedAtMs || 0);
  const [waBusy, setWaBusy] = useState(false);
  const [waResendSec, setWaResendSec] = useState(0);
  const [waNotice, setWaNotice] = useState('');

  useEffect(() => {
    if (waResendSec <= 0) return;
    const t = window.setTimeout(() => setWaResendSec((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [waResendSec]);

  const handleSendWaOtp = async () => {
    setFormError('');
    setWaNotice('');
    if (!isValidIndianTenDigits(phoneDigits)) {
      setFormError('Please enter a valid 10-digit +91 mobile number first.');
      return;
    }
    if (!onGetIdToken) {
      setFormError('Authentication session missing. Please sign in again.');
      return;
    }
    setWaBusy(true);
    try {
      const token = await onGetIdToken();
      const res = await apiFetch('/api/auth/whatsapp-otp/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ phone: formatIndianPhone(phoneDigits) }),
      });
      const raw = await res.text();
      let data: { ok?: boolean; message?: string; error?: string; needsSetup?: boolean } | null = null;
      try {
        data = JSON.parse(raw);
      } catch {
        data = null;
      }
      if (!data) {
        setFormError('WhatsApp OTP backend is unavailable on this static host.');
        return;
      }
      if (!res.ok || !data.ok) {
        setFormError(data.error || 'Could not send WhatsApp OTP right now.');
        return;
      }
      setWaSentDigits(phoneDigits);
      setWaResendSec(30);
      setWaNotice(data.message || `6-digit OTP sent to +91 ${phoneDigits} on WhatsApp.`);
    } catch {
      setFormError('Network error while sending WhatsApp OTP.');
    } finally {
      setWaBusy(false);
    }
  };

  const handleVerifyWaOtp = async () => {
    setFormError('');
    setWaNotice('');
    const cleanOtp = waOtpCode.replace(/\D/g, '').slice(0, 6);
    if (cleanOtp.length !== 6) {
      setFormError('Enter the 6-digit OTP received on WhatsApp.');
      return;
    }
    if (!onGetIdToken) return;
    setWaBusy(true);
    try {
      const token = await onGetIdToken();
      const res = await apiFetch('/api/auth/whatsapp-otp/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          phone: formatIndianPhone(phoneDigits),
          otp: cleanOtp,
        }),
      });
      const raw = await res.text();
      let data: { ok?: boolean; verified?: boolean; verifiedAtMs?: number; error?: string } | null = null;
      try {
        data = JSON.parse(raw);
      } catch {
        data = null;
      }
      if (!data || !res.ok || !data.verified) {
        setFormError(data?.error || 'Incorrect or expired WhatsApp OTP.');
        return;
      }
      setWaVerifiedDigits(phoneDigits);
      setWaVerifiedAtMs(data.verifiedAtMs || Date.now());
      setWaOtpCode('');
      setWaSentDigits('');
      setWaNotice(`+91 ${phoneDigits} verified via WhatsApp!`);
    } catch {
      setFormError('Network error while verifying WhatsApp OTP.');
    } finally {
      setWaBusy(false);
    }
  };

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

  const onboardingAge = calculateAgeFromDob(dobInput);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!displayName.trim() || saving) return;
    if (!isValidIndianTenDigits(phoneDigits)) {
      setFormError('Please enter an exact 10-digit +91 mobile number.');
      return;
    }
    if (onboardingAge === null) {
      setFormError('Please enter a valid Birth Date (Date of Birth).');
      return;
    }
    let parentalApproved = Boolean(account.parentalApproved);
    if (onboardingAge < 13) {
      const preApproved = Boolean(
        loadPendingParentalSetup()?.parentalApproved &&
          loadPendingParentalSetup()?.dob === dobInput
      );
      if (!preApproved) {
        const gAge = calculateAgeFromDob(guardianDobInput);
        if (gAge === null || gAge < 18) {
          setFormError(
            `Age requirement (${onboardingAge} yrs — Under 13): Parent / Guardian (18+) approval and Date of Birth are required to use this app.`
          );
          return;
        }
        if (!/^\d{4}$/.test(parentPinInput.trim())) {
          setFormError('Please set a 4-digit Parent PIN for under-13 access.');
          return;
        }
        if (!parentConsent) {
          setFormError('Please confirm Parent / Guardian approval checkbox.');
          return;
        }
        savePendingParentalSetup({
          dob: dobInput,
          parentalApproved: true,
          parentPin: parentPinInput.trim(),
        });
      }
      parentalApproved = true;
    }

    const isPhoneVerified = Boolean(waVerifiedDigits && waVerifiedDigits === phoneDigits);
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim().slice(0, 80),
        phone: formatIndianPhone(phoneDigits),
        about: about.trim().slice(0, 140) || 'Available',
        photoURL,
        dateOfBirth: dobInput,
        parentalApproved,
        ...(isPhoneVerified
          ? { phoneVerified: true, phoneVerifiedAtMs: waVerifiedAtMs || Date.now() }
          : {}),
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

  const isPhoneVerifiedNow = Boolean(
    isValidIndianTenDigits(phoneDigits) && waVerifiedDigits === phoneDigits
  );

  return (
    <div className="min-h-[100dvh] bg-[#F4F4F5] dark:bg-[#0E1621] flex items-center justify-center p-4 sm:p-8">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-2xl shadow-sm border border-black/5 dark:border-white/10 p-6 space-y-5"
      >
        <div className="text-center">
          <h1 className="text-xl font-bold text-[#0B1220] dark:text-white">
            MingleWaveChat Profile
          </h1>
          <p className="text-xs text-[#657A94] dark:text-[#7C92AD] mt-1">
            Enter your name, unique 10-digit +91 number, and optional photo.
          </p>
        </div>

        <div className="flex justify-center">
          <label className="relative cursor-pointer group">
            <Avatar src={photoURL} name={displayName || 'Me'} size="xl" />
            <span className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#3390EC] text-white flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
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
            <label className="block text-xs font-medium text-[#3390EC] dark:text-[#6AB2F2] mb-1">
              Your name
            </label>
            <input
              type="text"
              required
              maxLength={80}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Type your name here"
              className="w-full px-3 py-2.5 text-sm bg-transparent border-b-2 border-[#3390EC] text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-[#657A94] dark:text-[#7C92AD]">
                Phone number (+91, 10 digits)
              </label>
              <span className="text-[11px] tabular-nums text-[#657A94] dark:text-[#7C92AD]">
                {phoneDigits.length}/10
              </span>
            </div>
            <div className="flex items-center gap-2 bg-[#F4F4F5] dark:bg-[#242F3D] rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#3390EC]">
              <span className="text-sm font-semibold text-[#3390EC] dark:text-[#6AB2F2] shrink-0 select-none">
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
                  setWaNotice('');
                  setPhoneDigits(extractIndianTenDigits(e.target.value));
                }}
                placeholder="Enter 10-digit number"
                className="w-full bg-transparent text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none tabular-nums"
              />
              {isPhoneVerifiedNow ? (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold shrink-0">
                  <CheckCircle2 className="w-3 h-3" />
                  <span>Verified</span>
                </span>
              ) : (
                onGetIdToken &&
                isValidIndianTenDigits(phoneDigits) && (
                  <button
                    type="button"
                    disabled={waBusy || waResendSec > 0}
                    onClick={handleSendWaOtp}
                    className="px-2.5 py-1 rounded-lg bg-[#3390EC] text-white text-[11px] font-semibold shrink-0 disabled:opacity-50 cursor-pointer"
                  >
                    {waBusy
                      ? 'Sending...'
                      : waResendSec > 0
                      ? `Resend (${waResendSec}s)`
                      : 'Verify WhatsApp'}
                  </button>
                )
              )}
            </div>

            {waNotice && (
              <p className="text-[11px] text-[#3390EC] dark:text-[#6AB2F2] px-1">
                {waNotice}
              </p>
            )}

            {waSentDigits === phoneDigits && !isPhoneVerifiedNow && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={waOtpCode}
                  onChange={(e) =>
                    setWaOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="6-digit WhatsApp OTP"
                  className="flex-1 px-3 py-2 text-sm font-mono tracking-widest bg-[#F4F4F5] dark:bg-[#242F3D] rounded-xl text-[#0B1220] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#3390EC]"
                />
                <button
                  type="button"
                  disabled={waBusy || waOtpCode.length !== 6}
                  onClick={handleVerifyWaOtp}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {waBusy ? 'Checking...' : 'Verify OTP'}
                </button>
              </div>
            )}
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
              className="w-full px-3 py-2.5 text-sm bg-[#F4F4F5] dark:bg-[#242F3D] rounded-xl text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#3390EC]"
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

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-[#657A94] dark:text-[#7C92AD]">
                Date of Birth (Birth Date) *
              </label>
              {onboardingAge !== null && (
                <span
                  className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${
                    onboardingAge < 13
                      ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400'
                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  Age: {onboardingAge} yrs
                </span>
              )}
            </div>
            <input
              type="date"
              required
              max={new Date().toISOString().split('T')[0]}
              value={dobInput}
              onChange={(e) => {
                setFormError('');
                setDobInput(e.target.value);
              }}
              className="w-full px-3 py-2.5 text-sm bg-[#F4F4F5] dark:bg-[#242F3D] rounded-xl text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#3390EC]"
            />
          </div>

          {onboardingAge !== null &&
            onboardingAge < 13 &&
            !(
              loadPendingParentalSetup()?.parentalApproved &&
              loadPendingParentalSetup()?.dob === dobInput
            ) && (
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-2 text-xs">
                <div className="font-bold text-rose-600 dark:text-rose-400">
                  Age under 13: Parent / Guardian approval required
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="date"
                    max={new Date().toISOString().split('T')[0]}
                    value={guardianDobInput}
                    onChange={(e) => setGuardianDobInput(e.target.value)}
                    placeholder="Guardian DOB"
                    className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#0E1621] text-xs"
                  />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={parentPinInput}
                    onChange={(e) =>
                      setParentPinInput(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    placeholder="4-Digit Parent PIN"
                    className="px-2.5 py-2 rounded-lg bg-white dark:bg-[#0E1621] text-xs font-mono tracking-widest"
                  />
                </div>
                <label className="flex items-start gap-2 text-[11px] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={parentConsent}
                    onChange={(e) => setParentConsent(e.target.checked)}
                    className="mt-0.5 accent-[#3390EC]"
                  />
                  <span>
                    Parent / Guardian permission & Parental Controls approved.
                  </span>
                </label>
              </div>
            )}
        </div>

        <button
          type="submit"
          disabled={saving || !displayName.trim() || !isValidIndianTenDigits(phoneDigits)}
          className="w-full min-h-[48px] py-3 rounded-full bg-[#3390EC] hover:brightness-110 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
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

