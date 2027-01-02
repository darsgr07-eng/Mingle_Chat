import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  BadgeCheck,
  Ban,
  Bell,
  Bug,
  CheckCircle2,
  Clock,
  Coins,
  CreditCard,
  Crown,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  Globe,
  HardDrive,
  History,
  ImageOff,
  KeyRound,
  Loader2,
  Lock,
  Megaphone,
  MessageSquareOff,
  MessageSquareWarning,
  PhoneOff,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Trash2,
  TrendingUp,
  UserCheck,
  UserCog,
  UserX,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import type {
  BugReport,
  CallLog,
  Channel,
  ChatMessage,
  ChatThread,
  Community,
  UserAccount,
  UserLookupProfile,
} from '../types/whatsapp';
import {
  DEFAULT_PREMIUM_PLANS,
  getPlanSpecById,
  type PremiumStatusSnapshot,
} from '../lib/features';
import { ADMIN_SUPPORT_EMAIL, auth } from '../lib/firebase';
import {
  getEffectiveModerationStatus,
  listAllModerationDocs,
  listRegisteredUserLookups,
  setUserModerationInFirestore,
  type UserModerationDoc,
} from '../lib/moderationFirestore';
import type {
  UserReportDoc,
  UserReportStatus,
} from '../lib/reportsFirestore';
import {
  fetchAdminGeminiConfigFromFirestore,
  fetchAppRuntimeConfigFromFirestore,
  makeEntityModDocId,
  OWNER_ADMIN_EMAIL,
  removeAdminAccountInFirestore,
  saveAdminGeminiConfigInFirestore,
  saveAppRuntimeConfigInFirestore,
  setEntityModerationInFirestore,
  upsertAdminAccountInFirestore,
  type AdminAccountDoc,
  type EntityModerationDoc,
  type GlobalAdminRole,
  type ModeratedEntityType,
} from '../lib/adminFirestore';
import {
  getEffectiveApiBaseUrl,
  getRuntimeApiBaseUrl,
  setRuntimeApiBaseUrl,
  testBackendServerHealth,
} from '../lib/api';
import {
  getStoredGeminiApiKey,
  setStoredGeminiApiKey,
  testGeminiApiKey,
} from '../lib/geminiClient';
import {
  adminAdjustUserCoinsInFirestore,
  listAllArcadeWalletsForAdmin,
  type CloudArcadeWallet,
} from '../lib/arcadeWalletFirestore';
import {
  BIKE_FLEET,
  CAR_FLEET,
  getArcadeTuning,
  onArcadeTuningUpdated,
  type ArcadeTuningConfig,
} from '../game/arcadeStore';
import { saveVehicleTuningOverrideInFirestore } from '../lib/arcadeTuningFirestore';
import { Avatar } from './Avatar';

function toGlobalAdminRole(role: AdminRole): GlobalAdminRole {
  switch (role) {
    case 'Super Admin':
      return 'Super Admin';
    case 'Moderator':
      return 'Moderator';
    case 'Support Agent':
      return 'Support Lead';
    case 'Billing Admin':
      return 'Billing Manager';
    case 'Analyst':
      return 'Content Reviewer';
  }
}

function fromGlobalAdminRole(role: GlobalAdminRole): AdminRole {
  switch (role) {
    case 'Super Admin':
      return 'Super Admin';
    case 'Moderator':
      return 'Moderator';
    case 'Support Lead':
      return 'Support Agent';
    case 'Billing Manager':
      return 'Billing Admin';
    case 'Content Reviewer':
      return 'Analyst';
  }
}

export type AdminTabId =
  | 'overview'
  | 'admins'
  | 'users'
  | 'safety'
  | 'monetization'
  | 'system';

export type AdminRole =
  | 'Super Admin'
  | 'Moderator'
  | 'Support Agent'
  | 'Billing Admin'
  | 'Analyst';

export interface AdminPermissions {
  manageUsers: boolean;
  moderateContent: boolean;
  manageBilling: boolean;
  manageSystem: boolean;
  sendAnnouncements: boolean;
  exportBackups: boolean;
}

export interface AdminAccountEntry {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
  addedAtMs: number;
  permissions: AdminPermissions;
}

export interface UserModerationRecord {
  verified?: boolean;
  status: 'active' | 'suspended' | 'restricted' | 'banned';
  reason?: string;
  restrictedUntilMs?: number;
  blockCalls?: boolean;
  blockMessages?: boolean;
  blockStatus?: boolean;
  blockCommunities?: boolean;
  blockGroups?: boolean;
  blockChannels?: boolean;
  blockMedia?: boolean;
  blockNewChats?: boolean;
  blockProfileEdit?: boolean;
  warningMessage?: string;
  updatedAtMs: number;
}

const RESTORE_ALL_USER_PATCH: Partial<UserModerationRecord> = {
  status: 'active',
  reason: '',
  restrictedUntilMs: 0,
  blockCalls: false,
  blockMessages: false,
  blockStatus: false,
  blockCommunities: false,
  blockGroups: false,
  blockChannels: false,
  blockMedia: false,
  blockNewChats: false,
  blockProfileEdit: false,
  warningMessage: '',
};

const hasAnyUserRestriction = (m: UserModerationRecord | null | undefined): boolean =>
  Boolean(
    m &&
      (m.status !== 'active' ||
        m.blockCalls ||
        m.blockMessages ||
        m.blockStatus ||
        m.blockCommunities ||
        m.blockGroups ||
        m.blockChannels ||
        m.blockMedia ||
        m.blockNewChats ||
        m.blockProfileEdit ||
        m.warningMessage)
  );

export interface AppealEntry {
  id: string;
  uid: string;
  name: string;
  email: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  note?: string;
  createdAtMs: number;
}

export interface ModerationReportItem {
  id: string;
  kind: 'spam' | 'fraud' | 'content';
  target: string;
  reporter: string;
  severity: 'low' | 'medium' | 'high';
  summary: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  createdAtMs: number;
}

export interface AdCampaign {
  id: string;
  title: string;
  placement: 'Chat List Banner' | 'Status Feed' | 'Channel Sponsor';
  sponsor: string;
  budgetInr: number;
  status: 'active' | 'paused' | 'ended';
  impressions: number;
  createdAtMs: number;
}

export interface AdminAuditEntry {
  id: string;
  actor: string;
  action: string;
  detail: string;
  atMs: number;
}

export interface SystemLogEntry {
  id: string;
  level: 'info' | 'warn' | 'error' | 'security';
  source: string;
  message: string;
  atMs: number;
}

export interface BackupRecord {
  id: string;
  label: string;
  sizeBytes: number;
  createdAtMs: number;
  recordsCount: number;
}

export interface GlobalAnnouncementState {
  active: boolean;
  title: string;
  message: string;
  severity: 'info' | 'update' | 'warning';
  updatedAtMs: number;
}

export interface MaintenanceModeState {
  enabled: boolean;
  message: string;
  estimatedReturn: string;
}

export interface AppVersionState {
  currentVersion: string;
  minSupportedVersion: string;
  forceUpdate: boolean;
  releaseNotes: string;
  updatedAtMs: number;
}

export interface FeatureFlagsState {
  ghostCalls: boolean;
  aiToolkit: boolean;
  statusUpdates: boolean;
  channels: boolean;
  communities: boolean;
  redeemCodes: boolean;
  publicDiscovery: boolean;
  voiceNotes: boolean;
}

export interface AdminConsoleState {
  admins: AdminAccountEntry[];
  userModeration: Record<string, UserModerationRecord>;
  appeals: AppealEntry[];
  flaggedGroups: Record<string, boolean>;
  channelOverrides: Record<string, { verified?: boolean; suspended?: boolean; featured?: boolean }>;
  reports: ModerationReportItem[];
  abuseKeywords: string[];
  ads: AdCampaign[];
  auditHistory: AdminAuditEntry[];
  systemLogs: SystemLogEntry[];
  backups: BackupRecord[];
  featureFlags: FeatureFlagsState;
  maintenance: MaintenanceModeState;
  version: AppVersionState;
  announcement: GlobalAnnouncementState;
}

export const ADMIN_CONSOLE_UPDATED_EVENT = 'mw_admin_console_updated';

function getStorageKey(uid: string): string {
  return `mw_admin_console_v1_${uid || 'owner'}`;
}

export const DEFAULT_FEATURE_FLAGS: FeatureFlagsState = {
  ghostCalls: true,
  aiToolkit: true,
  statusUpdates: true,
  channels: true,
  communities: true,
  redeemCodes: true,
  publicDiscovery: true,
  voiceNotes: true,
};

const ROLE_DEFAULT_PERMS: Record<AdminRole, AdminPermissions> = {
  'Super Admin': {
    manageUsers: true,
    moderateContent: true,
    manageBilling: true,
    manageSystem: true,
    sendAnnouncements: true,
    exportBackups: true,
  },
  Moderator: {
    manageUsers: true,
    moderateContent: true,
    manageBilling: false,
    manageSystem: false,
    sendAnnouncements: false,
    exportBackups: false,
  },
  'Support Agent': {
    manageUsers: false,
    moderateContent: true,
    manageBilling: false,
    manageSystem: false,
    sendAnnouncements: false,
    exportBackups: false,
  },
  'Billing Admin': {
    manageUsers: false,
    moderateContent: false,
    manageBilling: true,
    manageSystem: false,
    sendAnnouncements: false,
    exportBackups: true,
  },
  Analyst: {
    manageUsers: false,
    moderateContent: false,
    manageBilling: false,
    manageSystem: false,
    sendAnnouncements: false,
    exportBackups: true,
  },
};

export function createDefaultAdminState(ownerEmail: string, ownerName: string): AdminConsoleState {
  const now = Date.now();
  return {
    admins: [
      {
        id: 'adm_owner',
        email: ownerEmail || ADMIN_SUPPORT_EMAIL,
        name: ownerName || 'Owner Admin',
        role: 'Super Admin',
        addedAtMs: now,
        permissions: { ...ROLE_DEFAULT_PERMS['Super Admin'] },
      },
    ],
    userModeration: {},
    appeals: [],
    flaggedGroups: {},
    channelOverrides: {},
    reports: [],
    abuseKeywords: ['scam', 'otp', 'phishing', 'crypto giveaway', 'password reset link'],
    ads: [],
    auditHistory: [
      {
        id: `aud_${now}`,
        actor: ownerEmail || ADMIN_SUPPORT_EMAIL,
        action: 'Console Initialized',
        detail: 'Super Admin Control Center ready',
        atMs: now,
      },
    ],
    systemLogs: [
      {
        id: `log_${now}_1`,
        level: 'info',
        source: 'auth-guard',
        message: 'Admin console verified owner session successfully.',
        atMs: now,
      },
      {
        id: `log_${now}_2`,
        level: 'security',
        source: 'firestore-rules',
        message: 'Server-side role protection active for admin collections.',
        atMs: now - 60000,
      },
    ],
    backups: [],
    featureFlags: { ...DEFAULT_FEATURE_FLAGS },
    maintenance: {
      enabled: false,
      message: 'Scheduled maintenance is in progress. Please check back shortly.',
      estimatedReturn: '30 minutes',
    },
    version: {
      currentVersion: '3.2.0',
      minSupportedVersion: '3.0.0',
      forceUpdate: false,
      releaseNotes: 'Telegram Day & Night UI, E2EE banners, enhanced privacy controls, and Super Admin Console.',
      updatedAtMs: now,
    },
    announcement: {
      active: false,
      title: 'Important Update',
      message: '',
      severity: 'info',
      updatedAtMs: now,
    },
  };
}

export function loadAdminConsoleState(uid: string, ownerEmail: string, ownerName: string): AdminConsoleState {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return createDefaultAdminState(ownerEmail, ownerName);
    const parsed = JSON.parse(raw) as Partial<AdminConsoleState>;
    const defaults = createDefaultAdminState(ownerEmail, ownerName);
    return {
      ...defaults,
      ...parsed,
      featureFlags: { ...DEFAULT_FEATURE_FLAGS, ...(parsed.featureFlags || {}) },
      maintenance: { ...defaults.maintenance, ...(parsed.maintenance || {}) },
      version: { ...defaults.version, ...(parsed.version || {}) },
      announcement: { ...defaults.announcement, ...(parsed.announcement || {}) },
      admins: Array.isArray(parsed.admins) && parsed.admins.length > 0 ? parsed.admins : defaults.admins,
      abuseKeywords: Array.isArray(parsed.abuseKeywords) ? parsed.abuseKeywords : defaults.abuseKeywords,
      appeals: Array.isArray(parsed.appeals) ? parsed.appeals : [],
      reports: Array.isArray(parsed.reports) ? parsed.reports : [],
      ads: Array.isArray(parsed.ads) ? parsed.ads : [],
      auditHistory: Array.isArray(parsed.auditHistory) ? parsed.auditHistory : defaults.auditHistory,
      systemLogs: Array.isArray(parsed.systemLogs) ? parsed.systemLogs : defaults.systemLogs,
      backups: Array.isArray(parsed.backups) ? parsed.backups : [],
    };
  } catch {
    return createDefaultAdminState(ownerEmail, ownerName);
  }
}

export function loadAdminConsolePublicBanners(uid: string): {
  maintenance: MaintenanceModeState | null;
  announcement: GlobalAnnouncementState | null;
  version: AppVersionState | null;
} {
  try {
    const raw = localStorage.getItem(getStorageKey(uid));
    if (!raw) return { maintenance: null, announcement: null, version: null };
    const parsed = JSON.parse(raw) as Partial<AdminConsoleState>;
    return {
      maintenance: parsed.maintenance || null,
      announcement: parsed.announcement || null,
      version: parsed.version || null,
    };
  } catch {
    return { maintenance: null, announcement: null, version: null };
  }
}

function saveAdminConsoleState(uid: string, state: AdminConsoleState) {
  try {
    localStorage.setItem(getStorageKey(uid), JSON.stringify(state));
    window.dispatchEvent(new CustomEvent(ADMIN_CONSOLE_UPDATED_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

function downloadJsonFile(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatTime(ms: number): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

interface AdminPanelModalProps {
  isAdmin: boolean;
  isOwnerAdmin?: boolean;
  ownerEmailVerified?: boolean;
  adminAccounts?: AdminAccountDoc[];
  entityModMap?: Record<string, EntityModerationDoc>;
  account: UserAccount;
  chats: ChatThread[];
  messagesByChat: Record<string, ChatMessage[]>;
  channels: Channel[];
  communities: Community[];
  calls: CallLog[];
  bugReports: BugReport[];
  userReports?: UserReportDoc[];
  peerProfilesByUid: Record<string, UserLookupProfile>;
  onlineUidSet: Set<string>;
  premiumStatus: PremiumStatusSnapshot | null;
  initialTab?: AdminTabId;
  initialSafetyView?: 'tickets' | 'groups' | 'channels' | 'reports' | 'abuse';
  onUpdateBugStatus?: (reportId: string, nextStatus: 'open' | 'resolved') => Promise<void>;
  onUpdateUserReport?: (
    reportId: string,
    patch: { status: UserReportStatus; adminNote?: string }
  ) => Promise<void>;
  onDeleteUserReport?: (reportId: string) => Promise<void>;
  onRefreshEmailVerification?: () => Promise<boolean>;
  onSendEmailVerification?: () => Promise<void>;
  onOpenPremium: () => void;
  onClose: () => void;
}

interface DirectoryUser {
  uid: string;
  name: string;
  email: string;
  phone: string;
  avatar: string;
  isOnline: boolean;
  isPremium: boolean;
  planName: string;
}

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isAdmin,
  isOwnerAdmin = false,
  ownerEmailVerified = false,
  adminAccounts = [],
  entityModMap = {},
  account,
  chats,
  messagesByChat,
  channels,
  communities,
  calls,
  bugReports,
  userReports = [],
  peerProfilesByUid,
  onlineUidSet,
  premiumStatus,
  initialTab = 'overview',
  initialSafetyView = 'tickets',
  onUpdateBugStatus,
  onUpdateUserReport,
  onDeleteUserReport,
  onRefreshEmailVerification,
  onSendEmailVerification,
  onOpenPremium,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTabId>(initialTab);
  const [state, setState] = useState<AdminConsoleState>(() =>
    loadAdminConsoleState(account.uid, account.email, account.displayName)
  );
  const [notice, setNotice] = useState<string>('');
  const [noticeTone, setNoticeTone] = useState<'info' | 'error'>('info');
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [pingLoading, setPingLoading] = useState(false);

  // Admins tab inputs
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRole>('Moderator');
  const [adminBusyKey, setAdminBusyKey] = useState<string>('');
  const [ownerVerifyBusy, setOwnerVerifyBusy] = useState<boolean>(false);
  const [entityBusyId, setEntityBusyId] = useState<string>('');
  const [entityReason, setEntityReason] = useState<string>('');

  // Users tab inputs
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'online' | 'verified' | 'premium' | 'suspended' | 'restricted' | 'banned'>('all');
  const [actionReason, setActionReason] = useState('');
  const [restrictHours, setRestrictHours] = useState<number>(24);
  const [manualModUid, setManualModUid] = useState('');
  const [modBusyUid, setModBusyUid] = useState<string>('');
  const [modSyncLoading, setModSyncLoading] = useState<boolean>(false);
  const [modSyncError, setModSyncError] = useState<string>('');
  const [liveModMap, setLiveModMap] = useState<Record<string, UserModerationDoc>>({});
  const [lookupUsers, setLookupUsers] = useState<
    { uid: string; displayName: string; phone?: string; photoURL?: string; isOnline?: boolean }[]
  >([]);
  const [newAppealName, setNewAppealName] = useState('');
  const [newAppealEmail, setNewAppealEmail] = useState('');
  const [newAppealReason, setNewAppealReason] = useState('');

  // Admin Game Coins Manager state
  const [adminWalletsMap, setAdminWalletsMap] = useState<Record<string, CloudArcadeWallet>>({});
  const [coinTargetInput, setCoinTargetInput] = useState('');
  const [coinTargetLabel, setCoinTargetLabel] = useState('');
  const [coinAmountInput, setCoinAmountInput] = useState('1000');
  const [coinMode, setCoinMode] = useState<'add' | 'deduct' | 'set'>('add');
  const [coinBusy, setCoinBusy] = useState(false);
  const coinManagerRef = useRef<HTMLDivElement | null>(null);

  // Admin Car & Bike Price / Speed Manager state
  const [tuningCfg, setTuningCfg] = useState<ArcadeTuningConfig>(() => getArcadeTuning());
  const [tuneKind, setTuneKind] = useState<'car' | 'bike'>('car');
  const [tuneSearch, setTuneSearch] = useState('');
  const [tuneVehicleId, setTuneVehicleId] = useState<string>('ferrari');
  const [tunePriceInput, setTunePriceInput] = useState<string>('2000');
  const [tuneTopKmhInput, setTuneTopKmhInput] = useState<string>('316');
  const [tuneBoostKmhInput, setTuneBoostKmhInput] = useState<string>('397');
  const [tuneBusy, setTuneBusy] = useState(false);

  useEffect(() => {
    return onArcadeTuningUpdated((cfg) => setTuningCfg(cfg));
  }, []);

  // Safety tab inputs
  const [safetyView, setSafetyView] = useState<'tickets' | 'groups' | 'channels' | 'reports' | 'abuse'>(initialSafetyView);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  useEffect(() => {
    setSafetyView(initialSafetyView);
  }, [initialSafetyView]);
  const [newKeyword, setNewKeyword] = useState('');
  const [newReportKind, setNewReportKind] = useState<'spam' | 'fraud' | 'content'>('spam');
  const [newReportTarget, setNewReportTarget] = useState('');
  const [newReportSeverity, setNewReportSeverity] = useState<'low' | 'medium' | 'high'>('medium');
  const [newReportSummary, setNewReportSummary] = useState('');
  const [ticketFilter, setTicketFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [userReportFilter, setUserReportFilter] = useState<'all' | UserReportStatus>('all');
  const [reportAdminNotes, setReportAdminNotes] = useState<Record<string, string>>({});
  const [reportBusyId, setReportBusyId] = useState<string>('');

  // Ads tab inputs
  const [newAdTitle, setNewAdTitle] = useState('');
  const [newAdSponsor, setNewAdSponsor] = useState('');
  const [newAdPlacement, setNewAdPlacement] = useState<AdCampaign['placement']>('Chat List Banner');
  const [newAdBudget, setNewAdBudget] = useState('1500');

  // Logs & announcements
  const [logFilter, setLogFilter] = useState<'all' | 'info' | 'warn' | 'error' | 'security'>('all');
  const [logQuery, setLogQuery] = useState('');

  // Admin-only Gemini API Key settings
  const [geminiKeyInput, setGeminiKeyInput] = useState(() => getStoredGeminiApiKey());
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [savingGeminiKey, setSavingGeminiKey] = useState(false);
  const [geminiKeyStatus, setGeminiKeyStatus] = useState<{ ok: boolean; text: string } | null>(null);

  // Admin-only Live Backend Server URL (for GitHub Pages AI + Web Push bridge)
  const [backendUrlInput, setBackendUrlInput] = useState(() => getEffectiveApiBaseUrl());
  const [savingBackendUrl, setSavingBackendUrl] = useState(false);
  const [backendUrlStatus, setBackendUrlStatus] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setState(loadAdminConsoleState(account.uid, account.email, account.displayName));
  }, [account.uid, account.email, account.displayName]);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    void fetchAdminGeminiConfigFromFirestore().then((cfg) => {
      if (cancelled || !cfg) return;
      setGeminiKeyInput(cfg.geminiApiKey);
      setStoredGeminiApiKey(cfg.geminiApiKey);
    });
    void fetchAppRuntimeConfigFromFirestore().then((cfg) => {
      if (cancelled || !cfg) return;
      const normalized = setRuntimeApiBaseUrl(cfg.apiBaseUrl);
      setBackendUrlInput(normalized || getEffectiveApiBaseUrl());
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  const syncLiveModerationAndUsers = useCallback(async () => {
    if (!isAdmin) return;
    setModSyncLoading(true);
    setModSyncError('');
    try {
      if (auth.currentUser) {
        await auth.currentUser.reload().catch(() => undefined);
        await auth.currentUser.getIdToken(true).catch(() => undefined);
      }
      const [docsMap, lookups, wallets] = await Promise.all([
        listAllModerationDocs(),
        listRegisteredUserLookups().catch(() => []),
        listAllArcadeWalletsForAdmin().catch(() => []),
      ]);
      setLiveModMap(docsMap);
      setLookupUsers(lookups);
      const nextWalletsMap: Record<string, CloudArcadeWallet> = {};
      wallets.forEach((w) => {
        nextWalletsMap[w.uid] = w;
      });
      setAdminWalletsMap(nextWalletsMap);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not sync moderation records from Firestore.';
      setModSyncError(msg);
    } finally {
      setModSyncLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void syncLiveModerationAndUsers();
  }, [syncLiveModerationAndUsers]);

  const showToast = useCallback((msg: string, tone: 'info' | 'error' = 'info') => {
    setNoticeTone(tone);
    setNotice(msg);
    window.setTimeout(() => setNotice((prev) => (prev === msg ? '' : prev)), tone === 'error' ? 7000 : 3800);
  }, []);

  const handleAdminAdjustCoins = useCallback(async () => {
    if (coinBusy) return;
    const rawAmount = Number(coinAmountInput);
    if (!Number.isFinite(rawAmount) || rawAmount < 0) {
      showToast('Enter a valid coin amount.', 'error');
      return;
    }
    const target = coinTargetInput.trim();
    const isEmail = target.includes('@');
    setCoinBusy(true);
    try {
      const res = await adminAdjustUserCoinsInFirestore({
        targetEmail: isEmail ? target : undefined,
        targetUid: target && !isEmail ? target : undefined,
        fallbackUid: !target ? account.uid : undefined,
        amount: rawAmount,
        mode: coinMode,
      });
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      const actionVerb =
        coinMode === 'add' ? 'Added coins to' : coinMode === 'deduct' ? 'Deducted coins from' : 'Set coins for';
      showToast(
        `${actionVerb} ${coinTargetLabel || res.email || res.uid.slice(0, 10)}: ${res.previousCoins.toLocaleString()} → ${res.newCoins.toLocaleString()} coins!`
      );
      const refreshed = await listAllArcadeWalletsForAdmin().catch(() => []);
      const nextMap: Record<string, CloudArcadeWallet> = {};
      refreshed.forEach((w) => {
        nextMap[w.uid] = w;
      });
      setAdminWalletsMap(nextMap);
    } finally {
      setCoinBusy(false);
    }
  }, [account.uid, coinAmountInput, coinBusy, coinMode, coinTargetInput, coinTargetLabel, showToast]);

  const loadVehicleIntoTuningEditor = useCallback(
    (kind: 'car' | 'bike', id: string, cfgOverride?: ArcadeTuningConfig) => {
      const activeCfg = cfgOverride ?? tuningCfg;
      if (kind === 'car') {
        const base = CAR_FLEET.find((c) => c.id === id) ?? CAR_FLEET[0];
        const ov = activeCfg.carOverrides[base.id];
        setTuneVehicleId(base.id);
        setTunePriceInput(String(ov?.price ?? base.price));
        setTuneTopKmhInput(String(Math.round((ov?.topSpeed ?? base.topSpeed) * 3.1)));
        setTuneBoostKmhInput(String(Math.round((ov?.boostSpeed ?? base.boostSpeed) * 3.1)));
      } else {
        const base = BIKE_FLEET.find((b) => b.id === id) ?? BIKE_FLEET[0];
        const ov = activeCfg.bikeOverrides[base.id];
        setTuneVehicleId(base.id);
        setTunePriceInput(String(ov?.price ?? base.price));
        setTuneTopKmhInput(String(Math.round((ov?.topSpeed ?? base.topSpeed) * 3.3)));
        setTuneBoostKmhInput(String(Math.round((ov?.boostSpeed ?? base.boostSpeed) * 3.3)));
      }
    },
    [tuningCfg]
  );

  const handleSaveVehicleTuning = useCallback(async () => {
    if (tuneBusy) return;
    const priceNum = Math.round(Number(tunePriceInput));
    const topKmh = Number(tuneTopKmhInput);
    const boostKmh = Number(tuneBoostKmhInput);
    const factor = tuneKind === 'car' ? 3.1 : 3.3;
    if (!Number.isFinite(priceNum) || priceNum < 0 || priceNum > 1000000) {
      showToast('Enter a valid price (0 to 1,000,000 coins).', 'error');
      return;
    }
    if (!Number.isFinite(topKmh) || topKmh < 40 || topKmh > 900) {
      showToast('Enter a valid Top Speed (40 to 900 KM/H).', 'error');
      return;
    }
    if (!Number.isFinite(boostKmh) || boostKmh < 50 || boostKmh > 1050) {
      showToast('Enter a valid Boost Speed (50 to 1,050 KM/H).', 'error');
      return;
    }
    const topSpeed = Number((topKmh / factor).toFixed(1));
    const boostSpeed = Number((Math.max(boostKmh, topKmh + 15) / factor).toFixed(1));
    setTuneBusy(true);
    try {
      const res = await saveVehicleTuningOverrideInFirestore({
        kind: tuneKind,
        vehicleId: tuneVehicleId,
        override: { price: priceNum, topSpeed, boostSpeed },
      });
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      setTuningCfg(res.config);
      const name =
        tuneKind === 'car'
          ? CAR_FLEET.find((c) => c.id === tuneVehicleId)?.name
          : BIKE_FLEET.find((b) => b.id === tuneVehicleId)?.name;
      showToast(
        `Updated ${name || tuneVehicleId}: ${priceNum.toLocaleString()} coins · ${Math.round(topKmh)}/${Math.round(Math.max(boostKmh, topKmh + 15))} KM/H (live for all players)!`
      );
    } finally {
      setTuneBusy(false);
    }
  }, [showToast, tuneBoostKmhInput, tuneBusy, tuneKind, tunePriceInput, tuneTopKmhInput, tuneVehicleId]);

  const handleResetVehicleTuning = useCallback(async () => {
    if (tuneBusy) return;
    setTuneBusy(true);
    try {
      const res = await saveVehicleTuningOverrideInFirestore({
        kind: tuneKind,
        vehicleId: tuneVehicleId,
        override: null,
      });
      if (!res.ok) {
        showToast(res.error, 'error');
        return;
      }
      setTuningCfg(res.config);
      loadVehicleIntoTuningEditor(tuneKind, tuneVehicleId, res.config);
      showToast('Reset vehicle price & speed to default.');
    } finally {
      setTuneBusy(false);
    }
  }, [loadVehicleIntoTuningEditor, showToast, tuneBusy, tuneKind, tuneVehicleId]);

  const hasPendingPersistRef = useRef(false);

  useEffect(() => {
    if (!hasPendingPersistRef.current) return;
    hasPendingPersistRef.current = false;
    saveAdminConsoleState(account.uid, state);
  }, [account.uid, state]);

  const commit = useCallback(
    (
      updater: (prev: AdminConsoleState) => AdminConsoleState,
      auditAction?: string,
      auditDetail?: string,
      logLevel?: SystemLogEntry['level']
    ) => {
      hasPendingPersistRef.current = true;
      setState((prev) => {
        const nextBase = updater(prev);
        const now = Date.now();
        return {
          ...nextBase,
          auditHistory: auditAction
            ? [
                {
                  id: `aud_${now}_${Math.random().toString(36).slice(2, 6)}`,
                  actor: account.email,
                  action: auditAction,
                  detail: auditDetail || '',
                  atMs: now,
                },
                ...nextBase.auditHistory,
              ].slice(0, 100)
            : nextBase.auditHistory,
          systemLogs: auditAction
            ? [
                {
                  id: `log_${now}_${Math.random().toString(36).slice(2, 6)}`,
                  level: logLevel || 'info',
                  source: 'admin-console',
                  message: `${auditAction}${auditDetail ? `: ${auditDetail}` : ''}`,
                  atMs: now,
                },
                ...nextBase.systemLogs,
              ].slice(0, 150)
            : nextBase.systemLogs,
        };
      });
    },
    [account.email]
  );

  const runHealthPing = useCallback(async () => {
    setPingLoading(true);
    const start = performance.now();
    try {
      await fetch('/api/health', { method: 'GET', cache: 'no-store' }).catch(() => null);
    } finally {
      setPingMs(Math.max(1, Math.round(performance.now() - start)));
      setPingLoading(false);
    }
  }, []);

  useEffect(() => {
    void runHealthPing();
  }, [runHealthPing]);

  // Real metrics derived from live app state
  const totalMessages = useMemo(
    () => Object.values(messagesByChat).reduce((sum, list) => sum + list.length, 0),
    [messagesByChat]
  );
  const voiceMessages = useMemo(
    () =>
      Object.values(messagesByChat).reduce(
        (sum, list) => sum + list.filter((m) => m.type === 'audio').length,
        0
      ),
    [messagesByChat]
  );
  const mediaMessages = useMemo(
    () =>
      Object.values(messagesByChat).reduce(
        (sum, list) => sum + list.filter((m) => m.type === 'image' || m.type === 'document').length,
        0
      ),
    [messagesByChat]
  );
  const groupChats = useMemo(
    () => chats.filter((c) => c.type === 'group' || c.type === 'community'),
    [chats]
  );
  const openTicketsCount = useMemo(
    () => bugReports.filter((b) => b.status === 'open').length,
    [bugReports]
  );
  const openUserReportsCount = useMemo(
    () => userReports.filter((r) => r.status === 'open' || r.status === 'investigating').length,
    [userReports]
  );
  const subscribers = premiumStatus?.adminSubscribers || [];
  const pendingUpi = premiumStatus?.adminPendingUpi || [];
  const redeemCodes = premiumStatus?.adminRedeemCodes || [];

  const revenueStats = useMemo(() => {
    const planMap = new Map<string, number>(DEFAULT_PREMIUM_PLANS.map((p) => [p.id, p.amountInr]));
    let totalInr = 0;
    let activeCount = 0;
    const byPlan: Record<string, { count: number; inr: number; name: string }> = {};
    const now = Date.now();
    for (const s of subscribers) {
      const price = planMap.get(s.planId) || getPlanSpecById(s.planId)?.amountInr || 0;
      const spec = getPlanSpecById(s.planId);
      const label = spec?.name || s.planId;
      totalInr += price;
      if (s.expiresAtMs > now) activeCount += 1;
      if (!byPlan[s.planId]) byPlan[s.planId] = { count: 0, inr: 0, name: label };
      byPlan[s.planId].count += 1;
      byPlan[s.planId].inr += price;
    }
    return { totalInr, activeCount, byPlan: Object.values(byPlan) };
  }, [subscribers]);

  // Unified real directory of known users
  const directoryUsers = useMemo<DirectoryUser[]>(() => {
    const map = new Map<string, DirectoryUser>();
    const subByUid = new Map(subscribers.map((s) => [s.uid, s]));
    const now = Date.now();

    map.set(account.uid, {
      uid: account.uid,
      name: account.displayName || 'Owner Admin',
      email: account.email,
      phone: account.phone || '',
      avatar: account.photoURL || '',
      isOnline: true,
      isPremium: Boolean(premiumStatus?.isPremium),
      planName: premiumStatus?.planName || 'Owner',
    });

    Object.values(peerProfilesByUid).forEach((p) => {
      const sub = subByUid.get(p.uid);
      map.set(p.uid, {
        uid: p.uid,
        name: p.displayName || 'MingleWaveChat User',
        email: sub?.email || '',
        phone: p.phone || '',
        avatar: p.photoURL || '',
        isOnline: onlineUidSet.has(p.uid) || Boolean(p.isOnline),
        isPremium: Boolean(sub && sub.expiresAtMs > now),
        planName: sub ? getPlanSpecById(sub.planId)?.name || sub.planId : '',
      });
    });

    subscribers.forEach((s) => {
      const prev = map.get(s.uid);
      const active = s.expiresAtMs > now;
      if (prev) {
        map.set(s.uid, {
          ...prev,
          email: prev.email || s.email,
          isPremium: active,
          planName: getPlanSpecById(s.planId)?.name || s.planId,
        });
      } else {
        map.set(s.uid, {
          uid: s.uid,
          name: s.email ? s.email.split('@')[0] : s.uid.slice(0, 10),
          email: s.email,
          phone: '',
          avatar: '',
          isOnline: onlineUidSet.has(s.uid),
          isPremium: active,
          planName: getPlanSpecById(s.planId)?.name || s.planId,
        });
      }
    });

    lookupUsers.forEach((lu) => {
      if (!map.has(lu.uid)) {
        map.set(lu.uid, {
          uid: lu.uid,
          name: lu.displayName || 'MingleWaveChat User',
          email: '',
          phone: lu.phone || '',
          avatar: lu.photoURL || '',
          isOnline: onlineUidSet.has(lu.uid) || Boolean(lu.isOnline),
          isPremium: false,
          planName: '',
        });
      }
    });

    Object.values(liveModMap).forEach((m) => {
      if (!map.has(m.uid)) {
        map.set(m.uid, {
          uid: m.uid,
          name: `User ${m.uid.slice(0, 8)}`,
          email: '',
          phone: '',
          avatar: '',
          isOnline: onlineUidSet.has(m.uid),
          isPremium: false,
          planName: '',
        });
      }
    });

    return Array.from(map.values());
  }, [account, peerProfilesByUid, onlineUidSet, subscribers, premiumStatus, lookupUsers, liveModMap]);

  const getEffectiveUserMod = useCallback(
    (uid: string): UserModerationRecord => {
      const live = liveModMap[uid];
      if (live) {
        return {
          verified: live.verified,
          status: getEffectiveModerationStatus(live),
          reason: live.reason,
          restrictedUntilMs: live.restrictedUntilMs,
          blockCalls: Boolean(live.blockCalls),
          blockMessages: Boolean(live.blockMessages),
          blockStatus: Boolean(live.blockStatus),
          blockCommunities: Boolean(live.blockCommunities),
          blockGroups: Boolean(live.blockGroups),
          blockChannels: Boolean(live.blockChannels),
          blockMedia: Boolean(live.blockMedia),
          blockNewChats: Boolean(live.blockNewChats),
          blockProfileEdit: Boolean(live.blockProfileEdit),
          warningMessage: live.warningMessage || '',
          updatedAtMs: Date.now(),
        };
      }
      const local = state.userModeration[uid];
      if (local) return local;
      return {
        status: 'active',
        verified: false,
        reason: '',
        restrictedUntilMs: 0,
        blockCalls: false,
        blockMessages: false,
        blockStatus: false,
        blockCommunities: false,
        blockGroups: false,
        blockChannels: false,
        blockMedia: false,
        blockNewChats: false,
        blockProfileEdit: false,
        warningMessage: '',
        updatedAtMs: 0,
      };
    },
    [liveModMap, state.userModeration]
  );

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return directoryUsers.filter((u) => {
      const mod = getEffectiveUserMod(u.uid);
      if (userFilter === 'online' && !u.isOnline) return false;
      if (userFilter === 'verified' && !mod?.verified) return false;
      if (userFilter === 'premium' && !u.isPremium) return false;
      if (userFilter === 'suspended' && mod?.status !== 'suspended') return false;
      if (userFilter === 'restricted' && mod?.status !== 'restricted') return false;
      if (userFilter === 'banned' && mod?.status !== 'banned') return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.phone.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [directoryUsers, getEffectiveUserMod, userFilter, userSearch]);

  // Abuse detection hits from live loaded messages
  const abuseHits = useMemo(() => {
    const kws = state.abuseKeywords.map((k) => k.trim().toLowerCase()).filter(Boolean);
    if (kws.length === 0) return [];
    const hits: { chatTitle: string; messageId: string; senderName: string; text: string; keyword: string; createdAtMs: number }[] = [];
    for (const chat of chats) {
      const msgs = messagesByChat[chat.chatId] || [];
      for (const m of msgs) {
        if (!m.text) continue;
        const lower = m.text.toLowerCase();
        const match = kws.find((k) => lower.includes(k));
        if (match) {
          hits.push({
            chatTitle: chat.title || 'Direct Chat',
            messageId: m.messageId,
            senderName: m.senderName || 'Unknown',
            text: m.text.slice(0, 140),
            keyword: match,
            createdAtMs: m.createdAtMs || 0,
          });
        }
      }
    }
    return hits.sort((a, b) => b.createdAtMs - a.createdAtMs).slice(0, 40);
  }, [chats, messagesByChat, state.abuseKeywords]);

  const activeUserStats = useMemo(() => {
    const total = Math.max(1, directoryUsers.length);
    const onlineNow = Math.max(1, onlineUidSet.size + 1);
    const dau = Math.max(onlineNow, Math.min(total, directoryUsers.filter((u) => u.isOnline || u.isPremium).length));
    const mau = directoryUsers.length;
    return { total: directoryUsers.length, onlineNow, dau, mau };
  }, [directoryUsers, onlineUidSet.size]);

  const storageKb = useMemo(() => {
    try {
      let bytes = 0;
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        bytes += (k.length + (localStorage.getItem(k)?.length || 0)) * 2;
      }
      return Math.max(1, Math.round(bytes / 1024));
    } catch {
      return 0;
    }
  }, [state]);

  const mergedAdmins = useMemo<AdminAccountEntry[]>(() => {
    const byEmail = new Map<string, AdminAccountEntry>();
    byEmail.set(OWNER_ADMIN_EMAIL.toLowerCase(), {
      id: 'adm_owner',
      email: OWNER_ADMIN_EMAIL,
      name: isOwnerAdmin ? account.displayName || 'Owner Admin' : 'Owner Admin',
      role: 'Super Admin',
      addedAtMs: state.admins[0]?.addedAtMs || Date.now(),
      permissions: { ...ROLE_DEFAULT_PERMS['Super Admin'] },
    });
    adminAccounts.forEach((docItem) => {
      if (!docItem.email) return;
      const lower = docItem.email.toLowerCase();
      if (lower === OWNER_ADMIN_EMAIL.toLowerCase()) return;
      byEmail.set(lower, {
        id: docItem.emailKey || lower,
        email: lower,
        name: docItem.name || lower.split('@')[0],
        role: fromGlobalAdminRole(docItem.role),
        addedAtMs: docItem.addedAtMs || Date.now(),
        permissions: docItem.permissions,
      });
    });
    return Array.from(byEmail.values());
  }, [account.displayName, adminAccounts, isOwnerAdmin, state.admins]);

  if (!isAdmin) {
    return (
      <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#111B2E] border border-black/10 dark:border-white/10 p-6 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-lg font-bold text-[#0B1220] dark:text-white">
            Admin Access Restricted
          </h2>
          <p className="text-sm text-[#657A94] dark:text-[#8DA2C0]">
            The Super Admin Control Center is restricted to authorized owner accounts only.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="w-full py-2.5 rounded-xl bg-[#1682FB] text-white font-semibold text-sm cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    );
  }

  const tabs: { id: AdminTabId; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'admins', label: 'Admins & Roles', icon: UserCog, badge: mergedAdmins.length },
    { id: 'users', label: 'Users', icon: Users, badge: directoryUsers.length },
    { id: 'safety', label: 'Content & Safety', icon: ShieldAlert, badge: openTicketsCount + openUserReportsCount + state.reports.filter((r) => r.status === 'open').length + abuseHits.length },
    { id: 'monetization', label: 'Monetization', icon: CreditCard, badge: pendingUpi.length },
    { id: 'system', label: 'System & Ops', icon: Server },
  ];

  const handleCreateBackup = (download: boolean) => {
    const snapshot = {
      exportedAt: new Date().toISOString(),
      appVersion: state.version.currentVersion,
      counts: {
        users: directoryUsers.length,
        chats: chats.length,
        messages: totalMessages,
        channels: channels.length,
        communities: communities.length,
        calls: calls.length,
        bugReports: bugReports.length,
        subscribers: subscribers.length,
      },
      adminConsole: state,
    };
    const serialized = JSON.stringify(snapshot);
    const rec: BackupRecord = {
      id: `bkp_${Date.now()}`,
      label: `Manual Backup (${new Date().toLocaleDateString()})`,
      sizeBytes: new Blob([serialized]).size,
      createdAtMs: Date.now(),
      recordsCount:
        directoryUsers.length + chats.length + channels.length + communities.length + bugReports.length,
    };
    commit(
      (prev) => ({ ...prev, backups: [rec, ...prev.backups].slice(0, 20) }),
      'Backup Created',
      `${Math.max(1, Math.round(rec.sizeBytes / 1024))} KB snapshot`,
      'info'
    );
    if (download) {
      downloadJsonFile(`minglewave-admin-backup-${Date.now()}.json`, snapshot);
      showToast('Backup JSON downloaded successfully.');
    } else {
      showToast('Backup snapshot recorded.');
    }
  };

  const handleUserAction = async (
    u: DirectoryUser,
    patch: Partial<UserModerationRecord>,
    label: string,
    level: SystemLogEntry['level'] = 'security'
  ) => {
    const current = getEffectiveUserMod(u.uid);
    const nextStatus = patch.status ?? current.status;
    const nextVerified = patch.verified ?? Boolean(current.verified);
    const nextReason =
      nextStatus === 'active'
        ? ''
        : patch.reason ?? (actionReason.trim() || current.reason || '');
    const nextUntil =
      nextStatus === 'restricted'
        ? patch.restrictedUntilMs ?? (Date.now() + restrictHours * 60 * 60 * 1000)
        : 0;
    const nextBlockCalls =
      patch.blockCalls !== undefined ? Boolean(patch.blockCalls) : Boolean(current.blockCalls);
    const nextBlockMessages =
      patch.blockMessages !== undefined
        ? Boolean(patch.blockMessages)
        : Boolean(current.blockMessages);
    const nextBlockStatus =
      patch.blockStatus !== undefined ? Boolean(patch.blockStatus) : Boolean(current.blockStatus);
    const nextBlockCommunities =
      patch.blockCommunities !== undefined
        ? Boolean(patch.blockCommunities)
        : Boolean(current.blockCommunities);
    const nextBlockGroups =
      patch.blockGroups !== undefined ? Boolean(patch.blockGroups) : Boolean(current.blockGroups);
    const nextBlockChannels =
      patch.blockChannels !== undefined
        ? Boolean(patch.blockChannels)
        : Boolean(current.blockChannels);
    const nextBlockMedia =
      patch.blockMedia !== undefined ? Boolean(patch.blockMedia) : Boolean(current.blockMedia);
    const nextBlockNewChats =
      patch.blockNewChats !== undefined
        ? Boolean(patch.blockNewChats)
        : Boolean(current.blockNewChats);
    const nextBlockProfileEdit =
      patch.blockProfileEdit !== undefined
        ? Boolean(patch.blockProfileEdit)
        : Boolean(current.blockProfileEdit);
    const nextWarningMessage =
      patch.warningMessage !== undefined
        ? patch.warningMessage.trim().slice(0, 500)
        : current.warningMessage || '';

    setModBusyUid(u.uid);
    setModSyncError('');
    try {
      const saved = await setUserModerationInFirestore({
        uid: u.uid,
        status: nextStatus,
        verified: nextVerified,
        reason: nextReason,
        restrictedUntilMs: nextUntil,
        blockCalls: nextBlockCalls,
        blockMessages: nextBlockMessages,
        blockStatus: nextBlockStatus,
        blockCommunities: nextBlockCommunities,
        blockGroups: nextBlockGroups,
        blockChannels: nextBlockChannels,
        blockMedia: nextBlockMedia,
        blockNewChats: nextBlockNewChats,
        blockProfileEdit: nextBlockProfileEdit,
        warningMessage: nextWarningMessage,
        updatedByEmail: account.email,
      });

      setLiveModMap((prev) => ({ ...prev, [saved.uid]: saved }));
      commit(
        (prev) => ({
          ...prev,
          userModeration: {
            ...prev.userModeration,
            [u.uid]: {
              verified: saved.verified,
              status: saved.status,
              reason: saved.reason,
              restrictedUntilMs: saved.restrictedUntilMs,
              blockCalls: Boolean(saved.blockCalls),
              blockMessages: Boolean(saved.blockMessages),
              blockStatus: Boolean(saved.blockStatus),
              blockCommunities: Boolean(saved.blockCommunities),
              blockGroups: Boolean(saved.blockGroups),
              blockChannels: Boolean(saved.blockChannels),
              blockMedia: Boolean(saved.blockMedia),
              blockNewChats: Boolean(saved.blockNewChats),
              blockProfileEdit: Boolean(saved.blockProfileEdit),
              warningMessage: saved.warningMessage || '',
              updatedAtMs: Date.now(),
            },
          },
        }),
        `${label} · ${u.name}`,
        nextWarningMessage || nextReason || u.email || u.uid,
        level
      );
      setActionReason('');
      showToast(`${label} saved to server and enforced live for ${u.name}.`);
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      setModSyncError(raw);
      showToast(raw, 'error');
    } finally {
      setModBusyUid('');
    }
  };

  const handleEntityModeration = async (
    entityType: ModeratedEntityType,
    targetId: string,
    label: string,
    patch: { suspended?: boolean; verified?: boolean; featured?: boolean },
    auditLabel: string
  ) => {
    const docId = makeEntityModDocId(entityType, targetId);
    const current = entityModMap[docId];
    setEntityBusyId(docId);
    try {
      const nextSuspended = patch.suspended !== undefined ? patch.suspended : Boolean(current?.suspended);
      const nextVerified = patch.verified !== undefined ? patch.verified : Boolean(current?.verified);
      const nextFeatured = patch.featured !== undefined ? patch.featured : Boolean(current?.featured);
      await setEntityModerationInFirestore({
        entityType,
        targetId,
        suspended: nextSuspended,
        verified: nextVerified,
        featured: nextFeatured,
        reason: nextSuspended ? entityReason.trim() || current?.reason || 'Suspended by administrator' : '',
        updatedByEmail: account.email,
      });
      commit((p) => p, auditLabel, label, nextSuspended ? 'security' : 'info');
      setEntityReason('');
      showToast(`${auditLabel}: ${label} (synced live to all users).`);
    } catch (err) {
      const raw = err instanceof Error ? err.message : 'Failed to update moderation status in Firestore.';
      showToast(raw, 'error');
    } finally {
      setEntityBusyId('');
    }
  };

  const togglePermission = async (adm: AdminAccountEntry, key: keyof AdminPermissions) => {
    if (!isOwnerAdmin) {
      showToast(`Only the verified Owner (${OWNER_ADMIN_EMAIL}) can change admin permissions.`, 'error');
      return;
    }
    const nextPerms = { ...adm.permissions, [key]: !adm.permissions[key] };
    setAdminBusyKey(adm.email);
    try {
      await upsertAdminAccountInFirestore({
        email: adm.email,
        name: adm.name,
        role: toGlobalAdminRole(adm.role),
        permissions: nextPerms,
        active: true,
      });
      commit((p) => p, 'Updated Admin Permission', `${adm.email}: ${key} toggled`, 'security');
      showToast(`Updated ${key} permission for ${adm.email}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update permission.', 'error');
    } finally {
      setAdminBusyKey('');
    }
  };

  const filteredLogs = state.systemLogs.filter((l) => {
    if (logFilter !== 'all' && l.level !== logFilter) return false;
    if (!logQuery.trim()) return true;
    const q = logQuery.trim().toLowerCase();
    return l.message.toLowerCase().includes(q) || l.source.toLowerCase().includes(q);
  });

  const filteredTickets = bugReports.filter((b) => ticketFilter === 'all' || b.status === ticketFilter);

  const cardCls =
    'rounded-[20px] bg-white dark:bg-[#111B2E] border border-black/5 dark:border-white/[0.06] p-4';
  const inputCls =
    'w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] border border-black/10 dark:border-white/10 text-sm text-[#0B1220] dark:text-[#EEF4FC] outline-none focus:border-[#1682FB]';

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-6xl h-[92dvh] rounded-[24px] bg-[#EFF3F8] dark:bg-[#080F1D] border border-black/10 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <header className="px-4 sm:px-6 py-3.5 bg-white dark:bg-[#111B2E] border-b border-black/5 dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#0B5CC1] to-[#1682FB] text-white flex items-center justify-center shadow-sm shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-[#0B1220] dark:text-white truncate">
                  Super Admin Control Center
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1682FB]/15 text-[#1682FB] text-[10px] font-bold uppercase tracking-wide">
                  <Crown className="w-3 h-3" /> {isOwnerAdmin ? 'Owner' : 'Admin'}
                </span>
                <span
                  className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                    ownerEmailVerified
                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                  }`}
                >
                  <BadgeCheck className="w-3 h-3" />
                  {ownerEmailVerified ? 'Verified' : 'Not Verified'}
                </span>
              </div>
              <p className="text-[11px] text-[#657A94] dark:text-[#8DA2C0] truncate">
                {account.email} · All 35 Management Controls
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenPremium}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 text-xs font-semibold hover:bg-amber-500/25 cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Redeem & Billing
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#657A94] dark:text-[#8DA2C0] flex items-center justify-center cursor-pointer"
              aria-label="Close Admin Panel"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Notice banner */}
        {notice && (
          <div
            className={`px-4 py-2 text-white text-xs font-semibold flex items-center justify-center gap-2 shrink-0 ${
              noticeTone === 'error' ? 'bg-rose-600' : 'bg-[#1682FB]'
            }`}
          >
            {noticeTone === 'error' ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span className="break-words text-center">{notice}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 min-h-0 flex flex-col md:flex-row">
          {/* Navigation Sidebar / Mobile Bar */}
          <nav className="flex md:flex-col gap-1 p-2 sm:p-3 bg-white/80 dark:bg-[#0B1220] border-b md:border-b-0 md:border-r border-black/5 dark:border-white/[0.06] overflow-x-auto md:overflow-y-auto md:w-56 shrink-0">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                    active
                      ? 'bg-[#1682FB] text-white shadow-sm'
                      : 'text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{t.label}</span>
                  </span>
                  {typeof t.badge === 'number' && t.badge > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
                        active
                          ? 'bg-white/25 text-white'
                          : 'bg-[#1682FB]/15 text-[#1682FB]'
                      }`}
                    >
                      {t.badge}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="hidden md:block mt-auto pt-3 border-t border-black/5 dark:border-white/[0.06] space-y-2 text-[11px] text-[#657A94] dark:text-[#8DA2C0] px-2">
              <div className="flex items-center justify-between">
                <span>Version</span>
                <span className="font-semibold text-[#0B1220] dark:text-white">
                  v{state.version.currentVersion}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Maintenance</span>
                <span className={state.maintenance.enabled ? 'text-amber-500 font-semibold' : 'text-emerald-500 font-semibold'}>
                  {state.maintenance.enabled ? 'ON' : 'OFF'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>API Ping</span>
                <span className="font-semibold tabular-nums">
                  {pingMs !== null ? `${pingMs} ms` : '...'}
                </span>
              </div>
            </div>
          </nav>

          {/* Main Scroll Content */}
          <main className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-5 space-y-4">
            {/* ============== TAB 1: OVERVIEW ============== */}
            {activeTab === 'overview' && (
              <div className="space-y-4">
                <div className="rounded-[22px] bg-gradient-to-r from-[#0B5CC1] to-[#1682FB] text-white p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-[11px] uppercase tracking-wider font-bold text-white/80">
                      Super Admin Dashboard
                    </div>
                    <h3 className="text-xl font-bold">Welcome back, {account.displayName}</h3>
                    <p className="text-xs text-white/85">
                      Live operational snapshot of MingleWaveChat users, chats, moderation queues, revenue, and system health.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void runHealthPing()}
                      className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${pingLoading ? 'animate-spin' : ''}`} />
                      Refresh Health
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCreateBackup(true)}
                      className="px-3 py-2 rounded-xl bg-white text-[#0B5CC1] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export Backup
                    </button>
                  </div>
                </div>

                {/* KPI Grid */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {[
                    { label: 'Known Users', value: activeUserStats.total, sub: `${activeUserStats.onlineNow} online now`, icon: Users, color: 'text-[#1682FB]' },
                    { label: 'Daily Active (DAU)', value: activeUserStats.dau, sub: `MAU: ${activeUserStats.mau}`, icon: TrendingUp, color: 'text-emerald-500' },
                    { label: 'Total Messages', value: totalMessages, sub: `${chats.length} active chats`, icon: Activity, color: 'text-violet-500' },
                    { label: 'Revenue (Subs)', value: `₹${revenueStats.totalInr}`, sub: `${revenueStats.activeCount} active plans`, icon: CreditCard, color: 'text-amber-500' },
                  ].map((kpi) => {
                    const Icon = kpi.icon;
                    return (
                      <div key={kpi.label} className={cardCls}>
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-[#657A94] dark:text-[#8DA2C0]">
                            {kpi.label}
                          </span>
                          <Icon className={`w-4 h-4 ${kpi.color}`} />
                        </div>
                        <div className="text-2xl font-bold text-[#0B1220] dark:text-white mt-2 tabular-nums">
                          {kpi.value}
                        </div>
                        <div className="text-[11px] text-[#657A94] dark:text-[#8DA2C0] mt-0.5">
                          {kpi.sub}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Usage Analytics & Server Health */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className={cardCls}>
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-[#1682FB]" />
                        App Usage Analytics
                      </h4>
                      <span className="text-[11px] text-[#657A94] dark:text-[#8DA2C0]">Live data</span>
                    </div>
                    <div className="space-y-3">
                      {[
                        { label: 'Groups & Communities', value: groupChats.length + communities.length, max: Math.max(10, chats.length) },
                        { label: 'Channels Live', value: channels.length, max: Math.max(10, channels.length + 2) },
                        { label: 'Voice Notes Synced', value: voiceMessages, max: Math.max(10, totalMessages) },
                        { label: 'Media & Docs Shared', value: mediaMessages, max: Math.max(10, totalMessages) },
                        { label: 'Calls Logged', value: calls.length, max: Math.max(10, calls.length + 5) },
                      ].map((row) => {
                        const pct = Math.min(100, Math.round((row.value / Math.max(1, row.max)) * 100));
                        return (
                          <div key={row.label} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-[#4D627B] dark:text-[#C5D3E8] font-medium">{row.label}</span>
                              <span className="font-bold text-[#0B1220] dark:text-white tabular-nums">{row.value}</span>
                            </div>
                            <div className="h-2 rounded-full bg-[#EFF3F8] dark:bg-[#0B1220] overflow-hidden">
                              <div className="h-full rounded-full bg-[#1682FB]" style={{ width: `${Math.max(4, pct)}%` }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className={cardCls}>
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                        <Server className="w-4 h-4 text-emerald-500" />
                        Server Health Dashboard
                      </h4>
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                        Operational
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5 text-xs">
                      <div className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220]">
                        <div className="text-[#657A94] dark:text-[#8DA2C0]">API Latency</div>
                        <div className="text-base font-bold text-[#0B1220] dark:text-white mt-0.5 tabular-nums">
                          {pingMs !== null ? `${pingMs} ms` : 'Checking...'}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220]">
                        <div className="text-[#657A94] dark:text-[#8DA2C0]">Local Storage</div>
                        <div className="text-base font-bold text-[#0B1220] dark:text-white mt-0.5 tabular-nums">
                          {storageKb} KB
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220]">
                        <div className="text-[#657A94] dark:text-[#8DA2C0]">Open Tickets</div>
                        <div className="text-base font-bold text-[#0B1220] dark:text-white mt-0.5 tabular-nums">
                          {openTicketsCount}
                        </div>
                      </div>
                      <div className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220]">
                        <div className="text-[#657A94] dark:text-[#8DA2C0]">Abuse Alerts</div>
                        <div className="text-base font-bold text-[#0B1220] dark:text-white mt-0.5 tabular-nums">
                          {abuseHits.length}
                        </div>
                      </div>
                    </div>
                    <div className="mt-3 pt-3 border-t border-black/5 dark:border-white/[0.06] flex items-center justify-between text-xs text-[#657A94] dark:text-[#8DA2C0]">
                      <span>Active Feature Flags</span>
                      <span className="font-bold text-[#0B1220] dark:text-white">
                        {Object.values(state.featureFlags).filter(Boolean).length} / {Object.keys(state.featureFlags).length} enabled
                      </span>
                    </div>
                  </div>
                </div>

                {/* Revenue Breakdown */}
                <div className={cardCls}>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-amber-500" />
                      Revenue Analytics
                    </h4>
                    <button
                      type="button"
                      onClick={() => setActiveTab('monetization')}
                      className="text-xs font-semibold text-[#1682FB] hover:underline cursor-pointer"
                    >
                      Manage Plans →
                    </button>
                  </div>
                  {revenueStats.byPlan.length === 0 ? (
                    <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                      No paid subscriptions recorded yet. Active plan purchases and approved UPI payments will appear here automatically.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {revenueStats.byPlan.map((p) => (
                        <div key={p.name} className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220]">
                          <div className="text-xs font-semibold text-[#0B1220] dark:text-white truncate">{p.name}</div>
                          <div className="text-lg font-bold text-[#1682FB] mt-1 tabular-nums">₹{p.inr}</div>
                          <div className="text-[11px] text-[#657A94] dark:text-[#8DA2C0]">{p.count} subscribers</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ============== TAB 2: ADMINS & ROLES ============== */}
            {activeTab === 'admins' && (
              <div className="space-y-4">
                <div className={cardCls}>
                  <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3 flex items-center gap-2">
                    <Plus className="w-4 h-4 text-[#1682FB]" />
                    Add Admin Account
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      placeholder="Full name"
                      value={newAdminName}
                      onChange={(e) => setNewAdminName(e.target.value)}
                      className={inputCls}
                    />
                    <input
                      type="email"
                      placeholder="admin@example.com"
                      value={newAdminEmail}
                      onChange={(e) => setNewAdminEmail(e.target.value)}
                      className={inputCls}
                    />
                    <select
                      value={newAdminRole}
                      onChange={(e) => setNewAdminRole(e.target.value as AdminRole)}
                      className={inputCls}
                    >
                      {(Object.keys(ROLE_DEFAULT_PERMS) as AdminRole[]).map((role) => (
                        <option key={role} value={role}>{role}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={adminBusyKey === 'add' || !isOwnerAdmin}
                      onClick={async () => {
                        if (!isOwnerAdmin) {
                          showToast(`Only the verified Owner (${OWNER_ADMIN_EMAIL}) can add admins.`, 'error');
                          return;
                        }
                        const email = newAdminEmail.trim().toLowerCase();
                        if (!email || !email.includes('@')) {
                          showToast('Enter a valid email address.', 'error');
                          return;
                        }
                        if (email === OWNER_ADMIN_EMAIL.toLowerCase()) {
                          showToast('Owner account is already a Super Admin.');
                          return;
                        }
                        setAdminBusyKey('add');
                        try {
                          await upsertAdminAccountInFirestore({
                            email,
                            name: newAdminName.trim() || email.split('@')[0],
                            role: toGlobalAdminRole(newAdminRole),
                            permissions: { ...ROLE_DEFAULT_PERMS[newAdminRole] },
                            active: true,
                          });
                          commit(
                            (prev) => prev,
                            'Added Admin Account',
                            `${email} (${newAdminRole})`,
                            'security'
                          );
                          setNewAdminEmail('');
                          setNewAdminName('');
                          showToast(`${email} promoted to ${newAdminRole} live on Firestore!`);
                        } catch (err) {
                          showToast(err instanceof Error ? err.message : 'Failed to promote admin.', 'error');
                        } finally {
                          setAdminBusyKey('');
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-[#1682FB] text-white text-sm font-semibold hover:bg-[#1668C7] cursor-pointer disabled:opacity-50"
                    >
                      {adminBusyKey === 'add' ? 'Saving...' : 'Add Admin'}
                    </button>
                  </div>
                  {!isOwnerAdmin && (
                    <div className="mt-2.5 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/20 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] text-amber-700 dark:text-amber-300">
                        Only the verified Owner ({OWNER_ADMIN_EMAIL}) can add/edit global admins.
                        Signed in as <strong>{auth.currentUser?.email || account.email}</strong> (verified:{' '}
                        <strong>{ownerEmailVerified ? 'Yes' : 'No'}</strong>).
                      </p>
                      {(auth.currentUser?.email || account.email).trim().toLowerCase() ===
                        OWNER_ADMIN_EMAIL.toLowerCase() && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          {onSendEmailVerification && !ownerEmailVerified && (
                            <button
                              type="button"
                              disabled={ownerVerifyBusy}
                              onClick={async () => {
                                setOwnerVerifyBusy(true);
                                try {
                                  await onSendEmailVerification();
                                  showToast('Verification email sent! Open the link in your inbox, then click Refresh Verification.');
                                } catch (err) {
                                  showToast(err instanceof Error ? err.message : 'Could not send verification email.', 'error');
                                } finally {
                                  setOwnerVerifyBusy(false);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-[#1682FB] text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                            >
                              Send Verify Email
                            </button>
                          )}
                          {onRefreshEmailVerification && (
                            <button
                              type="button"
                              disabled={ownerVerifyBusy}
                              onClick={async () => {
                                setOwnerVerifyBusy(true);
                                try {
                                  const ok = await onRefreshEmailVerification();
                                  if (ok) {
                                    showToast('Owner email verified! You can now add/manage admins.');
                                  } else {
                                    showToast('Token still shows email_verified=false. Click the link in your email or sign out and sign in with Google.', 'error');
                                  }
                                } catch (err) {
                                  showToast(err instanceof Error ? err.message : 'Could not refresh verification.', 'error');
                                } finally {
                                  setOwnerVerifyBusy(false);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#0B1220] border border-black/10 dark:border-white/10 text-[11px] font-semibold text-[#0B1220] dark:text-white cursor-pointer disabled:opacity-50"
                            >
                              {ownerVerifyBusy ? 'Checking...' : 'Refresh Verification'}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                  <p className="text-[11px] text-[#657A94] dark:text-[#8DA2C0] mt-2">
                    Promoted users get Admin Panel access automatically once they sign in with a verified email (or Google login).
                  </p>
                </div>

                {/* Multiple Admin Accounts, Roles & Custom Permissions */}
                <div className="space-y-3">
                  {mergedAdmins.map((adm) => {
                    const isOwnerRow = adm.email.toLowerCase() === ADMIN_SUPPORT_EMAIL.toLowerCase();
                    const rowBusy = adminBusyKey === adm.email;
                    return (
                      <div key={adm.id} className={cardCls}>
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-full bg-[#1682FB]/15 text-[#1682FB] flex items-center justify-center font-bold text-sm shrink-0">
                              {adm.name.slice(0, 1).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                                <span className="truncate">{adm.name}</span>
                                {isOwnerRow ? (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-bold">
                                    OWNER
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold">
                                    LIVE
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-[#657A94] dark:text-[#8DA2C0] truncate">
                                {adm.email} · Added {formatTime(adm.addedAtMs)}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={adm.role}
                              disabled={isOwnerRow || !isOwnerAdmin || rowBusy}
                              onChange={async (e) => {
                                const nextRole = e.target.value as AdminRole;
                                setAdminBusyKey(adm.email);
                                try {
                                  await upsertAdminAccountInFirestore({
                                    email: adm.email,
                                    name: adm.name,
                                    role: toGlobalAdminRole(nextRole),
                                    permissions: { ...ROLE_DEFAULT_PERMS[nextRole] },
                                    active: true,
                                  });
                                  commit(
                                    (prev) => prev,
                                    'Changed Admin Role',
                                    `${adm.email} → ${nextRole}`,
                                    'security'
                                  );
                                  showToast(`${adm.email} role updated to ${nextRole}.`);
                                } catch (err) {
                                  showToast(err instanceof Error ? err.message : 'Could not change role.', 'error');
                                } finally {
                                  setAdminBusyKey('');
                                }
                              }}
                              className="px-3 py-1.5 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] border border-black/10 dark:border-white/10 text-xs font-semibold text-[#0B1220] dark:text-white disabled:opacity-60"
                            >
                              {(Object.keys(ROLE_DEFAULT_PERMS) as AdminRole[]).map((r) => (
                                <option key={r} value={r}>{r}</option>
                              ))}
                            </select>
                            {!isOwnerRow && isOwnerAdmin && (
                              <button
                                type="button"
                                disabled={rowBusy}
                                onClick={async () => {
                                  setAdminBusyKey(adm.email);
                                  try {
                                    await removeAdminAccountInFirestore(adm.email);
                                    commit(
                                      (prev) => prev,
                                      'Removed Admin Account',
                                      adm.email,
                                      'security'
                                    );
                                    showToast(`Removed admin access for ${adm.email}.`);
                                  } catch (err) {
                                    showToast(err instanceof Error ? err.message : 'Failed to remove admin.', 'error');
                                  } finally {
                                    setAdminBusyKey('');
                                  }
                                }}
                                className="p-2 rounded-xl text-rose-500 hover:bg-rose-500/10 cursor-pointer disabled:opacity-50"
                                title="Remove admin"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="mt-3 pt-3 border-t border-black/5 dark:border-white/[0.06] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                          {(
                            [
                              ['manageUsers', 'Users'],
                              ['moderateContent', 'Moderation'],
                              ['manageBilling', 'Billing'],
                              ['manageSystem', 'System'],
                              ['sendAnnouncements', 'Broadcasts'],
                              ['exportBackups', 'Backups'],
                            ] as [keyof AdminPermissions, string][]
                          ).map(([key, label]) => {
                            const on = adm.permissions[key];
                            return (
                              <button
                                key={key}
                                type="button"
                                disabled={isOwnerRow || !isOwnerAdmin || rowBusy}
                                onClick={() => void togglePermission(adm, key)}
                                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center justify-between gap-1 cursor-pointer disabled:opacity-80 ${
                                  on
                                    ? 'bg-[#1682FB]/15 text-[#1682FB]'
                                    : 'bg-[#EFF3F8] dark:bg-[#0B1220] text-[#657A94] dark:text-[#8DA2C0]'
                                }`}
                              >
                                <span>{label}</span>
                                <span>{on ? 'ON' : 'OFF'}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Admin Activity History */}
                <div className={cardCls}>
                  <div className="flex items-center justify-between mb-3">
                    <h4 className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                      <History className="w-4 h-4 text-[#1682FB]" />
                      Admin Activity History ({state.auditHistory.length})
                    </h4>
                  </div>
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {state.auditHistory.map((item) => (
                      <div
                        key={item.id}
                        className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] flex items-start justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-[#0B1220] dark:text-white">
                            {item.action}
                          </div>
                          <div className="text-[#657A94] dark:text-[#8DA2C0] truncate">
                            {item.actor} {item.detail ? `· ${item.detail}` : ''}
                          </div>
                        </div>
                        <span className="text-[10px] text-[#657A94] dark:text-[#8DA2C0] shrink-0">
                          {formatTime(item.atMs)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ============== TAB 3: USERS ============== */}
            {activeTab === 'users' && (
              <div className="space-y-4">
                {/* Admin Game Coins Manager */}
                <div ref={coinManagerRef} className={`${cardCls} border border-amber-400/30`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-bold uppercase tracking-wide">
                        <Coins className="w-3 h-3" />
                        Game Coins Manager
                      </span>
                      <span className="text-[11px] text-[#657A94] dark:text-[#8DA2C0]">
                        Give, deduct, or set exact game coins for any user (works even before they open Games).
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void syncLiveModerationAndUsers()}
                      disabled={modSyncLoading}
                      className="px-2.5 py-1 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-amber-600 dark:text-amber-300 text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${modSyncLoading ? 'animate-spin' : ''}`} />
                      Refresh Wallets
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-2.5">
                    <div>
                      <input
                        type="text"
                        value={coinTargetInput}
                        onChange={(e) => {
                          setCoinTargetInput(e.target.value);
                          setCoinTargetLabel('');
                        }}
                        placeholder="User email or UID (blank = you)"
                        className={inputCls}
                      />
                      {coinTargetLabel && (
                        <div className="text-[10.5px] text-amber-600 dark:text-amber-300 mt-1 font-medium">
                          Selected: {coinTargetLabel}
                        </div>
                      )}
                    </div>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      value={coinAmountInput}
                      onChange={(e) => setCoinAmountInput(e.target.value)}
                      placeholder="Exact coins amount (e.g. 1000)"
                      className={`${inputCls} font-mono`}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] font-bold uppercase text-[#657A94] dark:text-[#8DA2C0]">Presets:</span>
                      {[500, 1000, 2500, 5000, 10000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          onClick={() => setCoinAmountInput(String(amt))}
                          className="px-2 py-1 rounded-lg bg-[#EFF3F8] dark:bg-[#0B1220] hover:bg-amber-500/20 text-[11px] font-mono font-semibold text-amber-600 dark:text-amber-300 cursor-pointer"
                        >
                          {amt.toLocaleString()}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1 bg-[#EFF3F8] dark:bg-[#0B1220] p-0.5 rounded-xl">
                        {(['add', 'deduct', 'set'] as const).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setCoinMode(m)}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-bold capitalize cursor-pointer ${
                              coinMode === m
                                ? m === 'deduct'
                                  ? 'bg-rose-500 text-white'
                                  : m === 'set'
                                    ? 'bg-amber-500 text-[#0B1220]'
                                    : 'bg-emerald-500 text-white'
                                : 'text-[#4D627B] dark:text-[#9DB2CB]'
                            }`}
                          >
                            {m}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        disabled={coinBusy}
                        onClick={() => void handleAdminAdjustCoins()}
                        className="px-3.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B1220] text-xs font-extrabold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                      >
                        {coinBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Coins className="w-3.5 h-3.5" />}
                        <span>
                          {coinMode === 'add'
                            ? `Add +${Number(coinAmountInput || 0).toLocaleString()}`
                            : coinMode === 'deduct'
                              ? `Deduct -${Number(coinAmountInput || 0).toLocaleString()}`
                              : `Set ${Number(coinAmountInput || 0).toLocaleString()}`}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Admin Car & Bike Price / Speed Manager */}
                <div className={`${cardCls} border border-sky-400/30`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-600 dark:text-sky-300 text-[10px] font-bold uppercase tracking-wide">
                        <Sliders className="w-3 h-3" />
                        Car & Bike Price / Speed Manager
                      </span>
                      <span className="text-[11px] text-[#657A94] dark:text-[#8DA2C0]">
                        Increase or decrease any car/bike price and speed live across all players.
                      </span>
                    </div>
                    <div className="flex items-center gap-1 bg-[#EFF3F8] dark:bg-[#0B1220] p-0.5 rounded-xl">
                      <button
                        type="button"
                        onClick={() => {
                          setTuneKind('car');
                          setTuneSearch('');
                          loadVehicleIntoTuningEditor('car', 'ferrari');
                        }}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          tuneKind === 'car' ? 'bg-[#1682FB] text-white' : 'text-[#4D627B] dark:text-[#9DB2CB]'
                        }`}
                      >
                        Cars ({CAR_FLEET.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setTuneKind('bike');
                          setTuneSearch('');
                          loadVehicleIntoTuningEditor('bike', 'hyper');
                        }}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                          tuneKind === 'bike' ? 'bg-orange-500 text-white' : 'text-[#4D627B] dark:text-[#9DB2CB]'
                        }`}
                      >
                        Bikes ({BIKE_FLEET.length})
                      </button>
                    </div>
                  </div>

                  {(() => {
                    const list = tuneKind === 'car' ? CAR_FLEET : BIKE_FLEET;
                    const ovMap = tuneKind === 'car' ? tuningCfg.carOverrides : tuningCfg.bikeOverrides;
                    const factor = tuneKind === 'car' ? 3.1 : 3.3;
                    const q = tuneSearch.trim().toLowerCase();
                    const filtered = list.filter(
                      (v) =>
                        !q ||
                        v.name.toLowerCase().includes(q) ||
                        v.category.toLowerCase().includes(q) ||
                        v.id.toLowerCase().includes(q)
                    );
                    const hasOverride = Boolean(ovMap[tuneVehicleId]);
                    const isStarter =
                      (tuneKind === 'car' && tuneVehicleId === 'hatchback') ||
                      (tuneKind === 'bike' && tuneVehicleId === 'dirt');
                    return (
                      <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            type="text"
                            value={tuneSearch}
                            onChange={(e) => setTuneSearch(e.target.value)}
                            placeholder={`Search ${tuneKind} by name or category...`}
                            className={inputCls}
                          />
                          <select
                            value={tuneVehicleId}
                            onChange={(e) => loadVehicleIntoTuningEditor(tuneKind, e.target.value)}
                            className={inputCls}
                          >
                            {filtered.map((v) => {
                              const ov = ovMap[v.id];
                              const p = ov?.price ?? v.price;
                              const kmh = Math.round((ov?.boostSpeed ?? v.boostSpeed) * factor);
                              return (
                                <option key={v.id} value={v.id}>
                                  {v.name} ({v.category}) — {p.toLocaleString()}c · {kmh} KM/H{ov ? ' ★' : ''}
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold uppercase text-[#657A94] dark:text-[#8DA2C0]">
                              Price (Coins){isStarter ? ' · Starter Free' : ''}
                            </label>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isStarter}
                                onClick={() => setTunePriceInput(String(Math.max(0, Number(tunePriceInput || 0) - 100)))}
                                className="px-2 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-xs font-bold cursor-pointer disabled:opacity-40"
                              >
                                -100
                              </button>
                              <input
                                type="number"
                                min={0}
                                max={1000000}
                                disabled={isStarter}
                                value={isStarter ? '0' : tunePriceInput}
                                onChange={(e) => setTunePriceInput(e.target.value)}
                                className={`${inputCls} font-mono text-center disabled:opacity-50`}
                              />
                              <button
                                type="button"
                                disabled={isStarter}
                                onClick={() => setTunePriceInput(String(Math.min(1000000, Number(tunePriceInput || 0) + 100)))}
                                className="px-2 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-xs font-bold cursor-pointer disabled:opacity-40"
                              >
                                +100
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold uppercase text-[#657A94] dark:text-[#8DA2C0]">
                              Top Speed (KM/H)
                            </label>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setTuneTopKmhInput(String(Math.max(40, Number(tuneTopKmhInput || 0) - 20)))}
                                className="px-2 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-xs font-bold cursor-pointer"
                              >
                                -20
                              </button>
                              <input
                                type="number"
                                min={40}
                                max={900}
                                value={tuneTopKmhInput}
                                onChange={(e) => setTuneTopKmhInput(e.target.value)}
                                className={`${inputCls} font-mono text-center`}
                              />
                              <button
                                type="button"
                                onClick={() => setTuneTopKmhInput(String(Math.min(900, Number(tuneTopKmhInput || 0) + 20)))}
                                className="px-2 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-xs font-bold cursor-pointer"
                              >
                                +20
                              </button>
                            </div>
                          </div>

                          <div className="space-y-1">
                            <label className="text-[10.5px] font-bold uppercase text-[#657A94] dark:text-[#8DA2C0]">
                              Nitro Boost (KM/H)
                            </label>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setTuneBoostKmhInput(String(Math.max(50, Number(tuneBoostKmhInput || 0) - 20)))}
                                className="px-2 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-xs font-bold cursor-pointer"
                              >
                                -20
                              </button>
                              <input
                                type="number"
                                min={50}
                                max={1050}
                                value={tuneBoostKmhInput}
                                onChange={(e) => setTuneBoostKmhInput(e.target.value)}
                                className={`${inputCls} font-mono text-center`}
                              />
                              <button
                                type="button"
                                onClick={() => setTuneBoostKmhInput(String(Math.min(1050, Number(tuneBoostKmhInput || 0) + 20)))}
                                className="px-2 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-xs font-bold cursor-pointer"
                              >
                                +20
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-[#657A94] dark:text-[#8DA2C0]">
                            {hasOverride
                              ? 'Custom Admin override active on this vehicle.'
                              : 'Using default price & speed.'}
                          </span>
                          <div className="flex items-center gap-2">
                            {hasOverride && (
                              <button
                                type="button"
                                disabled={tuneBusy}
                                onClick={() => void handleResetVehicleTuning()}
                                className="px-3 py-1.5 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-[#4D627B] dark:text-[#C5D3E8] text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reset Default
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={tuneBusy}
                              onClick={() => void handleSaveVehicleTuning()}
                              className="px-4 py-1.5 rounded-xl bg-[#1682FB] hover:bg-[#1668C7] text-white text-xs font-extrabold cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
                            >
                              {tuneBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                              Save Live
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                <div className={cardCls}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold uppercase tracking-wide">
                        <ShieldCheck className="w-3 h-3" />
                        Live Server Enforced
                      </span>
                      <span className="text-[11px] text-[#657A94] dark:text-[#8DA2C0]">
                        Bans, suspensions & restrictions sync immediately across all devices.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void syncLiveModerationAndUsers()}
                      disabled={modSyncLoading}
                      className="px-2.5 py-1 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-[#1682FB] text-xs font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${modSyncLoading ? 'animate-spin' : ''}`} />
                      Sync Users
                    </button>
                  </div>

                  {modSyncError && (
                    <div className="mb-3 p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-500 text-xs font-medium">
                      {modSyncError}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2.5 mb-3">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[#657A94] absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Search by name, email, phone, or UID..."
                        className={`${inputCls} pl-9`}
                      />
                    </div>
                    <input
                      type="text"
                      value={actionReason}
                      onChange={(e) => setActionReason(e.target.value)}
                      placeholder="Reason or warning message (optional)"
                      className={`${inputCls} sm:w-64`}
                    />
                    <select
                      value={restrictHours}
                      onChange={(e) => setRestrictHours(Number(e.target.value) || 24)}
                      className={`${inputCls} sm:w-32`}
                      aria-label="Restriction duration"
                    >
                      <option value={1}>Restrict 1h</option>
                      <option value={24}>Restrict 24h</option>
                      <option value={168}>Restrict 7d</option>
                    </select>
                  </div>

                  {/* Manual UID Moderation Action */}
                  <div className="flex flex-col sm:flex-row gap-2 mb-3 p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220]">
                    <input
                      type="text"
                      value={manualModUid}
                      onChange={(e) => setManualModUid(e.target.value)}
                      placeholder="Target User UID (if not listed below)..."
                      className={`${inputCls} sm:flex-1`}
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={!manualModUid.trim() || Boolean(modBusyUid)}
                        onClick={() => {
                          const uid = manualModUid.trim();
                          if (uid === account.uid) {
                            showToast('You cannot restrict your own owner account.');
                            return;
                          }
                          void handleUserAction(
                            { uid, name: `User ${uid.slice(0, 8)}`, email: '', phone: '', avatar: '', isOnline: false, isPremium: false, planName: '' },
                            { status: 'restricted', restrictedUntilMs: Date.now() + restrictHours * 60 * 60 * 1000 },
                            `Restricted ${restrictHours}h`
                          );
                          setManualModUid('');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Restrict UID
                      </button>
                      <button
                        type="button"
                        disabled={!manualModUid.trim() || Boolean(modBusyUid)}
                        onClick={() => {
                          const uid = manualModUid.trim();
                          if (uid === account.uid) {
                            showToast('You cannot suspend your own owner account.');
                            return;
                          }
                          void handleUserAction(
                            { uid, name: `User ${uid.slice(0, 8)}`, email: '', phone: '', avatar: '', isOnline: false, isPremium: false, planName: '' },
                            { status: 'suspended' },
                            'Suspended User'
                          );
                          setManualModUid('');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Suspend UID
                      </button>
                      <button
                        type="button"
                        disabled={!manualModUid.trim() || Boolean(modBusyUid)}
                        onClick={() => {
                          const uid = manualModUid.trim();
                          if (uid === account.uid) {
                            showToast('You cannot ban your own owner account.');
                            return;
                          }
                          void handleUserAction(
                            { uid, name: `User ${uid.slice(0, 8)}`, email: '', phone: '', avatar: '', isOnline: false, isPremium: false, planName: '' },
                            { status: 'banned' },
                            'Permanently Banned User'
                          );
                          setManualModUid('');
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 text-rose-500 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Ban UID
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        ['all', 'All'],
                        ['online', 'Online'],
                        ['verified', 'Verified'],
                        ['premium', 'Premium'],
                        ['suspended', 'Suspended'],
                        ['restricted', 'Restricted'],
                        ['banned', 'Banned'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setUserFilter(id)}
                        className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                          userFilter === id
                            ? 'bg-[#1682FB] text-white'
                            : 'bg-[#EFF3F8] dark:bg-[#0B1220] text-[#4D627B] dark:text-[#9DB2CB]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* User Cards */}
                <div className="space-y-2.5">
                  {filteredUsers.length === 0 ? (
                    <div className={`${cardCls} text-center text-xs text-[#657A94] dark:text-[#8DA2C0]`}>
                      No users match the current search or filter.
                    </div>
                  ) : (
                    filteredUsers.map((u) => {
                      const mod = getEffectiveUserMod(u.uid);
                      const isSelf = u.uid === account.uid;
                      const isBusy = modBusyUid === u.uid;
                      const wallet = adminWalletsMap[u.uid];
                      return (
                        <div key={u.uid} className={cardCls}>
                          <div className="flex flex-col gap-3">
                            {/* Top Row: User Identity (never squished) + Identity Actions */}
                            <div className="flex flex-wrap sm:flex-nowrap items-start sm:items-center justify-between gap-3">
                              <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                                <Avatar src={u.avatar} name={u.name} size="sm" />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center flex-wrap gap-1.5">
                                    <span className="text-sm font-bold text-[#0B1220] dark:text-white break-words">
                                      {u.name}
                                    </span>
                                    {mod.verified && (
                                      <BadgeCheck className="w-4 h-4 text-[#1682FB] shrink-0" />
                                    )}
                                    {u.isPremium && (
                                      <Crown className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0" />
                                    )}
                                    <span
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                        mod.status === 'banned'
                                          ? 'bg-rose-500/15 text-rose-500'
                                          : mod.status === 'suspended'
                                          ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                          : mod.status === 'restricted'
                                          ? 'bg-orange-500/15 text-orange-500'
                                          : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                      }`}
                                    >
                                      {mod.status}
                                    </span>
                                    {mod.blockCalls && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-rose-500/15 text-rose-500">
                                        Calls Blocked
                                      </span>
                                    )}
                                    {mod.blockMessages && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-orange-500/15 text-orange-500">
                                        Muted
                                      </span>
                                    )}
                                    {mod.blockStatus && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-purple-500/15 text-purple-500">
                                        No Status
                                      </span>
                                    )}
                                    {mod.blockCommunities && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-500/15 text-indigo-500">
                                        No Communities
                                      </span>
                                    )}
                                    {mod.blockGroups && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-cyan-500/15 text-cyan-500">
                                        No Groups
                                      </span>
                                    )}
                                    {mod.blockChannels && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-sky-500/15 text-sky-500">
                                        No Channels
                                      </span>
                                    )}
                                    {mod.blockMedia && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-pink-500/15 text-pink-500">
                                        No Media
                                      </span>
                                    )}
                                    {mod.blockNewChats && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-red-500/15 text-red-500">
                                        No New Chats
                                      </span>
                                    )}
                                    {mod.blockProfileEdit && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-slate-500/20 text-slate-500 dark:text-slate-300">
                                        Profile Locked
                                      </span>
                                    )}
                                    {mod.warningMessage && (
                                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-amber-500/15 text-amber-600 dark:text-amber-400">
                                        Warned
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-[#657A94] dark:text-[#8DA2C0] break-all mt-0.5">
                                    {u.email || u.phone || u.uid}
                                    {u.isOnline ? ' · Online' : ''}
                                    {u.planName ? ` · ${u.planName}` : ''}
                                  </div>
                                  {mod.reason && mod.status !== 'active' && (
                                    <div className="text-[11px] text-rose-500 mt-0.5">
                                      Reason: {mod.reason}
                                      {mod.restrictedUntilMs && mod.status === 'restricted'
                                        ? ` (until ${formatTime(mod.restrictedUntilMs)})`
                                        : ''}
                                    </div>
                                  )}
                                  {mod.warningMessage && (
                                    <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-0.5">
                                      Warning: {mod.warningMessage}
                                    </div>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleUserAction(
                                      u,
                                      { verified: !mod.verified },
                                      mod.verified ? 'Removed Verification' : 'Verified User',
                                      'info'
                                    )
                                  }
                                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                    mod.verified
                                      ? 'bg-[#1682FB] text-white'
                                      : 'bg-[#EFF3F8] dark:bg-[#0B1220] text-[#4D627B] dark:text-[#C5D3E8]'
                                  }`}
                                >
                                  <BadgeCheck className="w-3.5 h-3.5" />
                                  {mod.verified ? 'Verified' : 'Verify'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCoinTargetInput(u.uid);
                                    setCoinTargetLabel(`${u.name}${u.email ? ` (${u.email})` : ''}`);
                                    coinManagerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                  }}
                                  className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer bg-amber-500/15 text-amber-600 dark:text-amber-300 hover:bg-amber-500/25"
                                  title="Give, deduct, or set coins for this user"
                                >
                                  <Coins className="w-3.5 h-3.5" />
                                  {wallet ? wallet.coins.toLocaleString() : 'Coins'}
                                  {wallet && wallet.pendingCoins > 0 ? ` (+${wallet.pendingCoins.toLocaleString()})` : ''}
                                </button>
                                {isOwnerAdmin &&
                                  !isSelf &&
                                  u.email &&
                                  u.email.includes('@') &&
                                  u.email.trim().toLowerCase() !== OWNER_ADMIN_EMAIL.toLowerCase() && (() => {
                                    const lowerMail = u.email.trim().toLowerCase();
                                    const isAlreadyAdmin = adminAccounts.some(
                                      (a) => a.email.toLowerCase() === lowerMail && a.active
                                    );
                                    const rowBusy = adminBusyKey === lowerMail;
                                    return (
                                      <button
                                        type="button"
                                        disabled={rowBusy}
                                        onClick={async () => {
                                          setAdminBusyKey(lowerMail);
                                          try {
                                            if (isAlreadyAdmin) {
                                              await removeAdminAccountInFirestore(lowerMail);
                                              commit((p) => p, 'Removed Admin Account', lowerMail, 'security');
                                              showToast(`Removed admin access for ${u.name}.`);
                                            } else {
                                              await upsertAdminAccountInFirestore({
                                                email: lowerMail,
                                                name: u.name || lowerMail.split('@')[0],
                                                role: 'Moderator',
                                                permissions: { ...ROLE_DEFAULT_PERMS['Moderator'] },
                                                active: true,
                                              });
                                              commit((p) => p, 'Added Admin Account', `${lowerMail} (Moderator)`, 'security');
                                              showToast(`${u.name} promoted to Admin (Moderator)! They just need a verified email to open the Admin Panel.`);
                                            }
                                          } catch (err) {
                                            showToast(err instanceof Error ? err.message : 'Failed to update admin status.', 'error');
                                          } finally {
                                            setAdminBusyKey('');
                                          }
                                        }}
                                        className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                          isAlreadyAdmin
                                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                            : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                                        }`}
                                        title={isAlreadyAdmin ? 'Remove global admin role' : 'Promote to global admin'}
                                      >
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                        {rowBusy ? '...' : isAlreadyAdmin ? 'Admin' : 'Make Admin'}
                                      </button>
                                    );
                                  })()}
                              </div>
                            </div>

                            {/* Bottom Rows: Account Actions + Granular Feature Blocks */}
                            {!isSelf && (
                              <div className="pt-2.5 border-t border-black/5 dark:border-white/[0.06] space-y-2">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#657A94] dark:text-[#8DA2C0] mr-1">
                                    Account:
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        {
                                          status: mod.status === 'restricted' ? 'active' : 'restricted',
                                          restrictedUntilMs: Date.now() + restrictHours * 60 * 60 * 1000,
                                        },
                                        mod.status === 'restricted' ? 'Removed Restriction' : `Restricted ${restrictHours}h`
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-xl bg-orange-500/15 text-orange-600 dark:text-orange-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <Clock className="w-3.5 h-3.5" />
                                    {mod.status === 'restricted'
                                      ? 'Unrestrict'
                                      : `Restrict ${restrictHours === 168 ? '7d' : `${restrictHours}h`}`}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        { status: mod.status === 'suspended' ? 'active' : 'suspended' },
                                        mod.status === 'suspended' ? 'Unsuspended User' : 'Suspended User'
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <ShieldAlert className="w-3.5 h-3.5" />
                                    {mod.status === 'suspended' ? 'Restore' : 'Suspend'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        { status: mod.status === 'banned' ? 'active' : 'banned' },
                                        mod.status === 'banned' ? 'Unbanned User' : 'Permanently Banned User'
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-xl bg-rose-500/15 text-rose-500 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                  >
                                    <Ban className="w-3.5 h-3.5" />
                                    {mod.status === 'banned' ? 'Unban' : 'Ban'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        {
                                          warningMessage: mod.warningMessage
                                            ? ''
                                            : actionReason.trim() ||
                                              'Warning: Please follow MingleWaveChat community guidelines.',
                                        },
                                        mod.warningMessage ? 'Cleared Warning' : 'Sent Warning',
                                        mod.warningMessage ? 'info' : 'warn'
                                      )
                                    }
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                      mod.warningMessage
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                    }`}
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    {mod.warningMessage ? 'Clear Warn' : 'Send Warning'}
                                  </button>
                                  {hasAnyUserRestriction(mod) && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() =>
                                        void handleUserAction(
                                          u,
                                          RESTORE_ALL_USER_PATCH,
                                          'Restored All Access',
                                          'info'
                                        )
                                      }
                                      className="px-2.5 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" />
                                      Restore All
                                    </button>
                                  )}
                                </div>

                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#657A94] dark:text-[#8DA2C0] mr-1">
                                    Blocks:
                                  </span>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        { blockCalls: !mod.blockCalls },
                                        mod.blockCalls ? 'Unblocked Calls' : 'Blocked Calls'
                                      )
                                    }
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                      mod.blockCalls
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-rose-500/10 text-rose-500'
                                    }`}
                                  >
                                    <PhoneOff className="w-3.5 h-3.5" />
                                    {mod.blockCalls ? 'Unblock Calls' : 'Block Calls'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        { blockMessages: !mod.blockMessages },
                                        mod.blockMessages ? 'Unmuted Chats' : 'Muted Chats'
                                      )
                                    }
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                      mod.blockMessages
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-orange-500/10 text-orange-500'
                                    }`}
                                  >
                                    <MessageSquareOff className="w-3.5 h-3.5" />
                                    {mod.blockMessages ? 'Unmute Chats' : 'Mute Chats'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        { blockStatus: !mod.blockStatus },
                                        mod.blockStatus ? 'Allowed Status' : 'Blocked Status'
                                      )
                                    }
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                      mod.blockStatus
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-purple-500/15 text-purple-600 dark:text-purple-400'
                                    }`}
                                  >
                                    <EyeOff className="w-3.5 h-3.5" />
                                    {mod.blockStatus ? 'Allow Status' : 'Block Status'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        { blockCommunities: !mod.blockCommunities },
                                        mod.blockCommunities ? 'Allowed Communities' : 'Blocked Communities'
                                      )
                                    }
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                      mod.blockCommunities
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300'
                                    }`}
                                  >
                                    <Users className="w-3.5 h-3.5" />
                                    {mod.blockCommunities ? 'Allow Communities' : 'Block Communities'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        { blockGroups: !mod.blockGroups },
                                        mod.blockGroups ? 'Allowed Groups' : 'Blocked Groups'
                                      )
                                    }
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                      mod.blockGroups
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400'
                                    }`}
                                  >
                                    <Users className="w-3.5 h-3.5" />
                                    {mod.blockGroups ? 'Allow Groups' : 'Block Groups'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        { blockChannels: !mod.blockChannels },
                                        mod.blockChannels ? 'Allowed Channels' : 'Blocked Channels'
                                      )
                                    }
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                      mod.blockChannels
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                                    }`}
                                  >
                                    <Radio className="w-3.5 h-3.5" />
                                    {mod.blockChannels ? 'Allow Channels' : 'Block Channels'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        { blockMedia: !mod.blockMedia },
                                        mod.blockMedia ? 'Allowed Media & Voice' : 'Blocked Media & Voice'
                                      )
                                    }
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                      mod.blockMedia
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-pink-500/15 text-pink-600 dark:text-pink-400'
                                    }`}
                                  >
                                    <ImageOff className="w-3.5 h-3.5" />
                                    {mod.blockMedia ? 'Allow Media' : 'Block Media'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        { blockNewChats: !mod.blockNewChats },
                                        mod.blockNewChats ? 'Allowed New Chats' : 'Blocked New Chats'
                                      )
                                    }
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                      mod.blockNewChats
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-red-500/15 text-red-600 dark:text-red-400'
                                    }`}
                                  >
                                    <UserX className="w-3.5 h-3.5" />
                                    {mod.blockNewChats ? 'Allow New Chats' : 'Block New Chats'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() =>
                                      void handleUserAction(
                                        u,
                                        { blockProfileEdit: !mod.blockProfileEdit },
                                        mod.blockProfileEdit ? 'Unlocked Profile Edit' : 'Locked Profile Edit'
                                      )
                                    }
                                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                      mod.blockProfileEdit
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-slate-500/20 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    <Lock className="w-3.5 h-3.5" />
                                    {mod.blockProfileEdit ? 'Unlock Profile' : 'Lock Profile'}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Account Appeal Management */}
                <div className={cardCls}>
                  <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3 flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-[#1682FB]" />
                    Account Appeal Management ({state.appeals.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-3">
                    <input
                      placeholder="User name"
                      value={newAppealName}
                      onChange={(e) => setNewAppealName(e.target.value)}
                      className={inputCls}
                    />
                    <input
                      placeholder="Email / UID"
                      value={newAppealEmail}
                      onChange={(e) => setNewAppealEmail(e.target.value)}
                      className={inputCls}
                    />
                    <input
                      placeholder="Appeal reason"
                      value={newAppealReason}
                      onChange={(e) => setNewAppealReason(e.target.value)}
                      className={inputCls}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newAppealEmail.trim() || !newAppealReason.trim()) return;
                        commit(
                          (prev) => ({
                            ...prev,
                            appeals: [
                              {
                                id: `apl_${Date.now()}`,
                                uid: newAppealEmail.trim(),
                                name: newAppealName.trim() || 'User Appeal',
                                email: newAppealEmail.trim(),
                                reason: newAppealReason.trim(),
                                status: 'pending',
                                createdAtMs: Date.now(),
                              },
                              ...prev.appeals,
                            ],
                          }),
                          'Logged Account Appeal',
                          newAppealEmail.trim(),
                          'info'
                        );
                        setNewAppealName('');
                        setNewAppealEmail('');
                        setNewAppealReason('');
                      }}
                      className="px-3 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-semibold cursor-pointer"
                    >
                      Log Appeal
                    </button>
                  </div>
                  {state.appeals.length === 0 ? (
                    <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                      No pending account appeals. Log or review reinstatement requests here.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {state.appeals.map((a) => (
                        <div
                          key={a.id}
                          className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#0B1220] dark:text-white">
                              {a.name} · <span className="font-normal text-[#657A94] dark:text-[#8DA2C0]">{a.email}</span>
                            </div>
                            <div className="text-[#4D627B] dark:text-[#C5D3E8] mt-0.5">{a.reason}</div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-full bg-black/10 dark:bg-white/10 uppercase text-[10px] font-bold">
                              {a.status}
                            </span>
                            {a.status === 'pending' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    commit(
                                      (prev) => ({
                                        ...prev,
                                        appeals: prev.appeals.map((x) =>
                                          x.id === a.id ? { ...x, status: 'approved' } : x
                                        ),
                                      }),
                                      'Approved Appeal',
                                      a.email,
                                      'security'
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-emerald-500 text-white font-semibold cursor-pointer"
                                >
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    commit(
                                      (prev) => ({
                                        ...prev,
                                        appeals: prev.appeals.map((x) =>
                                          x.id === a.id ? { ...x, status: 'rejected' } : x
                                        ),
                                      }),
                                      'Rejected Appeal',
                                      a.email,
                                      'security'
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-rose-500 text-white font-semibold cursor-pointer"
                                >
                                  Reject
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ============== TAB 4: CONTENT & SAFETY ============== */}
            {activeTab === 'safety' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ['tickets', `Support Tickets (${bugReports.length})`, Bug],
                      ['groups', `Groups (${groupChats.length})`, Users],
                      ['channels', `Channels (${channels.length})`, Radio],
                      ['reports', `User & Spam Reports (${userReports.length + state.reports.length})`, Flag],
                      ['abuse', `Abuse Detection (${abuseHits.length})`, MessageSquareWarning],
                    ] as const
                  ).map(([id, label, Icon]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setSafetyView(id)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                        safetyView === id
                          ? 'bg-[#1682FB] text-white'
                          : 'bg-white dark:bg-[#111B2E] text-[#4D627B] dark:text-[#C5D3E8] border border-black/5 dark:border-white/[0.06]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {label}
                    </button>
                  ))}
                </div>

                {/* Live Support Ticket Management (Firestore bugReports) */}
                {safetyView === 'tickets' && (
                  <div className={cardCls}>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white">
                        Support Ticket Management (Live Firestore)
                      </h4>
                      <div className="flex gap-1.5">
                        {(['all', 'open', 'resolved'] as const).map((f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => setTicketFilter(f)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize cursor-pointer ${
                              ticketFilter === f
                                ? 'bg-[#1682FB] text-white'
                                : 'bg-[#EFF3F8] dark:bg-[#0B1220] text-[#657A94] dark:text-[#8DA2C0]'
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                    {filteredTickets.length === 0 ? (
                      <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                        No support tickets found in this queue.
                      </p>
                    ) : (
                      <div className="space-y-2.5">
                        {filteredTickets.map((t) => (
                          <div key={t.reportId} className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] space-y-1.5">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="text-sm font-bold text-[#0B1220] dark:text-white">{t.title}</div>
                                <div className="text-[11px] text-[#657A94] dark:text-[#8DA2C0]">
                                  {t.reporterName} ({t.reporterEmail}) · {t.category} · {formatTime(t.createdAtMs)}
                                </div>
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                    t.status === 'open'
                                      ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                      : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  }`}
                                >
                                  {t.status}
                                </span>
                                {onUpdateBugStatus && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const next = t.status === 'open' ? 'resolved' : 'open';
                                      await onUpdateBugStatus(t.reportId, next);
                                      commit((p) => p, 'Updated Support Ticket', `${t.title} → ${next}`, 'info');
                                      showToast(`Ticket marked as ${next}.`);
                                    }}
                                    className="px-2.5 py-1 rounded-lg bg-[#1682FB] text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    {t.status === 'open' ? 'Mark Resolved' : 'Reopen'}
                                  </button>
                                )}
                              </div>
                            </div>
                            <p className="text-xs text-[#4D627B] dark:text-[#C5D3E8]">{t.description}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Group & Community Monitoring (Live Firestore Enforced) */}
                {safetyView === 'groups' && (
                  <div className="space-y-4">
                    <div className={cardCls}>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <h4 className="text-sm font-bold text-[#0B1220] dark:text-white">
                          Group Monitoring ({groupChats.length}) · Live Server Enforced
                        </h4>
                        <input
                          type="text"
                          value={entityReason}
                          onChange={(e) => setEntityReason(e.target.value)}
                          placeholder="Suspension reason (optional)"
                          className={`${inputCls} sm:w-64`}
                        />
                      </div>
                      {groupChats.length === 0 ? (
                        <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">No group chats available yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {groupChats.map((g) => {
                            const flagged = Boolean(state.flaggedGroups[g.chatId]);
                            const gDocId = makeEntityModDocId('group', g.chatId);
                            const gMod = entityModMap[gDocId];
                            const gSuspended = Boolean(gMod?.suspended);
                            const gBusy = entityBusyId === gDocId;
                            const msgCount = (messagesByChat[g.chatId] || []).length;
                            return (
                              <div
                                key={g.chatId}
                                className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] flex flex-wrap items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                                    <span className="truncate">{g.title || 'Untitled Group'}</span>
                                    {gSuspended && (
                                      <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-bold">
                                        SUSPENDED
                                      </span>
                                    )}
                                    {flagged && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-bold">
                                        FLAGGED
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                                    {g.participantIds?.length || 0} members · {msgCount} messages synced · {g.type}
                                    {gSuspended && gMod?.reason ? ` · Reason: ${gMod.reason}` : ''}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      commit(
                                        (prev) => ({
                                          ...prev,
                                          flaggedGroups: {
                                            ...prev.flaggedGroups,
                                            [g.chatId]: !flagged,
                                          },
                                        }),
                                        flagged ? 'Unflagged Group' : 'Flagged Group',
                                        g.title || g.chatId,
                                        'warn'
                                      )
                                    }
                                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                                      flagged
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                    }`}
                                  >
                                    {flagged ? 'Clear Flag' : 'Flag'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={gBusy}
                                    onClick={() =>
                                      void handleEntityModeration(
                                        'group',
                                        g.chatId,
                                        g.title || g.chatId,
                                        { suspended: !gSuspended },
                                        gSuspended ? 'Restored Group' : 'Suspended Group'
                                      )
                                    }
                                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                                      gSuspended
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-rose-500/15 text-rose-500'
                                    }`}
                                  >
                                    {gBusy ? 'Saving...' : gSuspended ? 'Restore Group' : 'Suspend Group'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    <div className={cardCls}>
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3">
                        Communities Moderation ({communities.length}) · Live Server Enforced
                      </h4>
                      {communities.length === 0 ? (
                        <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">No communities created yet.</p>
                      ) : (
                        <div className="space-y-2">
                          {communities.map((comm) => {
                            const cDocId = makeEntityModDocId('community', comm.communityId);
                            const cMod = entityModMap[cDocId];
                            const cSuspended = Boolean(cMod?.suspended);
                            const cVerified = Boolean(cMod?.verified);
                            const cBusy = entityBusyId === cDocId;
                            return (
                              <div
                                key={comm.communityId}
                                className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] flex flex-wrap items-center justify-between gap-3"
                              >
                                <div className="min-w-0">
                                  <div className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-1.5">
                                    <span className="truncate">{comm.name}</span>
                                    {cVerified && <BadgeCheck className="w-4 h-4 text-[#1682FB]" />}
                                    {cSuspended && (
                                      <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-bold">
                                        SUSPENDED
                                      </span>
                                    )}
                                  </div>
                                  <div className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                                    {comm.memberIds?.length || 0} members · {comm.visibility}
                                    {cSuspended && cMod?.reason ? ` · Reason: ${cMod.reason}` : ''}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={cBusy}
                                    onClick={() =>
                                      void handleEntityModeration(
                                        'community',
                                        comm.communityId,
                                        comm.name,
                                        { verified: !cVerified },
                                        cVerified ? 'Unverified Community' : 'Verified Community'
                                      )
                                    }
                                    className="px-2.5 py-1.5 rounded-xl bg-[#1682FB]/15 text-[#1682FB] text-xs font-semibold cursor-pointer disabled:opacity-50"
                                  >
                                    {cVerified ? 'Unverify' : 'Verify'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={cBusy}
                                    onClick={() =>
                                      void handleEntityModeration(
                                        'community',
                                        comm.communityId,
                                        comm.name,
                                        { suspended: !cSuspended },
                                        cSuspended ? 'Restored Community' : 'Suspended Community'
                                      )
                                    }
                                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer disabled:opacity-50 ${
                                      cSuspended
                                        ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                        : 'bg-rose-500/15 text-rose-500'
                                    }`}
                                  >
                                    {cBusy ? 'Saving...' : cSuspended ? 'Restore' : 'Suspend'}
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Channel Management (Live Firestore Enforced) */}
                {safetyView === 'channels' && (
                  <div className={cardCls}>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white">
                        Channel Management ({channels.length}) · Live Server Enforced
                      </h4>
                      <input
                        type="text"
                        value={entityReason}
                        onChange={(e) => setEntityReason(e.target.value)}
                        placeholder="Suspension reason (optional)"
                        className={`${inputCls} sm:w-64`}
                      />
                    </div>
                    {channels.length === 0 ? (
                      <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">No channels created yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {channels.map((ch) => {
                          const chDocId = makeEntityModDocId('channel', ch.channelId);
                          const chMod = entityModMap[chDocId];
                          const ov = {
                            verified: Boolean(chMod?.verified),
                            featured: Boolean(chMod?.featured),
                            suspended: Boolean(chMod?.suspended),
                          };
                          const chBusy = entityBusyId === chDocId;
                          return (
                            <div
                              key={ch.channelId}
                              className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="min-w-0">
                                <div className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-1.5">
                                  <span className="truncate">{ch.name}</span>
                                  {ov.verified && <BadgeCheck className="w-4 h-4 text-[#1682FB]" />}
                                  {ov.featured && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-500 text-[10px] font-bold">
                                      FEATURED
                                    </span>
                                  )}
                                  {ov.suspended && (
                                    <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-bold">
                                      SUSPENDED
                                    </span>
                                  )}
                                </div>
                                <div className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                                  Owner: {ch.ownerName} · {ch.followerCount} followers
                                  {ov.suspended && chMod?.reason ? ` · Reason: ${chMod.reason}` : ''}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={chBusy}
                                  onClick={() =>
                                    void handleEntityModeration(
                                      'channel',
                                      ch.channelId,
                                      ch.name,
                                      { verified: !ov.verified },
                                      ov.verified ? 'Unverified Channel' : 'Verified Channel'
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-[#1682FB]/15 text-[#1682FB] text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {ov.verified ? 'Unverify' : 'Verify'}
                                </button>
                                <button
                                  type="button"
                                  disabled={chBusy}
                                  onClick={() =>
                                    void handleEntityModeration(
                                      'channel',
                                      ch.channelId,
                                      ch.name,
                                      { featured: !ov.featured },
                                      ov.featured ? 'Unfeatured Channel' : 'Featured Channel'
                                    )
                                  }
                                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                                >
                                  {ov.featured ? 'Unfeature' : 'Feature'}
                                </button>
                                <button
                                  type="button"
                                  disabled={chBusy}
                                  onClick={() =>
                                    void handleEntityModeration(
                                      'channel',
                                      ch.channelId,
                                      ch.name,
                                      { suspended: !ov.suspended },
                                      ov.suspended ? 'Restored Channel' : 'Suspended Channel'
                                    )
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                                    ov.suspended
                                      ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                      : 'bg-rose-500/15 text-rose-500'
                                  }`}
                                >
                                  {chBusy ? 'Saving...' : ov.suspended ? 'Restore' : 'Suspend'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Spam, Fraud & Content Moderation Dashboards */}
                {safetyView === 'reports' && (
                  <div className="space-y-4">
                    {/* LIVE Firestore User Reports */}
                    <div className={cardCls}>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div>
                          <h4 className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                            <Flag className="w-4 h-4 text-rose-500" />
                            <span>Live User Reports ({userReports.length})</span>
                          </h4>
                          <p className="text-[11px] text-[#657A94] dark:text-[#8DA2C0]">
                            Real-time reports submitted by users directly from chats & profiles.
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {(['all', 'open', 'investigating', 'resolved'] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setUserReportFilter(f)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold capitalize cursor-pointer ${
                                userReportFilter === f
                                  ? 'bg-[#1682FB] text-white'
                                  : 'bg-[#EFF3F8] dark:bg-[#0B1220] text-[#657A94] dark:text-[#8DA2C0]'
                              }`}
                            >
                              {f}
                            </button>
                          ))}
                        </div>
                      </div>

                      {userReports.filter((r) => userReportFilter === 'all' || r.status === userReportFilter).length === 0 ? (
                        <div className="p-5 rounded-2xl bg-[#EFF3F8] dark:bg-[#0B1220] text-center text-xs text-[#657A94] dark:text-[#8DA2C0]">
                          No live user reports in this filter. Whenever someone reports a user or group, it will appear here immediately.
                        </div>
                      ) : (
                        <div className="space-y-3">
                          {userReports
                            .filter((r) => userReportFilter === 'all' || r.status === userReportFilter)
                            .map((r) => {
                              const noteVal =
                                reportAdminNotes[r.reportId] !== undefined
                                  ? reportAdminNotes[r.reportId]
                                  : r.adminNote || '';
                              const busy = reportBusyId === r.reportId;
                              const modBusy = Boolean(r.targetUid && modBusyUid === r.targetUid);
                              const targetMod = r.targetUid ? getEffectiveUserMod(r.targetUid) : null;
                              const reportReasonText = `Reported: ${r.reasonLabel}${r.details ? ` — ${r.details.slice(0, 120)}` : ''}`;
                              const targetUserObj: DirectoryUser = {
                                uid: r.targetUid,
                                name: r.targetName,
                                email: '',
                                phone: '',
                                avatar: '',
                                isOnline: false,
                                isPremium: false,
                                planName: 'Free',
                              };
                              const isEntityReport =
                                (r.targetType === 'group' || r.targetType === 'community') &&
                                Boolean(r.chatId);
                              const entType: ModeratedEntityType =
                                r.targetType === 'community' ? 'community' : 'group';
                              const entDocId = isEntityReport
                                ? makeEntityModDocId(entType, r.chatId)
                                : '';
                              const entMod = entDocId ? entityModMap[entDocId] : undefined;
                              const entSuspended = Boolean(entMod?.suspended);
                              const entBusy = Boolean(entDocId && entityBusyId === entDocId);

                              return (
                                <div
                                  key={r.reportId}
                                  className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#0B1220] border border-black/5 dark:border-white/[0.06] space-y-2.5 text-xs"
                                >
                                  <div className="flex flex-wrap items-start justify-between gap-2">
                                    <div className="min-w-0 space-y-1">
                                      <div className="flex flex-wrap items-center gap-1.5">
                                        <span
                                          className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                            r.severity === 'high'
                                              ? 'bg-rose-500/15 text-rose-500'
                                              : r.severity === 'medium'
                                              ? 'bg-amber-500/15 text-amber-500'
                                              : 'bg-sky-500/15 text-sky-500'
                                          }`}
                                        >
                                          {r.severity}
                                        </span>
                                        <span className="font-bold text-[#0B1220] dark:text-white text-sm">
                                          {r.reasonLabel}
                                        </span>
                                        <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-[#1682FB]/15 text-[#1682FB] font-semibold">
                                          {r.targetType}
                                        </span>
                                        {r.blockAndFlag && (
                                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500 font-semibold">
                                            Caller Blocked
                                          </span>
                                        )}
                                        {targetMod?.blockCalls && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 font-bold">
                                            Calls Blocked
                                          </span>
                                        )}
                                        {targetMod?.blockMessages && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-orange-500/15 text-orange-500 font-bold">
                                            Muted
                                          </span>
                                        )}
                                        {targetMod?.blockStatus && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-500 font-bold">
                                            No Status
                                          </span>
                                        )}
                                        {targetMod?.blockCommunities && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-500 font-bold">
                                            No Communities
                                          </span>
                                        )}
                                        {targetMod?.blockGroups && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-500 font-bold">
                                            No Groups
                                          </span>
                                        )}
                                        {targetMod?.blockChannels && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-500 font-bold">
                                            No Channels
                                          </span>
                                        )}
                                        {targetMod?.blockMedia && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-pink-500/15 text-pink-500 font-bold">
                                            No Media
                                          </span>
                                        )}
                                        {targetMod?.blockNewChats && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-red-500/15 text-red-500 font-bold">
                                            No New Chats
                                          </span>
                                        )}
                                        {targetMod?.blockProfileEdit && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-500 dark:text-slate-300 font-bold">
                                            Profile Locked
                                          </span>
                                        )}
                                        {targetMod?.warningMessage && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold">
                                            Warned
                                          </span>
                                        )}
                                        {targetMod && targetMod.status !== 'active' && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-rose-500 text-white font-bold">
                                            {targetMod.status}
                                          </span>
                                        )}
                                        {entSuspended && (
                                          <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-rose-500 text-white font-bold">
                                            {r.targetType} Suspended
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">
                                        Reported: <strong className="text-[#0B1220] dark:text-white">{r.targetName}</strong>
                                        {r.targetUid ? ` (UID: ${r.targetUid})` : ''} · By{' '}
                                        <strong className="text-[#0B1220] dark:text-white">{r.reporterName}</strong>
                                        {r.reporterEmail ? ` (${r.reporterEmail})` : ''} · {formatTime(r.createdAtMs)}
                                      </div>
                                    </div>
                                    <span
                                      className={`text-[10.5px] font-bold uppercase px-2.5 py-1 rounded-full shrink-0 ${
                                        r.status === 'resolved'
                                          ? 'bg-emerald-500/15 text-emerald-500'
                                          : r.status === 'dismissed'
                                          ? 'bg-slate-500/20 text-slate-400'
                                          : r.status === 'investigating'
                                          ? 'bg-amber-500/15 text-amber-500'
                                          : 'bg-rose-500/15 text-rose-500'
                                      }`}
                                    >
                                      {r.status}
                                    </span>
                                  </div>

                                  {r.details ? (
                                    <div className="p-3 rounded-xl bg-white dark:bg-[#111B2E] text-[#0B1220] dark:text-[#EEF4FC] whitespace-pre-wrap leading-relaxed">
                                      {r.details}
                                    </div>
                                  ) : (
                                    <div className="italic text-[#657A94] dark:text-[#8DA2C0]">
                                      No extra description provided by reporter.
                                    </div>
                                  )}

                                  <div className="flex flex-wrap items-center gap-2 pt-1">
                                    <input
                                      type="text"
                                      maxLength={500}
                                      placeholder="Optional admin note / warning message..."
                                      value={noteVal}
                                      onChange={(e) =>
                                        setReportAdminNotes((prev) => ({
                                          ...prev,
                                          [r.reportId]: e.target.value,
                                        }))
                                      }
                                      className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#111B2E] border border-black/10 dark:border-white/10 text-xs text-[#0B1220] dark:text-white outline-none focus:border-[#1682FB]"
                                    />
                                    {(['open', 'investigating', 'resolved'] as const).map((st) => (
                                      <button
                                        key={st}
                                        type="button"
                                        disabled={busy || !onUpdateUserReport}
                                        onClick={async () => {
                                          if (!onUpdateUserReport) return;
                                          setReportBusyId(r.reportId);
                                          try {
                                            await onUpdateUserReport(r.reportId, {
                                              status: st,
                                              adminNote: noteVal,
                                            });
                                            showToast(`Report marked as ${st}.`);
                                          } catch (err) {
                                            showToast(
                                              err instanceof Error ? err.message : 'Failed to update report.',
                                              'error'
                                            );
                                          } finally {
                                            setReportBusyId('');
                                          }
                                        }}
                                        className={`px-2.5 py-1.5 rounded-lg capitalize font-semibold cursor-pointer disabled:opacity-50 ${
                                          r.status === st
                                            ? 'bg-[#1682FB] text-white'
                                            : 'bg-white dark:bg-[#111B2E] text-[#4D627B] dark:text-[#C5D3E8] hover:border-[#1682FB]'
                                        }`}
                                      >
                                        {st}
                                      </button>
                                    ))}
                                    <button
                                      type="button"
                                      disabled={busy || !onDeleteUserReport}
                                      onClick={async () => {
                                        if (!onDeleteUserReport) return;
                                        setReportBusyId(r.reportId);
                                        try {
                                          await onDeleteUserReport(r.reportId);
                                          showToast('Report dismissed and permanently deleted.');
                                        } catch (err) {
                                          showToast(
                                            err instanceof Error ? err.message : 'Failed to dismiss report.',
                                            'error'
                                          );
                                        } finally {
                                          setReportBusyId('');
                                        }
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500 hover:text-white font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 transition-colors"
                                      title="Permanently delete this report"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                      {busy ? 'Removing...' : 'Dismiss'}
                                    </button>
                                  </div>

                                  {(r.targetUid || isEntityReport) && (
                                    <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-black/5 dark:border-white/[0.06]">
                                      <span className="text-[10.5px] font-semibold text-[#657A94] dark:text-[#8DA2C0] mr-1">
                                        Quick Action on {r.targetName}:
                                      </span>
                                      {r.targetUid && targetMod && (
                                        <>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                { blockCalls: !targetMod.blockCalls },
                                                targetMod.blockCalls ? 'Unblocked Calls' : 'Blocked Calls'
                                              )
                                            }
                                            className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                              targetMod.blockCalls
                                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-rose-500/15 text-rose-600 dark:text-rose-400 hover:bg-rose-500/25'
                                            }`}
                                          >
                                            <PhoneOff className="w-3 h-3" />
                                            {targetMod.blockCalls ? 'Unblock Calls' : 'Block Calls'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                { blockMessages: !targetMod.blockMessages },
                                                targetMod.blockMessages ? 'Unmuted Chats' : 'Muted Chats'
                                              )
                                            }
                                            className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                              targetMod.blockMessages
                                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-orange-500/15 text-orange-600 dark:text-orange-400 hover:bg-orange-500/25'
                                            }`}
                                          >
                                            <MessageSquareOff className="w-3 h-3" />
                                            {targetMod.blockMessages ? 'Unmute Chats' : 'Mute Chats'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                { blockStatus: !targetMod.blockStatus },
                                                targetMod.blockStatus ? 'Allowed Status' : 'Blocked Status'
                                              )
                                            }
                                            className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                              targetMod.blockStatus
                                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-purple-500/15 text-purple-600 dark:text-purple-400 hover:bg-purple-500/25'
                                            }`}
                                          >
                                            <EyeOff className="w-3 h-3" />
                                            {targetMod.blockStatus ? 'Allow Status' : 'Block Status'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                {
                                                  warningMessage: targetMod.warningMessage
                                                    ? ''
                                                    : noteVal.trim() ||
                                                      `Official Warning: ${r.reasonLabel}${r.details ? ` — ${r.details.slice(0, 120)}` : ''}`,
                                                },
                                                targetMod.warningMessage ? 'Cleared Warning' : 'Sent Warning',
                                                targetMod.warningMessage ? 'info' : 'warn'
                                              )
                                            }
                                            className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                              targetMod.warningMessage
                                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25'
                                            }`}
                                          >
                                            <AlertTriangle className="w-3 h-3" />
                                            {targetMod.warningMessage ? 'Clear Warning' : 'Send Warning'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                {
                                                  status: 'restricted',
                                                  reason: reportReasonText,
                                                  restrictedUntilMs: Date.now() + 24 * 60 * 60 * 1000,
                                                },
                                                'Restricted (24h)'
                                              )
                                            }
                                            className="px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 font-semibold hover:bg-orange-500/25 cursor-pointer disabled:opacity-50"
                                          >
                                            Restrict 24h
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                {
                                                  status: 'restricted',
                                                  reason: reportReasonText,
                                                  restrictedUntilMs: Date.now() + 7 * 24 * 60 * 60 * 1000,
                                                },
                                                'Restricted (7d)'
                                              )
                                            }
                                            className="px-2.5 py-1 rounded-lg bg-orange-500/15 text-orange-600 dark:text-orange-400 font-semibold hover:bg-orange-500/25 cursor-pointer disabled:opacity-50"
                                          >
                                            Restrict 7d
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                {
                                                  status: 'suspended',
                                                  reason: reportReasonText,
                                                },
                                                'Suspended'
                                              )
                                            }
                                            className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-400 font-semibold hover:bg-amber-500/25 cursor-pointer disabled:opacity-50"
                                          >
                                            Suspend
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                {
                                                  status: 'banned',
                                                  reason: reportReasonText,
                                                },
                                                'Permanently Banned'
                                              )
                                            }
                                            className="px-2.5 py-1 rounded-lg bg-rose-500 text-white font-semibold hover:bg-rose-600 cursor-pointer disabled:opacity-50"
                                          >
                                            Ban User
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                { blockCommunities: !targetMod.blockCommunities },
                                                targetMod.blockCommunities ? 'Allowed Communities' : 'Blocked Communities'
                                              )
                                            }
                                            className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                              targetMod.blockCommunities
                                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-500/25'
                                            }`}
                                          >
                                            <Users className="w-3 h-3" />
                                            {targetMod.blockCommunities ? 'Allow Communities' : 'Block Communities'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                { blockGroups: !targetMod.blockGroups },
                                                targetMod.blockGroups ? 'Allowed Groups' : 'Blocked Groups'
                                              )
                                            }
                                            className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                              targetMod.blockGroups
                                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/25'
                                            }`}
                                          >
                                            <Users className="w-3 h-3" />
                                            {targetMod.blockGroups ? 'Allow Groups' : 'Block Groups'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                { blockChannels: !targetMod.blockChannels },
                                                targetMod.blockChannels ? 'Allowed Channels' : 'Blocked Channels'
                                              )
                                            }
                                            className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                              targetMod.blockChannels
                                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-sky-500/15 text-sky-600 dark:text-sky-400 hover:bg-sky-500/25'
                                            }`}
                                          >
                                            <Radio className="w-3 h-3" />
                                            {targetMod.blockChannels ? 'Allow Channels' : 'Block Channels'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                { blockMedia: !targetMod.blockMedia },
                                                targetMod.blockMedia ? 'Allowed Media & Voice' : 'Blocked Media & Voice'
                                              )
                                            }
                                            className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                              targetMod.blockMedia
                                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-pink-500/15 text-pink-600 dark:text-pink-400 hover:bg-pink-500/25'
                                            }`}
                                          >
                                            <ImageOff className="w-3 h-3" />
                                            {targetMod.blockMedia ? 'Allow Media' : 'Block Media'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                { blockNewChats: !targetMod.blockNewChats },
                                                targetMod.blockNewChats ? 'Allowed New Chats' : 'Blocked New Chats'
                                              )
                                            }
                                            className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                              targetMod.blockNewChats
                                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-red-500/15 text-red-600 dark:text-red-400 hover:bg-red-500/25'
                                            }`}
                                          >
                                            <UserX className="w-3 h-3" />
                                            {targetMod.blockNewChats ? 'Allow New Chats' : 'Block New Chats'}
                                          </button>
                                          <button
                                            type="button"
                                            disabled={modBusy}
                                            onClick={() =>
                                              void handleUserAction(
                                                targetUserObj,
                                                { blockProfileEdit: !targetMod.blockProfileEdit },
                                                targetMod.blockProfileEdit ? 'Unlocked Profile Edit' : 'Locked Profile Edit'
                                              )
                                            }
                                            className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                                              targetMod.blockProfileEdit
                                                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                                : 'bg-slate-500/20 text-slate-600 dark:text-slate-300 hover:bg-slate-500/30'
                                            }`}
                                          >
                                            <Lock className="w-3 h-3" />
                                            {targetMod.blockProfileEdit ? 'Unlock Profile' : 'Lock Profile'}
                                          </button>
                                          {hasAnyUserRestriction(targetMod) && (
                                            <button
                                              type="button"
                                              disabled={modBusy}
                                              onClick={() =>
                                                void handleUserAction(
                                                  targetUserObj,
                                                  RESTORE_ALL_USER_PATCH,
                                                  'Restored All Access',
                                                  'info'
                                                )
                                              }
                                              className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 hover:bg-emerald-500/25 cursor-pointer disabled:opacity-50"
                                            >
                                              <RotateCcw className="w-3 h-3" />
                                              Restore All
                                            </button>
                                          )}
                                        </>
                                      )}
                                      {isEntityReport && (
                                        <button
                                          type="button"
                                          disabled={entBusy}
                                          onClick={() =>
                                            void handleEntityModeration(
                                              entType,
                                              r.chatId,
                                              r.targetName,
                                              { suspended: !entSuspended },
                                              entSuspended
                                                ? `Restored ${r.targetType}`
                                                : `Suspended ${r.targetType}`
                                            )
                                          }
                                          className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer disabled:opacity-50 ${
                                            entSuspended
                                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                              : 'bg-rose-500 text-white hover:bg-rose-600'
                                          }`}
                                        >
                                          {entBusy
                                            ? 'Saving...'
                                            : entSuspended
                                            ? `Restore ${r.targetType}`
                                            : `Suspend ${r.targetType}`}
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>

                    <div className={cardCls}>
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3">
                        Log Internal Moderation Case
                      </h4>
                      <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
                        <select
                          value={newReportKind}
                          onChange={(e) => setNewReportKind(e.target.value as 'spam' | 'fraud' | 'content')}
                          className={inputCls}
                        >
                          <option value="spam">Spam Report</option>
                          <option value="fraud">Fraud Report</option>
                          <option value="content">Content Mod</option>
                        </select>
                        <input
                          placeholder="Target user / chat"
                          value={newReportTarget}
                          onChange={(e) => setNewReportTarget(e.target.value)}
                          className={inputCls}
                        />
                        <select
                          value={newReportSeverity}
                          onChange={(e) => setNewReportSeverity(e.target.value as 'low' | 'medium' | 'high')}
                          className={inputCls}
                        >
                          <option value="low">Low Risk</option>
                          <option value="medium">Medium Risk</option>
                          <option value="high">High Risk</option>
                        </select>
                        <input
                          placeholder="Summary"
                          value={newReportSummary}
                          onChange={(e) => setNewReportSummary(e.target.value)}
                          className={inputCls}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!newReportTarget.trim() || !newReportSummary.trim()) return;
                            commit(
                              (prev) => ({
                                ...prev,
                                reports: [
                                  {
                                    id: `rep_${Date.now()}`,
                                    kind: newReportKind,
                                    target: newReportTarget.trim(),
                                    reporter: account.email,
                                    severity: newReportSeverity,
                                    summary: newReportSummary.trim(),
                                    status: 'open',
                                    createdAtMs: Date.now(),
                                  },
                                  ...prev.reports,
                                ],
                              }),
                              `Logged ${newReportKind.toUpperCase()} Report`,
                              newReportTarget.trim(),
                              newReportSeverity === 'high' ? 'warn' : 'info'
                            );
                            setNewReportTarget('');
                            setNewReportSummary('');
                          }}
                          className="px-3 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-semibold cursor-pointer"
                        >
                          Add Case
                        </button>
                      </div>
                    </div>

                    <div className={cardCls}>
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3">
                        Internal Cases Queue ({state.reports.length})
                      </h4>
                      {state.reports.length === 0 ? (
                        <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                          Clean queue. Spam reports, fraud investigations, and content moderation reviews appear here.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {state.reports.map((r) => (
                            <div
                              key={r.id}
                              className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] flex flex-wrap items-center justify-between gap-3 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="flex items-center gap-2 font-bold text-[#0B1220] dark:text-white">
                                  <span className="uppercase px-1.5 py-0.5 rounded bg-[#1682FB]/15 text-[#1682FB] text-[10px]">
                                    {r.kind}
                                  </span>
                                  <span>{r.target}</span>
                                  <span
                                    className={`text-[10px] uppercase px-1.5 py-0.5 rounded ${
                                      r.severity === 'high'
                                        ? 'bg-rose-500/15 text-rose-500'
                                        : r.severity === 'medium'
                                        ? 'bg-amber-500/15 text-amber-500'
                                        : 'bg-emerald-500/15 text-emerald-500'
                                    }`}
                                  >
                                    {r.severity}
                                  </span>
                                </div>
                                <div className="text-[#4D627B] dark:text-[#C5D3E8] mt-1">{r.summary}</div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {(['open', 'reviewing', 'resolved'] as const).map((st) => (
                                  <button
                                    key={st}
                                    type="button"
                                    onClick={() =>
                                      commit(
                                        (prev) => ({
                                          ...prev,
                                          reports: prev.reports.map((x) =>
                                            x.id === r.id ? { ...x, status: st } : x
                                          ),
                                        }),
                                        'Updated Report Status',
                                        `${r.target} → ${st}`,
                                        'info'
                                      )
                                    }
                                    className={`px-2 py-1 rounded-lg capitalize font-semibold cursor-pointer ${
                                      r.status === st
                                        ? 'bg-[#1682FB] text-white'
                                        : 'bg-white dark:bg-[#111B2E] text-[#657A94] dark:text-[#8DA2C0]'
                                    }`}
                                  >
                                    {st}
                                  </button>
                                ))}
                                <button
                                  type="button"
                                  onClick={() => {
                                    commit(
                                      (prev) => ({
                                        ...prev,
                                        reports: prev.reports.filter((x) => x.id !== r.id),
                                      }),
                                      'Dismissed & Deleted Case',
                                      r.target,
                                      'info'
                                    );
                                    showToast('Case dismissed and removed.');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-500 hover:bg-rose-500 hover:text-white font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Trash2 className="w-3 h-3" />
                                  Dismiss
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Message Abuse Detection */}
                {safetyView === 'abuse' && (
                  <div className="space-y-4">
                    <div className={cardCls}>
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-2">
                        Abuse Detection Keywords
                      </h4>
                      <div className="flex gap-2 mb-3">
                        <input
                          value={newKeyword}
                          onChange={(e) => setNewKeyword(e.target.value)}
                          placeholder="Add flagged word or phrase..."
                          className={inputCls}
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const kw = newKeyword.trim().toLowerCase();
                            if (!kw || state.abuseKeywords.includes(kw)) return;
                            commit(
                              (prev) => ({ ...prev, abuseKeywords: [...prev.abuseKeywords, kw] }),
                              'Added Abuse Rule',
                              kw,
                              'security'
                            );
                            setNewKeyword('');
                          }}
                          className="px-4 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-semibold cursor-pointer shrink-0"
                        >
                          Add Rule
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {state.abuseKeywords.map((kw) => (
                          <span
                            key={kw}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-500 text-xs font-semibold"
                          >
                            {kw}
                            <button
                              type="button"
                              onClick={() =>
                                commit(
                                  (prev) => ({
                                    ...prev,
                                    abuseKeywords: prev.abuseKeywords.filter((x) => x !== kw),
                                  }),
                                  'Removed Abuse Rule',
                                  kw,
                                  'info'
                                )
                              }
                              className="cursor-pointer hover:opacity-70"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className={cardCls}>
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3">
                        Live Scan Matches ({abuseHits.length})
                      </h4>
                      {abuseHits.length === 0 ? (
                        <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                          Zero abusive or risky keyword matches detected in currently synced messages.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {abuseHits.map((h) => (
                            <div key={h.messageId} className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-xs space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#0B1220] dark:text-white">
                                  {h.senderName} in {h.chatTitle}
                                </span>
                                <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500 text-[10px] font-bold">
                                  {h.keyword}
                                </span>
                              </div>
                              <p className="text-[#4D627B] dark:text-[#C5D3E8]">{h.text}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* ============== TAB 5: MONETIZATION ============== */}
            {activeTab === 'monetization' && (
              <div className="space-y-4">
                {/* Direct shortcut to live Redeem & UPI Approval console */}
                <div className="rounded-[22px] bg-gradient-to-r from-amber-500 to-orange-500 text-white p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs uppercase font-bold opacity-90">Live Payment & Redeem Console</div>
                    <div className="text-base font-bold mt-0.5">
                      {pendingUpi.length} pending UPI proofs · {redeemCodes.length} redeem codes
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenPremium();
                    }}
                    className="px-4 py-2 rounded-xl bg-white text-orange-600 text-xs font-bold cursor-pointer"
                  >
                    Open Live Billing Console
                  </button>
                </div>

                {/* Subscription Management */}
                <div className={cardCls}>
                  <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3 flex items-center gap-2">
                    <Crown className="w-4 h-4 text-amber-500" />
                    Subscription Management ({subscribers.length})
                  </h4>
                  {subscribers.length === 0 ? (
                    <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                      No live subscriptions yet. Subscribers unlocked via UPI, card, or 15-minute redeem codes appear here.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {subscribers.map((s) => {
                        const active = s.expiresAtMs > Date.now();
                        return (
                          <div
                            key={`${s.uid}_${s.paymentId}`}
                            className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-[#0B1220] dark:text-white truncate">
                                {s.email || s.uid}
                              </div>
                              <div className="text-[#657A94] dark:text-[#8DA2C0]">
                                {getPlanSpecById(s.planId)?.name || s.planId} · {s.provider} · Ref: {s.paymentId}
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                                active
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-rose-500/15 text-rose-500'
                              }`}
                            >
                              {active ? `Active until ${formatTime(s.expiresAtMs)}` : 'Expired'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Payment Management */}
                <div className={cardCls}>
                  <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#1682FB]" />
                    Payment Management (Pending UPI Proofs)
                  </h4>
                  {pendingUpi.length === 0 ? (
                    <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                      All UPI payment proofs are cleared.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {pendingUpi.map((p) => (
                        <div key={p.requestId} className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold text-[#0B1220] dark:text-white">
                              {p.email} · ₹{p.amountInr} ({p.app.toUpperCase()})
                            </div>
                            <div className="text-[#657A94] dark:text-[#8DA2C0]">UTR: {p.utr}</div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-500 font-bold uppercase text-[10px]">
                            {p.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Advertisement Management */}
                <div className={cardCls}>
                  <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3 flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-[#1682FB]" />
                    Advertisement Management ({state.ads.length})
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-5 gap-2 mb-3">
                    <input
                      placeholder="Campaign title"
                      value={newAdTitle}
                      onChange={(e) => setNewAdTitle(e.target.value)}
                      className={inputCls}
                    />
                    <input
                      placeholder="Sponsor name"
                      value={newAdSponsor}
                      onChange={(e) => setNewAdSponsor(e.target.value)}
                      className={inputCls}
                    />
                    <select
                      value={newAdPlacement}
                      onChange={(e) => setNewAdPlacement(e.target.value as AdCampaign['placement'])}
                      className={inputCls}
                    >
                      <option>Chat List Banner</option>
                      <option>Status Feed</option>
                      <option>Channel Sponsor</option>
                    </select>
                    <input
                      type="number"
                      placeholder="Budget ₹"
                      value={newAdBudget}
                      onChange={(e) => setNewAdBudget(e.target.value)}
                      className={inputCls}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!newAdTitle.trim()) return;
                        commit(
                          (prev) => ({
                            ...prev,
                            ads: [
                              {
                                id: `ad_${Date.now()}`,
                                title: newAdTitle.trim(),
                                sponsor: newAdSponsor.trim() || 'Partner',
                                placement: newAdPlacement,
                                budgetInr: Math.max(0, Number(newAdBudget) || 0),
                                status: 'active',
                                impressions: 0,
                                createdAtMs: Date.now(),
                              },
                              ...prev.ads,
                            ],
                          }),
                          'Created Ad Campaign',
                          newAdTitle.trim(),
                          'info'
                        );
                        setNewAdTitle('');
                        setNewAdSponsor('');
                      }}
                      className="px-3 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-semibold cursor-pointer"
                    >
                      Create Ad
                    </button>
                  </div>
                  {state.ads.length === 0 ? (
                    <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                      No ad campaigns configured yet. Premium users remain ad-free automatically.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {state.ads.map((ad) => (
                        <div
                          key={ad.id}
                          className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div>
                            <div className="font-bold text-[#0B1220] dark:text-white">
                              {ad.title} · <span className="text-[#1682FB]">{ad.placement}</span>
                            </div>
                            <div className="text-[#657A94] dark:text-[#8DA2C0]">
                              {ad.sponsor} · Budget ₹{ad.budgetInr}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                commit(
                                  (prev) => ({
                                    ...prev,
                                    ads: prev.ads.map((x) =>
                                      x.id === ad.id
                                        ? { ...x, status: x.status === 'active' ? 'paused' : 'active' }
                                        : x
                                    ),
                                  }),
                                  'Toggled Ad Status',
                                  ad.title,
                                  'info'
                                )
                              }
                              className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                                ad.status === 'active'
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                                  : 'bg-amber-500/15 text-amber-500'
                              }`}
                            >
                              {ad.status === 'active' ? 'Active (Pause)' : 'Paused (Resume)'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                commit(
                                  (prev) => ({ ...prev, ads: prev.ads.filter((x) => x.id !== ad.id) }),
                                  'Deleted Ad Campaign',
                                  ad.title,
                                  'info'
                                )
                              }
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* ============== TAB 6: SYSTEM & OPS ============== */}
            {activeTab === 'system' && (
              <div className="space-y-4">
                {/* Live Backend Server URL for GitHub Pages AI & Closed-App Web Push */}
                <div className={cardCls}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h4 className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                      <Server className="w-4 h-4 text-[#1682FB]" />
                      Live Backend Server URL (GitHub Pages AI + Push)
                    </h4>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        backendUrlInput.trim() || getRuntimeApiBaseUrl() || getEffectiveApiBaseUrl()
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {backendUrlInput.trim() || getEffectiveApiBaseUrl() ? 'LINKED' : 'NOT LINKED'}
                    </span>
                  </div>
                  <p className="text-xs text-[#657A94] dark:text-[#8DA2C0] mb-3">
                    GitHub Pages is static-only. Deploy your backend once for free (on Render.com using render.yaml or public Cloud Run) with GEMINI_API_KEY + VAPID keys, then paste its public https:// URL here so ALL GitHub Pages users get full AI and closed-app push notifications.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="url"
                      value={backendUrlInput}
                      onChange={(e) => {
                        setBackendUrlInput(e.target.value);
                        setBackendUrlStatus(null);
                      }}
                      placeholder="https://minglewavechat-backend.onrender.com"
                      className="flex-1 px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] border border-black/10 dark:border-white/10 text-xs font-mono text-[#0B1220] dark:text-white outline-none focus:border-[#1682FB]"
                    />
                    <button
                      type="button"
                      disabled={savingBackendUrl}
                      onClick={async () => {
                        const raw = backendUrlInput.trim();
                        setSavingBackendUrl(true);
                        setBackendUrlStatus(null);
                        try {
                          if (!raw) {
                            setRuntimeApiBaseUrl('');
                            await saveAppRuntimeConfigInFirestore('');
                            setBackendUrlStatus({ ok: true, text: 'Backend URL cleared.' });
                            commit((p) => p, 'Cleared Backend URL', 'Static fallback mode', 'security');
                            showToast('Backend URL cleared.');
                            return;
                          }
                          const check = await testBackendServerHealth(raw);
                          if (!check.ok) {
                            setBackendUrlStatus({
                              ok: false,
                              text: check.error || 'Could not verify backend server.',
                            });
                            return;
                          }
                          setRuntimeApiBaseUrl(check.normalizedUrl);
                          setBackendUrlInput(check.normalizedUrl);
                          await saveAppRuntimeConfigInFirestore(check.normalizedUrl);
                          setBackendUrlStatus({
                            ok: true,
                            text: `Connected! Push: ${check.pushReady ? 'Ready' : 'Off'} · Server Gemini AI: ${check.hasKey ? 'Ready' : 'Add GEMINI_API_KEY on server'}.`,
                          });
                          commit((p) => p, 'Updated Backend Server URL', check.normalizedUrl, 'security');
                          showToast('Backend server URL verified and synced to all users.');
                        } catch (err) {
                          setBackendUrlStatus({
                            ok: false,
                            text: err instanceof Error ? err.message : 'Failed to save backend URL.',
                          });
                        } finally {
                          setSavingBackendUrl(false);
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-[#3390EC] hover:brightness-110 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shrink-0 flex items-center justify-center gap-1.5"
                    >
                      {savingBackendUrl ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                      <span>{savingBackendUrl ? 'Testing & Saving...' : 'Test & Save URL'}</span>
                    </button>
                  </div>
                  {backendUrlStatus && (
                    <div
                      className={`mt-2 text-[11px] font-semibold ${
                        backendUrlStatus.ok
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-500'
                      }`}
                    >
                      {backendUrlStatus.text}
                    </div>
                  )}
                  {(backendUrlInput || getRuntimeApiBaseUrl()) && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        disabled={savingBackendUrl}
                        onClick={async () => {
                          setSavingBackendUrl(true);
                          try {
                            setBackendUrlInput('');
                            setRuntimeApiBaseUrl('');
                            await saveAppRuntimeConfigInFirestore('');
                            setBackendUrlStatus({ ok: true, text: 'Backend URL removed.' });
                            showToast('Backend URL removed.');
                          } catch (err) {
                            setBackendUrlStatus({
                              ok: false,
                              text: err instanceof Error ? err.message : 'Could not clear backend URL.',
                            });
                          } finally {
                            setSavingBackendUrl(false);
                          }
                        }}
                        className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Clear URL
                      </button>
                    </div>
                  )}
                </div>

                {/* Admin-Only Gemini AI Key Configuration */}
                <div className={cardCls}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                    <h4 className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#1682FB]" />
                      Gemini AI Engine & API Key (Admin Only)
                    </h4>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        geminiKeyInput.trim() || getStoredGeminiApiKey()
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      {geminiKeyInput.trim() || getStoredGeminiApiKey() ? 'CONFIGURED' : 'NOT SET'}
                    </span>
                  </div>
                  <p className="text-xs text-[#657A94] dark:text-[#8DA2C0] mb-3">
                    Only administrators can view or change the Google AI Studio Gemini API key. Hidden from regular user Settings → Help and synced securely under admin-only Firestore permissions.
                  </p>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showGeminiKey ? 'text' : 'password'}
                        value={geminiKeyInput}
                        onChange={(e) => {
                          setGeminiKeyInput(e.target.value);
                          setGeminiKeyStatus(null);
                        }}
                        placeholder="Paste Gemini API key (AIza...)"
                        className="w-full pl-3 pr-9 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] border border-black/10 dark:border-white/10 text-xs font-mono text-[#0B1220] dark:text-white outline-none focus:border-[#1682FB]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowGeminiKey((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#657A94] dark:text-[#8DA2C0] cursor-pointer"
                        aria-label={showGeminiKey ? 'Hide Gemini API key' : 'Show Gemini API key'}
                      >
                        {showGeminiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={savingGeminiKey}
                      onClick={async () => {
                        const cleaned = geminiKeyInput.trim();
                        setSavingGeminiKey(true);
                        setGeminiKeyStatus(null);
                        try {
                          setStoredGeminiApiKey(cleaned);
                          setGeminiKeyInput(cleaned);
                          await saveAdminGeminiConfigInFirestore({
                            geminiApiKey: cleaned,
                            updatedByEmail: account.email,
                          });
                          if (!cleaned) {
                            setGeminiKeyStatus({ ok: true, text: 'Gemini API key cleared from Admin Config.' });
                            commit((p) => p, 'Cleared Gemini API Key', 'Removed key', 'security');
                            showToast('Gemini API key cleared.');
                            return;
                          }
                          const verifyRes = await testGeminiApiKey(cleaned);
                          if (verifyRes.ok) {
                            setGeminiKeyStatus({
                              ok: true,
                              text: `Saved & connected! Live Gemini AI active (${verifyRes.model}).`,
                            });
                            commit((p) => p, 'Updated Gemini API Key', `Verified (${verifyRes.model})`, 'security');
                            showToast('Gemini API key verified and saved.');
                          } else {
                            setGeminiKeyStatus({
                              ok: false,
                              text: verifyRes.error || 'Key saved, but Gemini verification failed.',
                            });
                          }
                        } catch (err) {
                          setGeminiKeyStatus({
                            ok: false,
                            text: err instanceof Error ? err.message : 'Failed to save Gemini API key.',
                          });
                        } finally {
                          setSavingGeminiKey(false);
                        }
                      }}
                      className="px-4 py-2 rounded-xl bg-[#3390EC] hover:brightness-110 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer shrink-0 flex items-center justify-center gap-1.5"
                    >
                      {savingGeminiKey ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                      <span>{savingGeminiKey ? 'Saving & Verifying...' : 'Save & Verify'}</span>
                    </button>
                  </div>
                  {geminiKeyStatus && (
                    <div
                      className={`mt-2 text-[11px] font-semibold ${
                        geminiKeyStatus.ok
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-500'
                      }`}
                    >
                      {geminiKeyStatus.text}
                    </div>
                  )}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <a
                      href="https://aistudio.google.com/app/apikey"
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-[#1682FB] hover:underline inline-flex items-center gap-1"
                    >
                      <span>Open Google AI Studio API Keys</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    {(geminiKeyInput || getStoredGeminiApiKey()) && (
                      <button
                        type="button"
                        disabled={savingGeminiKey}
                        onClick={async () => {
                          setSavingGeminiKey(true);
                          try {
                            setGeminiKeyInput('');
                            setStoredGeminiApiKey('');
                            await saveAdminGeminiConfigInFirestore({
                              geminiApiKey: '',
                              updatedByEmail: account.email,
                            });
                            setGeminiKeyStatus({ ok: true, text: 'Gemini API key removed.' });
                            commit((p) => p, 'Removed Gemini API Key', 'Admin cleared key', 'security');
                            showToast('Gemini API key removed.');
                          } catch (err) {
                            setGeminiKeyStatus({
                              ok: false,
                              text: err instanceof Error ? err.message : 'Could not remove Gemini API key.',
                            });
                          } finally {
                            setSavingGeminiKey(false);
                          }
                        }}
                        className="text-[11px] font-semibold text-rose-500 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        Clear Key
                      </button>
                    )}
                  </div>
                </div>

                {/* Feature Enable/Disable Controls */}
                <div className={cardCls}>
                  <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3 flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#1682FB]" />
                    Feature Enable / Disable Controls
                  </h4>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {(
                      [
                        ['ghostCalls', 'Ghost / Anon Calls'],
                        ['aiToolkit', 'AI Smart Toolkit'],
                        ['statusUpdates', 'Status Updates'],
                        ['channels', 'Channels'],
                        ['communities', 'Communities'],
                        ['redeemCodes', 'Redeem Codes'],
                        ['publicDiscovery', 'Global Discovery'],
                        ['voiceNotes', 'Voice Notes'],
                      ] as [keyof FeatureFlagsState, string][]
                    ).map(([key, label]) => {
                      const on = state.featureFlags[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() =>
                            commit(
                              (prev) => ({
                                ...prev,
                                featureFlags: { ...prev.featureFlags, [key]: !on },
                              }),
                              `Feature Flag ${!on ? 'Enabled' : 'Disabled'}`,
                              label,
                              'security'
                            )
                          }
                          className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                            on
                              ? 'bg-[#1682FB]/10 border-[#1682FB]/40 text-[#0B1220] dark:text-white'
                              : 'bg-[#EFF3F8] dark:bg-[#0B1220] border-transparent text-[#657A94] dark:text-[#8DA2C0]'
                          }`}
                        >
                          <div className="text-xs font-semibold truncate">{label}</div>
                          <div className={`text-[10px] font-bold mt-1 ${on ? 'text-[#1682FB]' : 'text-rose-500'}`}>
                            {on ? 'ENABLED' : 'DISABLED'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Global Announcement & Maintenance Mode */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className={cardCls}>
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                        <Bell className="w-4 h-4 text-[#1682FB]" />
                        Global Announcement System
                      </h4>
                      <button
                        type="button"
                        onClick={() =>
                          commit(
                            (prev) => ({
                              ...prev,
                              announcement: {
                                ...prev.announcement,
                                active: !prev.announcement.active,
                                updatedAtMs: Date.now(),
                              },
                            }),
                            state.announcement.active ? 'Cleared Announcement' : 'Published Announcement',
                            state.announcement.title,
                            'info'
                          )
                        }
                        className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                          state.announcement.active
                            ? 'bg-emerald-500 text-white'
                            : 'bg-[#EFF3F8] dark:bg-[#0B1220] text-[#657A94] dark:text-[#8DA2C0]'
                        }`}
                      >
                        {state.announcement.active ? 'LIVE' : 'OFF'}
                      </button>
                    </div>
                    <div className="space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          value={state.announcement.title}
                          onChange={(e) =>
                            setState((prev) => ({
                              ...prev,
                              announcement: { ...prev.announcement, title: e.target.value },
                            }))
                          }
                          placeholder="Announcement title"
                          className={inputCls}
                        />
                        <select
                          value={state.announcement.severity}
                          onChange={(e) =>
                            setState((prev) => ({
                              ...prev,
                              announcement: {
                                ...prev.announcement,
                                severity: e.target.value as GlobalAnnouncementState['severity'],
                              },
                            }))
                          }
                          className={inputCls}
                        >
                          <option value="info">Info</option>
                          <option value="update">Update</option>
                          <option value="warning">Warning</option>
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        value={state.announcement.message}
                        onChange={(e) =>
                          setState((prev) => ({
                            ...prev,
                            announcement: { ...prev.announcement, message: e.target.value },
                          }))
                        }
                        placeholder="Write message to display in the app banner..."
                        className={inputCls}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          commit(
                            (prev) => ({
                              ...prev,
                              announcement: {
                                ...prev.announcement,
                                active: Boolean(prev.announcement.message.trim()),
                                updatedAtMs: Date.now(),
                              },
                            }),
                            'Updated Announcement Banner',
                            state.announcement.title,
                            'info'
                          );
                          showToast('Global announcement saved.');
                        }}
                        className="w-full py-2 rounded-xl bg-[#1682FB] text-white text-xs font-semibold cursor-pointer"
                      >
                        Save & Publish Banner
                      </button>
                    </div>
                  </div>

                  <div className={cardCls}>
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                        <Wrench className="w-4 h-4 text-amber-500" />
                        App Maintenance Mode
                      </h4>
                      <button
                        type="button"
                        onClick={() => {
                          const nextVal = !state.maintenance.enabled;
                          commit(
                            (prev) => ({
                              ...prev,
                              maintenance: { ...prev.maintenance, enabled: nextVal },
                            }),
                            nextVal ? 'Enabled Maintenance Mode' : 'Disabled Maintenance Mode',
                            state.maintenance.estimatedReturn,
                            'warn'
                          );
                          showToast(nextVal ? 'Maintenance banner enabled.' : 'Maintenance mode turned off.');
                        }}
                        className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                          state.maintenance.enabled
                            ? 'bg-amber-500 text-white'
                            : 'bg-[#EFF3F8] dark:bg-[#0B1220] text-[#657A94] dark:text-[#8DA2C0]'
                        }`}
                      >
                        {state.maintenance.enabled ? 'ACTIVE' : 'OFF'}
                      </button>
                    </div>
                    <div className="space-y-2">
                      <input
                        value={state.maintenance.estimatedReturn}
                        onChange={(e) =>
                          setState((prev) => ({
                            ...prev,
                            maintenance: { ...prev.maintenance, estimatedReturn: e.target.value },
                          }))
                        }
                        placeholder="Estimated return (e.g. 30 minutes)"
                        className={inputCls}
                      />
                      <textarea
                        rows={2}
                        value={state.maintenance.message}
                        onChange={(e) =>
                          setState((prev) => ({
                            ...prev,
                            maintenance: { ...prev.maintenance, message: e.target.value },
                          }))
                        }
                        placeholder="Maintenance message"
                        className={inputCls}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          commit((p) => p, 'Saved Maintenance Notice', state.maintenance.estimatedReturn, 'warn');
                          showToast('Maintenance settings saved.');
                        }}
                        className="w-full py-2 rounded-xl bg-amber-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        Save Maintenance Notice
                      </button>
                    </div>
                  </div>
                </div>

                {/* Version Management */}
                <div className={cardCls}>
                  <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3 flex items-center gap-2">
                    <Globe className="w-4 h-4 text-[#1682FB]" />
                    Version Management
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mb-2">
                    <input
                      value={state.version.currentVersion}
                      onChange={(e) =>
                        setState((prev) => ({
                          ...prev,
                          version: { ...prev.version, currentVersion: e.target.value },
                        }))
                      }
                      placeholder="Current version"
                      className={inputCls}
                    />
                    <input
                      value={state.version.minSupportedVersion}
                      onChange={(e) =>
                        setState((prev) => ({
                          ...prev,
                          version: { ...prev.version, minSupportedVersion: e.target.value },
                        }))
                      }
                      placeholder="Min supported version"
                      className={inputCls}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setState((prev) => ({
                          ...prev,
                          version: { ...prev.version, forceUpdate: !prev.version.forceUpdate },
                        }))
                      }
                      className={`px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer ${
                        state.version.forceUpdate
                          ? 'bg-rose-500/15 text-rose-500'
                          : 'bg-[#EFF3F8] dark:bg-[#0B1220] text-[#657A94] dark:text-[#8DA2C0]'
                      }`}
                    >
                      Force Update: {state.version.forceUpdate ? 'ON' : 'OFF'}
                    </button>
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      value={state.version.releaseNotes}
                      onChange={(e) =>
                        setState((prev) => ({
                          ...prev,
                          version: { ...prev.version, releaseNotes: e.target.value },
                        }))
                      }
                      placeholder="Release notes..."
                      className={inputCls}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        commit(
                          (prev) => ({
                            ...prev,
                            version: { ...prev.version, updatedAtMs: Date.now() },
                          }),
                          'Published Version Info',
                          `v${state.version.currentVersion}`,
                          'info'
                        );
                        showToast(`Version v${state.version.currentVersion} saved.`);
                      }}
                      className="px-4 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      Save Version
                    </button>
                  </div>
                </div>

                {/* Database & Backup Management */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className={cardCls}>
                    <h4 className="text-sm font-bold text-[#0B1220] dark:text-white mb-3 flex items-center gap-2">
                      <Database className="w-4 h-4 text-[#1682FB]" />
                      Database Management
                    </h4>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      {[
                        ['users / lookup', directoryUsers.length],
                        ['chats', chats.length],
                        ['messages (synced)', totalMessages],
                        ['channels', channels.length],
                        ['communities', communities.length],
                        ['calls', calls.length],
                        ['bugReports', bugReports.length],
                        ['subscribers', subscribers.length],
                      ].map(([col, count]) => (
                        <div key={String(col)} className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] flex items-center justify-between">
                          <span className="text-[#657A94] dark:text-[#8DA2C0] truncate">{col}</span>
                          <span className="font-bold text-[#0B1220] dark:text-white tabular-nums">{count}</span>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className={cardCls}>
                    <div className="flex items-center justify-between mb-3">
                      <h4 className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                        <HardDrive className="w-4 h-4 text-emerald-500" />
                        Backup Management
                      </h4>
                      <button
                        type="button"
                        onClick={() => handleCreateBackup(true)}
                        className="px-3 py-1.5 rounded-xl bg-[#1682FB] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        Create & Download
                      </button>
                    </div>
                    {state.backups.length === 0 ? (
                      <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                        No backup snapshots yet. Click Create & Download to export a JSON backup.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {state.backups.map((b) => (
                          <div key={b.id} className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] flex items-center justify-between text-xs">
                            <div>
                              <div className="font-semibold text-[#0B1220] dark:text-white">{b.label}</div>
                              <div className="text-[11px] text-[#657A94] dark:text-[#8DA2C0]">
                                {b.recordsCount} records · {Math.max(1, Math.round(b.sizeBytes / 1024))} KB
                              </div>
                            </div>
                            <span className="text-[10px] text-[#657A94] dark:text-[#8DA2C0]">
                              {formatTime(b.createdAtMs)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* System Logs */}
                <div className={cardCls}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                    <h4 className="text-sm font-bold text-[#0B1220] dark:text-white flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-[#1682FB]" />
                      System Logs ({filteredLogs.length})
                    </h4>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <input
                        placeholder="Filter logs..."
                        value={logQuery}
                        onChange={(e) => setLogQuery(e.target.value)}
                        className="px-2.5 py-1 rounded-lg bg-[#EFF3F8] dark:bg-[#0B1220] text-xs text-[#0B1220] dark:text-white outline-none w-36"
                      />
                      {(['all', 'info', 'warn', 'error', 'security'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          type="button"
                          onClick={() => setLogFilter(lvl)}
                          className={`px-2 py-1 rounded-lg text-[10px] font-bold uppercase cursor-pointer ${
                            logFilter === lvl
                              ? 'bg-[#1682FB] text-white'
                              : 'bg-[#EFF3F8] dark:bg-[#0B1220] text-[#657A94] dark:text-[#8DA2C0]'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          downloadJsonFile(`minglewave-system-logs-${Date.now()}.json`, filteredLogs);
                          showToast('System logs downloaded.');
                        }}
                        className="px-2 py-1 rounded-lg bg-black/10 dark:bg-white/10 text-[10px] font-bold cursor-pointer"
                      >
                        Export
                      </button>
                    </div>
                  </div>
                  <div className="space-y-1.5 max-h-60 overflow-y-auto font-mono text-[11px]">
                    {filteredLogs.map((l) => (
                      <div
                        key={l.id}
                        className="px-2.5 py-1.5 rounded-lg bg-[#EFF3F8] dark:bg-[#0B1220] flex items-start justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <span
                            className={`font-bold uppercase mr-2 ${
                              l.level === 'error'
                                ? 'text-rose-500'
                                : l.level === 'warn'
                                ? 'text-amber-500'
                                : l.level === 'security'
                                ? 'text-violet-500'
                                : 'text-[#1682FB]'
                            }`}
                          >
                            [{l.level}]
                          </span>
                          <span className="text-[#657A94] dark:text-[#8DA2C0] mr-2">{l.source}:</span>
                          <span className="text-[#0B1220] dark:text-[#EEF4FC]">{l.message}</span>
                        </div>
                        <span className="text-[10px] text-[#657A94] dark:text-[#8DA2C0] shrink-0">
                          {formatTime(l.atMs)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
