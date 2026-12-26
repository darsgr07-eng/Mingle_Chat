import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Bug,
  Camera,
  Check,
  ChevronRight,
  Crown,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Fingerprint,
  HelpCircle,
  ImagePlus,
  KeyRound,
  Laptop,
  Loader2,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Moon,
  QrCode,
  ScanLine,
  Send,
  Shield,
  ShieldCheck,
  Smartphone,
  Star,
  Sun,
  Trash2,
  User,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { QrCodeModal, type MingleQrPayload } from './QrCodeModal';
import { PermissionsAndApkModal } from './PermissionsAndApkModal';
import {
  ASSISTANT_VOICES,
  getAssistantVoiceOption,
  playIncomingRingtone,
  speakAssistantText,
  stopActiveSpeech,
  stopIncomingRingtone,
  type AssistantVoiceId,
  type PreferredLanguage,
} from '../lib/sound';
import {
  getExistingPushSubscription,
  getNotificationPermissionState,
  isPushSupported,
  sendTestPushNotification,
  sendUserTestPush,
  subscribeAdminToBackgroundPush,
  subscribeUserToBackgroundPush,
  unsubscribeAdminFromBackgroundPush,
  unsubscribeUserFromBackgroundPush,
} from '../lib/push';
import {
  extractIndianTenDigits,
  formatIndianPhone,
  isValidIndianTenDigits,
  isValidUsername,
  normalizeUsername,
} from '../lib/firebase';
import {
  ABOUT_PRESETS,
  ASSETS,
  compressImageToDataUrl,
  formatBubbleTime,
  formatShortTime,
  WALLPAPERS,
} from '../lib/seedData';
import {
  downloadJsonFile,
  getPlanSpecById,
  hasPremiumFeature,
  maskPhoneNumber,
  type MingleFeatureState,
  type VisibilityOption,
} from '../lib/features';
import {
  FONT_STYLE_OPTIONS,
  type AppearanceSettings,
} from '../lib/suiteStore';
import type { ProfileViewDoc } from '../lib/profileViewsFirestore';
import type {
  BugReport,
  ChatMessage,
  FontSizeOption,
  PrivacyVisibility,
  UserAccount,
} from '../types/whatsapp';
import {
  getStoredGeminiApiKey,
  setStoredGeminiApiKey,
  testGeminiApiKey,
} from '../lib/geminiClient';

export type SettingsSection =
  | 'main'
  | 'profile'
  | 'account'
  | 'privacy'
  | 'chats'
  | 'notifications'
  | 'permissions'
  | 'storage'
  | 'devices'
  | 'starred'
  | 'report_bug'
  | 'help';

interface SettingsViewProps {
  account: UserAccount;
  isAdmin?: boolean;
  starredMessages: { chatTitle: string; message: ChatMessage }[];
  bugReports: BugReport[];
  totalMessagesCount: number;
  callsCount: number;
  autoSpeak: boolean;
  onToggleAutoSpeak: () => void;
  preferredLanguage: PreferredLanguage;
  onChangeLanguage: (lang: PreferredLanguage) => void;
  assistantVoice: AssistantVoiceId;
  onChangeVoice: (voice: AssistantVoiceId) => void;
  initialSection?: SettingsSection;
  onClose: () => void;
  onUpdateAccount: (updates: Partial<UserAccount>) => Promise<void>;
  hasPasswordProvider?: boolean;
  onChangePassword?: (payload: {
    currentPassword: string;
    newPassword: string;
  }) => Promise<void>;
  onSendPasswordReset?: () => Promise<void>;
  emailVerified?: boolean;
  onSendEmailVerification?: () => Promise<void>;
  onRefreshEmailVerification?: () => Promise<boolean>;
  onSubmitBugReport: (payload: {
    category: string;
    title: string;
    description: string;
    screenshotUrl: string;
  }) => Promise<void>;
  onUpdateBugStatus?: (reportId: string, nextStatus: 'open' | 'resolved') => Promise<void>;
  onGetIdToken?: () => Promise<string>;
  onOpenChat: (chatId: string) => void;
  onOpenNexxoraSite: () => void;
  onExportAllChats?: () => void;
  onQrLogin: (payload: MingleQrPayload) => Promise<void>;
  onLogout: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  features?: MingleFeatureState;
  onUpdateFeatures?: (updater: (prev: MingleFeatureState) => MingleFeatureState) => void;
  onOpenPremium?: () => void;
  onOpenAdminPanel?: () => void;
  onLockNow?: () => void;
  fontFamily?: AppearanceSettings['fontFamily'];
  onChangeFontFamily?: (next: AppearanceSettings['fontFamily']) => void;
  profileViews?: ProfileViewDoc[];
  onClearProfileViews?: () => Promise<void>;
  onToggleIncognito?: () => void;
}

const BUG_CATEGORIES = [
  'Chat & Messaging',
  'Groups & Communities',
  'Channels & Status',
  'Voice Assistant / Calls',
  'Account & Profile',
  'Other',
];



export const SettingsView: React.FC<SettingsViewProps> = ({
  account,
  isAdmin = false,
  starredMessages,
  bugReports,
  totalMessagesCount,
  callsCount,
  autoSpeak,
  onToggleAutoSpeak,
  preferredLanguage,
  onChangeLanguage,
  assistantVoice,
  onChangeVoice,
  initialSection = 'main',
  onClose,
  onUpdateAccount,
  hasPasswordProvider = false,
  onChangePassword,
  onSendPasswordReset,
  emailVerified = false,
  onSendEmailVerification,
  onRefreshEmailVerification,
  onSubmitBugReport,
  onUpdateBugStatus,
  onGetIdToken,
  onOpenChat,
  onOpenNexxoraSite,
  onExportAllChats,
  onQrLogin,
  onLogout,
  onDeleteAccount,
  features,
  onUpdateFeatures,
  onOpenPremium,
  onOpenAdminPanel,
  onLockNow,
  fontFamily = 'default',
  onChangeFontFamily,
  profileViews = [],
  onClearProfileViews,
  onToggleIncognito,
}) => {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [testingRing, setTestingRing] = useState(false);
  const [nameInput, setNameInput] = useState(account.displayName);
  const [usernameInput, setUsernameInput] = useState(account.username || '');
  const [aboutInput, setAboutInput] = useState(account.about);
  const [phoneDigits, setPhoneDigits] = useState(() =>
    extractIndianTenDigits(account.phone || '')
  );
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const [testingVoice, setTestingVoice] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [qrTab, setQrTab] = useState<'qr' | 'scan' | null>(null);
  const [apiKeyInput, setApiKeyInput] = useState(() => getStoredGeminiApiKey());
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingApiKey, setTestingApiKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const handleLogoutClick = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setLoggingOut(false);
    }
  };

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');
  const [resetBusy, setResetBusy] = useState(false);
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState('');
  const [localEmailVerified, setLocalEmailVerified] = useState(emailVerified);
  useEffect(() => {
    if (emailVerified) {
      setLocalEmailVerified(true);
    }
  }, [emailVerified]);
  const [confirmDeleteAccount, setConfirmDeleteAccount] = useState(false);

  const [bugCategory, setBugCategory] = useState(BUG_CATEGORIES[0]);
  const [bugTitle, setBugTitle] = useState('');
  const [bugDesc, setBugDesc] = useState('');
  const [bugScreenshot, setBugScreenshot] = useState('');
  const [bugSubmitting, setBugSubmitting] = useState(false);
  const [bugError, setBugError] = useState('');
  const [bugFilter, setBugFilter] = useState<'open' | 'resolved' | 'all'>('open');
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushPermission, setPushPermission] = useState(() =>
    getNotificationPermissionState()
  );
  const [pushBusy, setPushBusy] = useState(false);
  const [pushStatusMsg, setPushStatusMsg] = useState('');
  const [userPushMsg, setUserPushMsg] = useState('');
  const [updatingReportId, setUpdatingReportId] = useState<string | null>(null);
  const [pinDraft, setPinDraft] = useState('');
  const [twoStepDraft, setTwoStepDraft] = useState('');
  const [bioAvailable, setBioAvailable] = useState(false);

  useEffect(() => {
    const checkBio = async () => {
      try {
        if (typeof PublicKeyCredential !== 'undefined' && PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
          setBioAvailable(await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable());
        }
      } catch {
        setBioAvailable(false);
      }
    };
    checkBio();
  }, []);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  useEffect(() => {
    setPushPermission(getNotificationPermissionState());
    getExistingPushSubscription().then((sub) => {
      setPushSubscribed(Boolean(sub));
    });
  }, [isAdmin, section]);

  useEffect(() => {
    setNameInput(account.displayName);
    setUsernameInput(account.username || '');
    setAboutInput(account.about);
    setPhoneDigits(extractIndianTenDigits(account.phone || ''));
  }, [account.displayName, account.username, account.about, account.phone]);

  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const bugImageInputRef = useRef<HTMLInputElement | null>(null);

  const flashSaved = (msg: string) => {
    setSavedNotice(msg);
    window.setTimeout(() => setSavedNotice(''), 2200);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError('');
    if (!nameInput.trim() || savingProfile) return;
    if (!isValidIndianTenDigits(phoneDigits)) {
      setProfileError('Please enter an exact 10-digit +91 mobile number.');
      return;
    }
    const cleanUsername = normalizeUsername(usernameInput);
    if (cleanUsername && !isValidUsername(cleanUsername)) {
      setProfileError(
        'Username must be 3 to 24 characters (lowercase letters, numbers, and _ only).'
      );
      return;
    }

    setSavingProfile(true);
    try {
      await onUpdateAccount({
        displayName: nameInput.trim().slice(0, 80),
        username: cleanUsername,
        about: aboutInput.trim().slice(0, 140) || 'Available',
        phone: formatIndianPhone(phoneDigits),
      });
      flashSaved('Profile updated');
    } catch (err) {
      setProfileError(
        err instanceof Error
          ? err.message
          : 'Could not save profile. Phone number or username may already be in use.'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onChangePassword || pwBusy) return;
    setPwError('');
    setPwSuccess('');

    if (hasPasswordProvider && !currentPassword) {
      setPwError('Please enter your current password.');
      return;
    }
    if (newPassword.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New password and confirm password do not match.');
      return;
    }

    setPwBusy(true);
    try {
      await onChangePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess(
        hasPasswordProvider
          ? 'Password changed successfully!'
          : 'Password set! You can now sign in with Email + Password too.'
      );
      flashSaved('Password updated');
    } catch (err) {
      setPwError(
        err instanceof Error
          ? err.message
          : 'Could not update password. Please try again.'
      );
    } finally {
      setPwBusy(false);
    }
  };

  const handlePasswordResetEmail = async () => {
    if (!onSendPasswordReset || resetBusy) return;
    setPwError('');
    setPwSuccess('');
    setResetBusy(true);
    try {
      await onSendPasswordReset();
      setPwSuccess(
        `Password reset link sent to ${account.email} (please check your Spam folder too).`
      );
      flashSaved('Reset email sent');
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : 'Could not send reset email.'
      );
    } finally {
      setResetBusy(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProfileError('');
    try {
      const dataUrl = await compressImageToDataUrl(file, 320, 0.72, 45000);
      await onUpdateAccount({ photoURL: dataUrl });
      flashSaved('Photo updated');
    } catch (err) {
      setProfileError(
        err instanceof Error ? err.message : 'Unable to upload photo. Please choose another image.'
      );
    }
  };

  const handleBugScreenshot = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 640, 0.65);
      setBugScreenshot(dataUrl);
    } catch {
      setBugError('Invalid screenshot image.');
    }
  };

  const handleBugSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBugError('');
    if (!bugTitle.trim() || !bugDesc.trim() || bugSubmitting) {
      setBugError('Please fill in both bug title and description.');
      return;
    }
    setBugSubmitting(true);
    try {
      await onSubmitBugReport({
        category: bugCategory,
        title: bugTitle.trim().slice(0, 120),
        description: bugDesc.trim().slice(0, 1500),
        screenshotUrl: bugScreenshot,
      });
      setBugTitle('');
      setBugDesc('');
      setBugScreenshot('');
      flashSaved('Bug report submitted');
    } catch (err) {
      setBugError(err instanceof Error ? err.message : 'Failed to submit bug report.');
    } finally {
      setBugSubmitting(false);
    }
  };

  const handleExportAccountInfo = () => {
    const payload = {
      uid: account.uid,
      displayName: account.displayName,
      email: account.email,
      phone: account.phone,
      about: account.about,
      messagesCount: totalMessagesCount,
      callsCount,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'minglewavechat-account-info.json';
    a.click();
    URL.revokeObjectURL(url);
    flashSaved('Account report downloaded');
  };

  const handleEnableAdminPush = async () => {
    if (!onGetIdToken || pushBusy) return;
    setPushBusy(true);
    setPushStatusMsg('');
    try {
      const token = await onGetIdToken();
      const result = await subscribeAdminToBackgroundPush(token);
      setPushPermission(result.permission);
      setPushSubscribed(result.backgroundPushActive);
      setPushStatusMsg(result.message);
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisableAdminPush = async () => {
    if (!onGetIdToken || pushBusy) return;
    setPushBusy(true);
    try {
      const token = await onGetIdToken();
      await unsubscribeAdminFromBackgroundPush(token);
      setPushSubscribed(false);
      setPushStatusMsg('Background push disabled on this device.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendTestPush = async () => {
    if (!onGetIdToken || pushBusy) return;
    setPushBusy(true);
    setPushStatusMsg('');
    try {
      const token = await onGetIdToken();
      const res = await sendTestPushNotification(token);
      if (res.ok) {
        setPushStatusMsg(`Test push dispatched to ${res.sent} admin device(s).`);
      } else {
        setPushStatusMsg(res.error || 'Could not send test push.');
      }
    } finally {
      setPushBusy(false);
    }
  };

  const handleEnableUserPush = async () => {
    if (!onGetIdToken || pushBusy) return;
    setPushBusy(true);
    setUserPushMsg('');
    try {
      const token = await onGetIdToken();
      const result = await subscribeUserToBackgroundPush(token, { promptIfNeeded: true });
      setPushPermission(result.permission);
      setPushSubscribed(result.backgroundPushActive);
      setUserPushMsg(result.message);
    } finally {
      setPushBusy(false);
    }
  };

  const handleDisableUserPush = async () => {
    if (!onGetIdToken || pushBusy) return;
    setPushBusy(true);
    setUserPushMsg('');
    try {
      const token = await onGetIdToken();
      await unsubscribeUserFromBackgroundPush(token);
      setPushSubscribed(false);
      setUserPushMsg('Background push & lock-screen ring disabled for this device.');
    } finally {
      setPushBusy(false);
    }
  };

  const handleSendUserTestPush = async () => {
    if (!onGetIdToken || pushBusy) return;
    setPushBusy(true);
    setUserPushMsg('');
    try {
      const token = await onGetIdToken();
      const res = await sendUserTestPush(token);
      if (res.ok && res.sent > 0) {
        setUserPushMsg(`Test call ring & push alert sent to ${res.sent} device(s)!`);
      } else if (res.ok) {
        setUserPushMsg('Enable Background Push first so your device is registered.');
      } else {
        setUserPushMsg(res.error || 'Could not dispatch test push.');
      }
    } finally {
      setPushBusy(false);
    }
  };

  const openBugCount = bugReports.filter((b) => b.status === 'open').length;

  const sectionTitle: Record<SettingsSection, string> = {
    main: 'Settings',
    profile: 'Profile',
    account: 'Account',
    privacy: 'Privacy',
    chats: 'Chats',
    notifications: 'Voice & Notifications',
    permissions: 'App Permissions & APK',
    storage: 'Storage and data',
    devices: 'Linked devices',
    starred: 'Starred messages',
    report_bug: isAdmin ? 'Admin Bug Console' : 'Report a bug',
    help: 'Help',
  };

  const approxKb = Math.max(12, totalMessagesCount * 2 + callsCount * 1);

  return (
    <div className="flex flex-col h-full bg-[#F2F5F9] dark:bg-[#080F1D]">
      <header className="min-h-[56px] pt-safe px-3 flex items-center justify-between bg-[#1668C7] md:bg-white/90 dark:bg-[#0B1222]/95 text-white md:text-[#0B1220] md:dark:text-[#F1F5F9] border-b border-black/5 dark:border-white/[0.06] shrink-0 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => (section === 'main' ? onClose() : setSection('main'))}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Back"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-semibold">{sectionTitle[section]}</h1>
        </div>
        {savedNotice && (
          <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-[#2AABEE]/20 text-white md:text-[#1668C7] md:dark:text-[#2AABEE]">
            {savedNotice}
          </span>
        )}
      </header>

      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handleAvatarUpload}
        className="hidden"
      />

      <div className="flex-1 overflow-y-auto pb-24 md:pb-16">
        {section === 'main' && (
          <div className="px-3.5 py-3 space-y-3.5">
            {/* Profile Hero Card */}
            <div className="p-3.5 rounded-[22px] bg-white dark:bg-[#111B2E] border border-black/5 dark:border-white/[0.06] flex items-center justify-between gap-2 shadow-xs">
              <button
                type="button"
                onClick={() => setSection('profile')}
                className="flex items-center gap-3.5 flex-1 min-w-0 text-left cursor-pointer"
              >
                <Avatar src={account.photoURL} name={account.displayName} size="lg" />
                <div className="min-w-0 flex-1">
                  <div className="text-[15.5px] font-bold text-[#0B1220] dark:text-[#F1F5F9] truncate flex items-center gap-1.5">
                    <span className="truncate">{account.displayName}</span>
                    {hasPremiumFeature(features, 'premiumBadge') && features?.showGoldenCrown !== false && (
                      <Crown className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                    )}
                  </div>
                  {account.username && (
                    <div className="text-[11.5px] font-semibold text-[#1682FB] dark:text-[#60A5FA] truncate">
                      @{account.username}
                      {hasPremiumFeature(features, 'hidePhoneNumber') && features?.hidePhoneNumber && account.phone
                        ? ` · ${maskPhoneNumber(account.phone, true)}`
                        : ''}
                    </div>
                  )}
                  <div className="text-xs text-[#657A94] dark:text-[#8DA2C0] truncate mt-0.5">
                    {account.about}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setQrTab('qr')}
                className="w-10 h-10 flex items-center justify-center rounded-full text-[#1682FB] hover:bg-[#1682FB]/10 cursor-pointer shrink-0"
                aria-label="Open QR Code and Scan QR Code"
              >
                <QrCode className="w-5 h-5" />
              </button>
            </div>

            {onOpenPremium && (
              <button
                type="button"
                onClick={onOpenPremium}
                className={`w-full p-3.5 rounded-[22px] flex items-center justify-between gap-3 text-left cursor-pointer transition-transform active:scale-[0.99] shadow-xs ${
                  features?.isPremium
                    ? 'bg-gradient-to-r from-amber-500 to-orange-500 text-white'
                    : 'bg-gradient-to-r from-[#0B5CC1] to-[#1682FB] text-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-white/20 flex items-center justify-center shrink-0">
                    <Crown className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate">
                      {features?.isPremium
                        ? `${getPlanSpecById(features.premiumPlanId)?.name || 'Premium'} Active`
                        : 'Upgrade to Mingle Premium (4 Plans)'}
                    </div>
                    <div className="text-[11px] opacity-90 truncate">
                      {features?.isPremium
                        ? getPlanSpecById(features.premiumPlanId)?.groupLabel ||
                          'Tap to view perks or upgrade tier'
                        : 'Basic ₹49 · Privacy ₹99 · Guard ₹179 · Max ₹499'}
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            )}

            {isAdmin && onOpenAdminPanel && (
              <button
                type="button"
                onClick={onOpenAdminPanel}
                className="w-full p-3.5 rounded-[22px] flex items-center justify-between gap-3 text-left cursor-pointer transition-transform active:scale-[0.99] shadow-xs bg-gradient-to-r from-[#0F172A] to-[#1E3A8A] text-white border border-[#1682FB]/40"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-2xl bg-[#1682FB]/25 flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5 text-[#2AABEE]" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-bold truncate flex items-center gap-1.5">
                      <span>Super Admin Panel</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#1682FB]/30 text-[9px] font-bold uppercase tracking-wide">
                        35 Controls
                      </span>
                    </div>
                    <div className="text-[11px] opacity-85 truncate">
                      Users, roles, moderation, revenue, backups & system ops
                    </div>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 shrink-0 text-[#2AABEE]" />
              </button>
            )}

            {/* GROUP 1: Display & Font (Exact Telegram dark card aesthetic) */}
            <div className="rounded-[22px] bg-white dark:bg-[#111B2E] border border-black/5 dark:border-white/[0.06] overflow-hidden divide-y divide-black/[0.04] dark:divide-white/[0.06]">
              <button
                type="button"
                onClick={() => setSection('chats')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <MessageSquare className="w-[18px] h-[18px] text-[#1682FB] dark:text-[#C5D3E8] shrink-0" />
                  <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                    Font Size
                  </span>
                </div>
                <div className="flex items-center gap-1 text-xs text-[#657A94] dark:text-[#8DA2C0] shrink-0">
                  <span className="capitalize">
                    {account.fontSize === 'medium' ? 'Normal' : account.fontSize}
                  </span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
              <button
                type="button"
                onClick={() => setSection('chats')}
                className="w-full px-4 py-3.5 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <User className="w-[18px] h-[18px] text-[#1682FB] dark:text-[#C5D3E8] shrink-0" />
                  <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                    Theme, Fonts & Wallpaper
                  </span>
                </div>
                <div className="flex items-center gap-1 text-xs text-[#657A94] dark:text-[#8DA2C0] shrink-0">
                  <span className="capitalize">{account.theme}</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
            </div>

            {/* GROUP 2: Notifications (Matches reference image) */}
            <div className="rounded-[22px] bg-white dark:bg-[#111B2E] border border-black/5 dark:border-white/[0.06] overflow-hidden divide-y divide-black/[0.04] dark:divide-white/[0.06]">
              <div className="px-4 py-2.5 flex items-center gap-2 text-[12px] font-bold text-[#1682FB] dark:text-[#E2ECFF] bg-black/[0.015] dark:bg-white/[0.02]">
                <span className="w-5 h-5 rounded-md bg-[#1682FB] text-white flex items-center justify-center shrink-0">
                  <Bell className="w-3 h-3" />
                </span>
                <span>Notifications</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <Bell className="w-[18px] h-[18px] text-[#657A94] dark:text-[#C5D3E8] shrink-0" />
                  <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                    Mute Notifications
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAccount({ notificationsEnabled: !account.notificationsEnabled })
                  }
                  className={`w-[46px] h-[27px] rounded-full p-[3px] transition-colors cursor-pointer shrink-0 flex items-center ${
                    !account.notificationsEnabled
                      ? 'bg-[#1682FB] justify-end'
                      : 'bg-[#CBD5E1] dark:bg-[#2B3750] justify-start'
                  }`}
                  aria-label="Toggle mute notifications"
                >
                  <span className="w-[21px] h-[21px] rounded-full bg-white shadow-xs block" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => setSection('notifications')}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <HelpCircle className="w-[18px] h-[18px] text-[#657A94] dark:text-[#C5D3E8] shrink-0" />
                  <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                    Custom Sound & Voice
                  </span>
                </div>
                <div className="flex items-center gap-1 text-xs text-[#657A94] dark:text-[#8DA2C0] shrink-0">
                  <span>Default</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <ShieldCheck className="w-[18px] h-[18px] text-[#657A94] dark:text-[#C5D3E8] shrink-0" />
                  <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                    Auto-Speak Replies
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onToggleAutoSpeak}
                  className={`w-[46px] h-[27px] rounded-full p-[3px] transition-colors cursor-pointer shrink-0 flex items-center ${
                    autoSpeak
                      ? 'bg-[#1682FB] justify-end'
                      : 'bg-[#CBD5E1] dark:bg-[#2B3750] justify-start'
                  }`}
                  aria-label="Toggle auto-speak replies"
                >
                  <span className="w-[21px] h-[21px] rounded-full bg-white shadow-xs block" />
                </button>
              </div>
            </div>

            {/* GROUP 3: Privacy (Matches reference image with electric blue switches) */}
            <div className="rounded-[22px] bg-white dark:bg-[#111B2E] border border-black/5 dark:border-white/[0.06] overflow-hidden divide-y divide-black/[0.04] dark:divide-white/[0.06]">
              <div className="px-4 py-2.5 flex items-center gap-2 text-[12px] font-bold text-[#1682FB] dark:text-[#E2ECFF] bg-black/[0.015] dark:bg-white/[0.02]">
                <span className="w-5 h-5 rounded-md bg-white/15 dark:bg-[#1E2C47] text-[#1682FB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                  <Lock className="w-3 h-3" />
                </span>
                <span>Privacy</span>
              </div>
              <button
                type="button"
                onClick={() => setSection('privacy')}
                className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] text-left cursor-pointer"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Lock className="w-[18px] h-[18px] text-[#657A94] dark:text-[#C5D3E8] shrink-0" />
                  <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                    Disappearing Messages & Controls
                  </span>
                </div>
                <div className="flex items-center gap-1 text-xs text-[#657A94] dark:text-[#8DA2C0] shrink-0">
                  <span>All</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </button>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <ShieldCheck className="w-[18px] h-[18px] text-[#657A94] dark:text-[#C5D3E8] shrink-0" />
                  <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                    Chat Lock & App PIN
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setSection('privacy')}
                  className={`w-[46px] h-[27px] rounded-full p-[3px] transition-colors cursor-pointer shrink-0 flex items-center ${
                    features?.appPasscode
                      ? 'bg-[#1682FB] justify-end'
                      : 'bg-[#CBD5E1] dark:bg-[#2B3750] justify-start'
                  }`}
                  aria-label="Open chat lock settings"
                >
                  <span className="w-[21px] h-[21px] rounded-full bg-white shadow-xs block" />
                </button>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <KeyRound className="w-[18px] h-[18px] text-[#657A94] dark:text-[#C5D3E8] shrink-0" />
                  <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                    Read Receipts
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onUpdateAccount({ readReceipts: !account.readReceipts })}
                  className={`w-[46px] h-[27px] rounded-full p-[3px] transition-colors cursor-pointer shrink-0 flex items-center ${
                    account.readReceipts
                      ? 'bg-[#1682FB] justify-end'
                      : 'bg-[#CBD5E1] dark:bg-[#2B3750] justify-start'
                  }`}
                  aria-label="Toggle read receipts"
                >
                  <span className="w-[21px] h-[21px] rounded-full bg-white shadow-xs block" />
                </button>
              </div>
              {features && onUpdateFeatures && (
                <>
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Lock className="w-[18px] h-[18px] text-[#657A94] dark:text-[#C5D3E8] shrink-0" />
                      <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                        Hide Typing & Recording
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateFeatures((prev) => ({
                          ...prev,
                          hideTypingStatus: !prev.hideTypingStatus,
                        }))
                      }
                      className={`w-[46px] h-[27px] rounded-full p-[3px] transition-colors cursor-pointer shrink-0 flex items-center ${
                        features.hideTypingStatus
                          ? 'bg-[#1682FB] justify-end'
                          : 'bg-[#CBD5E1] dark:bg-[#2B3750] justify-start'
                      }`}
                      aria-label="Toggle hide typing status"
                    >
                      <span className="w-[21px] h-[21px] rounded-full bg-white shadow-xs block" />
                    </button>
                  </div>
                  <div className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <ShieldCheck className="w-[18px] h-[18px] text-[#657A94] dark:text-[#C5D3E8] shrink-0" />
                      <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                        Screen Privacy Blur
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateFeatures((prev) => ({
                          ...prev,
                          screenPrivacyBlur: !prev.screenPrivacyBlur,
                        }))
                      }
                      className={`w-[46px] h-[27px] rounded-full p-[3px] transition-colors cursor-pointer shrink-0 flex items-center ${
                        features.screenPrivacyBlur
                          ? 'bg-[#1682FB] justify-end'
                          : 'bg-[#CBD5E1] dark:bg-[#2B3750] justify-start'
                      }`}
                      aria-label="Toggle screen privacy blur"
                    >
                      <span className="w-[21px] h-[21px] rounded-full bg-white shadow-xs block" />
                    </button>
                  </div>
                </>
              )}
            </div>

            {/* GROUP 4: Media & Storage (Matches reference image) */}
            <div className="rounded-[22px] bg-white dark:bg-[#111B2E] border border-black/5 dark:border-white/[0.06] overflow-hidden divide-y divide-black/[0.04] dark:divide-white/[0.06]">
              <div className="px-4 py-2.5 flex items-center gap-2 text-[12px] font-bold text-[#1682FB] dark:text-[#E2ECFF] bg-black/[0.015] dark:bg-white/[0.02]">
                <span className="w-5 h-5 rounded-md bg-white/15 dark:bg-[#1E2C47] text-[#1682FB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                  <Database className="w-3 h-3" />
                </span>
                <span>Media</span>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3.5 min-w-0">
                  <Database className="w-[18px] h-[18px] text-[#657A94] dark:text-[#C5D3E8] shrink-0" />
                  <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                    Auto-Download
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAccount({ mediaAutoDownload: !account.mediaAutoDownload })
                  }
                  className={`w-[46px] h-[27px] rounded-full p-[3px] transition-colors cursor-pointer shrink-0 flex items-center ${
                    account.mediaAutoDownload
                      ? 'bg-[#1682FB] justify-end'
                      : 'bg-[#CBD5E1] dark:bg-[#2B3750] justify-start'
                  }`}
                  aria-label="Toggle auto-download"
                >
                  <span className="w-[21px] h-[21px] rounded-full bg-white shadow-xs block" />
                </button>
              </div>
              {(
                [
                  { id: 'storage', icon: Database, title: 'Storage and Data', val: 'Manage' },
                  { id: 'permissions', icon: ShieldCheck, title: 'App Permissions & APK', val: '' },
                  { id: 'devices', icon: Laptop, title: 'Linked Devices', val: '' },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Icon className="w-[18px] h-[18px] text-[#657A94] dark:text-[#C5D3E8] shrink-0" />
                      <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                        {item.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-xs text-[#657A94] dark:text-[#8DA2C0] shrink-0">
                      {item.val && <span>{item.val}</span>}
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </button>
                );
              })}
            </div>

            {/* GROUP 5: Account & Support */}
            <div className="rounded-[22px] bg-white dark:bg-[#111B2E] border border-black/5 dark:border-white/[0.06] overflow-hidden divide-y divide-black/[0.04] dark:divide-white/[0.06]">
              {(
                [
                  { id: 'account', icon: KeyRound, title: 'Account & Password', badge: 0 },
                  { id: 'starred', icon: Star, title: 'Starred Messages', badge: starredMessages.length },
                  {
                    id: 'report_bug',
                    icon: Bug,
                    title: isAdmin ? 'Admin Bug Console' : 'Report a Bug',
                    badge: isAdmin ? openBugCount : 0,
                  },
                  { id: 'help', icon: HelpCircle, title: 'Help & About', badge: 0 },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSection(item.id)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <Icon className="w-[18px] h-[18px] text-[#657A94] dark:text-[#C5D3E8] shrink-0" />
                      <span className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                        {item.title}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {item.badge > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-[#1682FB] text-white text-[10px] font-bold tabular-nums">
                          {item.badge}
                        </span>
                      )}
                      <ChevronRight className="w-4 h-4 text-[#8DA2C0]" />
                    </div>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={onOpenNexxoraSite}
                className="w-full px-4 py-3.5 flex items-center gap-3.5 hover:bg-black/[0.02] dark:hover:bg-white/[0.03] text-left cursor-pointer"
              >
                <img
                  src={ASSETS.nexxoraLogo}
                  alt="NexxoraMSD logo"
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full object-cover border border-black/10 dark:border-white/15 shrink-0"
                />
                <div className="flex-1 min-w-0">
                  <div className="text-[14.5px] font-medium text-[#0B1220] dark:text-[#F1F5F9]">
                    NexxoraMSD Website
                  </div>
                  <div className="text-xs text-[#1682FB] dark:text-[#60A5FA] truncate">
                    Official NexxoraMSD website
                  </div>
                </div>
                <ExternalLink className="w-4 h-4 text-[#1682FB] dark:text-[#60A5FA] shrink-0" />
              </button>

              <button
                type="button"
                disabled={loggingOut}
                onClick={() => void handleLogoutClick()}
                className="w-full px-4 py-3.5 flex items-center gap-3.5 hover:bg-red-500/10 disabled:opacity-60 text-red-600 dark:text-red-400 text-left cursor-pointer"
              >
                <LogOut className="w-[18px] h-[18px] shrink-0" />
                <div>
                  <div className="text-[14.5px] font-medium">
                    {loggingOut ? 'Logging out...' : 'Log out'}
                  </div>
                  <div className="text-xs opacity-75">
                    Sign out from{' '}
                    {account.email.endsWith('@mingle.local')
                      ? account.displayName
                      : account.email}
                  </div>
                </div>
              </button>
            </div>
          </div>
        )}

        {section === 'profile' && (
          <form onSubmit={handleSaveProfile} className="p-5 space-y-6 max-w-lg mx-auto">
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="relative group cursor-pointer"
              >
                <Avatar src={account.photoURL} name={account.displayName} size="xl" />
                <span className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-[#1682FB] text-white flex items-center justify-center shadow-md">
                  <Camera className="w-4 h-4" />
                </span>
              </button>
            </div>

            {profileError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
                {profileError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB]">
                    Username (@unique, optional)
                  </label>
                  <span className="text-[11px] tabular-nums text-[#657A94] dark:text-[#7C92AD]">
                    {usernameInput.length}/24
                  </span>
                </div>
                <div className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] focus-within:ring-2 focus-within:ring-[#1682FB]">
                  <span className="text-sm font-semibold text-[#1668C7] dark:text-[#1682FB] select-none">
                    @
                  </span>
                  <input
                    type="text"
                    maxLength={24}
                    value={usernameInput}
                    onChange={(e) => {
                      setProfileError('');
                      setUsernameInput(normalizeUsername(e.target.value));
                    }}
                    placeholder="rahul_123"
                    className="w-full bg-transparent text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-[#657A94] dark:text-[#7C92AD] mt-1">
                  People can find you by @username without needing your phone number or email.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  About
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={aboutInput}
                  onChange={(e) => setAboutInput(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {ABOUT_PRESETS.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setAboutInput(p)}
                      className="px-2.5 py-1 rounded-lg text-xs bg-[#EFF3F8] dark:bg-[#17212B] text-[#4D627B] dark:text-[#9DB2CB] hover:text-[#0B1220] dark:hover:text-white cursor-pointer"
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB]">
                    Phone (+91, 10 digits unique)
                  </label>
                  <span className="text-[11px] tabular-nums text-[#657A94] dark:text-[#7C92AD]">
                    {phoneDigits.length}/10
                  </span>
                </div>
                <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] focus-within:ring-2 focus-within:ring-[#1682FB]">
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
                      setProfileError('');
                      setPhoneDigits(extractIndianTenDigits(e.target.value));
                    }}
                    placeholder="Enter 10-digit mobile number"
                    className="w-full bg-transparent text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none tabular-nums"
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={savingProfile || !nameInput.trim() || !isValidIndianTenDigits(phoneDigits)}
              className="w-full py-3 rounded-full bg-[#1682FB] hover:bg-[#008F72] disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              {savingProfile && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
            </button>
          </form>
        )}

        {section === 'account' && (
          <div className="p-4 space-y-4 max-w-lg mx-auto">
            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-1">
              <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB]">
                Signed-in Account
              </div>
              <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                {account.email.endsWith('@mingle.local')
                  ? account.displayName
                  : account.email}
              </div>
              {account.username && (
                <div className="text-xs font-medium text-[#1668C7] dark:text-[#2AABEE]">
                  @{account.username}
                </div>
              )}
              {!account.email.endsWith('@mingle.local') && (
                <div className="pt-2 mt-2 border-t border-black/5 dark:border-white/10 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                      Email Verification
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        localEmailVerified
                          ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                          : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {localEmailVerified ? 'Verified' : 'Not Verified'}
                    </span>
                  </div>
                  {!localEmailVerified && onSendEmailVerification && (
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={verifyBusy}
                        onClick={async () => {
                          setVerifyBusy(true);
                          setVerifyMsg('');
                          try {
                            await onSendEmailVerification();
                            setVerifyMsg(
                              'Verification email sent! Open the link in your inbox (or Spam folder), then click Refresh Status.'
                            );
                          } catch (err) {
                            setVerifyMsg(
                              err instanceof Error
                                ? err.message
                                : 'Could not send verification email.'
                            );
                          } finally {
                            setVerifyBusy(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl bg-[#1682FB] hover:bg-[#1668C7] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                      >
                        {verifyBusy ? 'Sending...' : 'Send Verification Email'}
                      </button>
                      {onRefreshEmailVerification && (
                        <button
                          type="button"
                          disabled={verifyBusy}
                          onClick={async () => {
                            setVerifyBusy(true);
                            setVerifyMsg('');
                            try {
                              const ok = await onRefreshEmailVerification();
                              setLocalEmailVerified(ok);
                              setVerifyMsg(
                                ok
                                  ? 'Your email is now verified! Admin controls are unlocked.'
                                  : 'Still not verified yet. Please click the link sent to your email first.'
                              );
                            } catch (err) {
                              setVerifyMsg(
                                err instanceof Error
                                  ? err.message
                                  : 'Could not refresh verification status.'
                              );
                            } finally {
                              setVerifyBusy(false);
                            }
                          }}
                          className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#111B2E] border border-black/10 dark:border-white/10 text-[#0B1220] dark:text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          Refresh Status
                        </button>
                      )}
                    </div>
                  )}
                  {verifyMsg && (
                    <p className="text-[11px] text-[#1668C7] dark:text-[#2AABEE]">
                      {verifyMsg}
                    </p>
                  )}
                </div>
              )}
            </div>

            {!account.email.endsWith('@mingle.local') && onChangePassword && (
              <form
                onSubmit={handlePasswordSubmit}
                className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#1682FB]" />
                    <span className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                      {hasPasswordProvider ? 'Change Password' : 'Set Password'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowPasswords((v) => !v)}
                    className="p-1.5 rounded-lg text-[#657A94] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'}
                  >
                    {showPasswords ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {!hasPasswordProvider && (
                  <p className="text-[11.5px] text-[#657A94] dark:text-[#7C92AD]">
                    You are signed in with Google/GitHub. Set a password here to sign in with Email + Password as well.
                  </p>
                )}

                {pwError && (
                  <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
                    {pwError}
                  </div>
                )}

                {pwSuccess && (
                  <div className="p-2.5 rounded-xl bg-[#1682FB]/15 border border-[#1682FB]/30 text-xs text-[#1668C7] dark:text-[#2AABEE]">
                    {pwSuccess}
                  </div>
                )}

                {hasPasswordProvider && (
                  <input
                    type={showPasswords ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Current password"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                  />
                )}

                <input
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 characters)"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />

                <input
                  type={showPasswords ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Confirm new password"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />

                <button
                  type="submit"
                  disabled={pwBusy}
                  className="w-full py-2.5 rounded-full bg-[#1682FB] hover:bg-[#008F72] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  {pwBusy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {pwBusy
                      ? 'Updating...'
                      : hasPasswordProvider
                      ? 'Update Password'
                      : 'Set Password'}
                  </span>
                </button>

                {onSendPasswordReset && (
                  <button
                    type="button"
                    disabled={resetBusy}
                    onClick={handlePasswordResetEmail}
                    className="w-full py-2 rounded-full border border-[#1682FB]/40 text-[#1668C7] dark:text-[#2AABEE] text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[#1682FB]/10 disabled:opacity-50 cursor-pointer"
                  >
                    {resetBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Mail className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {resetBusy
                        ? 'Sending reset email...'
                        : 'Send Password Reset Email'}
                    </span>
                  </button>
                )}
              </form>
            )}

            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-start gap-3">
              <Shield className="w-5 h-5 text-[#1682FB] shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                  Security notifications active
                </div>
                <p className="text-xs text-[#657A94] dark:text-[#7C92AD] mt-0.5">
                  Your MingleWaveChat account is protected by Firebase authentication and private Firestore rules.
                </p>
              </div>
            </div>

            {features && (
              <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-[#1668C7] dark:text-[#1682FB]">
                    <Users className="w-4 h-4" />
                    <span>Multiple Accounts on This Device</span>
                  </div>
                  <button
                    type="button"
                    disabled={loggingOut}
                    onClick={() => void handleLogoutClick()}
                    className="text-[11px] font-semibold text-[#1668C7] dark:text-[#2AABEE] hover:underline disabled:opacity-60 cursor-pointer"
                  >
                    + Add Account
                  </button>
                </div>
                <div className="space-y-1.5">
                  {features.savedAccounts.map((acc) => (
                    <div
                      key={acc.uid}
                      className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white dark:bg-[#233245]"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                          {acc.displayName} {acc.uid === account.uid ? '(Active)' : ''}
                        </div>
                        <div className="text-[11px] text-[#657A94] dark:text-[#7C92AD] truncate">
                          {acc.email}
                        </div>
                      </div>
                      {acc.uid !== account.uid && (
                        <button
                          type="button"
                          disabled={loggingOut}
                          onClick={() => void handleLogoutClick()}
                          className="px-2.5 py-1 rounded-lg bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] text-[10.5px] font-semibold disabled:opacity-60 cursor-pointer shrink-0"
                        >
                          Switch
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={handleExportAccountInfo}
              className="w-full px-4 py-3.5 rounded-2xl border border-black/10 dark:border-white/10 flex items-center justify-between hover:bg-[#EDF2F8] dark:hover:bg-[#17212B] cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <Download className="w-5 h-5 text-[#1682FB]" />
                <span className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                  Request account info (JSON)
                </span>
              </div>
              <ChevronRight className="w-4 h-4 text-[#7C92AD]" />
            </button>

            <div className="pt-4 border-t border-black/10 dark:border-white/10 space-y-2.5">
              {!confirmDeleteAccount ? (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteAccount(true)}
                  className="w-full px-4 py-3.5 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer hover:bg-red-500/20 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Account</span>
                </button>
              ) : (
                <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/30 space-y-3">
                  <p className="text-xs font-medium text-red-700 dark:text-red-300">
                    Are you sure you want to permanently delete your MingleWaveChat account? This action cannot be undone.
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAccount(false)}
                      className="flex-1 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={onDeleteAccount}
                      className="flex-1 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
                    >
                      Yes, Delete
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'privacy' && (
          <div className="p-4 space-y-5 max-w-lg mx-auto">
            {features && (() => {
              const checks = [
                hasPremiumFeature(features, 'hidePhoneNumber') && features.hidePhoneNumber,
                Boolean(features.twoStepPin),
                Boolean(features.appPasscode),
                features.silenceUnknownCallers,
                features.encryptedBackupsEnabled,
                features.autoBlockSpam,
              ];
              const pct = Math.round((checks.filter(Boolean).length / checks.length) * 100);
              return (
                <div className="p-4 rounded-2xl bg-[#1682FB]/10 border border-[#1682FB]/25 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#1668C7] dark:text-[#2AABEE]">
                      <ShieldCheck className="w-4 h-4" />
                      <span>Privacy Checkup</span>
                    </div>
                    <span className="text-sm font-bold tabular-nums text-[#1668C7] dark:text-[#2AABEE]">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                    <div style={{ width: `${pct}%` }} className="h-full bg-[#1682FB] transition-all" />
                  </div>
                  <p className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">
                    Turn on Hide Phone Number, Two-Step PIN, App Lock & Spam Shield for maximum security.
                  </p>
                </div>
              );
            })()}

            <div className="space-y-3">
              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
                <span className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                  Last seen
                </span>
                <select
                  value={account.lastSeenVisibility}
                  onChange={(e) =>
                    onUpdateAccount({
                      lastSeenVisibility: e.target.value as PrivacyVisibility,
                    })
                  }
                  className="text-xs font-medium bg-white dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] rounded-lg px-2.5 py-1.5 border border-black/10 dark:border-white/10"
                >
                  <option value="everyone">Everyone</option>
                  <option value="contacts">Contacts</option>
                  <option value="nobody">Nobody</option>
                </select>
              </div>

              {features && onUpdateFeatures && (
                <>
                  <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
                    <span className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                      Online status
                    </span>
                    <select
                      value={features.onlineVisibility}
                      onChange={(e) =>
                        onUpdateFeatures((prev) => ({
                          ...prev,
                          onlineVisibility: e.target.value as VisibilityOption,
                        }))
                      }
                      className="text-xs font-medium bg-white dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] rounded-lg px-2.5 py-1.5 border border-black/10 dark:border-white/10"
                    >
                      <option value="everyone">Everyone</option>
                      <option value="contacts">Contacts</option>
                      <option value="nobody">Nobody</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
                    <span className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                      About visibility
                    </span>
                    <select
                      value={features.aboutVisibility}
                      onChange={(e) =>
                        onUpdateFeatures((prev) => ({
                          ...prev,
                          aboutVisibility: e.target.value as VisibilityOption,
                        }))
                      }
                      className="text-xs font-medium bg-white dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] rounded-lg px-2.5 py-1.5 border border-black/10 dark:border-white/10"
                    >
                      <option value="everyone">Everyone</option>
                      <option value="contacts">Contacts</option>
                      <option value="nobody">Nobody</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
                    <span className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                      Who can add to groups
                    </span>
                    <select
                      value={features.groupsAddVisibility}
                      onChange={(e) =>
                        onUpdateFeatures((prev) => ({
                          ...prev,
                          groupsAddVisibility: e.target.value as VisibilityOption,
                        }))
                      }
                      className="text-xs font-medium bg-white dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] rounded-lg px-2.5 py-1.5 border border-black/10 dark:border-white/10"
                    >
                      <option value="everyone">Everyone</option>
                      <option value="contacts">Contacts</option>
                      <option value="nobody">Nobody</option>
                    </select>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
                <span className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                  Profile photo
                </span>
                <select
                  value={account.profilePhotoVisibility}
                  onChange={(e) =>
                    onUpdateAccount({
                      profilePhotoVisibility: e.target.value as PrivacyVisibility,
                    })
                  }
                  className="text-xs font-medium bg-white dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] rounded-lg px-2.5 py-1.5 border border-black/10 dark:border-white/10"
                >
                  <option value="everyone">Everyone</option>
                  <option value="contacts">Contacts</option>
                  <option value="nobody">Nobody</option>
                </select>
              </div>

              <div className="flex items-center justify-between p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
                <div>
                  <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                    Read receipts
                  </div>
                  <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                    Show blue ticks when messages are read
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAccount({ readReceipts: !account.readReceipts })
                  }
                  className={`w-12 h-7 rounded-full transition-colors p-1 cursor-pointer ${
                    account.readReceipts ? 'bg-[#1682FB]' : 'bg-[#7C92AD]/40'
                  }`}
                  aria-label="Toggle read receipts"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      account.readReceipts ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              {features && onUpdateFeatures && (
                <>
                  {(
                    [
                      {
                        key: 'incognitoMode',
                        title: 'Incognito Mode',
                        sub: 'Hide online, typing, read ticks, status views & profile visits',
                      },
                      {
                        key: 'hidePhoneNumber',
                        title: 'Hide Phone Number',
                        sub: 'Mask your mobile number across profile & chats',
                      },
                      {
                        key: 'showGoldenCrown',
                        title: 'Show Golden Crown on Chats',
                        sub: 'Display your golden Premium crown beside your name & chats',
                      },
                      {
                        key: 'undoSendEnabled',
                        title: 'Undo Send (5 Seconds)',
                        sub: 'Show a quick Cancel button right after sending a message',
                      },
                      {
                        key: 'hideTypingStatus',
                        title: 'Hide Typing & Recording',
                        sub: 'Stop showing when you are typing or recording voice notes',
                      },
                      {
                        key: 'screenPrivacyBlur',
                        title: 'Screen Privacy Blur',
                        sub: 'Blur chat messages until you hover or tap to read',
                      },
                      {
                        key: 'disableLinkPreviews',
                        title: 'Disable Link Previews',
                        sub: 'Prevent external sites from seeing your IP via link previews',
                      },
                      {
                        key: 'blockUnknownMessages',
                        title: 'Block Unknown Senders',
                        sub: 'Restrict unsolicited messages from strangers',
                      },
                      {
                        key: 'silenceUnknownCallers',
                        title: 'Silence Unknown Callers',
                        sub: 'Auto-mute calls from unknown numbers',
                      },
                      {
                        key: 'announceCallerName',
                        title: 'Loud Announce Caller Name',
                        sub: 'Speak caller name aloud when phone rings',
                      },
                      {
                        key: 'encryptedBackupsEnabled',
                        title: 'Encrypted Local Backups',
                        sub: 'Mark exported backups for privacy protection',
                      },
                    ] as const
                  ).map((row) => {
                    const isPremiumOnly =
                      row.key === 'incognitoMode' ||
                      row.key === 'hidePhoneNumber' ||
                      row.key === 'showGoldenCrown';
                    const isUnlocked =
                      !isPremiumOnly ||
                      (row.key === 'incognitoMode'
                        ? hasPremiumFeature(features, 'incognitoMode')
                        : row.key === 'hidePhoneNumber'
                          ? hasPremiumFeature(features, 'hidePhoneNumber')
                          : hasPremiumFeature(features, 'premiumBadge'));
                    const active = isUnlocked && Boolean(features[row.key]);
                    return (
                      <div
                        key={row.key}
                        className={`flex items-center justify-between p-3.5 rounded-2xl border transition-colors ${
                          isPremiumOnly && !isUnlocked
                            ? 'bg-gradient-to-r from-[#EFF3F8] to-amber-500/5 dark:from-[#17212B] dark:to-amber-500/10 border-amber-500/25'
                            : 'bg-[#EFF3F8] dark:bg-[#17212B] border-transparent'
                        }`}
                      >
                        <div className="pr-3">
                          <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-1.5 flex-wrap">
                            <span>{row.title}</span>
                            {isPremiumOnly && (
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold uppercase ${
                                  isUnlocked
                                    ? 'bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE]'
                                    : 'bg-amber-400/25 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                <Crown className="w-2.5 h-2.5" />
                                <span>{isUnlocked ? 'PRO' : 'Premium'}</span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                            {isPremiumOnly && !isUnlocked
                              ? row.key === 'incognitoMode'
                                ? 'Privacy Pro & above · Browse invisibly across chats & status'
                                : row.key === 'hidePhoneNumber'
                                  ? 'Privacy Pro & above · Upgrade to mask your phone number'
                                  : 'Premium Starter & above · Unlock Golden Crown badge'
                              : row.sub}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            if (isPremiumOnly && !isUnlocked) {
                              onOpenPremium?.();
                              return;
                            }
                            if (row.key === 'incognitoMode' && onToggleIncognito) {
                              onToggleIncognito();
                              return;
                            }
                            onUpdateFeatures((prev) => ({
                              ...prev,
                              [row.key]: !prev[row.key],
                            }));
                          }}
                          className={`w-12 h-7 rounded-full transition-colors p-1 cursor-pointer shrink-0 flex items-center ${
                            isPremiumOnly && !isUnlocked
                              ? 'bg-amber-500/25 justify-center'
                              : active
                                ? 'bg-[#1682FB]'
                                : 'bg-[#CBD5E1] dark:bg-[#2B3750]'
                          }`}
                          aria-label={
                            isPremiumOnly && !isUnlocked
                              ? `Upgrade to unlock ${row.title}`
                              : `Toggle ${row.title}`
                          }
                        >
                          {isPremiumOnly && !isUnlocked ? (
                            <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                          ) : (
                            <div
                              className={`w-5 h-5 rounded-full bg-white transition-transform ${
                                active ? 'translate-x-5' : 'translate-x-0'
                              }`}
                            />
                          )}
                        </button>
                      </div>
                    );
                  })}

                  {/* Who Viewed My Profile (Real Firestore tracking) */}
                  {(() => {
                    const canSeeViewers = hasPremiumFeature(features, 'whoViewedProfile');
                    return (
                      <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] border border-black/5 dark:border-white/10 space-y-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-1.5 flex-wrap">
                              <Eye className="w-4 h-4 text-[#1682FB]" />
                              <span>Who Viewed My Profile</span>
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold uppercase ${
                                  canSeeViewers
                                    ? 'bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE]'
                                    : 'bg-amber-400/25 text-amber-700 dark:text-amber-300'
                                }`}
                              >
                                <Crown className="w-2.5 h-2.5" />
                                <span>{canSeeViewers ? 'PRO' : 'Premium'}</span>
                              </span>
                            </div>
                            <p className="text-[11px] text-[#657A94] dark:text-[#7C92AD] mt-0.5">
                              {profileViews.length === 0
                                ? 'No profile visits recorded yet.'
                                : `${profileViews.length} visitor${profileViews.length === 1 ? '' : 's'} tracked in real time`}
                            </p>
                          </div>
                          {canSeeViewers && profileViews.length > 0 && onClearProfileViews && (
                            <button
                              type="button"
                              onClick={() => {
                                onClearProfileViews().catch(() => undefined);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-600 dark:text-red-400 text-[11px] font-semibold cursor-pointer shrink-0"
                            >
                              Clear
                            </button>
                          )}
                        </div>

                        {!canSeeViewers ? (
                          <div className="p-3 rounded-xl bg-white/70 dark:bg-[#0B1220]/60 border border-amber-500/25 space-y-2.5">
                            {profileViews.length > 0 && (
                              <div className="space-y-1.5 select-none pointer-events-none blur-[5px] opacity-70">
                                {profileViews.slice(0, 3).map((v) => (
                                  <div
                                    key={v.viewerId}
                                    className="flex items-center justify-between gap-2 text-xs"
                                  >
                                    <span className="font-medium truncate">{v.viewerName}</span>
                                    <span className="text-[10px] text-[#657A94]">{v.source}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <span className="text-xs text-[#4D627B] dark:text-[#9DB2CB]">
                                Unlock to see names, source & visit time.
                              </span>
                              <button
                                type="button"
                                onClick={() => onOpenPremium?.()}
                                className="px-3 py-1.5 rounded-xl bg-amber-500 text-white text-xs font-bold cursor-pointer shrink-0"
                              >
                                Unlock
                              </button>
                            </div>
                          </div>
                        ) : profileViews.length === 0 ? (
                          <div className="p-3 rounded-xl bg-white/60 dark:bg-[#0B1220]/50 text-[11px] text-[#657A94] dark:text-[#8DA2C0] text-center">
                            When contacts open your profile or contact info (and don&apos;t use Incognito Mode), they appear here.
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                            {profileViews.map((v) => (
                              <div
                                key={v.viewerId}
                                className="flex items-center justify-between gap-2.5 p-2 rounded-xl bg-white dark:bg-[#233245]"
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <Avatar src={v.viewerAvatar} name={v.viewerName} size="sm" />
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-1.5">
                                      <span className="truncate">{v.viewerName}</span>
                                      {v.viewCount > 1 && (
                                        <span className="px-1.5 py-0.5 rounded bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] text-[9.5px] font-bold shrink-0">
                                          x{v.viewCount}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[10.5px] text-[#657A94] dark:text-[#8DA2C0]">
                                      via {v.source}
                                    </div>
                                  </div>
                                </div>
                                <span className="text-[10.5px] text-[#657A94] dark:text-[#8DA2C0] tabular-nums shrink-0">
                                  {formatShortTime(v.viewedAtMs)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Two-Step Verification PIN */}
                  <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                    <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                      Two-Step Verification PIN {features.twoStepPin ? '✓ Enabled' : ''}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={twoStepDraft}
                        onChange={(e) => setTwoStepDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder={features.twoStepPin ? 'New 4-6 digit PIN' : 'Set 4-6 digit PIN'}
                        className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (twoStepDraft.length < 4) return;
                          onUpdateFeatures((prev) => ({ ...prev, twoStepPin: twoStepDraft }));
                          setTwoStepDraft('');
                          flashSaved('2-step PIN saved');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-semibold cursor-pointer"
                      >
                        Save
                      </button>
                    </div>
                  </div>

                  {/* App Passcode Lock & Biometric */}
                  <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                        App Passcode Lock {features.appPasscode ? '🔒 Active' : ''}
                      </div>
                      {features.appPasscode && onLockNow && (
                        <button
                          type="button"
                          onClick={onLockNow}
                          className="text-xs font-semibold text-[#1668C7] dark:text-[#2AABEE] cursor-pointer"
                        >
                          Lock Now
                        </button>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={pinDraft}
                        onChange={(e) => setPinDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="4-6 digit App PIN"
                        className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (pinDraft.length < 4) return;
                          onUpdateFeatures((prev) => ({ ...prev, appPasscode: pinDraft }));
                          setPinDraft('');
                          flashSaved('App lock enabled');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-semibold cursor-pointer"
                      >
                        Set
                      </button>
                      {features.appPasscode && (
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateFeatures((prev) => ({ ...prev, appPasscode: '' }));
                            flashSaved('App lock removed');
                          }}
                          className="px-2.5 py-2 rounded-xl bg-red-500/15 text-red-500 text-xs font-semibold cursor-pointer"
                        >
                          Off
                        </button>
                      )}
                    </div>
                    <div className="flex items-center justify-between pt-1">
                      <div className="flex items-center gap-2 text-xs text-[#4D627B] dark:text-[#9DB2CB]">
                        <Fingerprint className="w-4 h-4 text-[#1682FB]" />
                        <span>
                          Fingerprint / Face Lock ({bioAvailable ? 'Supported' : 'Device check unavailable'})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateFeatures((prev) => ({
                            ...prev,
                            biometricLockEnabled: !prev.biometricLockEnabled,
                          }))
                        }
                        className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                          features.biometricLockEnabled ? 'bg-[#1682FB]' : 'bg-[#7C92AD]/40'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white transition-transform ${
                            features.biometricLockEnabled ? 'translate-x-5' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  </div>

                  {/* Encrypted Backup Export */}
                  <button
                    type="button"
                    onClick={() => {
                      downloadJsonFile('minglewave-privacy-backup.json', {
                        exportedAt: new Date().toISOString(),
                        uid: account.uid,
                        blockedNumbers: features.blockedNumbers,
                        familyMembers: features.familyMembers,
                        callRecordingsCount: features.callRecordings.length,
                        customStickersCount: features.customStickers.length,
                      });
                      flashSaved('Backup downloaded');
                    }}
                    className="w-full px-4 py-3 rounded-2xl bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Export Encrypted Privacy Backup (JSON)</span>
                  </button>
                </>
              )}
            </div>
          </div>
        )}

        {section === 'chats' && (
          <div className="p-4 space-y-5 max-w-lg mx-auto">
            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-3">
              <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB]">
                Theme
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onUpdateAccount({ theme: 'light' })}
                  className={`py-2.5 px-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 cursor-pointer ${
                    account.theme === 'light'
                      ? 'border-[#1682FB] bg-[#1682FB]/10 text-[#1668C7]'
                      : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                  }`}
                >
                  <Sun className="w-4 h-4" />
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => onUpdateAccount({ theme: 'dark' })}
                  className={`py-2.5 px-3 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 cursor-pointer ${
                    account.theme === 'dark'
                      ? 'border-[#1682FB] bg-[#1682FB]/15 text-[#1682FB]'
                      : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                  }`}
                >
                  <Moon className="w-4 h-4" />
                  <span>Dark</span>
                </button>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-3">
              <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB]">
                Chat Wallpaper
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {WALLPAPERS.map((wp) => {
                  const selected = account.wallpaper === wp.id;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => onUpdateAccount({ wallpaper: wp.id })}
                      className={`p-2 rounded-xl border text-center space-y-1.5 cursor-pointer ${
                        selected
                          ? 'border-[#1682FB] ring-2 ring-[#1682FB]/30'
                          : 'border-black/10 dark:border-white/10'
                      }`}
                    >
                      <div
                        style={{
                          backgroundColor:
                            account.theme === 'dark' ? wp.darkBg : wp.lightBg,
                        }}
                        className="w-full h-10 rounded-lg border border-black/10 flex items-center justify-center"
                      >
                        {selected && <Check className="w-4 h-4 text-[#1682FB]" />}
                      </div>
                      <span className="block text-[11px] font-medium text-[#0B1220] dark:text-[#EEF4FC] truncate">
                        {wp.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                    Enter is send
                  </div>
                  <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                    Pressing Enter key sends your question
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAccount({ enterToSend: !account.enterToSend })
                  }
                  className={`w-12 h-7 rounded-full transition-colors p-1 cursor-pointer ${
                    account.enterToSend ? 'bg-[#1682FB]' : 'bg-[#7C92AD]/40'
                  }`}
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      account.enterToSend ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-black/5 dark:border-white/10">
                <div>
                  <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                    Read receipts (blue ticks)
                  </div>
                  <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                    Send blue double ticks only when you open & read a chat
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateAccount({ readReceipts: !account.readReceipts })
                  }
                  className={`w-12 h-7 rounded-full transition-colors p-1 cursor-pointer shrink-0 ${
                    account.readReceipts ? 'bg-[#1682FB]' : 'bg-[#7C92AD]/40'
                  }`}
                  aria-label="Toggle read receipts"
                >
                  <div
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      account.readReceipts ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="pt-3 border-t border-black/5 dark:border-white/10 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                      App Font Style
                    </div>
                    <div className="text-[11px] text-[#657A94] dark:text-[#7C92AD]">
                      Choose a font family for chats & the whole app
                    </div>
                  </div>
                  <select
                    value={account.fontSize}
                    onChange={(e) =>
                      onUpdateAccount({ fontSize: e.target.value as FontSizeOption })
                    }
                    className="text-[11px] font-medium bg-white dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] rounded-lg px-2 py-1 border border-black/10 dark:border-white/10"
                    aria-label="Text scale"
                  >
                    <option value="small">Compact</option>
                    <option value="medium">Normal</option>
                    <option value="large">Roomy</option>
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {FONT_STYLE_OPTIONS.map((opt) => {
                    const selected = fontFamily === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          onChangeFontFamily?.(opt.id);
                          flashSaved(`Font changed to ${opt.name}`);
                        }}
                        className={`p-2.5 rounded-xl border text-left cursor-pointer transition-all ${
                          selected
                            ? 'border-[#1682FB] bg-[#1682FB]/12 shadow-sm'
                            : 'border-black/10 dark:border-white/10 bg-white dark:bg-[#233245] hover:border-[#1682FB]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-base font-bold text-[#0B1220] dark:text-[#EEF4FC] leading-none"
                            style={{ fontFamily: opt.css }}
                          >
                            Aa
                          </span>
                          {selected && <Check className="w-3.5 h-3.5 text-[#1682FB] shrink-0" />}
                        </div>
                        <div
                          className="text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate mt-1"
                          style={{ fontFamily: opt.css }}
                        >
                          {opt.name}
                        </div>
                        <div className="text-[10px] text-[#657A94] dark:text-[#7C92AD] truncate">
                          {opt.vibe}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {onExportAllChats && (
                <div className="pt-3 border-t border-black/5 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      onExportAllChats();
                      flashSaved('All chats exported (.json)');
                    }}
                    className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-white dark:bg-[#233245] border border-black/10 dark:border-white/10 text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC] flex items-center justify-center gap-2 hover:border-[#1682FB] cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#1682FB]" />
                    <span>Export All Chats Backup (.json)</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {section === 'notifications' && (
          <div className="p-4 max-w-lg mx-auto space-y-4">
            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
              <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB]">
                Comfortable Language (Kashmiri · Urdu · Hindi · English)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: 'auto', label: 'Auto (All)' },
                    { id: 'kashmiri', label: 'کٲشُر / Kashmiri' },
                    { id: 'urdu', label: 'اردو / Urdu' },
                    { id: 'hindi', label: 'हिन्दी / Hindi' },
                    { id: 'english', label: 'English' },
                  ] as const
                ).map((lang) => (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => {
                      onChangeLanguage(lang.id);
                      flashSaved(`Language: ${lang.label}`);
                    }}
                    className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                      preferredLanguage === lang.id
                        ? 'border-[#1682FB] bg-[#1682FB]/15 text-[#1668C7] dark:text-[#1682FB]'
                        : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    {lang.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB]">
                    MingleWaveChat Assistant Voice Type
                  </div>
                  <div className="text-[11px] text-[#657A94] dark:text-[#7C92AD] mt-0.5">
                    Choose Kashmiri, Naat/Nasheed, Urdu, Hindi, or English voices
                  </div>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (testingVoice) {
                      stopActiveSpeech();
                      setTestingVoice(false);
                      return;
                    }
                    const voiceOpt = getAssistantVoiceOption(assistantVoice);
                    setTestingVoice(true);
                    const result = await speakAssistantText(
                      voiceOpt.sampleText,
                      () => setTestingVoice(false),
                      voiceOpt.language,
                      assistantVoice
                    );
                    if (!result.ok && result.source === 'error') {
                      setTestingVoice(false);
                      flashSaved(result.error || 'Voice preview unavailable');
                    }
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#1682FB] hover:bg-[#008F72] text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{testingVoice ? 'Stop' : 'Test Voice'}</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {ASSISTANT_VOICES.map((voice) => (
                  <button
                    key={voice.id}
                    type="button"
                    onClick={() => {
                      onChangeVoice(voice.id);
                      flashSaved(`Voice: ${voice.label}`);
                    }}
                    className={`min-h-[44px] py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors text-left flex items-center justify-between gap-2 ${
                      assistantVoice === voice.id
                        ? 'border-[#1682FB] bg-[#1682FB]/15 text-[#1668C7] dark:text-[#1682FB]'
                        : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    <span>{voice.label}</span>
                    {assistantVoice === voice.id && <Check className="w-3.5 h-3.5 shrink-0" />}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
              <div className="flex items-start gap-3">
                <Volume2 className="w-5 h-5 text-[#1682FB] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                    Auto-speak Assistant answers
                  </div>
                  <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                    Automatically read MingleWaveChat Assistant replies aloud
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleAutoSpeak}
                className={`w-12 h-7 rounded-full transition-colors p-1 cursor-pointer shrink-0 ${
                  autoSpeak ? 'bg-[#1682FB]' : 'bg-[#7C92AD]/40'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    autoSpeak ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="flex items-center justify-between p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
              <div>
                <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                  Conversation & Call tones
                </div>
                <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                  Play sound for outgoing/incoming messages and calls
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateAccount({
                    notificationsEnabled: !account.notificationsEnabled,
                  })
                }
                className={`w-12 h-7 rounded-full transition-colors p-1 cursor-pointer shrink-0 ${
                  account.notificationsEnabled ? 'bg-[#1682FB]' : 'bg-[#7C92AD]/40'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    account.notificationsEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#1682FB]/10 dark:bg-[#1682FB]/15 border border-[#1682FB]/30 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <Bell className="w-5 h-5 text-[#1668C7] dark:text-[#2AABEE] shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                      Background Push & Lock-Screen Ring
                    </div>
                    <p className="text-xs text-[#4D627B] dark:text-[#9DB2CB] mt-0.5">
                      Receive incoming call ring alerts and message notifications even when MingleWaveChat is closed or your phone screen is off.
                    </p>
                  </div>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                    pushSubscribed
                      ? 'bg-[#2AABEE]/20 text-[#1668C7] dark:text-[#2AABEE]'
                      : pushPermission === 'granted'
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'bg-black/10 dark:bg-white/10 text-[#657A94] dark:text-[#7C92AD]'
                  }`}
                >
                  {pushSubscribed
                    ? 'Active'
                    : pushPermission === 'granted'
                      ? 'Tab Only'
                      : pushPermission === 'denied'
                        ? 'Blocked'
                        : 'Off'}
                </span>
              </div>

              {userPushMsg && (
                <div className="p-2.5 rounded-xl bg-white/80 dark:bg-[#0B1220]/70 text-xs text-[#0B1220] dark:text-[#EEF4FC]">
                  {userPushMsg}
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                {isPushSupported() && (
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={pushSubscribed ? handleDisableUserPush : handleEnableUserPush}
                    className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                      pushSubscribed
                        ? 'bg-white dark:bg-[#17212B] text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/15'
                        : 'bg-[#1682FB] hover:bg-[#008F72] text-white'
                    }`}
                  >
                    {pushBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Bell className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {pushSubscribed ? 'Disable Background Push' : 'Enable Background Push & Ring'}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    if (testingRing) {
                      stopIncomingRingtone();
                      setTestingRing(false);
                      return;
                    }
                    setTestingRing(true);
                    playIncomingRingtone();
                    try {
                      navigator.vibrate?.([400, 200, 400, 200, 400]);
                    } catch {
                      // Ignore vibration restrictions
                    }
                    window.setTimeout(() => {
                      stopIncomingRingtone();
                      setTestingRing(false);
                    }, 3500);
                  }}
                  className="px-3.5 py-2 rounded-full bg-white dark:bg-[#17212B] text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/15 text-xs font-semibold cursor-pointer"
                >
                  {testingRing ? 'Stop Ring Test' : 'Test Ring & Vibrate'}
                </button>

                {pushSubscribed && (
                  <button
                    type="button"
                    disabled={pushBusy}
                    onClick={handleSendUserTestPush}
                    className="px-3.5 py-2 rounded-full bg-white dark:bg-[#17212B] text-[#1668C7] dark:text-[#1682FB] border border-[#1682FB]/30 text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Test Ring & Push
                  </button>
                )}
              </div>
              <p className="text-[11px] text-[#657A94] dark:text-[#7C92AD] leading-relaxed">
                Note: Closed-app / lock-screen push & ring alerts require HTTPS, allowed Notification permission, and the backend push server running with Web Push VAPID keys.
              </p>
            </div>
          </div>
        )}

        {section === 'permissions' && (
          <PermissionsAndApkModal
            isOpen={true}
            onClose={() => setSection('main')}
          />
        )}

        {section === 'storage' && (
          <div className="p-4 max-w-lg mx-auto space-y-4">
            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
              <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB]">
                Storage Usage
              </div>
              <div className="text-2xl font-bold text-[#0B1220] dark:text-[#EEF4FC] tabular-nums">
                {approxKb} KB
              </div>
              <p className="text-xs text-[#657A94] dark:text-[#7C92AD] tabular-nums">
                {totalMessagesCount} messages · {callsCount} calls synced
              </p>
            </div>

            <div className="flex items-center justify-between p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
              <div>
                <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                  Media auto-download
                </div>
                <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                  Automatically load shared photos in chats
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  onUpdateAccount({
                    mediaAutoDownload: !account.mediaAutoDownload,
                  })
                }
                className={`w-12 h-7 rounded-full transition-colors p-1 cursor-pointer ${
                  account.mediaAutoDownload ? 'bg-[#1682FB]' : 'bg-[#7C92AD]/40'
                }`}
              >
                <div
                  className={`w-5 h-5 rounded-full bg-white transition-transform ${
                    account.mediaAutoDownload ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
              <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB]">
                Local Cache & Drafts
              </div>
              <p className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                Clear unsent message drafts stored on this device without deleting any synced chats.
              </p>
              <button
                type="button"
                onClick={() => {
                  try {
                    const keys: string[] = [];
                    for (let i = 0; i < window.localStorage.length; i += 1) {
                      const k = window.localStorage.key(i);
                      if (k && k.startsWith('mw_draft_')) keys.push(k);
                    }
                    keys.forEach((k) => window.localStorage.removeItem(k));
                    flashSaved(
                      keys.length > 0
                        ? `Cleared ${keys.length} saved draft(s)`
                        : 'No local drafts to clear'
                    );
                  } catch {
                    flashSaved('Cache cleared');
                  }
                }}
                className="w-full min-h-[44px] py-2 px-4 rounded-xl bg-white dark:bg-[#233245] border border-black/10 dark:border-white/10 text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC] flex items-center justify-center gap-2 hover:border-[#1682FB] cursor-pointer"
              >
                <Trash2 className="w-4 h-4 text-[#1682FB]" />
                <span>Clear Unsent Message Drafts</span>
              </button>
            </div>
          </div>
        )}

        {section === 'devices' && (
          <div className="p-4 max-w-lg mx-auto space-y-4">
            <div className="p-5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] text-center space-y-3">
              <Laptop className="w-12 h-12 text-[#1682FB] mx-auto" />
              <div className="text-base font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                Use MingleWaveChat on Phone & Tablet
              </div>
              <p className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                Show your QR code or scan another device QR code to sign into MingleWaveChat across phones, tablets, and desktops.
              </p>
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setQrTab('qr')}
                  className="flex-1 min-h-[44px] py-2 px-3 rounded-full bg-[#1682FB] hover:bg-[#008F72] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-4 h-4" />
                  <span>QR Code</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrTab('scan')}
                  className="flex-1 min-h-[44px] py-2 px-3 rounded-full bg-white dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer border border-black/10 dark:border-white/10"
                >
                  <ScanLine className="w-4 h-4 text-[#1682FB]" />
                  <span>Scan QR Code</span>
                </button>
              </div>
            </div>
            <div className="p-4 rounded-2xl border border-black/10 dark:border-white/10 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Laptop className="w-5 h-5 text-[#1682FB]" />
                <div>
                  <div className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                    Current Device Session
                  </div>
                  <div className="text-xs text-[#1682FB]">Active now</div>
                </div>
              </div>
            </div>
          </div>
        )}

        {section === 'starred' && (
          <div className="p-4 max-w-lg mx-auto space-y-2.5">
            {starredMessages.length === 0 ? (
              <div className="py-16 text-center space-y-2">
                <Star className="w-10 h-10 text-[#7C92AD] mx-auto" />
                <p className="text-sm text-[#657A94] dark:text-[#7C92AD]">
                  Tap any message and choose Star to save important answers here.
                </p>
              </div>
            ) : (
              starredMessages.map(({ chatTitle, message }) => (
                <button
                  key={message.messageId}
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenChat(message.chatId);
                  }}
                  className="w-full p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] hover:bg-[#E8ECEF] dark:hover:bg-[#233245] text-left space-y-1 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1668C7] dark:text-[#1682FB]">
                      {message.senderName} · {chatTitle}
                    </span>
                    <span className="text-[#657A94] dark:text-[#7C92AD] tabular-nums">
                      {formatBubbleTime(message.createdAtMs)}
                    </span>
                  </div>
                  <p className="text-sm text-[#0B1220] dark:text-[#EEF4FC] line-clamp-2">
                    {message.text}
                  </p>
                </button>
              ))
            )}
          </div>
        )}

        {section === 'report_bug' && (
          <div className="p-4 max-w-lg mx-auto space-y-5">
            {isAdmin && (
              <div className="p-4 rounded-2xl bg-[#1682FB]/10 dark:bg-[#1682FB]/15 border border-[#1682FB]/30 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <Shield className="w-5 h-5 text-[#1668C7] dark:text-[#2AABEE] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                        Admin Support · {account.email}
                      </div>
                      <p className="text-xs text-[#4D627B] dark:text-[#9DB2CB] mt-0.5">
                        Receive instant background push notifications whenever a user submits a bug report — even when MingleWaveChat is closed.
                      </p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase shrink-0 ${
                      pushSubscribed
                        ? 'bg-[#2AABEE]/20 text-[#1668C7] dark:text-[#2AABEE]'
                        : pushPermission === 'granted'
                          ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          : 'bg-black/10 dark:bg-white/10 text-[#657A94] dark:text-[#7C92AD]'
                    }`}
                  >
                    {pushSubscribed
                      ? 'Background Push On'
                      : pushPermission === 'granted'
                        ? 'Tab Alerts On'
                        : pushPermission === 'denied'
                          ? 'Blocked'
                          : 'Off'}
                  </span>
                </div>

                {pushStatusMsg && (
                  <div className="p-2.5 rounded-xl bg-white/80 dark:bg-[#0B1220]/70 text-xs text-[#0B1220] dark:text-[#EEF4FC]">
                    {pushStatusMsg}
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {isPushSupported() && (
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={
                        pushSubscribed ? handleDisableAdminPush : handleEnableAdminPush
                      }
                      className={`px-3.5 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 ${
                        pushSubscribed
                          ? 'bg-white dark:bg-[#17212B] text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/15'
                          : 'bg-[#1682FB] hover:bg-[#008F72] text-white'
                      }`}
                    >
                      {pushBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Bell className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {pushSubscribed
                          ? 'Disable Background Push'
                          : 'Enable Background Push'}
                      </span>
                    </button>
                  )}

                  {pushSubscribed && (
                    <button
                      type="button"
                      disabled={pushBusy}
                      onClick={handleSendTestPush}
                      className="px-3.5 py-2 rounded-full bg-white dark:bg-[#17212B] text-[#1668C7] dark:text-[#1682FB] border border-[#1682FB]/30 text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Send Test Notification
                    </button>
                  )}
                </div>
              </div>
            )}

            <form
              onSubmit={handleBugSubmit}
              className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#1682FB] flex items-center justify-center shrink-0">
                  <Bug className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                    Report a Bug
                  </h2>
                  <p className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                    Facing an issue? Describe it below and attach an optional screenshot.
                  </p>
                </div>
              </div>

              {bugError && (
                <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
                  {bugError}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  Category
                </label>
                <select
                  value={bugCategory}
                  onChange={(e) => setBugCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                >
                  {BUG_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  Issue Title
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={bugTitle}
                  onChange={(e) => setBugTitle(e.target.value)}
                  placeholder="Short summary of the bug"
                  className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  Description & Steps
                </label>
                <textarea
                  rows={4}
                  required
                  maxLength={1500}
                  value={bugDesc}
                  onChange={(e) => setBugDesc(e.target.value)}
                  placeholder="Explain what happened and what you expected..."
                  className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/10 focus:outline-none focus:ring-2 focus:ring-[#1682FB] resize-none"
                />
              </div>

              <div>
                <input
                  ref={bugImageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleBugScreenshot}
                  className="hidden"
                />
                {bugScreenshot ? (
                  <div className="relative rounded-xl overflow-hidden border border-black/10 dark:border-white/10">
                    <img
                      src={bugScreenshot}
                      alt="Bug screenshot preview"
                      className="w-full max-h-44 object-contain bg-black/5"
                    />
                    <button
                      type="button"
                      onClick={() => setBugScreenshot('')}
                      className="absolute top-2 right-2 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                      aria-label="Remove screenshot"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => bugImageInputRef.current?.click()}
                    className="w-full py-2.5 px-3 rounded-xl border border-dashed border-black/20 dark:border-white/20 text-xs font-medium text-[#4D627B] dark:text-[#9DB2CB] hover:border-[#1682FB] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ImagePlus className="w-4 h-4 text-[#1682FB]" />
                    <span>Attach optional screenshot</span>
                  </button>
                )}
              </div>

              <button
                type="submit"
                disabled={bugSubmitting || !bugTitle.trim() || !bugDesc.trim()}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-full bg-[#1682FB] hover:bg-[#008F72] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
              >
                {bugSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                <span>{bugSubmitting ? 'Submitting...' : 'Submit Bug Report'}</span>
              </button>
            </form>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#1668C7] dark:text-[#1682FB]">
                  {isAdmin
                    ? `All User Bug Reports (${bugReports.length})`
                    : `Your Submitted Reports (${bugReports.length})`}
                </div>
                {isAdmin && (
                  <div className="flex items-center gap-1 bg-[#EFF3F8] dark:bg-[#17212B] p-0.5 rounded-full">
                    {(['open', 'resolved', 'all'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setBugFilter(tab)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold uppercase cursor-pointer ${
                          bugFilter === tab
                            ? 'bg-[#1682FB] text-white'
                            : 'text-[#657A94] dark:text-[#7C92AD]'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {(() => {
                const visibleReports = isAdmin
                  ? bugReports.filter((r) => bugFilter === 'all' || r.status === bugFilter)
                  : bugReports;

                if (visibleReports.length === 0) {
                  return (
                    <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] text-xs text-[#657A94] dark:text-[#7C92AD] text-center">
                      {isAdmin
                        ? `No ${bugFilter === 'all' ? '' : `${bugFilter} `}bug reports right now.`
                        : 'No bug reports submitted yet.'}
                    </div>
                  );
                }

                return visibleReports.map((rep) => (
                  <div
                    key={rep.reportId}
                    className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2 border border-black/5 dark:border-white/5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                        {rep.title}
                      </span>
                      <span
                        className={`text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 uppercase ${
                          rep.status === 'resolved'
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {rep.status}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-[#657A94] dark:text-[#7C92AD]">
                      <span>{rep.category}</span>
                      <span className="tabular-nums">{formatShortTime(rep.createdAtMs)}</span>
                    </div>

                    {isAdmin && (
                      <div className="text-[11px] text-[#1668C7] dark:text-[#1682FB] font-medium truncate">
                        From: {rep.reporterName} ({rep.reporterEmail})
                      </div>
                    )}

                    <p className="text-xs text-[#4D627B] dark:text-[#9DB2CB] whitespace-pre-wrap">
                      {rep.description}
                    </p>

                    {rep.screenshotUrl && (
                      <img
                        src={rep.screenshotUrl}
                        alt={`Screenshot for ${rep.title}`}
                        className="w-full max-h-48 object-contain rounded-xl border border-black/10 dark:border-white/10 bg-black/5"
                      />
                    )}

                    {isAdmin && onUpdateBugStatus && (
                      <div className="pt-1 flex items-center justify-between gap-2 border-t border-black/5 dark:border-white/10">
                        <span className="text-[10px] text-[#657A94] dark:text-[#7C92AD] truncate max-w-[180px]">
                          {rep.deviceInfo || 'Web Browser'}
                        </span>
                        <button
                          type="button"
                          disabled={updatingReportId === rep.reportId}
                          onClick={async () => {
                            setUpdatingReportId(rep.reportId);
                            try {
                              await onUpdateBugStatus(
                                rep.reportId,
                                rep.status === 'open' ? 'resolved' : 'open'
                              );
                            } finally {
                              setUpdatingReportId(null);
                            }
                          }}
                          className="px-3 py-1 rounded-full bg-[#1682FB] hover:bg-[#008F72] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                        >
                          {updatingReportId === rep.reportId
                            ? 'Updating...'
                            : rep.status === 'open'
                              ? 'Mark Resolved'
                              : 'Reopen'}
                        </button>
                      </div>
                    )}
                  </div>
                ));
              })()}
            </div>
          </div>
        )}

        {section === 'help' && (
          <div className="p-4 max-w-lg mx-auto space-y-3">
            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                  Google AI Studio Gemini API Key
                </div>
                {getStoredGeminiApiKey() && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold">
                    Saved
                  </span>
                )}
              </div>
              <p className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                To enable full live Gemini AI (chat, images, songs, websites, vision, voice, translation) on GitHub Pages or static builds, paste your free Google Gemini API key below and tap Save & Verify.
              </p>
              <div className="flex gap-2 pt-1">
                <div className="relative flex-1">
                  <input
                    type={showApiKey ? 'text' : 'password'}
                    value={apiKeyInput}
                    onChange={(e) => {
                      setApiKeyInput(e.target.value);
                      setKeyStatus(null);
                    }}
                    placeholder="Paste Gemini API key (AIza...)"
                    className="w-full pl-3 pr-9 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs font-mono text-[#0B1220] dark:text-white border border-black/10 dark:border-white/10 outline-none focus:border-[#1682FB]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowApiKey((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#657A94] dark:text-[#9DB2CB] cursor-pointer"
                    aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                  >
                    {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <button
                  type="button"
                  disabled={testingApiKey}
                  onClick={async () => {
                    const cleaned = apiKeyInput.trim();
                    setStoredGeminiApiKey(cleaned);
                    setApiKeyInput(cleaned);
                    if (!cleaned) {
                      setKeyStatus({ ok: true, text: 'API Key cleared.' });
                      return;
                    }
                    setTestingApiKey(true);
                    setKeyStatus(null);
                    try {
                      const res = await testGeminiApiKey(cleaned);
                      if (res.ok) {
                        setKeyStatus({
                          ok: true,
                          text: `Connected! Full Gemini AI is live (${res.model}).`,
                        });
                      } else {
                        setKeyStatus({
                          ok: false,
                          text: res.error || 'Key saved, but verification failed.',
                        });
                      }
                    } finally {
                      setTestingApiKey(false);
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#1682FB] hover:bg-[#008F72] disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shrink-0 flex items-center gap-1.5"
                >
                  {testingApiKey ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                  <span>{testingApiKey ? 'Verifying...' : 'Save & Verify'}</span>
                </button>
              </div>
              {keyStatus && (
                <div
                  className={`text-[11px] font-semibold ${
                    keyStatus.ok
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {keyStatus.text}
                </div>
              )}
              <div className="pt-1 flex items-center justify-between gap-2">
                <a
                  href="https://aistudio.google.com/app/apikey"
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-semibold text-[#1682FB] hover:underline inline-flex items-center gap-1"
                >
                  <span>Get free key from Google AI Studio</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                {apiKeyInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setApiKeyInput('');
                      setStoredGeminiApiKey('');
                      setKeyStatus({ ok: true, text: 'API Key removed.' });
                    }}
                    className="text-[11px] font-semibold text-red-500 hover:underline cursor-pointer"
                  >
                    Clear Key
                  </button>
                )}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-1.5">
              <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                MingleWaveChat Assistant
              </div>
              <p className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                Ask any question by text, photo, voice note, or live voice/video call. MingleWaveChat answers every question and speaks responses aloud.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenNexxoraSite}
              className="w-full p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] hover:bg-[#E8ECEF] dark:hover:bg-[#233245] flex items-center justify-between text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <img
                  src={ASSETS.nexxoraLogo}
                  alt="NexxoraMSD logo"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover border border-black/10 dark:border-white/15 shrink-0"
                />
                <div>
                  <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                    NexxoraMSD Website
                  </div>
                  <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                    Open NexxoraMSD showcase & inquiry page
                  </div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-[#1682FB]" />
            </button>
          </div>
        )}
      </div>

      {qrTab !== null && (
        <QrCodeModal
          mode="settings"
          initialTab={qrTab}
          account={account}
          onQrLogin={async (payload) => {
            setQrTab(null);
            await onQrLogin(payload);
          }}
          onClose={() => setQrTab(null)}
        />
      )}
    </div>
  );
};
