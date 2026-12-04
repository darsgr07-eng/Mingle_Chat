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
import { ABOUT_PRESETS, compressImageToDataUrl } from '../lib/seedData';
import type { UserAccount } from '../types/whatsapp';

interface LoginScreenProps {
  onGoogleLogin: () => Promise<void>;
  onFacebookLogin: () => Promise<void>;
  onQrLogin: (payload: MingleQrPayload) => Promise<void>;
  pendingQrLogin?: MingleQrPayload | null;
  loading: boolean;
  error: string | null;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  onGoogleLogin,
  onFacebookLogin,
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
            Welcome to Mingle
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
                Ask Mingle Assistant anything in Urdu, Hindi, or English via text, photos, voice notes, or calls.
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
                Sign in with Google, Facebook, or QR Code.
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
              onClick={onFacebookLogin}
              disabled={loading}
              className="w-full min-h-[48px] py-3 px-5 rounded-full bg-[#1877F2] hover:bg-[#166FE5] active:scale-[0.99] disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2.5 transition-all cursor-pointer shadow-sm"
            >
              <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M22.675 0H1.325C.593 0 0 .593 0 1.325v21.351C0 23.407.593 24 1.325 24H12.82v-9.294H9.692v-3.622h3.128V8.413c0-3.1 1.893-4.788 4.659-4.788 1.325 0 2.463.099 2.795.143v3.24l-1.918.001c-1.504 0-1.795.715-1.795 1.763v2.313h3.587l-.467 3.622h-3.12V24h6.116c.73 0 1.323-.593 1.323-1.325V1.325C24 .593 23.407 0 22.675 0z" />
              </svg>
              <span>Continue with Facebook</span>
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
  const [phone, setPhone] = useState(account.phone || '+91 98765 43210');
  const [about, setAbout] = useState(account.about || 'Hey there! I am using Mingle.');
  const [photoURL, setPhotoURL] = useState(account.photoURL || '');
  const [saving, setSaving] = useState(false);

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
    if (!displayName.trim() || saving) return;
    setSaving(true);
    try {
      await onSaveProfile({
        displayName: displayName.trim().slice(0, 80),
        phone: phone.trim().slice(0, 30),
        about: about.trim().slice(0, 140) || 'Available',
        photoURL,
      });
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
            Mingle Profile
          </h1>
          <p className="text-xs text-[#667781] dark:text-[#8696A0] mt-1">
            Please provide your name and an optional profile photo.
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
            <label className="block text-xs font-medium text-[#667781] dark:text-[#8696A0] mb-1">
              Phone number
            </label>
            <input
              type="tel"
              maxLength={30}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98765 43210"
              className="w-full px-3 py-2.5 text-sm bg-[#F0F2F5] dark:bg-[#2A3942] rounded-xl text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]"
            />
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
          disabled={saving || !displayName.trim()}
          className="w-full min-h-[48px] py-3 rounded-full bg-[#00A884] hover:bg-[#008F72] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
        >
          {saving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Setting up Mingle...</span>
            </>
          ) : (
            <span>Start Mingle</span>
          )}
        </button>
      </form>
    </div>
  );
};
