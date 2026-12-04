import React, { useState } from 'react';
import {
  Lock,
  ShieldCheck,
  MessageCircle,
  Camera,
  ArrowRight,
  Loader2,
  Sparkles,
  QrCode,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { QrCodeModal, type MingleQrPayload } from './QrCodeModal';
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
  onQrLogin: (payload: MingleQrPayload) => Promise<void>;
  pendingQrLogin?: MingleQrPayload | null;
  loading: boolean;
  error: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onGoogleLogin,
  onGithubLogin,
  onQrLogin,
  pendingQrLogin,
  loading,
  error,
}) => {
  const [showQrScanner, setShowQrScanner] = useState(false);

  return (
    <div className="min-h-[100dvh] bg-[#F0F2F5] dark:bg-[#111B21] flex flex-col items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-md bg-white dark:bg-[#202C33] rounded-3xl shadow-sm border border-black/5 dark:border-white/10 overflow-hidden">
        <div className="bg-[#008069] dark:bg-[#202C33] px-6 pt-8 pb-7 text-center border-b border-black/5 dark:border-white/10">
          <div className="w-16 h-16 rounded-2xl bg-[#25D366] text-white flex items-center justify-center mx-auto mb-4 shadow-md">
            <MessageCircle className="w-9 h-9 fill-white/20" />
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Welcome to MingleWaveChat
          </h1>
          <p className="text-sm text-white/85 mt-1.5">
            Your voice & chat assistant in Urdu, Hindi, and English.
          </p>
        </div>

        <div className="p-6 space-y-4">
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

          <div className="space-y-2.5 text-sm text-[#54656F] dark:text-[#AEBAC1]">
            <div className="flex items-start gap-3">
              <Sparkles className="w-4 h-4 text-[#00A884] shrink-0 mt-0.5" />
              <p>
                Ask MingleWaveChat Assistant anything in Urdu, Hindi, or English via text, photos, voice notes, or calls.
              </p>
            </div>
            <div className="flex items-start gap-3">
              <Lock className="w-4 h-4 text-[#00A884] shrink-0 mt-0.5" />
              <p>
                Conversations, status updates, call logs, and preferences synced across phone and tablet.
              </p>
            </div>
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-4 h-4 text-[#00A884] shrink-0 mt-0.5" />
              <p>
                Sign in with Google, GitHub, or QR Code.
              </p>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400 leading-relaxed">
              {error}
            </div>
          )}

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={() =>
                pendingQrLogin ? onQrLogin(pendingQrLogin) : onGoogleLogin()
              }
              disabled={loading}
              className="w-full min-h-[48px] py-3 px-5 rounded-full bg-[#00A884] hover:bg-[#008F72] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-sm"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Connecting account...</span>
                </>
              ) : (
                <>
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
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onGithubLogin}
              disabled={loading}
              className="w-full min-h-[48px] py-3 px-5 rounded-full bg-[#24292F] hover:bg-[#1B1F23] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-sm"
            >
              <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
              </svg>
              <span>Continue with GitHub</span>
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={() => setShowQrScanner(true)}
              className="w-full min-h-[48px] py-3 px-5 rounded-full bg-[#F0F2F5] dark:bg-[#2A3942] hover:bg-[#E4E7EA] dark:hover:bg-[#32434D] disabled:opacity-60 text-[#111B21] dark:text-[#E9EDEF] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
            >
              <QrCode className="w-4 h-4 text-[#00A884]" />
              <span>Scan QR Code to Log In</span>
            </button>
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

