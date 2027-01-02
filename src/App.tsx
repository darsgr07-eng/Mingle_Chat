import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  getRedirectResult,
  GoogleAuthProvider,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updatePassword,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  CircleDot,
  Crown,
  Gamepad2,
  Lock,
  MessageCircle,
  Moon,
  Phone,
  Settings,
  ShieldCheck,
  Star,
  Sun,
  Users,
} from 'lucide-react';
import {
  auth,
  db,
  extractIndianTenDigits,
  formatFirebaseAuthError,
  generateId,
  githubProvider,
  googleProvider,
  handleFirestoreError,
  isAdminEmail,
  isValidUsername,
  normalizeUsername,
  OperationType,
  sanitizeEmailLookupKey,
  sanitizeId,
  sanitizePhoneLookupKey,
  sanitizeUsernameLookupKey,
} from './lib/firebase';
import firebaseConfig from '../firebase-applet-config.json';
import {
  apiFetch,
  formatApiHttpError,
  getLocalAssistantReply,
  isStaticMissingBackendResponse,
  markStaticBackendMissing,
  setRuntimeApiBaseUrl,
  shouldBypassMissingBackend,
} from './lib/api';
import {
  closeIncomingCallNotification,
  notifyServerOfBugReport,
  notifyServerOfCancelCall,
  notifyServerOfIncomingCall,
  notifyServerOfNewMessage,
  registerPushServiceWorker,
  showIncomingCallNotification,
  showIncomingMessageNotification,
  showSystemBugNotification,
  subscribeUserToBackgroundPush,
} from './lib/push';
import {
  isAssistantVoiceId,
  playIncomingRingtone,
  playReceivePop,
  playSendPop,
  speakAssistantText,
  stopIncomingRingtone,
  unlockAudioPlayback,
  type AssistantVoiceId,
  type PreferredLanguage,
} from './lib/sound';
import {
  buildStudioAudioBlob,
  encodeStudioAudioMeta,
  ensureFitImageDataUrl,
  saveStudioAudio,
} from './lib/audioStudio';
import {
  ensureMingleAssistantWorkspace,
  getResolvedChatTitle,
  isFakeDemoChat,
  isFakeDemoId,
  isStatusActive,
  MINGLE_ASSISTANT_ID,
  MINGLE_ASSISTANT_NAME,
  seedInitialWorkspace,
  STATUS_TTL_MS,
} from './lib/seedData';
import type {
  BugReport,
  CallLog,
  CallSignal,
  CallSignalType,
  CallType,
  Channel,
  ChannelPost,
  ChatMessage,
  ChatThread,
  Community,
  CommunityVisibility,
  ContactEntry,
  DisappearingMode,
  MessageStatus,
  PeerActivityType,
  SendPermission,
  StatusUpdate,
  StatusViewRecord,
  UserAccount,
  UserLookupProfile,
} from './types/whatsapp';
import { LoginScreen, OnboardingProfileScreen } from './components/LoginScreen';
import { ChatListPane } from './components/ChatListPane';
import { ChatRoom } from './components/ChatRoom';
import { CallScreen } from './components/CallScreen';
import { UpdatesTab } from './components/UpdatesTab';
import { CommunitiesTab } from './components/CommunitiesTab';
import { CallsTab } from './components/CallsTab';
import { SettingsView, type SettingsSection } from './components/SettingsView';
import { NexxoraWebsite } from './components/NexxoraWebsite';
import { ChatInfoModal, ImageLightbox } from './components/Modals';
import { NewChatModal } from './components/NewChatModal';
import { Avatar } from './components/Avatar';
import { PremiumModal } from './components/PremiumModal';
import { AppLockModal } from './components/AppLockModal';
import { AiToolkitModal } from './components/AiToolkitModal';
import { GlobalDiscoveryModal } from './components/GlobalDiscoveryModal';
import { SuperSuiteModal, type SuiteTab } from './components/SuperSuiteModal';
import { GamesHub } from './components/GamesHub';
import { PreCallModal } from './components/PreCallModal';
import { AdvancedHubModal } from './components/AdvancedHubModal';
import {
  ADMIN_CONSOLE_UPDATED_EVENT,
  AdminPanelModal,
  loadAdminConsolePublicBanners,
} from './components/AdminPanelModal';
import {
  getEffectiveModerationStatus,
  isUserRestrictedOrBlocked,
  subscribeMyModeration,
  type UserModerationDoc,
} from './lib/moderationFirestore';
import {
  fetchAdminGeminiConfigFromFirestore,
  fetchAppRuntimeConfigFromFirestore,
  isOwnerAdminEmail,
  makeEntityModDocId,
  refreshFreshTokenVerification,
  subscribeAllAdminAccounts,
  subscribeEntityModeration,
  subscribeMyAdminAccount,
  type AdminAccountDoc,
  type EntityModerationDoc,
} from './lib/adminFirestore';
import {
  fetchMerchantUpiConfigFromFirestore,
  listAdminUpiRequestsFromFirestore,
  listMyUpiRequestsFromFirestore,
} from './lib/upiFirestore';
import {
  applyAppearanceToDocument,
  calculateAgeFromDob,
  clearPendingParentalSetup,
  DEFAULT_SUITE_STATE,
  getTodayDateKey,
  loadPendingParentalSetup,
  loadSuiteState,
  maskProfanity,
  savePendingParentalSetup,
  saveSuiteState,
  type MingleSuiteState,
} from './lib/suiteStore';
import {
  assessPhoneSpamRisk,
  DEFAULT_FEATURE_STATE,
  DEFAULT_PREMIUM_PLANS,
  getPlanSpecById,
  hasPremiumFeature,
  loadFeatureState,
  saveFeatureState,
  type CallRecordingItem,
  type MingleFeatureState,
  type PremiumStatusSnapshot,
} from './lib/features';
import {
  fetchUserEntitlementFromFirestore,
  listAdminRedeemCodesFromFirestore,
  listAdminSubscribersFromFirestore,
} from './lib/redeemFirestore';
import {
  queuePendingCoinsSync,
  subscribeArcadeWallet,
  syncEquipVehicleInFirestore,
  syncGaragePurchaseInFirestore,
  syncGarageSellInFirestore,
} from './lib/arcadeWalletFirestore';
import { subscribeArcadeTuning } from './lib/arcadeTuningFirestore';
import { setArcadeSyncHooks } from './game/arcadeStore';
import {
  parseMingleQrPayload,
  type MingleQrPayload,
} from './components/QrCodeModal';
import {
  deleteUserReportInFirestore,
  submitUserReportToFirestore,
  subscribeUserReports,
  updateUserReportInFirestore,
  type UserReportCategory,
  type UserReportDoc,
  type UserReportSeverity,
  type UserReportStatus,
  type UserReportTargetType,
} from './lib/reportsFirestore';
import {
  clearProfileViewsInFirestore,
  recordProfileViewInFirestore,
  subscribeProfileViews,
  type ProfileViewDoc,
  type ProfileViewSource,
} from './lib/profileViewsFirestore';
import {
  generateGeminiAssistantReply,
  generateGeminiAudioCompose,
  generateGeminiImageSvg,
  generateGeminiWebsite,
  getStoredGeminiApiKey,
  setStoredGeminiApiKey,
} from './lib/geminiClient';

import { MinecraftGame, type McMode } from './components/MinecraftGame';

type MingleTab = 'chats' | 'updates' | 'communities' | 'calls' | 'game' | 'settings';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authEmailVerified, setAuthEmailVerified] = useState(false);
  const [account, setAccount] = useState<UserAccount | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const isSigningOutRef = useRef(false);
  const authEpochRef = useRef(0);

  const [initialMcRoomId, setInitialMcRoomId] = useState<string | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('mcRoom')?.trim() || null;
    } catch {
      return null;
    }
  });
  const [activeTab, setActiveTab] = useState<MingleTab>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('mcRoom') ? 'game' : 'chats';
    } catch {
      return 'chats';
    }
  });
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [settingsSection, setSettingsSection] = useState<SettingsSection | null>(null);
  const [showNexxoraSite, setShowNexxoraSite] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return params.get('site') === 'nexxoramsd' || window.location.hash === '#nexxoramsd';
    } catch {
      return false;
    }
  });
  const [openStatusComposer, setOpenStatusComposer] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [features, setFeatures] = useState<MingleFeatureState>(() => ({ ...DEFAULT_FEATURE_STATE }));
  const [premiumStatus, setPremiumStatus] = useState<PremiumStatusSnapshot | null>(null);
  const [premiumLoading, setPremiumLoading] = useState(false);
  const [showPremiumModal, setShowPremiumModal] = useState(false);
  const [showAiToolkit, setShowAiToolkit] = useState(false);
  const [showGlobalDiscovery, setShowGlobalDiscovery] = useState(false);
  const [superSuiteTab, setSuperSuiteTab] = useState<SuiteTab | null>(null);
  const [showPowerHub, setShowPowerHub] = useState(false);
  const [showAdminPanel, setShowAdminPanel] = useState(false);
  const [adminInitialTab, setAdminInitialTab] = useState<'overview' | 'safety'>('overview');
  const [adminInitialSafetyView, setAdminInitialSafetyView] = useState<'tickets' | 'reports'>('tickets');
  const [adminBanners, setAdminBanners] = useState<ReturnType<typeof loadAdminConsolePublicBanners>>({
    maintenance: null,
    announcement: null,
    version: null,
  });
  const [dismissedAnnouncementAt, setDismissedAnnouncementAt] = useState<number>(0);
  const [myModeration, setMyModeration] = useState<UserModerationDoc | null>(null);
  const [modActionNotice, setModActionNotice] = useState<string>('');
  const [dismissedWarningMsg, setDismissedWarningMsg] = useState<string>('');
  const [myAdminAccount, setMyAdminAccount] = useState<AdminAccountDoc | null>(null);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccountDoc[]>([]);
  const [entityModMap, setEntityModMap] = useState<Record<string, EntityModerationDoc>>({});
  const [pendingCallRequest, setPendingCallRequest] = useState<{
    callType: CallType;
    target: { uid: string; name: string; avatar?: string };
  } | null>(null);
  const [suite, setSuite] = useState<MingleSuiteState>(DEFAULT_SUITE_STATE);
  const suiteRef = useRef<MingleSuiteState>(suite);
  const [appUnlocked, setAppUnlocked] = useState(false);
  const [twoStepVerified, setTwoStepVerified] = useState(true);
  const [activeCallIsGhost, setActiveCallIsGhost] = useState(false);
  const [dobGateInput, setDobGateInput] = useState('');
  const [dobGateGuardianInput, setDobGateGuardianInput] = useState('');
  const [dobGatePinInput, setDobGatePinInput] = useState('');
  const [dobGateConsent, setDobGateConsent] = useState(false);
  const [dobGateError, setDobGateError] = useState('');
  const [dobGateBusy, setDobGateBusy] = useState(false);
  const [screenLimitPinInput, setScreenLimitPinInput] = useState('');
  const [screenLimitError, setScreenLimitError] = useState('');
  const loadedFeaturesUidRef = useRef<string>('');
  const featuresRef = useRef<MingleFeatureState>(features);
  const premiumStatusRef = useRef<PremiumStatusSnapshot | null>(null);

  useEffect(() => {
    if (!firebaseUser || !account?.email) {
      setMyAdminAccount(null);
      setAdminAccounts([]);
      setEntityModMap({});
      return;
    }
    const adminEmailLookup = firebaseUser.email || account?.email || '';
    const unsubMyAdmin = subscribeMyAdminAccount(adminEmailLookup, (docItem) => {
      setMyAdminAccount(docItem);
    });
    const unsubEntityMod = subscribeEntityModeration((map) => {
      setEntityModMap(map);
    });
    return () => {
      unsubMyAdmin();
      unsubEntityMod();
    };
  }, [firebaseUser, account?.email]);

  const effectiveIsOwnerAdmin = Boolean(
    authEmailVerified &&
      isOwnerAdminEmail(firebaseUser?.email || account?.email)
  );
  const effectiveIsAdmin =
    effectiveIsOwnerAdmin ||
    Boolean(authEmailVerified && myAdminAccount?.active);

  // Sync Firebase ID token email_verified claim on login and whenever user returns to tab
  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    const syncClaim = async (force: boolean) => {
      try {
        const res = await refreshFreshTokenVerification(force);
        if (!cancelled) {
          setAuthEmailVerified(res.emailVerified);
        }
      } catch {
        if (!cancelled) {
          setAuthEmailVerified(Boolean(auth.currentUser?.emailVerified));
        }
      }
    };
    void syncClaim(false);
    const onFocus = () => {
      if (!authEmailVerified) {
        void syncClaim(true);
      }
    };
    window.addEventListener('focus', onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', onFocus);
    };
  }, [firebaseUser?.uid, authEmailVerified]);

  useEffect(() => {
    if (!firebaseUser) return;
    let cancelled = false;
    void fetchAppRuntimeConfigFromFirestore().then((cfg) => {
      if (cancelled || !cfg) return;
      const normalized = setRuntimeApiBaseUrl(cfg.apiBaseUrl);
      if (
        normalized &&
        typeof window !== 'undefined' &&
        'Notification' in window &&
        Notification.permission === 'granted' &&
        userPushRegisteredUidRef.current !== firebaseUser.uid
      ) {
        firebaseUser
          .getIdToken()
          .then((token) =>
            subscribeUserToBackgroundPush(token, { promptIfNeeded: false })
          )
          .then((res) => {
            if (res.backgroundPushActive) {
              userPushRegisteredUidRef.current = firebaseUser.uid;
            }
          })
          .catch(() => undefined);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [firebaseUser]);

  useEffect(() => {
    if (!firebaseUser || !effectiveIsAdmin) {
      setAdminAccounts([]);
      return;
    }
    const unsubAll = subscribeAllAdminAccounts((rows) => {
      setAdminAccounts(rows);
    });
    let cancelled = false;
    void fetchAdminGeminiConfigFromFirestore().then((cfg) => {
      if (cancelled || !cfg) return;
      setStoredGeminiApiKey(cfg.geminiApiKey);
    });
    return () => {
      cancelled = true;
      unsubAll();
    };
  }, [firebaseUser, effectiveIsAdmin]);

  useEffect(() => {
    if (account?.uid) {
      setSuite(loadSuiteState(account.uid));
      const syncBanners = () => setAdminBanners(loadAdminConsolePublicBanners(account.uid));
      syncBanners();
      window.addEventListener(ADMIN_CONSOLE_UPDATED_EVENT, syncBanners);
      return () => window.removeEventListener(ADMIN_CONSOLE_UPDATED_EVENT, syncBanners);
    } else {
      setSuite(DEFAULT_SUITE_STATE);
      setAdminBanners({ maintenance: null, announcement: null, version: null });
    }
  }, [account?.uid]);

  useEffect(() => {
    if (!account?.uid) {
      setMyModeration(null);
      return;
    }
    return subscribeMyModeration(account.uid, (docData) => {
      setMyModeration(docData);
    });
  }, [account?.uid]);

  useEffect(() => {
    applyAppearanceToDocument(suite.appearance, suite.advanced);
  }, [suite.appearance, suite.advanced]);

  const handleUpdateSuite = useCallback(
    (updater: (prev: MingleSuiteState) => MingleSuiteState) => {
      setSuite((prev) => {
        const next = updater(prev);
        if (account?.uid) saveSuiteState(account.uid, next);
        return next;
      });
    },
    [account?.uid]
  );

  // Daily Screen Time Tracker for Parental Controls
  useEffect(() => {
    if (!account?.uid || !account?.onboarded) return;
    const today = getTodayDateKey();
    if (suiteRef.current.nextLevel.parentalDailyUsageDate !== today) {
      handleUpdateSuite((prev) => ({
        ...prev,
        nextLevel: {
          ...prev.nextLevel,
          parentalDailyUsageDate: today,
          parentalDailyUsedMin: 0,
          parentalBonusMin: 0,
        },
      }));
    }
    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const curToday = getTodayDateKey();
      handleUpdateSuite((prev) => {
        const isSameDay = prev.nextLevel.parentalDailyUsageDate === curToday;
        return {
          ...prev,
          nextLevel: {
            ...prev.nextLevel,
            parentalDailyUsageDate: curToday,
            parentalDailyUsedMin: isSameDay ? (prev.nextLevel.parentalDailyUsedMin || 0) + 1 : 1,
            parentalBonusMin: isSameDay ? (prev.nextLevel.parentalBonusMin || 0) : 0,
          },
        };
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, [account?.uid, account?.onboarded, handleUpdateSuite]);

  useEffect(() => {
    suiteRef.current = suite;
  }, [suite]);

  useEffect(() => {
    featuresRef.current = features;
  }, [features]);

  useEffect(() => {
    premiumStatusRef.current = premiumStatus;
  }, [premiumStatus]);

  const handleUpdateFeatures = useCallback(
    (updater: (prev: MingleFeatureState) => MingleFeatureState) => {
      setFeatures((prev) => {
        const nextRaw = updater(prev);
        const srv = premiumStatusRef.current;
        const verifiedActive = Boolean(srv?.isPremium);
        const next: MingleFeatureState = {
          ...nextRaw,
          isPremium: verifiedActive,
          premiumActivatedAtMs: verifiedActive && srv ? srv.activatedAtMs : 0,
          premiumExpiresAtMs: verifiedActive && srv ? srv.expiresAtMs : 0,
          premiumPlanId: verifiedActive && srv ? srv.planId : '',
          premiumPaymentId: verifiedActive && srv ? srv.paymentId : '',
        };
        if (account?.uid) {
          saveFeatureState(account.uid, next);
          if (next.twoStepEnabled && next.twoStepPin && (!prev.twoStepEnabled || prev.twoStepPin !== next.twoStepPin)) {
            try {
              sessionStorage.setItem(`mingle_2sv_${account.uid}`, '1');
            } catch {
              // Ignore storage errors
            }
          }
        }
        return next;
      });
    },
    [account?.uid]
  );

  const refreshPremiumStatus = useCallback(async (): Promise<PremiumStatusSnapshot | null> => {
    if (!firebaseUser) {
      setPremiumStatus(null);
      setFeatures((prev) => ({
        ...prev,
        isPremium: false,
        premiumActivatedAtMs: 0,
        premiumExpiresAtMs: 0,
        premiumPlanId: '',
        premiumPaymentId: '',
      }));
      return null;
    }
    setPremiumLoading(true);
    try {
      const uid = firebaseUser.uid;
      const isOwnerAdmin = Boolean(
        (authEmailVerified || firebaseUser.emailVerified) && isAdminEmail(firebaseUser.email)
      );
      const isAnyAdmin = isOwnerAdmin || Boolean(myAdminAccount?.active && (authEmailVerified || firebaseUser.emailVerified));

      const fsEntPromise = fetchUserEntitlementFromFirestore(uid);
      const fsUpiCfgPromise = fetchMerchantUpiConfigFromFirestore();
      const fsMyUpiPromise = listMyUpiRequestsFromFirestore(uid);
      const fsAdminUpiPromise = isAnyAdmin
        ? listAdminUpiRequestsFromFirestore().catch(() => [])
        : Promise.resolve([]);
      const fsAdminCodesPromise = isAnyAdmin
        ? listAdminRedeemCodesFromFirestore().catch(() => [])
        : Promise.resolve([]);
      const fsAdminSubsPromise = isAnyAdmin
        ? listAdminSubscribersFromFirestore().catch(() => [])
        : Promise.resolve([]);

      const serverPromise = (async (): Promise<PremiumStatusSnapshot | null> => {
        try {
          const idToken = await firebaseUser.getIdToken();
          const resp = await apiFetch('/api/premium/status', {
            headers: { Authorization: `Bearer ${idToken}` },
          });
          if (!resp.ok) return null;
          return (await resp.json()) as PremiumStatusSnapshot;
        } catch {
          return null;
        }
      })();

      const [fsEnt, fsUpiCfg, fsMyUpi, fsAdminUpi, fsAdminCodes, fsAdminSubs, serverSnap] =
        await Promise.all([
          fsEntPromise,
          fsUpiCfgPromise,
          fsMyUpiPromise,
          fsAdminUpiPromise,
          fsAdminCodesPromise,
          fsAdminSubsPromise,
          serverPromise,
        ]);

      const nowMs = Date.now();
      const fsActive = Boolean(fsEnt && !fsEnt.revoked && fsEnt.expiresAtMs > nowMs);
      const serverActive = Boolean(serverSnap?.isPremium && serverSnap.expiresAtMs > nowMs);

      const useFsEntitlement =
        fsActive && (!serverActive || (fsEnt!.expiresAtMs >= (serverSnap?.expiresAtMs || 0)));

      const base: PremiumStatusSnapshot = serverSnap
        ? { ...serverSnap }
        : {
            upiConfigured: false,
            merchantUpiId: '',
            merchantName: 'MingleWaveChat',
            cardConfigured: false,
            cardMode: 'unconfigured',
            redeemEnabled: true,
            isPremium: false,
            planId: '',
            canonicalPlanId: '',
            planName: '',
            tierRank: 0,
            unlockedFeatures: [],
            provider: '',
            activatedAtMs: 0,
            expiresAtMs: 0,
            orderId: '',
            paymentId: '',
            amountInr: 0,
            history: [],
            myPendingUpi: [],
            plans: DEFAULT_PREMIUM_PLANS,
            isAdmin: isAnyAdmin,
          };

      const seenMyUpi = new Set(fsMyUpi.map((r) => r.requestId));
      const mergedMyUpi = [
        ...fsMyUpi,
        ...(base.myPendingUpi || []).filter((r) => !seenMyUpi.has(r.requestId)),
      ].sort((a, b) => b.createdAtMs - a.createdAtMs);

      const resolvedUpiId = fsUpiCfg?.merchantUpiId || (base.upiConfigured ? base.merchantUpiId : '') || 'support.nexxora.msd@gmail.com';
      const resolvedUpiName = fsUpiCfg?.merchantName || base.merchantName || 'MingleWaveChat';
      const resolvedUpiConfigured = Boolean(resolvedUpiId);

      let snap: PremiumStatusSnapshot = {
        ...base,
        upiConfigured: resolvedUpiConfigured,
        merchantUpiId: resolvedUpiId,
        merchantName: resolvedUpiName,
        myPendingUpi: mergedMyUpi,
        redeemEnabled: true,
        plans: base.plans && base.plans.length > 0 ? base.plans : DEFAULT_PREMIUM_PLANS,
        isAdmin: Boolean(base.isAdmin || isAnyAdmin),
      };

      if (useFsEntitlement && fsEnt) {
        const spec = getPlanSpecById(fsEnt.planId) || DEFAULT_PREMIUM_PLANS[1];
        const alreadyInHistory = snap.history.some(
          (h) => h.paymentId === fsEnt.paymentId && h.activatedAtMs === fsEnt.activatedAtMs
        );
        const fsHistoryEntry = {
          orderId: fsEnt.provider === 'redeem' ? 'redeem_code' : 'owner_grant',
          paymentId: fsEnt.paymentId || 'Verified',
          planId: fsEnt.planId,
          planName: spec.name,
          amountInr: fsEnt.amountInr || 0,
          currency: 'INR' as const,
          provider: fsEnt.provider,
          activatedAtMs: fsEnt.activatedAtMs,
          expiresAtMs: fsEnt.expiresAtMs,
          status: fsEnt.revoked ? ('revoked' as const) : ('active' as const),
        };
        snap = {
          ...snap,
          isPremium: true,
          planId: fsEnt.planId,
          canonicalPlanId: spec.id,
          planName: spec.name,
          tierRank: spec.tierRank,
          unlockedFeatures: spec.features,
          provider: fsEnt.provider,
          activatedAtMs: fsEnt.activatedAtMs,
          expiresAtMs: fsEnt.expiresAtMs,
          orderId: fsHistoryEntry.orderId,
          paymentId: fsEnt.paymentId,
          amountInr: fsEnt.amountInr || 0,
          history: alreadyInHistory ? snap.history : [fsHistoryEntry, ...snap.history],
        };
      }

      if (snap.isAdmin) {
        const seenCodeIds = new Set(fsAdminCodes.map((c) => c.id));
        const mergedCodes = [
          ...fsAdminCodes,
          ...(base.adminRedeemCodes || []).filter((c) => !seenCodeIds.has(c.id)),
        ].sort((a, b) => b.createdAtMs - a.createdAtMs);

        const subMap = new Map<string, typeof fsAdminSubs[number]>();
        for (const s of base.adminSubscribers || []) subMap.set(s.uid, s);
        for (const s of fsAdminSubs) {
          const prev = subMap.get(s.uid);
          if (!prev || s.expiresAtMs >= prev.expiresAtMs) subMap.set(s.uid, s);
        }

        const seenAdminUpi = new Set(fsAdminUpi.map((r) => r.requestId));
        const mergedAdminUpi = [
          ...fsAdminUpi,
          ...(base.adminPendingUpi || []).filter((r) => !seenAdminUpi.has(r.requestId)),
        ].sort((a, b) => b.createdAtMs - a.createdAtMs);

        snap = {
          ...snap,
          adminRedeemCodes: mergedCodes,
          adminPendingUpi: mergedAdminUpi,
          adminSubscribers: Array.from(subMap.values()).sort((a, b) => b.expiresAtMs - a.expiresAtMs),
        };
      }

      setPremiumStatus(snap);
      premiumStatusRef.current = snap;
      setFeatures((prev) => {
        const next: MingleFeatureState = {
          ...prev,
          isPremium: Boolean(snap.isPremium),
          premiumActivatedAtMs: snap.isPremium ? snap.activatedAtMs : 0,
          premiumExpiresAtMs: snap.isPremium ? snap.expiresAtMs : 0,
          premiumPlanId: snap.isPremium ? snap.planId : '',
          premiumPaymentId: snap.isPremium ? snap.paymentId : '',
        };
        if (account?.uid) {
          saveFeatureState(account.uid, next);
        }
        return next;
      });
      return snap;
    } catch {
      return null;
    } finally {
      setPremiumLoading(false);
    }
  }, [firebaseUser, account?.uid, authEmailVerified]);

  // Verify real Premium entitlement whenever authenticated user changes
  useEffect(() => {
    if (!firebaseUser) {
      setPremiumStatus(null);
      premiumStatusRef.current = null;
      return;
    }
    void refreshPremiumStatus();

    // Auto-verify returning Credit/Debit Card checkout session
    try {
      const params = new URLSearchParams(window.location.search);
      const sessionId = params.get('premium_session_id');
      if (sessionId && sessionId.startsWith('cs_')) {
        params.delete('premium_session_id');
        const nextQuery = params.toString();
        window.history.replaceState(
          {},
          '',
          `${window.location.pathname}${nextQuery ? `?${nextQuery}` : ''}${window.location.hash}`
        );
        firebaseUser
          .getIdToken()
          .then((token) =>
            apiFetch('/api/premium/verify-card-session', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ sessionId }),
            })
          )
          .then(() => refreshPremiumStatus())
          .then(() => setShowPremiumModal(true))
          .catch(() => {});
      }
    } catch {
      // Ignore URL parse error
    }
  }, [firebaseUser, refreshPremiumStatus]);

  // Cross-device strict cloud coin wallet sync for games, garage, upgrades & 10,000-coin Premium redemption
  useEffect(() => {
    const uid = firebaseUser?.uid;
    if (!uid) {
      setArcadeSyncHooks(null);
      return;
    }
    setArcadeSyncHooks({
      onEarnPending: (deltaCoins, deltaXp, extra) => {
        queuePendingCoinsSync(uid, deltaCoins, deltaXp, extra);
      },
      onGarageSpend: (price, profileAfter, xpBonus) => {
        void syncGaragePurchaseInFirestore(uid, price, profileAfter, xpBonus);
      },
      onGarageSell: (earned, profileAfter) => {
        void syncGarageSellInFirestore(uid, earned, profileAfter);
      },
      onEquip: (equipped) => {
        void syncEquipVehicleInFirestore(uid, equipped);
      },
    });
    const unsub = subscribeArcadeWallet(uid);
    const unsubTuning = subscribeArcadeTuning();
    return () => {
      unsub();
      unsubTuning();
      setArcadeSyncHooks(null);
    };
  }, [firebaseUser?.uid]);

  // Load per-user feature store & remember account for Multiple Accounts switcher
  useEffect(() => {
    if (!account?.uid) {
      loadedFeaturesUidRef.current = '';
      setAppUnlocked(false);
      return;
    }
    if (loadedFeaturesUidRef.current === account.uid) return;
    loadedFeaturesUidRef.current = account.uid;
    const loaded = loadFeatureState(account.uid);
    const existing = loaded.savedAccounts.filter((a) => a.uid !== account.uid);
    const srv = premiumStatusRef.current;
    const verifiedActive = Boolean(srv?.isPremium);
    const updated: MingleFeatureState = {
      ...loaded,
      isPremium: verifiedActive,
      premiumActivatedAtMs: verifiedActive && srv ? srv.activatedAtMs : 0,
      premiumExpiresAtMs: verifiedActive && srv ? srv.expiresAtMs : 0,
      premiumPlanId: verifiedActive && srv ? srv.planId : '',
      premiumPaymentId: verifiedActive && srv ? srv.paymentId : '',
      savedAccounts: [
        {
          uid: account.uid,
          email: account.email,
          displayName: account.displayName,
          photoURL: account.photoURL || '',
          lastUsedMs: Date.now(),
        },
        ...existing,
      ].slice(0, 6),
    };
    setFeatures(updated);
    saveFeatureState(account.uid, updated);
    setAppUnlocked(!updated.appPasscode);
    let session2svOk = false;
    try {
      session2svOk = sessionStorage.getItem(`mingle_2sv_${account.uid}`) === '1';
    } catch {
      session2svOk = false;
    }
    setTwoStepVerified(!(updated.twoStepEnabled && updated.twoStepPin) || session2svOk);
  }, [account?.uid, account?.email, account?.displayName, account?.photoURL]);
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>(() => {
    try {
      const saved = localStorage.getItem('mingle_lang');
      if (
        saved === 'kashmiri' ||
        saved === 'urdu' ||
        saved === 'hindi' ||
        saved === 'english' ||
        saved === 'auto'
      ) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'auto';
  });
  const [assistantVoice, setAssistantVoice] = useState<AssistantVoiceId>(() => {
    try {
      const saved = localStorage.getItem('mingle_assistant_voice');
      if (isAssistantVoiceId(saved)) {
        return saved;
      }
    } catch {
      // Ignore storage errors
    }
    return 'hindi_female';
  });
  const [pendingQrLogin, setPendingQrLogin] = useState<MingleQrPayload | null>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const raw = params.get('mingleQr');
      if (raw) return parseMingleQrPayload(raw);
    } catch {
      // Ignore invalid URL param
    }
    return null;
  });

  const [chats, setChats] = useState<ChatThread[]>([]);
  const [messagesByChat, setMessagesByChat] = useState<Record<string, ChatMessage[]>>({});
  const [calls, setCalls] = useState<CallLog[]>([]);
  const [statuses, setStatuses] = useState<StatusUpdate[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [followedChannelIds, setFollowedChannelIds] = useState<Set<string>>(new Set());
  const [communities, setCommunities] = useState<Community[]>([]);
  const [bugReports, setBugReports] = useState<BugReport[]>([]);
  const [userReports, setUserReports] = useState<UserReportDoc[]>([]);
  const [typingChatIds, setTypingChatIds] = useState<Record<string, boolean>>({});

  const [newChatModalMode, setNewChatModalMode] = useState<'direct' | 'group' | null>(null);
  const [showChatInfo, setShowChatInfo] = useState(false);
  const [lightbox, setLightbox] = useState<{ url: string; caption?: string } | null>(null);
  const [adminBugAlert, setAdminBugAlert] = useState<BugReport | null>(null);
  const [adminUserReportAlert, setAdminUserReportAlert] = useState<UserReportDoc | null>(null);
  const [callSignals, setCallSignals] = useState<CallSignal[]>([]);
  const [peerProfilesByUid, setPeerProfilesByUid] = useState<Record<string, UserLookupProfile>>({});
  const [profileViews, setProfileViews] = useState<ProfileViewDoc[]>([]);
  const peerProfilesByUidRef = useRef<Record<string, UserLookupProfile>>({});
  useEffect(() => {
    peerProfilesByUidRef.current = peerProfilesByUid;
  }, [peerProfilesByUid]);
  const [statusNowMs, setStatusNowMs] = useState<number>(() => Date.now());

  const callConnectTimerRef = useRef<number | null>(null);
  const ensuredWorkspaceRef = useRef(false);
  const seenBugIdsRef = useRef<Set<string> | null>(null);
  const seenUserReportIdsRef = useRef<Set<string> | null>(null);
  const seenIncomingCallIdsRef = useRef<Set<string> | null>(null);
  const seenMessageIdsByChatRef = useRef<Record<string, Set<string>>>({});
  const userPushRegisteredUidRef = useRef<string | null>(null);
  const activeChatIdRef = useRef<string | null>(null);
  activeChatIdRef.current = activeChatId;
  const chatsRef = useRef<ChatThread[]>([]);
  chatsRef.current = chats;
  const messagesByChatRef = useRef<Record<string, ChatMessage[]>>({});
  messagesByChatRef.current = messagesByChat;
  const readReceiptsRef = useRef<boolean>(true);
  readReceiptsRef.current = account?.readReceipts ?? true;
  const lastSeenVisibilityRef = useRef<string>('everyone');
  lastSeenVisibilityRef.current = account?.lastSeenVisibility ?? 'everyone';
  const lastActivitySentRef = useRef<{ chatId: string; type: PeerActivityType; at: number }>({
    chatId: '',
    type: '',
    at: 0,
  });
  const receiptSyncingRef = useRef<Set<string>>(new Set());
  const [presenceClockMs, setPresenceClockMs] = useState<number>(() => Date.now());
  const pendingSignupNameRef = useRef<string | null>(null);

  const updateOwnPresence = useCallback(
    async (
      uid: string,
      patch: {
        isOnline?: boolean;
        lastSeenMs?: number;
        activityChatId?: string;
        activityType?: PeerActivityType;
        activityAtMs?: number;
      }
    ) => {
      const lookupKey = sanitizeId(`uid_${uid}`);
      if (!lookupKey) return;
      const f = featuresRef.current;
      const isIncognito = Boolean(hasPremiumFeature(f, 'incognitoMode') && f.incognitoMode);
      const safePatch =
        isIncognito || f.onlineVisibility === 'nobody'
          ? { ...patch, isOnline: false, activityChatId: '', activityType: '' as PeerActivityType }
          : patch;
      try {
        await updateDoc(doc(db, 'userLookup', lookupKey), {
          ...safePatch,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if uid lookup doc has not been created yet
      }
    },
    []
  );

  const handleToggleIncognito = useCallback(() => {
    const f = featuresRef.current;
    if (!hasPremiumFeature(f, 'incognitoMode')) {
      setShowPremiumModal(true);
      return;
    }
    const nextIncognito = !f.incognitoMode;
    handleUpdateFeatures((prev) => ({
      ...prev,
      incognitoMode: nextIncognito,
    }));
    const uid = firebaseUser?.uid;
    if (uid) {
      updateOwnPresence(uid, {
        isOnline: !nextIncognito && lastSeenVisibilityRef.current !== 'nobody',
        activityChatId: '',
        activityType: '',
        activityAtMs: 0,
      }).catch(() => undefined);
      lastActivitySentRef.current = { chatId: '', type: '', at: 0 };
    }
  }, [firebaseUser?.uid, handleUpdateFeatures, updateOwnPresence]);

  const handleBroadcastActivity = useCallback(
    (chatId: string, type: PeerActivityType) => {
      const f = featuresRef.current;
      const isIncognito = Boolean(hasPremiumFeature(f, 'incognitoMode') && f.incognitoMode);
      if (isIncognito || f.hideTypingStatus) return;
      const uid = firebaseUser?.uid;
      if (!uid) return;
      const now = Date.now();
      const prev = lastActivitySentRef.current;
      // Only write on real transitions or refresh active typing/recording every 6s (quota-friendly)
      if (
        prev.chatId === (type ? chatId : '') &&
        prev.type === type &&
        (!type || now - prev.at < 6000)
      ) {
        return;
      }
      lastActivitySentRef.current = { chatId: type ? chatId : '', type, at: now };
      updateOwnPresence(uid, {
        activityChatId: type ? chatId : '',
        activityType: type,
        activityAtMs: type ? now : 0,
      }).catch(() => undefined);
    },
    [firebaseUser?.uid, updateOwnPresence]
  );

  const syncIncomingReceiptStatus = useCallback(
    async (chatId: string, list: ChatMessage[], uid: string, markRead: boolean) => {
      const f = featuresRef.current;
      const isIncognito = Boolean(hasPremiumFeature(f, 'incognitoMode') && f.incognitoMode);
      const targetStatus: MessageStatus =
        markRead && readReceiptsRef.current && !isIncognito ? 'read' : 'delivered';
      const toUpdate = list.filter((m) => {
        if (m.senderId === uid || isFakeDemoId(m.senderId) || m.isDeletedForEveryone) {
          return false;
        }
        if (targetStatus === 'read') {
          return m.status === 'sent' || m.status === 'delivered';
        }
        return m.status === 'sent';
      });
      const targetThread = chatsRef.current.find((c) => c.chatId === chatId);
      const needsChatStatusUpdate = Boolean(
        targetThread &&
          targetThread.lastMessageSenderId &&
          targetThread.lastMessageSenderId !== uid &&
          !isFakeDemoId(targetThread.lastMessageSenderId) &&
          ((targetStatus === 'read' && targetThread.lastMessageStatus !== 'read') ||
            (targetStatus === 'delivered' && targetThread.lastMessageStatus === 'sent'))
      );
      const needsUnreadClear = Boolean(
        markRead && targetThread && targetThread.unreadCount > 0
      );

      if (toUpdate.length === 0 && !needsChatStatusUpdate && !needsUnreadClear) {
        return;
      }

      const lockKey = `${chatId}:${targetStatus}`;
      if (receiptSyncingRef.current.has(lockKey)) return;
      receiptSyncingRef.current.add(lockKey);

      try {
        for (let i = 0; i < toUpdate.length; i += 400) {
          const batch = writeBatch(db);
          toUpdate.slice(i, i + 400).forEach((m) => {
            batch.update(doc(db, 'chats', chatId, 'messages', m.messageId), {
              status: targetStatus,
              updatedAt: serverTimestamp(),
            });
          });
          await batch.commit();
        }
        if (needsChatStatusUpdate || needsUnreadClear) {
          const chatPatch: Record<string, unknown> = {
            updatedAt: serverTimestamp(),
          };
          if (needsChatStatusUpdate) chatPatch.lastMessageStatus = targetStatus;
          if (needsUnreadClear) chatPatch.unreadCount = 0;
          await updateDoc(doc(db, 'chats', chatId), chatPatch);
        }
      } catch {
        // Non-fatal: retry automatically on next snapshot or open
      } finally {
        receiptSyncingRef.current.delete(lockKey);
      }
    },
    []
  );

  const syncUidLookup = useCallback(
    async (
      uid: string,
      profile: {
        displayName: string;
        about: string;
        photoURL: string;
        phone?: string;
        phoneVerified?: boolean;
        username?: string;
      }
    ) => {
      const lookupKey = sanitizeId(`uid_${uid}`);
      if (!lookupKey) return;
      const lookupRef = doc(db, 'userLookup', lookupKey);
      const safeName =
        (profile.displayName || 'MingleWaveChat User').trim().slice(0, 80) ||
        'MingleWaveChat User';
      const safeAbout = (profile.about || '').trim().slice(0, 140);
      const safePhoto = (profile.photoURL || '').slice(0, 50000);
      const safePhone =
        profile.phone !== undefined ? profile.phone.trim().slice(0, 30) : undefined;
      const safeUsername =
        profile.username !== undefined ? normalizeUsername(profile.username) : undefined;
      const existing = await getDoc(lookupRef);
      if (existing.exists()) {
        const updatePayload: Record<string, unknown> = {
          displayName: safeName,
          about: safeAbout,
          photoURL: safePhoto,
          updatedAt: serverTimestamp(),
        };
        if (safePhone !== undefined) {
          updatePayload.phone = safePhone;
        }
        if (profile.phoneVerified !== undefined) {
          updatePayload.phoneVerified = Boolean(profile.phoneVerified);
        }
        if (safeUsername !== undefined) {
          updatePayload.username = safeUsername;
        }
        await updateDoc(lookupRef, updatePayload);
      } else {
        await setDoc(lookupRef, {
          uid,
          displayName: safeName,
          about: safeAbout,
          photoURL: safePhoto,
          ...(safePhone !== undefined ? { phone: safePhone } : {}),
          ...(profile.phoneVerified !== undefined
            ? { phoneVerified: Boolean(profile.phoneVerified) }
            : {}),
          ...(safeUsername !== undefined ? { username: safeUsername } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    },
    []
  );

  const handleChangeLanguage = useCallback((lang: PreferredLanguage) => {
    setPreferredLanguage(lang);
    try {
      localStorage.setItem('mingle_lang', lang);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const handleChangeVoice = useCallback((voice: AssistantVoiceId) => {
    setAssistantVoice(voice);
    try {
      localStorage.setItem('mingle_assistant_voice', voice);
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Clean mingleQr param from address bar once captured
  useEffect(() => {
    if (pendingQrLogin && window.location.search.includes('mingleQr=')) {
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, document.title, cleanUrl);
    }
  }, [pendingQrLogin]);

  // Complete or surface errors from prior redirect sign-in (ignored right after manual logout)
  useEffect(() => {
    let active = true;
    try {
      if (sessionStorage.getItem('mw_manual_logout') === '1') {
        return;
      }
    } catch {
      // Ignore storage errors
    }
    getRedirectResult(auth)
      .then((result) => {
        if (!active || !result?.user || isSigningOutRef.current) return;
        setPendingQrLogin(null);
        setLoginError(null);
        setLoginNotice(null);
        setSettingsSection(null);
        setActiveTab('chats');
      })
      .catch((err) => {
        if (!active || isSigningOutRef.current) return;
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          return;
        }
        setLoginError(formatFirebaseAuthError(err, 'Sign-in'));
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync Tailwind dark mode on <html>
  useEffect(() => {
    const isDark = account?.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
  }, [account?.theme]);

  // Dynamic visual viewport handling for mobile virtual keyboard
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const updateViewportHeight = () => {
      const vv = window.visualViewport;
      const height = vv ? Math.round(vv.height) : window.innerHeight;
      document.documentElement.style.setProperty(
        '--visual-viewport-height',
        `${height}px`
      );

      // On iOS Safari, if the page was scrolled when focusing an input, reset page scroll
      if (window.scrollY > 0) {
        window.scrollTo(0, 0);
      }
    };

    updateViewportHeight();

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', updateViewportHeight);
      vv.addEventListener('scroll', updateViewportHeight);
    }
    window.addEventListener('resize', updateViewportHeight);
    window.addEventListener('orientationchange', updateViewportHeight);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', updateViewportHeight);
        vv.removeEventListener('scroll', updateViewportHeight);
      }
      window.removeEventListener('resize', updateViewportHeight);
      window.removeEventListener('orientationchange', updateViewportHeight);
    };
  }, []);

  // Register Service Worker, unlock mobile audio, & handle notification click navigation
  useEffect(() => {
    registerPushServiceWorker().catch(() => undefined);

    const handleFirstGesture = () => {
      unlockAudioPlayback();
    };
    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });

    try {
      const params = new URLSearchParams(window.location.search);
      const sectionParam = params.get('section');
      const chatParam = params.get('chatId');
      const callParam = params.get('incoming_call');
      const actionParam = params.get('action');

      if (sectionParam === 'report_bug') {
        setSettingsSection('report_bug');
      } else if (chatParam) {
        setActiveTab('chats');
        setActiveChatId(chatParam);
        setSettingsSection(null);
      } else if (callParam) {
        setActiveTab('calls');
        setSettingsSection(null);
        if (actionParam === 'accept' || actionParam === 'decline') {
          updateDoc(doc(db, 'calls', callParam), {
            status: actionParam === 'accept' ? 'connected' : 'declined',
            ...(actionParam === 'decline' ? { durationSec: 0 } : {}),
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }
    } catch {
      // Ignore query parse error
    }

    let cleanupSw: (() => void) | undefined;
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const handleSwMessage = (event: MessageEvent) => {
        if (event.data?.type === 'OPEN_ADMIN_BUG_REPORTS') {
          setSettingsSection('report_bug');
          setAdminBugAlert(null);
        } else if (event.data?.type === 'OPEN_CHAT' && event.data?.chatId) {
          setActiveTab('chats');
          setActiveChatId(String(event.data.chatId));
          setSettingsSection(null);
        } else if (event.data?.type === 'INCOMING_CALL_ACTION') {
          setSettingsSection(null);
          setActiveTab('calls');
          const targetCallId = String(event.data.callId || '');
          const act = String(event.data.action || 'open');
          if (targetCallId && (act === 'accept' || act === 'decline')) {
            updateDoc(doc(db, 'calls', targetCallId), {
              status: act === 'accept' ? 'connected' : 'declined',
              ...(act === 'decline' ? { durationSec: 0 } : {}),
              updatedAt: serverTimestamp(),
            }).catch(() => undefined);
          }
        } else if (event.data?.type === 'PUSH_RECEIVED_ALERT') {
          const alertType = String(event.data.alertType || '');
          if (alertType === 'incoming_call') {
            playIncomingRingtone();
            window.setTimeout(() => stopIncomingRingtone(), 12000);
          } else if (alertType === 'chat_message') {
            playReceivePop(true);
            try {
              navigator.vibrate?.([250, 120, 250]);
            } catch {
              // Ignore vibration restrictions
            }
          }
        }
      };
      navigator.serviceWorker.addEventListener('message', handleSwMessage);
      cleanupSw = () => {
        navigator.serviceWorker.removeEventListener('message', handleSwMessage);
      };
    }

    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      cleanupSw?.();
    };
  }, []);

  // Listen to Firebase Auth
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      const epoch = ++authEpochRef.current;
      if (!user) {
        isSigningOutRef.current = false;
        setFirebaseUser(null);
        setAuthEmailVerified(false);
        ensuredWorkspaceRef.current = false;
        setAccount(null);
        setMyModeration(null);
        setChats([]);
        setMessagesByChat({});
        setCalls([]);
        setStatuses([]);
        setChannels([]);
        setFollowedChannelIds(new Set());
        setCommunities([]);
        setBugReports([]);
        setPeerProfilesByUid({});
        setActiveChatId(null);
        setSettingsSection(null);
        setShowAdminPanel(false);
        setShowPremiumModal(false);
        setShowPowerHub(false);
        setShowAiToolkit(false);
        setShowGlobalDiscovery(false);
        setSuperSuiteTab(null);
        setPendingCallRequest(null);
        setShowChatInfo(false);
        setLightbox(null);
        setAdminBugAlert(null);
        setCallSignals([]);
        setAuthReady(true);
        return;
      }

      if (isSigningOutRef.current) {
        return;
      }

      setFirebaseUser(user);
      setAuthEmailVerified(Boolean(user.emailVerified));
      setLoginNotice(null);
      ensuredWorkspaceRef.current = false;

      const userRef = doc(db, 'users', user.uid);
      try {
        const snap = await getDoc(userRef);
        if (epoch !== authEpochRef.current || isSigningOutRef.current) return;
        const pendingParental = loadPendingParentalSetup();
        if (!snap.exists()) {
          const preferredName = pendingSignupNameRef.current?.trim();
          pendingSignupNameRef.current = null;
          const cleanEmail = (user.email || `${user.uid}@mingle.local`).trim().slice(0, 200);
          const cleanDisplayName =
            (
              preferredName ||
              user.displayName ||
              user.email?.split('@')[0] ||
              'MingleWaveChat User'
            )
              .trim()
              .slice(0, 80) || 'MingleWaveChat User';
          const initial: UserAccount = {
            uid: user.uid,
            email: cleanEmail,
            displayName: cleanDisplayName,
            phone: '',
            about: 'Hey there! I am using MingleWaveChat.',
            photoURL: (user.photoURL || '').slice(0, 50000),
            theme: 'light',
            wallpaper: 'default',
            readReceipts: true,
            lastSeenVisibility: 'everyone',
            profilePhotoVisibility: 'everyone',
            enterToSend: true,
            notificationsEnabled: true,
            mediaAutoDownload: true,
            fontSize: 'medium',
            onboarded: false,
            ...(pendingParental?.dob ? { dateOfBirth: pendingParental.dob } : {}),
            ...(pendingParental?.parentalApproved ? { parentalApproved: true } : {}),
          };
          await setDoc(userRef, {
            ...initial,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await syncUidLookup(user.uid, {
            displayName: initial.displayName,
            about: initial.about,
            photoURL: initial.photoURL,
          }).catch(() => undefined);

          if (user.email && !user.email.endsWith('@mingle.local')) {
            try {
              const lookupKey = sanitizeEmailLookupKey(user.email);
              const lookupRef = doc(db, 'userLookup', lookupKey);
              const existingLookup = await getDoc(lookupRef);
              if (!existingLookup.exists()) {
                await setDoc(lookupRef, {
                  uid: user.uid,
                  displayName: initial.displayName,
                  about: initial.about.slice(0, 140),
                  photoURL: initial.photoURL,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            } catch {
              // Non-fatal if email lookup doc is already claimed
            }
          }
        } else {
          const existingData = snap.data() as UserAccount;
          const resolvedPhoto =
            (existingData.photoURL || '').slice(0, 50000) ||
            (user.photoURL || '').slice(0, 50000);
          const patch: Record<string, unknown> = {};
          if (!existingData.photoURL && resolvedPhoto) {
            patch.photoURL = resolvedPhoto;
          }
          if (pendingParental?.dob && (!existingData.dateOfBirth || pendingParental.parentalApproved)) {
            patch.dateOfBirth = pendingParental.dob;
            if (pendingParental.parentalApproved) {
              patch.parentalApproved = true;
            }
          }
          if (Object.keys(patch).length > 0) {
            await updateDoc(userRef, {
              ...patch,
              updatedAt: serverTimestamp(),
            }).catch(() => undefined);
          }
          await syncUidLookup(user.uid, {
            displayName:
              existingData.displayName || user.displayName || 'MingleWaveChat User',
            about: existingData.about || 'Hey there! I am using MingleWaveChat.',
            photoURL: resolvedPhoto,
            phone: existingData.phone || '',
          }).catch(() => undefined);
        }

        if (pendingParental) {
          if (pendingParental.parentalApproved && pendingParental.parentPin) {
            const loadedSuite = loadSuiteState(user.uid);
            const nextSuite: MingleSuiteState = {
              ...loadedSuite,
              nextLevel: {
                ...loadedSuite.nextLevel,
                parentalControlsEnabled: true,
                parentalPin: pendingParental.parentPin,
                parentalBlockPublicDiscovery: true,
                parentalBlockPayments: true,
                parentalBlockExternalLinks: true,
                parentalBlockUnknownCalls: true,
                parentalSafeWordFilter: true,
                parentalDailyLimitMin: loadedSuite.nextLevel.parentalDailyLimitMin || 90,
                parentalDailyUsageDate: getTodayDateKey(),
              },
            };
            saveSuiteState(user.uid, nextSuite);
            setSuite(nextSuite);
          }
          if (snap.exists() || pendingParental.dob) {
            clearPendingParentalSetup();
          }
        }
      } catch (err) {
        if (epoch !== authEpochRef.current || isSigningOutRef.current) return;
        console.error('Failed to initialize user profile:', err);
      }
      if (epoch !== authEpochRef.current || isSigningOutRef.current) return;
      setAuthReady(true);
    });
    return unsub;
  }, [syncUidLookup]);

  // Listen to own user account document
  useEffect(() => {
    if (!firebaseUser) return;
    const path = `users/${firebaseUser.uid}`;
    const unsub = onSnapshot(
      doc(db, 'users', firebaseUser.uid),
      (snap) => {
        if (isSigningOutRef.current) return;
        if (snap.exists()) {
          setAccount(snap.data() as UserAccount);
        }
      },
      (err) => {
        if (!auth.currentUser || isSigningOutRef.current) return;
        handleFirestoreError(err, OperationType.GET, path);
      }
    );
    return unsub;
  }, [firebaseUser]);

  // Listen to chats, calls, statuses once onboarded + ensure single Mingle Assistant chat
  useEffect(() => {
    if (!firebaseUser || !account?.onboarded) return;
    const uid = firebaseUser.uid;

    if (!ensuredWorkspaceRef.current) {
      ensuredWorkspaceRef.current = true;
      (async () => {
        try {
          const [chatsSnap, contactsSnap, callsSnap, statusesSnap] = await Promise.all([
            getDocs(query(collection(db, 'chats'), where('participantIds', 'array-contains', uid))),
            getDocs(query(collection(db, 'users', uid, 'contacts'), where('ownerId', '==', uid))),
            getDocs(query(collection(db, 'calls'), where('participantIds', 'array-contains', uid))),
            getDocs(query(collection(db, 'statuses'), where('visibleToIds', 'array-contains', uid))),
          ]);
          const existingChats = chatsSnap.docs.map((d) => d.data() as ChatThread);
          const existingContacts = contactsSnap.docs.map((d) => d.data() as ContactEntry);
          const existingCalls = callsSnap.docs.map((d) => d.data() as CallLog);
          const existingStatuses = statusesSnap.docs.map((d) => d.data() as StatusUpdate);
          await ensureMingleAssistantWorkspace(
            uid,
            account.displayName,
            existingChats,
            existingContacts,
            existingCalls,
            existingStatuses
          );

          const currentProfile = {
            displayName: account.displayName || 'MingleWaveChat User',
            about: account.about || '',
            photoURL: (account.photoURL || '').slice(0, 50000),
          };
          syncUidLookup(uid, currentProfile).catch(() => undefined);
          if (account.email && !account.email.endsWith('@mingle.local')) {
            syncEmailLookup(uid, account.email, currentProfile).catch(() => undefined);
          }
          if (account.phone) {
            claimPhoneLookup(uid, account.phone, account.phone, currentProfile).catch(
              () => undefined
            );
          }
        } catch {
          // Listener below will still sync
        }
      })();
    }

    const unsubChats = onSnapshot(
      query(collection(db, 'chats'), where('participantIds', 'array-contains', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as ChatThread)
          .filter((c) => !isFakeDemoChat(c))
          .map((c) =>
            c.participantIds.includes(MINGLE_ASSISTANT_ID)
              ? { ...c, title: MINGLE_ASSISTANT_NAME }
              : c
          );
        setChats(list);
        setActiveChatId((prev) =>
          prev && list.some((c) => c.chatId === prev) ? prev : null
        );
      },
      (err) => {
        if (!auth.currentUser || isSigningOutRef.current) return;
        handleFirestoreError(err, OperationType.LIST, 'chats');
      }
    );

    seenIncomingCallIdsRef.current = null;
    if (
      account?.notificationsEnabled !== false &&
      typeof window !== 'undefined' &&
      'Notification' in window &&
      Notification.permission === 'granted' &&
      !shouldBypassMissingBackend() &&
      userPushRegisteredUidRef.current !== uid
    ) {
      firebaseUser
        .getIdToken()
        .then((token) =>
          subscribeUserToBackgroundPush(token, { promptIfNeeded: false })
        )
        .then((res) => {
          if (res.backgroundPushActive) {
            userPushRegisteredUidRef.current = uid;
          }
        })
        .catch(() => {
          userPushRegisteredUidRef.current = null;
        });
    }

    const unsubCalls = onSnapshot(
      query(collection(db, 'calls'), where('participantIds', 'array-contains', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as CallLog)
          .filter((c) => !isFakeDemoId(c.callerId) && !isFakeDemoId(c.calleeId));

        // Enforce real-time incoming spam protection (auto-decline blocked callers)
        const f = featuresRef.current;
        const profiles = peerProfilesByUidRef.current;
        const isSpamCall = (c: CallLog): boolean => {
          if (c.callerId === uid || c.callerId === MINGLE_ASSISTANT_ID) return false;
          const callerProfile = profiles[c.callerId];
          const callerLabel = (c.callerName || '').trim();
          if (
            f.spamReportedUids.includes(c.callerId) ||
            (callerLabel && f.spamReportedUids.includes(callerLabel))
          ) {
            return true;
          }
          if (callerProfile?.phone) {
            const risk = assessPhoneSpamRisk(callerProfile.phone, f.blockedNumbers);
            if (risk.risk === 'blocked') return true;
          }
          return false;
        };

        const filteredList: CallLog[] = [];
        const parentalBlockUnknown = Boolean(
          suiteRef.current.nextLevel.parentalControlsEnabled &&
            suiteRef.current.nextLevel.parentalBlockUnknownCalls
        );
        const knownDirectIds = new Set(
          chatsRef.current
            .filter((ch) => ch.type === 'direct')
            .flatMap((ch) => ch.participantIds)
        );
        for (const c of list) {
          const isIncomingRinging =
            c.status === 'ringing' &&
            c.callerId !== uid &&
            (c.calleeId === uid || (Boolean(c.isGroup) && c.participantIds.includes(uid)));
          const isUnknownIncoming =
            isIncomingRinging &&
            !c.isGroup &&
            c.callerId !== MINGLE_ASSISTANT_ID &&
            !knownDirectIds.has(c.callerId);
          if (isIncomingRinging && ((f.autoBlockSpam && isSpamCall(c)) || (parentalBlockUnknown && isUnknownIncoming))) {
            updateDoc(doc(db, 'calls', c.callId), {
              status: 'declined',
              durationSec: 0,
              updatedAt: serverTimestamp(),
            }).catch(() => undefined);
            continue;
          }
          filteredList.push(c);
        }

        setCalls(filteredList);

        if (seenIncomingCallIdsRef.current === null) {
          seenIncomingCallIdsRef.current = new Set(list.map((c) => c.callId));
        } else {
          const seen = seenIncomingCallIdsRef.current;
          const knownContactIds = new Set(
            chatsRef.current
              .filter((ch) => ch.type === 'direct')
              .flatMap((ch) => ch.participantIds)
          );
          const freshIncoming = filteredList.filter(
            (c) =>
              !seen.has(c.callId) &&
              (c.calleeId === uid ||
                (Boolean(c.isGroup) &&
                  c.callerId !== uid &&
                  c.participantIds.includes(uid))) &&
              c.status === 'ringing' &&
              Date.now() - (c.createdAtMs || 0) >= -60_000 &&
              Date.now() - (c.createdAtMs || 0) < 45_000
          );
          list.forEach((c) => seen.add(c.callId));
          if (freshIncoming.length > 0 && account.notificationsEnabled) {
            const latestCall = freshIncoming[0];
            const isUnknownCaller =
              !latestCall.isGroup &&
              latestCall.callerId !== MINGLE_ASSISTANT_ID &&
              !knownContactIds.has(latestCall.callerId);
            if (!(f.silenceUnknownCallers && isUnknownCaller)) {
              showIncomingCallNotification(
                latestCall.callerName || 'MingleWaveChat User',
                latestCall.callType,
                latestCall.callId
              ).catch(() => undefined);
            }
          }
        }
      },
      (err) => {
        if (!auth.currentUser || isSigningOutRef.current) return;
        handleFirestoreError(err, OperationType.LIST, 'calls');
      }
    );

    const unsubStatuses = onSnapshot(
      query(collection(db, 'statuses'), where('visibleToIds', 'array-contains', uid)),
      (snap) => {
        const nowMs = Date.now();
        setStatusNowMs(nowMs);
        const rawList = snap.docs
          .map((d) => d.data() as StatusUpdate)
          .filter((s) => !isFakeDemoId(s.authorDisplayId));

        rawList.forEach((s) => {
          if (s.ownerId === uid && !isStatusActive(s, nowMs)) {
            deleteDoc(doc(db, 'statuses', s.statusId)).catch(() => undefined);
          }
        });

        setStatuses(rawList.filter((s) => isStatusActive(s, nowMs)));
      },
      (err) => {
        if (!auth.currentUser || isSigningOutRef.current) return;
        handleFirestoreError(err, OperationType.LIST, 'statuses');
      }
    );

    const unsubChannels = onSnapshot(
      collection(db, 'channels'),
      async (snap) => {
        const list = snap.docs.map((d) => d.data() as Channel);
        setChannels(list);
        try {
          const checks = await Promise.all(
            list.map((ch) =>
              getDoc(doc(db, 'channels', ch.channelId, 'followers', uid))
                .then((fSnap) => (fSnap.exists() ? ch.channelId : null))
                .catch(() => null)
            )
          );
          setFollowedChannelIds(
            new Set(checks.filter((id): id is string => Boolean(id)))
          );
        } catch {
          // Ignore follow check failures
        }
      },
      (err) => {
        if (!auth.currentUser || isSigningOutRef.current) return;
        handleFirestoreError(err, OperationType.LIST, 'channels');
      }
    );

    const publicCommunitiesMap = new Map<string, Community>();
    const memberCommunitiesMap = new Map<string, Community>();
    const syncMergedCommunities = () => {
      const merged = new Map<string, Community>();
      publicCommunitiesMap.forEach((val, key) => merged.set(key, val));
      memberCommunitiesMap.forEach((val, key) => merged.set(key, val));
      setCommunities(
        Array.from(merged.values()).sort(
          (a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0)
        )
      );
    };

    const unsubPublicCommunities = onSnapshot(
      query(collection(db, 'communities'), where('visibility', '==', 'public')),
      (snap) => {
        publicCommunitiesMap.clear();
        snap.docs.forEach((d) => {
          const item = d.data() as Community;
          publicCommunitiesMap.set(item.communityId, item);
        });
        syncMergedCommunities();
      },
      (err) => {
        if (!auth.currentUser || isSigningOutRef.current) return;
        handleFirestoreError(err, OperationType.LIST, 'communities');
      }
    );

    const unsubMemberCommunities = onSnapshot(
      query(collection(db, 'communities'), where('memberIds', 'array-contains', uid)),
      (snap) => {
        memberCommunitiesMap.clear();
        snap.docs.forEach((d) => {
          const item = d.data() as Community;
          memberCommunitiesMap.set(item.communityId, item);
        });
        syncMergedCommunities();
      },
      (err) => {
        if (!auth.currentUser || isSigningOutRef.current) return;
        handleFirestoreError(err, OperationType.LIST, 'communities');
      }
    );

    const adminSession = effectiveIsAdmin;
    seenBugIdsRef.current = null;
    seenUserReportIdsRef.current = null;

    const unsubBugReports = onSnapshot(
      adminSession
        ? query(collection(db, 'bugReports'))
        : query(collection(db, 'bugReports'), where('ownerId', '==', uid)),
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as BugReport)
          .sort((a, b) => b.createdAtMs - a.createdAtMs);
        setBugReports(list);

        if (adminSession) {
          if (seenBugIdsRef.current === null) {
            seenBugIdsRef.current = new Set(list.map((r) => r.reportId));
          } else {
            const seen = seenBugIdsRef.current;
            const fresh = list.filter(
              (r) => !seen.has(r.reportId) && r.status === 'open'
            );
            list.forEach((r) => seen.add(r.reportId));
            if (fresh.length > 0) {
              const latest = fresh[0];
              setAdminBugAlert(latest);
              playReceivePop(account.notificationsEnabled);
              showSystemBugNotification(
                'New Bug Report — MingleWaveChat',
                `${latest.reporterName} (${latest.category}): ${latest.title}`,
                latest.reportId
              ).catch(() => undefined);
            }
          }
        }
      },
      (err) => {
        if (!auth.currentUser || isSigningOutRef.current) return;
        console.warn('Bug reports listener warning:', err);
      }
    );

    const unsubUserReports = subscribeUserReports(uid, adminSession, (list) => {
      if (!auth.currentUser || isSigningOutRef.current) return;
      setUserReports(list);

      if (adminSession) {
        if (seenUserReportIdsRef.current === null) {
          seenUserReportIdsRef.current = new Set(list.map((r) => r.reportId));
        } else {
          const seen = seenUserReportIdsRef.current;
          const fresh = list.filter(
            (r) => !seen.has(r.reportId) && r.status === 'open'
          );
          list.forEach((r) => seen.add(r.reportId));
          if (fresh.length > 0) {
            const latest = fresh[0];
            setAdminUserReportAlert(latest);
            playReceivePop(account.notificationsEnabled);
            showSystemBugNotification(
              'New User Report — MingleWaveChat',
              `${latest.reporterName} reported ${latest.targetName} (${latest.reasonLabel})`,
              latest.reportId
            ).catch(() => undefined);
          }
        }
      }
    });

    return () => {
      unsubChats();
      unsubCalls();
      unsubStatuses();
      unsubChannels();
      unsubPublicCommunities();
      unsubMemberCommunities();
      unsubBugReports();
      unsubUserReports();
    };
  }, [firebaseUser, account?.onboarded, account?.displayName, account?.email, account?.notificationsEnabled, authEmailVerified, effectiveIsAdmin]);

  // Listen to messages for user's Mingle Assistant chat
  const chatIdsKey = useMemo(
    () => chats.map((c) => c.chatId).sort().join(','),
    [chats]
  );

  useEffect(() => {
    if (!firebaseUser || !account?.onboarded || !chatIdsKey) return;
    const uid = firebaseUser.uid;
    const ids = chatIdsKey.split(',').filter(Boolean);

    const unsubs = ids.map((cid) =>
      onSnapshot(
        query(
          collection(db, 'chats', cid, 'messages'),
          where('participantIds', 'array-contains', uid)
        ),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as ChatMessage)
            .sort((a, b) => a.createdAtMs - b.createdAtMs);
          setMessagesByChat((prev) => ({ ...prev, [cid]: list }));

          const isTabHidden =
            typeof document !== 'undefined' && document.visibilityState === 'hidden';
          const isViewingThisChat = !isTabHidden && cid === activeChatIdRef.current;
          // Upgrade incoming peer messages: delivered (2 grey ticks) if unopened, read (2 blue ticks) only when viewed
          syncIncomingReceiptStatus(cid, list, uid, isViewingThisChat).catch(
            () => undefined
          );

          const seenSet = seenMessageIdsByChatRef.current[cid];
          if (!seenSet) {
            seenMessageIdsByChatRef.current[cid] = new Set(list.map((m) => m.messageId));
          } else {
            const freshMsgs = list.filter(
              (m) =>
                !seenSet.has(m.messageId) &&
                m.senderId !== uid &&
                !m.isDeletedForEveryone &&
                Date.now() - (m.createdAtMs || 0) < 60_000
            );
            list.forEach((m) => seenSet.add(m.messageId));

            if (freshMsgs.length > 0 && account.notificationsEnabled) {
              const targetThread = chatsRef.current.find((c) => c.chatId === cid);
              const isMuted = Boolean(targetThread?.mutedBy?.includes(uid));
              if (!isMuted) {
                const latest = freshMsgs[freshMsgs.length - 1];
                playReceivePop(true);
                if (isTabHidden || cid !== activeChatIdRef.current) {
                  try {
                    navigator.vibrate?.([250, 120, 250]);
                  } catch {
                    // Ignore vibration restrictions
                  }
                  const previewBody =
                    latest.type === 'image'
                      ? '📷 Photo'
                      : latest.type === 'audio'
                        ? '🎵 Audio message'
                        : latest.type === 'document'
                          ? '📄 Document'
                          : latest.type === 'location'
                            ? '📍 Live location'
                            : latest.text || 'New message';
                  showIncomingMessageNotification(
                    latest.senderName || targetThread?.title || 'MingleWaveChat',
                    previewBody.slice(0, 180),
                    cid
                  ).catch(() => undefined);
                }
              }
            }
          }
        },
        (err) => {
          if (!auth.currentUser || isSigningOutRef.current) return;
          handleFirestoreError(err, OperationType.LIST, `chats/${cid}/messages`);
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, account?.onboarded, account?.notificationsEnabled, chatIdsKey, syncIncomingReceiptStatus]);

  // Live online/last-seen presence heartbeat + mark open chat read when tab becomes visible
  useEffect(() => {
    if (!firebaseUser || !account?.onboarded) return;
    const uid = firebaseUser.uid;
    const isVisible = () =>
      typeof document === 'undefined' || document.visibilityState === 'visible';

    const pushOnlineState = (online: boolean, clearActivity = false) => {
      const visibleOnline = online && lastSeenVisibilityRef.current !== 'nobody';
      updateOwnPresence(uid, {
        isOnline: visibleOnline,
        lastSeenMs: Date.now(),
        ...(clearActivity
          ? { activityChatId: '', activityType: '', activityAtMs: 0 }
          : {}),
      }).catch(() => undefined);
      if (clearActivity) {
        lastActivitySentRef.current = { chatId: '', type: '', at: 0 };
      }
    };

    if (isVisible()) {
      pushOnlineState(true);
    }

    const heartbeat = window.setInterval(() => {
      setPresenceClockMs(Date.now());
      if (isVisible()) {
        pushOnlineState(true);
      }
    }, 60_000);

    const clockTick = window.setInterval(() => {
      setPresenceClockMs(Date.now());
    }, 10_000);

    const handleVisibility = () => {
      if (isVisible()) {
        pushOnlineState(true);
        const openId = activeChatIdRef.current;
        if (openId) {
          const openMsgs = messagesByChatRef.current[openId] || [];
          syncIncomingReceiptStatus(openId, openMsgs, uid, true).catch(() => undefined);
        }
      } else {
        pushOnlineState(false, true);
      }
    };

    const handlePageHide = () => {
      pushOnlineState(false, true);
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('beforeunload', handlePageHide);

    return () => {
      window.clearInterval(heartbeat);
      window.clearInterval(clockTick);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('beforeunload', handlePageHide);
      if (!isSigningOutRef.current && auth.currentUser) {
        pushOnlineState(false, true);
      }
    };
  }, [firebaseUser, account?.onboarded, account?.lastSeenVisibility, updateOwnPresence, syncIncomingReceiptStatus]);

  // Subscribe to real "Who Viewed My Profile" entries for the signed-in user
  useEffect(() => {
    if (!firebaseUser || !account?.onboarded) {
      setProfileViews([]);
      return;
    }
    const unsub = subscribeProfileViews(firebaseUser.uid, setProfileViews);
    return () => unsub();
  }, [firebaseUser, account?.onboarded]);

  // Sync Premium golden crown visibility to userLookup so peers see Crown badges on all chats
  useEffect(() => {
    if (!firebaseUser || !account?.onboarded) return;
    const lookupKey = sanitizeId(`uid_${firebaseUser.uid}`);
    if (!lookupKey) return;
    const showCrown = Boolean(features.isPremium && features.showGoldenCrown !== false);
    updateDoc(doc(db, 'userLookup', lookupKey), {
      isPremium: Boolean(features.isPremium),
      showGoldenCrown: showCrown,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);
  }, [firebaseUser, account?.onboarded, features.isPremium, features.showGoldenCrown]);

  const handleRecordProfileView = useCallback(
    (targetUid: string, source: ProfileViewSource) => {
      if (!account || !targetUid || targetUid === account.uid) return;
      const f = featuresRef.current;
      const isIncognito = Boolean(hasPremiumFeature(f, 'incognitoMode') && f.incognitoMode);
      void recordProfileViewInFirestore({
        targetUid,
        viewerName: account.displayName || 'MingleWaveChat User',
        viewerAvatar: account.photoURL || '',
        source,
        isIncognito,
      });
    },
    [account]
  );

  const handleClearProfileViews = useCallback(async () => {
    if (!firebaseUser?.uid) return;
    await clearProfileViewsInFirestore(firebaseUser.uid);
  }, [firebaseUser?.uid]);

  const clearLogoutFlag = () => {
    isSigningOutRef.current = false;
    setLoginNotice(null);
    try {
      sessionStorage.removeItem('mw_manual_logout');
    } catch {
      // Ignore storage errors
    }
  };

  const handleLogout = useCallback(async () => {
    if (isSigningOutRef.current) return;
    isSigningOutRef.current = true;
    authEpochRef.current += 1;

    try {
      sessionStorage.setItem('mw_manual_logout', '1');
    } catch {
      // Ignore storage errors
    }

    const uidToMarkOffline = firebaseUser?.uid || account?.uid || '';
    if (uidToMarkOffline) {
      await Promise.race([
        updateOwnPresence(uidToMarkOffline, {
          isOnline: false,
          lastSeenMs: Date.now(),
          activityChatId: '',
          activityType: '',
          activityAtMs: 0,
        }).catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, 800)),
      ]);
    }

    // Clear all authenticated state and unmount listeners before revoking the Firebase session
    ensuredWorkspaceRef.current = false;
    loadedFeaturesUidRef.current = '';
    userPushRegisteredUidRef.current = null;
    seenBugIdsRef.current = null;
    seenUserReportIdsRef.current = null;
    seenIncomingCallIdsRef.current = null;
    seenMessageIdsByChatRef.current = {};

    setShowAdminPanel(false);
    setAdminInitialTab('overview');
    setAdminInitialSafetyView('tickets');
    setShowPremiumModal(false);
    setShowPowerHub(false);
    setShowAiToolkit(false);
    setShowGlobalDiscovery(false);
    setSuperSuiteTab(null);
    setPendingCallRequest(null);
    setPendingQrLogin(null);
    setShowChatInfo(false);
    setLightbox(null);
    setAdminBugAlert(null);
    setAdminUserReportAlert(null);
    setCallSignals([]);
    setActiveChatId(null);
    setSettingsSection(null);
    setActiveTab('chats');
    setMyModeration(null);
    if (uidToMarkOffline) {
      try {
        sessionStorage.removeItem(`mingle_2sv_${uidToMarkOffline}`);
      } catch {
        // Ignore storage errors
      }
    }
    setAppUnlocked(false);
    setTwoStepVerified(false);
    setAuthEmailVerified(false);
    setChats([]);
    setMessagesByChat({});
    setCalls([]);
    setStatuses([]);
    setChannels([]);
    setFollowedChannelIds(new Set());
    setCommunities([]);
    setBugReports([]);
    setUserReports([]);
    setProfileViews([]);
    setPeerProfilesByUid({});
    setPremiumStatus(null);
    premiumStatusRef.current = null;
    setAccount(null);
    setFirebaseUser(null);
    setLoginError(null);

    try {
      const url = new URL(window.location.href);
      ['mingleQr', 'chatId', 'incoming_call', 'action', 'section', 'premium_session_id'].forEach(
        (key) => url.searchParams.delete(key)
      );
      window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Ignore history error
    }

    try {
      await signOut(auth);
    } catch {
      // Even if network fails, local UI stays cleanly logged out
    } finally {
      isSigningOutRef.current = false;
      setAuthReady(true);
      setLoginNotice('You have been signed out. Choose an account to sign in.');
    }
  }, [firebaseUser?.uid, account?.uid, updateOwnPresence]);

  const handleGoogleLogin = async () => {
    clearLogoutFlag();
    setLoginLoading(true);
    setLoginError(null);
    try {
      googleProvider.setCustomParameters({ prompt: 'select_account' });
      await signInWithPopup(auth, googleProvider);
      setPendingQrLogin(null);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setLoginError(formatFirebaseAuthError(err, 'Google Login'));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleGithubLogin = async () => {
    clearLogoutFlag();
    setLoginLoading(true);
    setLoginError(null);
    try {
      await signInWithPopup(auth, githubProvider);
      setPendingQrLogin(null);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      setLoginError(formatFirebaseAuthError(err, 'GitHub Login'));
    } finally {
      setLoginLoading(false);
    }
  };

  const handleQrLogin = async (payload: MingleQrPayload) => {
    clearLogoutFlag();
    setLoginLoading(true);
    setLoginError(null);
    try {
      const targetEmail = (payload.email || '').trim().toLowerCase();
      if (firebaseUser && (firebaseUser.email || '').trim().toLowerCase() === targetEmail) {
        setPendingQrLogin(null);
        setSettingsSection(null);
        setActiveTab('chats');
        return;
      }

      const isGmail =
        Boolean(targetEmail) && /^[^\s@]+@(gmail\.com|googlemail\.com)$/i.test(targetEmail);
      if (targetEmail && !isGmail) {
        const msg = `QR scan successful (${targetEmail}). For non-Gmail accounts, please sign in below with the prefilled email and password.`;
        setLoginError(msg);
        return;
      }

      const qrProvider = new GoogleAuthProvider();
      const params: Record<string, string> = { prompt: 'select_account' };
      if (isGmail) {
        params.login_hint = targetEmail;
      }
      qrProvider.setCustomParameters(params);

      try {
        await signInWithPopup(auth, qrProvider);
      } catch (firstErr) {
        const firstCode = (firstErr as { code?: string })?.code || '';
        if (
          firstCode === 'auth/popup-closed-by-user' ||
          firstCode === 'auth/cancelled-popup-request'
        ) {
          return;
        }
        if (
          firstCode === 'auth/unauthorized-domain' ||
          firstCode === 'auth/network-request-failed' ||
          firstCode === 'auth/operation-not-allowed' ||
          firstCode === 'auth/popup-blocked'
        ) {
          throw firstErr;
        }
        // Retry once without login_hint if OAuth popup hit internal-error
        googleProvider.setCustomParameters({ prompt: 'select_account' });
        await signInWithPopup(auth, googleProvider);
      }

      setPendingQrLogin(null);
      setSettingsSection(null);
      setActiveTab('chats');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      const friendly = formatFirebaseAuthError(err, 'QR Login');
      setLoginError(
        `${friendly} — If the popup is blocked, please sign in using the prefilled Email/Password.`
      );
      throw new Error(friendly);
    } finally {
      setLoginLoading(false);
    }
  };

  const handleEmailLogin = async (email: string, password: string) => {
    clearLogoutFlag();
    setLoginLoading(true);
    setLoginError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setPendingQrLogin(null);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setLoginError(
          `Email/Password Sign-in is not enabled in Firebase Console yet. Enable Email/Password under Authentication → Sign-in method for project ${firebaseConfig.projectId}.`
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setLoginError(
          'Invalid email or password. Please check your credentials or switch to Create Email.'
        );
      } else if (code === 'auth/too-many-requests') {
        setLoginError('Too many attempts. Please wait a moment and try again.');
      } else {
        setLoginError(
          err instanceof Error ? err.message : 'Unable to sign in with email.'
        );
      }
      throw err;
    } finally {
      setLoginLoading(false);
    }
  };

  const handleEmailSignup = async (payload: {
    name: string;
    email: string;
    password: string;
  }) => {
    clearLogoutFlag();
    setLoginLoading(true);
    setLoginError(null);
    const cleanName = payload.name.trim().slice(0, 80) || 'MingleWaveChat User';
    pendingSignupNameRef.current = cleanName;
    try {
      const cred = await createUserWithEmailAndPassword(
        auth,
        payload.email.trim(),
        payload.password
      );
      await updateProfile(cred.user, { displayName: cleanName }).catch(() => undefined);
      await sendEmailVerification(cred.user).catch(() => undefined);
      setPendingQrLogin(null);
    } catch (err) {
      pendingSignupNameRef.current = null;
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setLoginError(
          `Email/Password Sign-in is not enabled in Firebase Console yet. Enable Email/Password under Authentication → Sign-in method for project ${firebaseConfig.projectId}.`
        );
      } else if (code === 'auth/email-already-in-use') {
        setLoginError(
          'An account already exists with this email. Please switch to Login with Email.'
        );
      } else if (code === 'auth/weak-password') {
        setLoginError('Password must be at least 6 characters.');
      } else {
        setLoginError(
          err instanceof Error ? err.message : 'Unable to create email account.'
        );
      }
      throw err;
    } finally {
      setLoginLoading(false);
    }
  };

  const handleForgotPassword = async (email: string) => {
    setLoginLoading(true);
    setLoginError(null);
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
        setLoginError(
          `Email/Password is not enabled in Firebase Console yet for project ${firebaseConfig.projectId}.`
        );
      } else {
        setLoginError(
          err instanceof Error ? err.message : 'Unable to send password reset email.'
        );
      }
      throw err;
    } finally {
      setLoginLoading(false);
    }
  };

  const claimPhoneLookup = async (
    uid: string,
    newPhone: string,
    oldPhone: string,
    profile: { displayName: string; about: string; photoURL: string; phoneVerified?: boolean }
  ) => {
    const newKey = sanitizePhoneLookupKey(newPhone);
    const oldKey = sanitizePhoneLookupKey(oldPhone);
    const safePhone = newPhone.trim().slice(0, 30);

    if (newKey) {
      const ref = doc(db, 'userLookup', newKey);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        await updateDoc(ref, {
          uid,
          displayName: profile.displayName.slice(0, 80),
          about: profile.about.slice(0, 140),
          photoURL: profile.photoURL.slice(0, 50000),
          phone: safePhone,
          ...(profile.phoneVerified !== undefined
            ? { phoneVerified: Boolean(profile.phoneVerified) }
            : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        try {
          await setDoc(ref, {
            uid,
            displayName: profile.displayName.slice(0, 80),
            about: profile.about.slice(0, 140),
            photoURL: profile.photoURL.slice(0, 50000),
            phone: safePhone,
            ...(profile.phoneVerified !== undefined
              ? { phoneVerified: Boolean(profile.phoneVerified) }
              : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          throw new Error(
            'This +91 phone number is already used by another account. Please choose another number.'
          );
        }
      }
    }

    if (oldKey && oldKey !== newKey) {
      try {
        const oldRef = doc(db, 'userLookup', oldKey);
        const oldSnap = await getDoc(oldRef);
        if (oldSnap.exists() && (oldSnap.data() as UserLookupProfile).uid === uid) {
          await deleteDoc(oldRef);
        }
      } catch {
        // Ignore cleanup failure on previous lookup key
      }
    }
  };

  const claimUsernameLookup = async (
    uid: string,
    newUsername: string,
    oldUsername: string,
    profile: { displayName: string; about: string; photoURL: string; phone?: string; phoneVerified?: boolean }
  ) => {
    const normalizedNew = normalizeUsername(newUsername);
    const normalizedOld = normalizeUsername(oldUsername);

    if (normalizedNew && !isValidUsername(normalizedNew)) {
      throw new Error(
        'Username must be 3 to 24 characters (lowercase letters, numbers, and underscore only).'
      );
    }

    const newKey = normalizedNew ? sanitizeUsernameLookupKey(normalizedNew) : '';
    const oldKey = normalizedOld ? sanitizeUsernameLookupKey(normalizedOld) : '';
    const safePhone =
      profile.phone !== undefined ? profile.phone.trim().slice(0, 30) : undefined;

    if (newKey) {
      const ref = doc(db, 'userLookup', newKey);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        const existingData = existing.data() as UserLookupProfile;
        if (existingData.uid !== uid) {
          throw new Error(
            `@${normalizedNew} is already taken by another account. Please choose a different username.`
          );
        }
        await updateDoc(ref, {
          displayName: profile.displayName.slice(0, 80),
          about: profile.about.slice(0, 140),
          photoURL: profile.photoURL.slice(0, 50000),
          username: normalizedNew,
          ...(safePhone !== undefined ? { phone: safePhone } : {}),
          ...(profile.phoneVerified !== undefined
            ? { phoneVerified: Boolean(profile.phoneVerified) }
            : {}),
          updatedAt: serverTimestamp(),
        });
      } else {
        try {
          await setDoc(ref, {
            uid,
            displayName: profile.displayName.slice(0, 80),
            about: profile.about.slice(0, 140),
            photoURL: profile.photoURL.slice(0, 50000),
            username: normalizedNew,
            ...(safePhone !== undefined ? { phone: safePhone } : {}),
            ...(profile.phoneVerified !== undefined
              ? { phoneVerified: Boolean(profile.phoneVerified) }
              : {}),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          throw new Error(
            `@${normalizedNew} is already taken by another account. Please choose a different username.`
          );
        }
      }
    }

    if (oldKey && oldKey !== newKey) {
      try {
        const oldRef = doc(db, 'userLookup', oldKey);
        const oldSnap = await getDoc(oldRef);
        if (oldSnap.exists() && (oldSnap.data() as UserLookupProfile).uid === uid) {
          await deleteDoc(oldRef);
        }
      } catch {
        // Ignore cleanup failure on previous username lookup key
      }
    }
  };

  const syncEmailLookup = async (
    uid: string,
    email: string,
    profile: {
      displayName: string;
      about: string;
      photoURL: string;
      phone?: string;
      phoneVerified?: boolean;
      username?: string;
    }
  ) => {
    if (!email || email.endsWith('@mingle.local')) return;
    const lookupKey = sanitizeEmailLookupKey(email);
    const lookupRef = doc(db, 'userLookup', lookupKey);
    const lookupSnap = await getDoc(lookupRef);
    const safePhone =
      profile.phone !== undefined ? profile.phone.trim().slice(0, 30) : undefined;
    const safeUsername =
      profile.username !== undefined ? normalizeUsername(profile.username) : undefined;
    if (lookupSnap.exists()) {
      await updateDoc(lookupRef, {
        displayName: profile.displayName.slice(0, 80),
        about: profile.about.slice(0, 140),
        photoURL: profile.photoURL.slice(0, 50000),
        ...(safePhone !== undefined ? { phone: safePhone } : {}),
        ...(profile.phoneVerified !== undefined
          ? { phoneVerified: Boolean(profile.phoneVerified) }
          : {}),
        ...(safeUsername !== undefined ? { username: safeUsername } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(lookupRef, {
        uid,
        displayName: profile.displayName.slice(0, 80),
        about: profile.about.slice(0, 140),
        photoURL: profile.photoURL.slice(0, 50000),
        ...(safePhone !== undefined ? { phone: safePhone } : {}),
        ...(profile.phoneVerified !== undefined
          ? { phoneVerified: Boolean(profile.phoneVerified) }
          : {}),
        ...(safeUsername !== undefined ? { username: safeUsername } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  };

  const handleCompleteOnboarding = async (updates: {
    displayName: string;
    phone: string;
    about: string;
    photoURL: string;
    phoneVerified?: boolean;
    phoneVerifiedAtMs?: number;
    dateOfBirth?: string;
    parentalApproved?: boolean;
  }) => {
    if (!firebaseUser || !account) return;
    const uid = firebaseUser.uid;

    await claimPhoneLookup(uid, updates.phone, account.phone, updates);

    const pendingParental = loadPendingParentalSetup();
    const resolvedDob = updates.dateOfBirth || pendingParental?.dob || account.dateOfBirth;
    const resolvedApproved =
      updates.parentalApproved !== undefined
        ? updates.parentalApproved
        : Boolean(pendingParental?.parentalApproved || account.parentalApproved);

    try {
      await updateDoc(doc(db, 'users', uid), {
        displayName: updates.displayName,
        phone: updates.phone,
        about: updates.about,
        photoURL: updates.photoURL,
        ...(resolvedDob ? { dateOfBirth: resolvedDob } : {}),
        ...(resolvedApproved ? { parentalApproved: true } : {}),
        ...(updates.phoneVerified !== undefined
          ? { phoneVerified: Boolean(updates.phoneVerified) }
          : {}),
        ...(updates.phoneVerifiedAtMs !== undefined
          ? { phoneVerifiedAtMs: Math.max(0, Number(updates.phoneVerifiedAtMs) || 0) }
          : {}),
        onboarded: true,
        updatedAt: serverTimestamp(),
      });

      if (pendingParental?.parentalApproved && pendingParental.parentPin) {
        handleUpdateSuite((prev) => ({
          ...prev,
          nextLevel: {
            ...prev.nextLevel,
            parentalControlsEnabled: true,
            parentalPin: pendingParental.parentPin!,
            parentalBlockPublicDiscovery: true,
            parentalBlockPayments: true,
            parentalBlockExternalLinks: true,
            parentalBlockUnknownCalls: true,
            parentalSafeWordFilter: true,
            parentalDailyLimitMin: prev.nextLevel.parentalDailyLimitMin || 90,
            parentalDailyUsageDate: getTodayDateKey(),
          },
        }));
      }
      clearPendingParentalSetup();

      await syncUidLookup(uid, updates).catch(() => undefined);
      await syncEmailLookup(uid, account.email, updates);

      const existingChats = await getDocs(
        query(collection(db, 'chats'), where('participantIds', 'array-contains', uid))
      );
      if (existingChats.empty) {
        await seedInitialWorkspace(uid, updates.displayName);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const handleUpdateAccount = async (updates: Partial<UserAccount>) => {
    if (!account) return;
    const isProfileEditUpdate =
      updates.displayName !== undefined ||
      updates.about !== undefined ||
      updates.photoURL !== undefined ||
      updates.username !== undefined;
    if (!effectiveIsAdmin && myModeration?.blockProfileEdit && isProfileEditUpdate) {
      setModActionNotice('Profile locked: An administrator has disabled profile edits.');
      throw new Error('Profile editing is locked by an administrator.');
    }
    const safeDisplayName =
      (updates.displayName ?? account.displayName).trim().slice(0, 80) ||
      'MingleWaveChat User';
    const nextUsername =
      updates.username !== undefined
        ? normalizeUsername(updates.username)
        : normalizeUsername(account.username || '');
    if (updates.username !== undefined && nextUsername && !isValidUsername(nextUsername)) {
      throw new Error(
        'Username must be 3 to 24 characters (a-z, 0-9, and _ only).'
      );
    }

    const phoneChanged =
      updates.phone !== undefined &&
      extractIndianTenDigits(updates.phone) !== extractIndianTenDigits(account.phone || '');
    const nextPhoneVerified =
      updates.phoneVerified !== undefined
        ? Boolean(updates.phoneVerified)
        : phoneChanged
        ? false
        : Boolean(account.phoneVerified);
    const nextPhoneVerifiedAtMs =
      updates.phoneVerifiedAtMs !== undefined
        ? Math.max(0, Number(updates.phoneVerifiedAtMs) || 0)
        : phoneChanged
        ? 0
        : account.phoneVerifiedAtMs;

    const nextProfile = {
      displayName: safeDisplayName,
      about: (updates.about ?? account.about).trim().slice(0, 140),
      photoURL: (updates.photoURL ?? account.photoURL).slice(0, 50000),
      phone: (updates.phone ?? account.phone).trim().slice(0, 30),
      phoneVerified: nextPhoneVerified,
      username: nextUsername,
    };
    const sanitizedUpdates: Partial<UserAccount> = {
      ...updates,
      ...(updates.displayName !== undefined ? { displayName: safeDisplayName } : {}),
      ...(updates.about !== undefined ? { about: nextProfile.about } : {}),
      ...(updates.photoURL !== undefined ? { photoURL: nextProfile.photoURL } : {}),
      ...(updates.username !== undefined ? { username: nextUsername } : {}),
      ...(phoneChanged || updates.phoneVerified !== undefined
        ? {
            phoneVerified: nextPhoneVerified,
            ...(nextPhoneVerifiedAtMs !== undefined
              ? { phoneVerifiedAtMs: nextPhoneVerifiedAtMs }
              : {}),
          }
        : {}),
    };

    if (updates.phone !== undefined) {
      await claimPhoneLookup(account.uid, updates.phone, account.phone, nextProfile);
    }
    if (updates.username !== undefined) {
      await claimUsernameLookup(
        account.uid,
        nextUsername,
        account.username || '',
        nextProfile
      );
    }

    try {
      await updateDoc(doc(db, 'users', account.uid), {
        ...sanitizedUpdates,
        updatedAt: serverTimestamp(),
      });
      if (
        updates.displayName !== undefined ||
        updates.about !== undefined ||
        updates.photoURL !== undefined ||
        updates.phone !== undefined ||
        updates.phoneVerified !== undefined ||
        updates.username !== undefined
      ) {
        await syncUidLookup(account.uid, nextProfile).catch(() => undefined);
        await syncEmailLookup(account.uid, account.email, nextProfile).catch(() => undefined);
        if (updates.phone === undefined && account.phone) {
          await claimPhoneLookup(account.uid, account.phone, account.phone, nextProfile).catch(
            () => undefined
          );
        }
        if (updates.username === undefined && nextUsername) {
          await claimUsernameLookup(account.uid, nextUsername, nextUsername, nextProfile).catch(
            () => undefined
          );
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${account.uid}`);
    }
  };

  const hasPasswordProvider = useMemo(
    () =>
      Boolean(
        firebaseUser?.providerData?.some((p) => p.providerId === 'password')
      ),
    [firebaseUser]
  );

  const handleChangePassword = useCallback(
    async ({
      currentPassword,
      newPassword,
    }: {
      currentPassword: string;
      newPassword: string;
    }) => {
      if (!firebaseUser || !firebaseUser.email) {
        throw new Error('Please sign in to your account first.');
      }
      if (firebaseUser.email.endsWith('@mingle.local')) {
        throw new Error(
          'Passwords cannot be set on this guest account. Please sign in with Email or Google.'
        );
      }
      if (newPassword.length < 6) {
        throw new Error('New password must be at least 6 characters.');
      }

      const alreadyHasPassword = Boolean(
        firebaseUser.providerData?.some((p) => p.providerId === 'password')
      );

      try {
        if (alreadyHasPassword) {
          if (!currentPassword) {
            throw new Error('Please enter your current password.');
          }
          const cred = EmailAuthProvider.credential(
            firebaseUser.email,
            currentPassword
          );
          await reauthenticateWithCredential(firebaseUser, cred);
          await updatePassword(firebaseUser, newPassword);
        } else {
          const cred = EmailAuthProvider.credential(
            firebaseUser.email,
            newPassword
          );
          await linkWithCredential(firebaseUser, cred);
        }
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'auth/wrong-password' || code === 'auth/invalid-credential') {
          throw new Error('Current password is incorrect. Please check and try again.');
        }
        if (code === 'auth/weak-password') {
          throw new Error('Password is too weak. Please use at least 6 characters.');
        }
        if (code === 'auth/requires-recent-login') {
          throw new Error(
            'For security, please log out and sign in again, or tap "Send Reset Link" below.'
          );
        }
        if (code === 'auth/too-many-requests') {
          throw new Error('Too many attempts. Please try again shortly.');
        }
        if (code === 'auth/provider-already-linked') {
          throw new Error(
            'A password is already set on this account. Refresh the page and use "Change Password".'
          );
        }
        throw err instanceof Error
          ? err
          : new Error('Could not update password. Please try again.');
      }
    },
    [firebaseUser]
  );

  const handleSendPasswordReset = useCallback(async () => {
    if (!firebaseUser || !firebaseUser.email) {
      throw new Error('Please sign in to your account first.');
    }
    if (firebaseUser.email.endsWith('@mingle.local')) {
      throw new Error('Password reset emails cannot be sent to guest accounts.');
    }
    await sendPasswordResetEmail(auth, firebaseUser.email);
  }, [firebaseUser]);

  const handleSendEmailVerification = useCallback(async () => {
    if (!firebaseUser || !firebaseUser.email) {
      throw new Error('Please sign in to your account first.');
    }
    if (firebaseUser.email.endsWith('@mingle.local')) {
      throw new Error('Guest accounts cannot receive verification emails.');
    }
    if (firebaseUser.emailVerified) {
      throw new Error('Your email is already verified.');
    }
    await sendEmailVerification(firebaseUser);
  }, [firebaseUser]);

  const handleRefreshEmailVerification = useCallback(async (): Promise<boolean> => {
    if (!firebaseUser) return false;
    const claims = await refreshFreshTokenVerification(true);
    setAuthEmailVerified(claims.emailVerified);
    setFirebaseUser(auth.currentUser);
    if (claims.emailVerified) {
      await refreshPremiumStatus();
    }
    return claims.emailVerified;
  }, [firebaseUser, refreshPremiumStatus]);

  // Subscribe to peer profile metadata so direct chats, calls, and statuses always show the right person's photo
  const allPeerIdsKey = useMemo(() => {
    const ids = new Set<string>();
    const selfUid = account?.uid;
    chats.forEach((c) => {
      c.participantIds.forEach((pid) => {
        if (pid && pid !== MINGLE_ASSISTANT_ID && pid !== selfUid) ids.add(pid);
      });
    });
    calls.forEach((c) => {
      if (c.callerId && c.callerId !== MINGLE_ASSISTANT_ID && c.callerId !== selfUid) {
        ids.add(c.callerId);
      }
      if (c.calleeId && c.calleeId !== MINGLE_ASSISTANT_ID && c.calleeId !== selfUid) {
        ids.add(c.calleeId);
      }
    });
    statuses.forEach((s) => {
      if (
        s.authorDisplayId &&
        s.authorDisplayId !== MINGLE_ASSISTANT_ID &&
        s.authorDisplayId !== selfUid
      ) {
        ids.add(s.authorDisplayId);
      }
    });
    return Array.from(ids).sort().join(',');
  }, [chats, calls, statuses, account?.uid]);

  useEffect(() => {
    if (!firebaseUser || !account?.onboarded || !allPeerIdsKey) {
      setPeerProfilesByUid({});
      return;
    }

    const peerIds = allPeerIdsKey.split(',').filter(Boolean);
    const chunks: string[][] = [];
    for (let i = 0; i < peerIds.length; i += 10) {
      chunks.push(peerIds.slice(i, i + 10));
    }

    const profilesByChunk = new Map<number, Record<string, UserLookupProfile>>();
    const recomputeMerged = () => {
      const merged: Record<string, UserLookupProfile> = {};
      profilesByChunk.forEach((chunkMap) => {
        Object.assign(merged, chunkMap);
      });
      setPeerProfilesByUid(merged);
    };

    const unsubs = chunks.map((chunk, chunkIdx) =>
      onSnapshot(
        query(collection(db, 'userLookup'), where('uid', 'in', chunk)),
        (snap) => {
          const chunkMap: Record<string, UserLookupProfile> = {};
          const scoreByUid: Record<string, number> = {};
          const phoneByUid: Record<string, string> = {};
          const derivePhoneFromLookupId = (docId: string): string => {
            if (!docId.startsWith('ph_')) return '';
            const digits = docId.slice(3).replace(/\D/g, '');
            if (digits.length === 12 && digits.startsWith('91')) {
              return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
            }
            if (digits.length === 10) {
              return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
            }
            return digits ? `+${digits}` : '';
          };
          snap.docs.forEach((d) => {
            const data = d.data() as UserLookupProfile & {
              updatedAt?: { toMillis?: () => number };
            };
            if (!data?.uid) return;
            const docPhone = (data.phone || '').trim() || derivePhoneFromLookupId(d.id);
            if (docPhone && !phoneByUid[data.uid]) {
              phoneByUid[data.uid] = docPhone;
            }
            const isUidDoc = d.id === sanitizeId(`uid_${data.uid}`);
            const hasPhoto = Boolean((data.photoURL || '').trim());
            const updatedMs =
              typeof data.updatedAt?.toMillis === 'function'
                ? data.updatedAt.toMillis()
                : 0;
            const score =
              (isUidDoc ? 1e15 : 0) + (hasPhoto ? 1e13 : 0) + updatedMs;
            if (scoreByUid[data.uid] === undefined || score >= scoreByUid[data.uid]) {
              scoreByUid[data.uid] = score;
              chunkMap[data.uid] = {
                uid: data.uid,
                displayName: data.displayName || 'MingleWaveChat User',
                about: data.about || '',
                photoURL: (data.photoURL || '').slice(0, 50000),
                phone: docPhone || phoneByUid[data.uid] || '',
                isOnline: Boolean(data.isOnline),
                lastSeenMs: typeof data.lastSeenMs === 'number' ? data.lastSeenMs : 0,
                activityChatId: typeof data.activityChatId === 'string' ? data.activityChatId : '',
                activityType:
                  data.activityType === 'typing' || data.activityType === 'recording'
                    ? data.activityType
                    : '',
                activityAtMs: typeof data.activityAtMs === 'number' ? data.activityAtMs : 0,
                isPremium: Boolean(data.isPremium),
                showGoldenCrown: data.showGoldenCrown !== false,
              };
            }
          });
          Object.keys(phoneByUid).forEach((uidKey) => {
            if (chunkMap[uidKey] && !chunkMap[uidKey].phone) {
              chunkMap[uidKey].phone = phoneByUid[uidKey];
            }
          });
          profilesByChunk.set(chunkIdx, chunkMap);
          recomputeMerged();
        },
        () => {
          // Non-fatal fallback if lookup query fails
        }
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [firebaseUser, account?.onboarded, allPeerIdsKey]);

  // Enforce strict 24-hour status lifetime even while app stays open or wakes from sleep
  useEffect(() => {
    if (!account) return;
    const nowMs = Date.now();

    statuses.forEach((s) => {
      if (s.ownerId === account.uid && !isStatusActive(s, nowMs)) {
        deleteDoc(doc(db, 'statuses', s.statusId)).catch(() => undefined);
      }
    });

    const handleWake = () => {
      const wakeMs = Date.now();
      setStatusNowMs(wakeMs);
      statuses.forEach((s) => {
        if (s.ownerId === account.uid && !isStatusActive(s, wakeMs)) {
          deleteDoc(doc(db, 'statuses', s.statusId)).catch(() => undefined);
        }
      });
    };
    window.addEventListener('focus', handleWake);

    const activeRaw = statuses.filter((s) => isStatusActive(s, nowMs));
    if (activeRaw.length === 0) {
      return () => {
        window.removeEventListener('focus', handleWake);
      };
    }

    const nextExpiryAt = Math.min(
      ...activeRaw.map((s) => s.createdAtMs + STATUS_TTL_MS)
    );
    const delayMs = Math.min(
      2_147_483_647,
      Math.max(1000, nextExpiryAt - nowMs + 500)
    );

    const timer = window.setTimeout(handleWake, delayMs);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('focus', handleWake);
    };
  }, [account, statuses]);

  const resolvedChats = useMemo(() => {
    if (!account) return chats;
    return chats.map((c) => {
      if (c.type !== 'direct' || c.participantIds.includes(MINGLE_ASSISTANT_ID)) {
        return c;
      }
      const peerUid = c.participantIds.find((id) => id !== account.uid) || '';
      const peer = peerUid ? peerProfilesByUid[peerUid] : undefined;
      const resolvedParticipantNames = c.participantIds.map((pid, idx) => {
        if (pid === account.uid) {
          return account.displayName || c.participantNames[idx] || 'You';
        }
        if (pid === peerUid && peer?.displayName) {
          return peer.displayName;
        }
        return c.participantNames[idx] || 'MingleWaveChat User';
      });
      let resolvedAvatar = '';
      if (peer) {
        resolvedAvatar = peer.photoURL;
      } else if (c.ownerId === account.uid) {
        resolvedAvatar = c.avatar;
      }
      return {
        ...c,
        avatar: resolvedAvatar,
        subtitle: peer?.about || c.subtitle,
        participantNames: resolvedParticipantNames,
      };
    });
  }, [chats, account, peerProfilesByUid]);

  const activeChat = useMemo(
    () =>
      activeChatId
        ? resolvedChats.find((c) => c.chatId === activeChatId) || null
        : null,
    [resolvedChats, activeChatId]
  );

  const onlineUidSet = useMemo(() => {
    const set = new Set<string>();
    Object.values(peerProfilesByUid).forEach((p) => {
      if (p.isOnline && p.lastSeenMs && presenceClockMs - p.lastSeenMs < 150_000) {
        set.add(p.uid);
      }
    });
    return set;
  }, [peerProfilesByUid, presenceClockMs]);

  const activityByChatId = useMemo(() => {
    const map: Record<string, { type: 'typing' | 'recording'; name: string }> = {};
    if (!account) return map;
    Object.values(peerProfilesByUid).forEach((p) => {
      if (
        p.uid !== account.uid &&
        p.activityChatId &&
        (p.activityType === 'typing' || p.activityType === 'recording') &&
        p.activityAtMs &&
        presenceClockMs - p.activityAtMs < 12_000
      ) {
        map[p.activityChatId] = {
          type: p.activityType,
          name: p.displayName || 'Someone',
        };
      }
    });
    Object.keys(typingChatIds).forEach((cid) => {
      if (typingChatIds[cid]) {
        map[cid] = { type: 'typing', name: MINGLE_ASSISTANT_NAME };
      }
    });
    return map;
  }, [peerProfilesByUid, presenceClockMs, typingChatIds, account]);

  const activeDirectPeerProfile = useMemo(() => {
    if (!activeChat || !account || activeChat.type !== 'direct') return null;
    if (activeChat.participantIds.includes(MINGLE_ASSISTANT_ID)) return null;
    const peerUid = activeChat.participantIds.find((id) => id !== account.uid);
    return peerUid ? peerProfilesByUid[peerUid] || null : null;
  }, [activeChat, account, peerProfilesByUid]);

  const activePeerOnline = Boolean(
    activeDirectPeerProfile && onlineUidSet.has(activeDirectPeerProfile.uid)
  );

  const handleExportAllChats = useCallback(() => {
    if (!account) return;
    const backup = {
      exportedAt: new Date().toISOString(),
      account: {
        uid: account.uid,
        displayName: account.displayName,
        phone: account.phone,
        email: account.email,
      },
      chats: resolvedChats.map((c) => ({
        chatId: c.chatId,
        type: c.type,
        title: c.title,
        participantNames: c.participantNames,
        messages: (messagesByChat[c.chatId] || []).map((m) => ({
          senderName: m.senderName,
          type: m.type,
          text: m.isDeletedForEveryone ? '[deleted]' : m.text,
          createdAtMs: m.createdAtMs,
          status: m.status,
          isEdited: Boolean(m.isEdited),
        })),
      })),
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `minglewavechat-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }, [account, resolvedChats, messagesByChat]);

  const activeMessages = activeChat ? messagesByChat[activeChat.chatId] || [] : [];

  const handleSelectChat = useCallback(
    async (chatId: string) => {
      setActiveChatId(chatId);
      setSettingsSection(null);
      if (!account) return;

      const msgs = messagesByChatRef.current[chatId] || [];
      await syncIncomingReceiptStatus(chatId, msgs, account.uid, true);
    },
    [account, syncIncomingReceiptStatus]
  );

  const handleSendMessage = async (
    targetChat: ChatThread,
    payload: {
      type: ChatMessage['type'];
      text: string;
      mediaUrl?: string;
      audioDurationSec?: number;
      replyTo?: ChatMessage | null;
      aiMode?: 'chat' | 'image' | 'audio' | 'website';
      audioOptions?: { style: string; withMusic: boolean; targetDurationSec?: number };
    }
  ) => {
    if (!account) return;
    if (!effectiveIsAdmin && isUserRestrictedOrBlocked(myModeration)) {
      setModActionNotice('Account restricted: Messaging is temporarily disabled.');
      return;
    }
    if (!effectiveIsAdmin && myModeration?.blockMessages) {
      setModActionNotice('Messaging blocked: An administrator has muted your chats.');
      throw new Error('Messaging blocked by administrator.');
    }
    if (!effectiveIsAdmin && myModeration?.blockMedia && payload.type !== 'text') {
      setModActionNotice('Media blocked: Only text messages are allowed on your account.');
      throw new Error('Media and voice messages are blocked by an administrator.');
    }
    if (!effectiveIsAdmin && myModeration?.blockGroups && targetChat.type === 'group') {
      setModActionNotice('Groups blocked: An administrator has blocked group activity.');
      throw new Error('Group messaging is blocked by an administrator.');
    }
    if (!effectiveIsAdmin && myModeration?.blockCommunities && targetChat.type === 'community') {
      setModActionNotice('Communities blocked: An administrator has blocked community activity.');
      throw new Error('Community messaging is blocked by an administrator.');
    }
    if (
      (targetChat.type === 'group' || targetChat.type === 'community') &&
      entityModMap[makeEntityModDocId('group', targetChat.chatId)]?.suspended
    ) {
      throw new Error('This group has been suspended by an administrator.');
    }
    if (
      (targetChat.type === 'group' || targetChat.type === 'community') &&
      targetChat.whoCanSend === 'admins'
    ) {
      const isAdminSender =
        targetChat.ownerId === account.uid ||
        (targetChat.adminIds || []).includes(account.uid);
      if (!isAdminSender) return;
    }
    const msgId = generateId('msg');
    const now = Date.now();
    const isAudioQuestion = payload.type === 'audio' && Boolean(payload.mediaUrl);
    const storedMediaUrl =
      payload.type === 'audio' && (payload.mediaUrl || '').length > 180000
        ? ''
        : payload.mediaUrl || '';

    const safeSenderName = (account.displayName || 'MingleWaveChat User').trim().slice(0, 80) || 'MingleWaveChat User';
    const isAssistantThread = targetChat.participantIds.includes(MINGLE_ASSISTANT_ID);
    const initialMsgStatus: MessageStatus = isAssistantThread ? 'read' : 'sent';
    const rawText =
      suiteRef.current.nextLevel.parentalControlsEnabled &&
      suiteRef.current.nextLevel.parentalSafeWordFilter
        ? maskProfanity(payload.text)
        : payload.text;
    const msgDoc: ChatMessage = {
      messageId: msgId,
      chatId: targetChat.chatId,
      senderId: account.uid,
      senderName: safeSenderName,
      participantIds: targetChat.participantIds,
      type: payload.type,
      text: rawText.slice(0, 3800),
      mediaUrl: storedMediaUrl.slice(0, 199000),
      audioDurationSec: Math.min(600, Math.max(0, Math.round(payload.audioDurationSec || 0))),
      replyToId: payload.replyTo?.messageId || '',
      replyToSender: (
        payload.replyTo?.senderId === account.uid
          ? 'You'
          : payload.replyTo?.senderName || ''
      ).slice(0, 80),
      replyToText: (payload.replyTo?.text || payload.replyTo?.type || '').slice(0, 200),
      reactionEmoji: '',
      starredBy: [],
      deletedFor: [],
      isDeletedForEveryone: false,
      status: initialMsgStatus,
      createdAtMs: now,
    };

    const preview =
      payload.type === 'image'
        ? `📷 ${payload.text || 'Photo'}`
        : payload.type === 'audio'
          ? `🎤 Voice question (${payload.audioDurationSec || 1}s)`
          : payload.type === 'document'
            ? `📄 ${payload.text}`
            : payload.type === 'location'
              ? '📍 Live location'
              : payload.text;

    try {
      await setDoc(doc(db, 'chats', targetChat.chatId, 'messages', msgId), {
        ...msgDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'chats', targetChat.chatId), {
        lastMessageText: preview.slice(0, 450),
        lastMessageSenderId: account.uid,
        lastMessageStatus: initialMsgStatus,
        lastMessageAtMs: now,
        updatedAt: serverTimestamp(),
      });
      playSendPop(account.notificationsEnabled);
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.WRITE,
        `chats/${targetChat.chatId}/messages/${msgId}`
      );
    }

    // Only invoke Gemini AI Assistant when messaging inside the Assistant thread
    if (!isAssistantThread) {
      const recipientUids = targetChat.participantIds.filter(
        (id) => id !== account.uid && !isFakeDemoId(id)
      );
      if (recipientUids.length > 0 && firebaseUser) {
        firebaseUser
          .getIdToken()
          .then((token) =>
            notifyServerOfNewMessage(token, {
              recipientUids,
              chatId: targetChat.chatId,
              senderName: safeSenderName,
              preview: preview.slice(0, 200),
            })
          )
          .catch(() => undefined);
      }
      return;
    }

    // Resolve explicit or natural-language AI studio mode
    let effectiveMode: 'chat' | 'image' | 'audio' | 'website' =
      payload.aiMode || 'chat';
    let inferredStyle = payload.audioOptions?.style || 'Naat';
    let inferredWithMusic =
      payload.audioOptions?.withMusic !== undefined
        ? payload.audioOptions.withMusic
        : true;
    let inferredDurationSec = payload.audioOptions?.targetDurationSec || 30;

    if (!isAudioQuestion && !payload.mediaUrl) {
      const q = payload.text.trim();
      if (/\b(2\s*min(ute)?s?|two\s*min(ute)?s?|do\s*minute|120\s*sec|full\s*length|long\s*(song|naat|nasheed|music|audio))\b/i.test(q)) {
        inferredDurationSec = 120;
      }

      if (effectiveMode === 'chat') {
        if (
          /\b(build|create|make|design|write|generate|banao|banana|bana\s*na|likho|code)\b.*\b(website|web\s*page|landing\s*page|html|portfolio|site|web\s*app)\b/i.test(
            q
          )
        ) {
          effectiveMode = 'website';
        } else if (
          /\b(naat|nasheed|hamd|kalam|tarana|song|gaana|rap|hip[\s-]*hop|trap|lo[\s-]*fi|ai\s*music|instrumental|bg\s*music|melody|beat|beats|tune)\b/i.test(
            q
          ) &&
          /\b(sing|rap|recite|compose|create|make|generate|banao|banana|bana\s*na|bana\s*do|kar\s*do|chahiye|sunao|padho|write|likho|likh\s*do|type|style|with\s*music|without\s*music|bina\s*music|bg\s*music|beat|audio|music|2\s*min|acchi|mast)\b/i.test(
            q
          )
        ) {
          effectiveMode = 'audio';
          if (/\b(rap|hip[\s-]*hop|trap|rapper|drill)\b/i.test(q)) inferredStyle = 'Rap';
          else if (/\b(lo[\s-]*fi|chill)\b/i.test(q)) inferredStyle = 'Lo-Fi';
          else if (/\b(ai\s*music|instrumental|beats?|tune|bgm|only\s*music)\b/i.test(q) && !/\b(naat|nasheed|hamd|song|gaana|kalam|rap)\b/i.test(q)) {
            inferredStyle = 'AI Music';
            inferredWithMusic = true;
          } else if (/kashmiri|koshur/i.test(q)) inferredStyle = 'Kashmiri Kalam';
          else if (/nasheed/i.test(q)) inferredStyle = 'Nasheed';
          else if (/song|gaana|tarana/i.test(q)) inferredStyle = 'Song';
          else if (/naat|hamd/i.test(q)) inferredStyle = 'Naat';

          if (inferredStyle === 'AI Music' || inferredStyle === 'Rap' || inferredStyle === 'Lo-Fi') {
            inferredWithMusic = true;
          } else if (
            /without\s*music|no\s*music|bina\s*music|vocal\s*only|a\s*cappella/i.test(q)
          ) {
            inferredWithMusic = false;
          } else if (
            /with\s*music|background\s*music|bg\s*music|music\s*ke\s*saath|beat/i.test(q)
          ) {
            inferredWithMusic = true;
          } else {
            inferredWithMusic = !/naat|nasheed|hamd/i.test(inferredStyle);
          }
        } else if (
          /\b(generate|create|draw|make|paint|design|banao|banana|bana\s*na)\b.*\b(image|picture|photo|art|artwork|wallpaper|illustration|logo|tasveer|graphics|4k|hd)\b/i.test(
            q
          )
        ) {
          effectiveMode = 'image';
        }
      } else if (effectiveMode === 'audio' && inferredStyle === 'Song') {
        if (/\b(rap|hip[\s-]*hop|trap|rapper|drill)\b/i.test(q)) {
          inferredStyle = 'Rap';
          inferredWithMusic = true;
        } else if (/\b(lo[\s-]*fi|chill)\b/i.test(q)) {
          inferredStyle = 'Lo-Fi';
          inferredWithMusic = true;
        }
      }
    }

    setTypingChatIds((prev) => ({ ...prev, [targetChat.chatId]: true }));
    try {
      const writeAssistantReply = async (replyFields: {
        replyId?: string;
        type: ChatMessage['type'];
        text: string;
        mediaUrl?: string;
        audioDurationSec?: number;
        lastPreview: string;
      }) => {
        const replyId = replyFields.replyId || generateId('msg');
        const replyNow = Date.now();
        await setDoc(doc(db, 'chats', targetChat.chatId, 'messages', replyId), {
          messageId: replyId,
          chatId: targetChat.chatId,
          senderId: MINGLE_ASSISTANT_ID,
          senderName: MINGLE_ASSISTANT_NAME,
          participantIds: targetChat.participantIds,
          type: replyFields.type,
          text: replyFields.text.slice(0, 3800),
          mediaUrl: (replyFields.mediaUrl || '').slice(0, 199000),
          audioDurationSec: Math.min(
            600,
            Math.max(0, Math.round(replyFields.audioDurationSec || 0))
          ),
          replyToId: '',
          replyToSender: '',
          replyToText: '',
          reactionEmoji: '',
          starredBy: [],
          deletedFor: [],
          isDeletedForEveryone: false,
          status: 'read',
          createdAtMs: replyNow,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        await updateDoc(doc(db, 'chats', targetChat.chatId), {
          lastMessageText: replyFields.lastPreview.slice(0, 450),
          lastMessageSenderId: MINGLE_ASSISTANT_ID,
          lastMessageStatus: 'read',
          lastMessageAtMs: replyNow,
          updatedAt: serverTimestamp(),
        });

        playReceivePop(account.notificationsEnabled);
      };

      const storedApiKey = getStoredGeminiApiKey();

      if (effectiveMode === 'image') {
        let imgData: {
          ok?: boolean;
          title?: string;
          caption?: string;
          imageUrl?: string;
          error?: string;
        } = {};
        let usedClientImg = false;

        if (!shouldBypassMissingBackend()) {
          try {
            const res = await apiFetch('/api/ai/image', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ prompt: payload.text }),
            });
            const rawImg = await res.text();
            try {
              imgData = JSON.parse(rawImg);
            } catch {
              imgData = {
                error: res.ok ? rawImg : formatApiHttpError(res.status, rawImg),
              };
            }
            if (!res.ok && isStaticMissingBackendResponse(res, rawImg)) {
              markStaticBackendMissing();
              if (storedApiKey) {
                const directImg = await generateGeminiImageSvg(payload.text);
                imgData = { ok: true, ...directImg };
                usedClientImg = true;
              }
            } else if (!res.ok || !imgData.imageUrl) {
              throw new Error(
                imgData.error || formatApiHttpError(res.status, `Image studio error (${res.status})`)
              );
            }
          } catch (err) {
            if (!usedClientImg && storedApiKey && shouldBypassMissingBackend()) {
              const directImg = await generateGeminiImageSvg(payload.text);
              imgData = { ok: true, ...directImg };
            } else {
              throw err;
            }
          }
        } else if (storedApiKey) {
          const directImg = await generateGeminiImageSvg(payload.text);
          imgData = { ok: true, ...directImg };
        } else {
          throw new Error(
            'Gemini AI is not configured yet. Ask the app admin to set the Gemini API key in Admin Panel → System & Ops.'
          );
        }

        if (!imgData.imageUrl) {
          throw new Error(imgData.error || 'Could not generate artwork.');
        }
        const safeImageUrl = await ensureFitImageDataUrl(imgData.imageUrl, 190000);
        const caption = imgData.title
          ? `${imgData.title}\n${imgData.caption || ''}`.trim()
          : imgData.caption || payload.text;
        await writeAssistantReply({
          type: 'image',
          text: caption,
          mediaUrl: safeImageUrl,
          lastPreview: `🎨 ${imgData.title || 'AI Image created'}`,
        });
        return;
      }

      if (effectiveMode === 'audio') {
        let data: {
          ok?: boolean;
          title?: string;
          lyrics?: string;
          arrangement?: string;
          audioBase64?: string;
          mimeType?: string;
          ttsQuotaExhausted?: boolean;
          ttsNotice?: string;
          voiceType?: string;
          withMusic?: boolean;
          style?: string;
          targetDurationSec?: number;
          beatStyle?: string;
          keyScale?: string;
          tempoBpm?: number;
          error?: string;
        } = {};
        let usedClientAudio = false;

        if (!shouldBypassMissingBackend()) {
          try {
            const res = await apiFetch('/api/ai/audio-compose', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                topic: payload.text,
                style: inferredStyle,
                withMusic: inferredWithMusic,
                preferredLanguage,
                voiceType: assistantVoice,
                targetDurationSec: inferredDurationSec,
              }),
            });
            const rawAudio = await res.text();
            try {
              data = JSON.parse(rawAudio);
            } catch {
              data = {
                error: res.ok ? rawAudio : formatApiHttpError(res.status, rawAudio),
              };
            }
            if (!res.ok && isStaticMissingBackendResponse(res, rawAudio)) {
              markStaticBackendMissing();
              if (storedApiKey) {
                const directAudio = await generateGeminiAudioCompose({
                  topic: payload.text,
                  style: inferredStyle,
                  withMusic: inferredWithMusic,
                  preferredLanguage,
                  voiceType: assistantVoice,
                  targetDurationSec: inferredDurationSec,
                });
                data = { ok: true, ...directAudio, ttsQuotaExhausted: true };
                usedClientAudio = true;
              }
            } else if (!res.ok || !data.lyrics) {
              throw new Error(
                data.error || formatApiHttpError(res.status, `Audio studio error (${res.status})`)
              );
            }
          } catch (err) {
            if (!usedClientAudio && storedApiKey && shouldBypassMissingBackend()) {
              const directAudio = await generateGeminiAudioCompose({
                topic: payload.text,
                style: inferredStyle,
                withMusic: inferredWithMusic,
                preferredLanguage,
                voiceType: assistantVoice,
                targetDurationSec: inferredDurationSec,
              });
              data = { ok: true, ...directAudio, ttsQuotaExhausted: true };
            } else {
              throw err;
            }
          }
        } else if (storedApiKey) {
          const directAudio = await generateGeminiAudioCompose({
            topic: payload.text,
            style: inferredStyle,
            withMusic: inferredWithMusic,
            preferredLanguage,
            voiceType: assistantVoice,
            targetDurationSec: inferredDurationSec,
          });
          data = { ok: true, ...directAudio, ttsQuotaExhausted: true };
        } else {
          throw new Error(
            'Gemini AI is not configured yet. Ask the app admin to set the Gemini API key in Admin Panel → System & Ops.'
          );
        }

        if (!data.lyrics) {
          throw new Error(data.error || 'Audio composition failed.');
        }

        const replyId = generateId('msg');
        const resolvedStyle = data.style || inferredStyle;
        const isInstrumentalTrack = !data.audioBase64 && (Boolean(data.withMusic) || /^ai\s*music$/i.test(resolvedStyle));
        let durationSec = data.targetDurationSec || inferredDurationSec;

        if (data.audioBase64 || isInstrumentalTrack || data.withMusic) {
          const studioResult = await buildStudioAudioBlob({
            vocalBase64: data.audioBase64 || '',
            mimeType: data.mimeType || 'audio/wav',
            withMusic: Boolean(data.withMusic),
            style: resolvedStyle,
            targetDurationSec: data.targetDurationSec || inferredDurationSec,
            beatStyle: data.beatStyle,
            keyScale: data.keyScale,
            tempoBpm: data.tempoBpm,
          });
          durationSec = studioResult.durationSec;
          await saveStudioAudio(replyId, studioResult.blob);
        }

        const title = (data.title || `${resolvedStyle} Creation`).trim();
        const lyrics = (data.lyrics || '').trim();
        const metaUrl = encodeStudioAudioMeta({
          title,
          style: resolvedStyle,
          withMusic: Boolean(data.withMusic),
          voiceType: data.voiceType || assistantVoice,
          lyrics: lyrics.slice(0, 1200),
          durationSec,
          targetDurationSec: data.targetDurationSec || inferredDurationSec,
          beatStyle: data.beatStyle,
          keyScale: data.keyScale,
          tempoBpm: data.tempoBpm,
          isInstrumental: isInstrumentalTrack,
          ttsQuotaFallback: Boolean(data.ttsQuotaExhausted && !data.audioBase64),
        });

        await writeAssistantReply({
          replyId,
          type: 'audio',
          text: `${title}\n\n${lyrics}`,
          mediaUrl: metaUrl,
          audioDurationSec: durationSec,
          lastPreview: `🎵 ${title} (${isInstrumentalTrack ? 'AI Music Beat' : data.withMusic ? 'With Beat' : 'Vocal Only'})`,
        });
        return;
      }

      if (effectiveMode === 'website') {
        const siteHistory = (messagesByChat[targetChat.chatId] || [])
          .filter((m) => !m.isDeletedForEveryone && m.text)
          .slice(-6)
          .map((m) => ({
            role: (m.senderId === account.uid ? 'user' : 'assistant') as 'user' | 'assistant',
            text: m.text.slice(0, 600),
          }));

        let siteData: {
          ok?: boolean;
          title?: string;
          description?: string;
          htmlCode?: string;
          error?: string;
        } = {};
        let usedClientSite = false;

        if (!shouldBypassMissingBackend()) {
          try {
            const res = await apiFetch('/api/ai/code-website', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ prompt: payload.text, history: siteHistory }),
            });
            const rawSite = await res.text();
            try {
              siteData = JSON.parse(rawSite);
            } catch {
              siteData = {
                error: res.ok ? rawSite : formatApiHttpError(res.status, rawSite),
              };
            }
            if (!res.ok && isStaticMissingBackendResponse(res, rawSite)) {
              markStaticBackendMissing();
              if (storedApiKey) {
                const directSite = await generateGeminiWebsite(payload.text, siteHistory);
                siteData = { ok: true, ...directSite };
                usedClientSite = true;
              }
            } else if (!res.ok || !siteData.htmlCode) {
              throw new Error(
                siteData.error || formatApiHttpError(res.status, `Website builder error (${res.status})`)
              );
            }
          } catch (err) {
            if (!usedClientSite && storedApiKey && shouldBypassMissingBackend()) {
              const directSite = await generateGeminiWebsite(payload.text, siteHistory);
              siteData = { ok: true, ...directSite };
            } else {
              throw err;
            }
          }
        } else if (storedApiKey) {
          const directSite = await generateGeminiWebsite(payload.text, siteHistory);
          siteData = { ok: true, ...directSite };
        } else {
          throw new Error(
            'Gemini AI is not configured yet. Ask the app admin to set the Gemini API key in Admin Panel → System & Ops.'
          );
        }

        if (!siteData.htmlCode) {
          throw new Error(siteData.error || 'Could not generate website HTML.');
        }

        let htmlDataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(siteData.htmlCode)}`;
        if (htmlDataUrl.length > 199000) {
          htmlDataUrl = `data:text/html;charset=utf-8,${encodeURIComponent(siteData.htmlCode.slice(0, 62000))}`;
        }

        const siteTitle = (siteData.title || 'Custom AI Website').trim();
        const siteDesc = (
          siteData.description || 'Responsive standalone HTML & Tailwind CSS site.'
        ).trim();
        await writeAssistantReply({
          type: 'document',
          text: `${siteTitle}\n${siteDesc}`,
          mediaUrl: htmlDataUrl,
          lastPreview: `🌐 ${siteTitle}`,
        });
        return;
      }

      const history = (messagesByChat[targetChat.chatId] || [])
        .filter((m) => !m.isDeletedForEveryone && m.text)
        .slice(-10)
        .map((m) => ({
          role: (m.senderId === account.uid ? 'user' : 'assistant') as 'user' | 'assistant',
          text: m.text,
        }));

      const promptWithReply = payload.replyTo?.text
        ? `(Replying to "${payload.replyTo.text}") ${payload.text}`
        : payload.text;

      let data: { reply?: string; transcript?: string; error?: string } = {};
      let replyText = '';
      let isOkRes = false;
      let directGeminiError = '';

      const runDirectGeminiChat = async () => {
        const directRes = await generateGeminiAssistantReply({
          prompt: promptWithReply,
          history,
          imageDataUrl: payload.type === 'image' ? payload.mediaUrl : undefined,
          audioDataUrl: isAudioQuestion ? payload.mediaUrl : undefined,
          userName: safeSenderName,
          preferredLanguage,
        });
        if (directRes.reply) {
          replyText = directRes.reply.trim();
          if (directRes.transcript) {
            data.transcript = directRes.transcript;
          }
          isOkRes = true;
        }
      };

      if (shouldBypassMissingBackend()) {
        if (storedApiKey) {
          try {
            await runDirectGeminiChat();
          } catch (directErr) {
            directGeminiError =
              directErr instanceof Error ? directErr.message : 'Gemini API call failed.';
          }
        }
      } else {
        try {
          const res = await apiFetch('/api/assistant/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: promptWithReply,
              history,
              imageDataUrl: payload.type === 'image' ? payload.mediaUrl : undefined,
              audioDataUrl: isAudioQuestion ? payload.mediaUrl : undefined,
              userName: safeSenderName,
              preferredLanguage,
              voiceType: assistantVoice,
            }),
          });

          const rawText = await res.text();
          try {
            data = JSON.parse(rawText);
          } catch {
            data = {
              error: res.ok ? rawText : formatApiHttpError(res.status, rawText),
            };
          }

          if (res.ok) {
            replyText = (data.reply || 'Here is my answer!').trim();
            isOkRes = true;
          } else {
            if (isStaticMissingBackendResponse(res, rawText)) {
              markStaticBackendMissing();
            }
            if (storedApiKey && (isStaticMissingBackendResponse(res, rawText) || res.status >= 500 || res.status === 404)) {
              try {
                await runDirectGeminiChat();
              } catch (directErr) {
                directGeminiError =
                  directErr instanceof Error ? directErr.message : 'Gemini API call failed.';
              }
            }
          }
        } catch (netErr) {
          if (storedApiKey) {
            try {
              await runDirectGeminiChat();
            } catch (directErr) {
              directGeminiError =
                directErr instanceof Error ? directErr.message : 'Gemini API call failed.';
            }
          } else {
            data.error = netErr instanceof Error ? netErr.message : 'Network error';
          }
        }
      }

      if (!isOkRes) {
        if (directGeminiError) {
          replyText = `Gemini API Error: ${directGeminiError}`;
        } else {
          const localReply =
            !isAudioQuestion && payload.type !== 'image'
              ? getLocalAssistantReply(payload.text, safeSenderName)
              : null;
          replyText = localReply
            ? `${localReply}${!storedApiKey && effectiveIsAdmin ? '\n\n💡 Admin Tip: Configure the Google AI Studio Gemini API key in Admin Panel → System & Ops to unlock full Gemini AI.' : ''}`
            : `Assistant notice: ${data.error || 'Gemini AI is not configured yet. Ask the app admin to configure the Gemini API key in Admin Panel → System & Ops.'}`;
        }
      }

      const finalReply =
        data.transcript && isAudioQuestion
          ? `Heard: "${data.transcript}"\n\n${replyText}`
          : replyText;

      await writeAssistantReply({
        type: 'text',
        text: finalReply,
        lastPreview: replyText,
      });

      if (isOkRes && (autoSpeak || isAudioQuestion)) {
        speakAssistantText(replyText, undefined, preferredLanguage, assistantVoice);
      }
    } catch (err) {
      const errMsg =
        err instanceof Error && err.message
          ? `Sorry, MingleWaveChat Assistant could not respond (${err.message.slice(0, 350)}). Please try again.`
          : 'Sorry, MingleWaveChat Assistant could not respond right now. Please try again.';
      const errReplyId = generateId('msg');
      const errNow = Date.now();
      try {
        await setDoc(doc(db, 'chats', targetChat.chatId, 'messages', errReplyId), {
          messageId: errReplyId,
          chatId: targetChat.chatId,
          senderId: MINGLE_ASSISTANT_ID,
          senderName: MINGLE_ASSISTANT_NAME,
          participantIds: targetChat.participantIds,
          type: 'text',
          text: errMsg.slice(0, 3800),
          mediaUrl: '',
          audioDurationSec: 0,
          replyToId: '',
          replyToSender: '',
          replyToText: '',
          reactionEmoji: '',
          starredBy: [],
          deletedFor: [],
          isDeletedForEveryone: false,
          status: 'read',
          createdAtMs: errNow,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Avoid crashing on secondary write failure
      }
    } finally {
      setTypingChatIds((prev) => ({ ...prev, [targetChat.chatId]: false }));
    }
  };

  const handleToggleChatArrayField = async (
    chat: ChatThread,
    field: 'pinnedBy' | 'archivedBy' | 'mutedBy' | 'lockedBy'
  ) => {
    if (!account) return;
    const current = chat[field] || [];
    const next = current.includes(account.uid)
      ? current.filter((id) => id !== account.uid)
      : [...current, account.uid];
    try {
      await updateDoc(doc(db, 'chats', chat.chatId), {
        [field]: next,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${chat.chatId}`);
    }
  };

  const handleClearChat = async (chat: ChatThread) => {
    if (!account) return;
    const msgs = messagesByChat[chat.chatId] || [];
    try {
      const batch = writeBatch(db);
      msgs.forEach((m) => {
        if (!m.deletedFor.includes(account.uid)) {
          batch.update(doc(db, 'chats', chat.chatId, 'messages', m.messageId), {
            deletedFor: [...m.deletedFor, account.uid],
            updatedAt: serverTimestamp(),
          });
        }
      });
      batch.update(doc(db, 'chats', chat.chatId), {
        lastMessageText: 'Conversation cleared',
        lastMessageSenderId: account.uid,
        lastMessageStatus: 'read',
        unreadCount: 0,
        lastMessageAtMs: Date.now(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${chat.chatId}`);
    }
  };

  const handleDeleteChat = async (chat: ChatThread) => {
    if (!account) return;
    const isGroupOrCommunity = chat.type === 'group' || chat.type === 'community';
    const isAdminUser =
      chat.ownerId === account.uid || (chat.adminIds || []).includes(account.uid);
    if (isGroupOrCommunity && !isAdminUser) {
      throw new Error('Only admins can delete this group or community.');
    }
    try {
      await deleteDoc(doc(db, 'chats', chat.chatId));
      setActiveChatId((prev) => (prev === chat.chatId ? null : prev));
      setShowChatInfo(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `chats/${chat.chatId}`);
      throw err;
    }
  };

  const handleLeaveChat = async (chat: ChatThread) => {
    if (!account) return;
    if (chat.type === 'direct') return;
    if (chat.ownerId === account.uid) {
      throw new Error('Transfer ownership to another admin before leaving.');
    }
    const idx = chat.participantIds.indexOf(account.uid);
    if (idx === -1) return;
    const nextIds = chat.participantIds.filter((id) => id !== account.uid);
    const nextNames = chat.participantNames.filter((_, i) => i !== idx);
    const nextAdmins = Array.from(
      new Set([
        chat.ownerId,
        ...(chat.adminIds || []).filter((id) => id !== account.uid),
      ])
    ).filter((id) => nextIds.includes(id));

    try {
      await updateDoc(doc(db, 'chats', chat.chatId), {
        participantIds: nextIds,
        participantNames: nextNames,
        adminIds: nextAdmins.length > 0 ? nextAdmins : [chat.ownerId],
        updatedAt: serverTimestamp(),
      });
      setActiveChatId((prev) => (prev === chat.chatId ? null : prev));
      setShowChatInfo(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `chats/${chat.chatId}`);
      throw err;
    }
  };

  const handleUpdateChatSettings = async (
    chat: ChatThread,
    updates: Partial<Pick<ChatThread, 'title' | 'subtitle' | 'whoCanSend' | 'avatar'>>
  ) => {
    if (!account) return;
    const isAdminUser =
      chat.ownerId === account.uid || (chat.adminIds || []).includes(account.uid);
    if (!isAdminUser) {
      throw new Error('Only admins can change settings.');
    }
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.title !== undefined) payload.title = updates.title.trim().slice(0, 100);
    if (updates.subtitle !== undefined) payload.subtitle = updates.subtitle.trim().slice(0, 140);
    if (updates.whoCanSend !== undefined) payload.whoCanSend = updates.whoCanSend;
    if (updates.avatar !== undefined) payload.avatar = updates.avatar.slice(0, 50000);

    await updateDoc(doc(db, 'chats', chat.chatId), payload);

    // Sync avatar change back to parent Community when editing its announcement chat
    if (chat.type === 'community' && updates.avatar !== undefined) {
      const parentComm = communities.find((c) => c.announcementChatId === chat.chatId);
      if (parentComm) {
        await updateDoc(doc(db, 'communities', parentComm.communityId), {
          avatar: updates.avatar.slice(0, 50000),
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      }
    }
  };

  const handleToggleChatAdmin = async (
    chat: ChatThread,
    targetUid: string,
    makeAdmin: boolean
  ) => {
    if (!account) return;
    const chatRef = doc(db, 'chats', chat.chatId);
    const snap = await getDoc(chatRef).catch(() => null);
    const liveChat: ChatThread = snap?.exists() ? (snap.data() as ChatThread) : chat;
    const participants = Array.isArray(liveChat.participantIds) ? liveChat.participantIds : [];
    const isAdminUser =
      liveChat.ownerId === account.uid || (liveChat.adminIds || []).includes(account.uid);
    if (!isAdminUser) {
      throw new Error('Only group owner or admins can promote/dismiss admins.');
    }
    if (!participants.includes(liveChat.ownerId)) {
      throw new Error('Group owner record is missing from member list.');
    }
    if (!makeAdmin && targetUid === liveChat.ownerId) {
      throw new Error('Owner cannot be dismissed as admin.');
    }
    if (makeAdmin && !participants.includes(targetUid)) {
      throw new Error('Selected user is no longer a member of this group.');
    }
    const baseAdmins = new Set([liveChat.ownerId, ...(liveChat.adminIds || [])]);
    if (makeAdmin) {
      baseAdmins.add(targetUid);
    } else {
      baseAdmins.delete(targetUid);
    }
    const nextAdmins = Array.from(baseAdmins)
      .filter((id) => participants.includes(id))
      .slice(0, 25);
    try {
      await updateDoc(chatRef, {
        adminIds: nextAdmins.length > 0 ? nextAdmins : [liveChat.ownerId],
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'permission-denied') {
        throw new Error('Permission denied by Firestore while updating group admins.');
      }
      throw err;
    }
  };

  const handleTransferChatOwner = async (
    chat: ChatThread,
    newOwnerUid: string
  ) => {
    if (!account) return;
    if (chat.ownerId !== account.uid) {
      throw new Error('Only the current owner can transfer ownership.');
    }
    if (!chat.participantIds.includes(newOwnerUid)) {
      throw new Error('New owner must be a member of this chat.');
    }
    const nextAdmins = Array.from(
      new Set([newOwnerUid, account.uid, ...(chat.adminIds || [])])
    ).filter((id) => chat.participantIds.includes(id));

    await updateDoc(doc(db, 'chats', chat.chatId), {
      ownerId: newOwnerUid,
      adminIds: nextAdmins,
      updatedAt: serverTimestamp(),
    });
  };

  const handleRemoveGroupMember = async (
    chat: ChatThread,
    targetUid: string
  ) => {
    if (!account) return;
    const isAdminUser =
      chat.ownerId === account.uid || (chat.adminIds || []).includes(account.uid);
    if (!isAdminUser) {
      throw new Error('Only admins can remove members.');
    }
    if (targetUid === chat.ownerId) {
      throw new Error('Cannot remove the owner.');
    }
    const idx = chat.participantIds.indexOf(targetUid);
    if (idx === -1) return;
    const nextIds = chat.participantIds.filter((id) => id !== targetUid);
    const nextNames = chat.participantNames.filter((_, i) => i !== idx);
    const nextAdmins = Array.from(
      new Set([
        chat.ownerId,
        ...(chat.adminIds || []).filter((id) => id !== targetUid),
      ])
    ).filter((id) => nextIds.includes(id));

    await updateDoc(doc(db, 'chats', chat.chatId), {
      participantIds: nextIds,
      participantNames: nextNames,
      adminIds: nextAdmins.length > 0 ? nextAdmins : [chat.ownerId],
      updatedAt: serverTimestamp(),
    });
  };

  const handleBatchToggleChatAdmins = async (
    chat: ChatThread,
    targetUids: string[],
    makeAdmin: boolean
  ) => {
    if (!account || targetUids.length === 0) return;
    const chatRef = doc(db, 'chats', chat.chatId);
    const snap = await getDoc(chatRef).catch(() => null);
    const liveChat: ChatThread = snap?.exists() ? (snap.data() as ChatThread) : chat;
    const participants = Array.isArray(liveChat.participantIds) ? liveChat.participantIds : [];
    const isAdminUser =
      liveChat.ownerId === account.uid || (liveChat.adminIds || []).includes(account.uid);
    if (!isAdminUser) {
      throw new Error('Only group owner or admins can manage admins.');
    }
    if (!participants.includes(liveChat.ownerId)) {
      throw new Error('Group owner record is missing from member list.');
    }
    const baseAdmins = new Set([liveChat.ownerId, ...(liveChat.adminIds || [])]);
    for (const targetUid of targetUids) {
      if (makeAdmin) {
        if (participants.includes(targetUid)) {
          baseAdmins.add(targetUid);
        }
      } else if (targetUid !== liveChat.ownerId) {
        baseAdmins.delete(targetUid);
      }
    }
    const nextAdmins = Array.from(baseAdmins)
      .filter((id) => participants.includes(id))
      .slice(0, 25);
    try {
      await updateDoc(chatRef, {
        adminIds: nextAdmins.length > 0 ? nextAdmins : [liveChat.ownerId],
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'permission-denied') {
        throw new Error('Permission denied by Firestore while updating group admins.');
      }
      throw err;
    }
  };

  const handleBatchRemoveGroupMembers = async (
    chat: ChatThread,
    targetUids: string[]
  ) => {
    if (!account || targetUids.length === 0) return;
    const isAdminUser =
      chat.ownerId === account.uid || (chat.adminIds || []).includes(account.uid);
    if (!isAdminUser) {
      throw new Error('Only admins can remove members.');
    }
    const removeSet = new Set(
      targetUids.filter((id) => id !== chat.ownerId && id !== account.uid)
    );
    if (removeSet.size === 0) return;
    const nextIds: string[] = [];
    const nextNames: string[] = [];
    chat.participantIds.forEach((id, i) => {
      if (!removeSet.has(id)) {
        nextIds.push(id);
        nextNames.push(chat.participantNames[i] || 'Member');
      }
    });
    const nextAdmins = Array.from(
      new Set([
        chat.ownerId,
        ...(chat.adminIds || []).filter((id) => !removeSet.has(id)),
      ])
    ).filter((id) => nextIds.includes(id));

    await updateDoc(doc(db, 'chats', chat.chatId), {
      participantIds: nextIds,
      participantNames: nextNames,
      adminIds: nextAdmins.length > 0 ? nextAdmins : [chat.ownerId],
      updatedAt: serverTimestamp(),
    });
  };

  const handleEditMessage = async (msg: ChatMessage, newText: string) => {
    if (
      !account ||
      msg.senderId !== account.uid ||
      msg.type !== 'text' ||
      msg.isDeletedForEveryone
    ) {
      return;
    }
    const trimmed = newText.trim().slice(0, 3800);
    if (!trimmed || trimmed === msg.text) return;

    const now = Date.now();
    try {
      await updateDoc(doc(db, 'chats', msg.chatId, 'messages', msg.messageId), {
        text: trimmed,
        isEdited: true,
        editedAtMs: now,
        updatedAt: serverTimestamp(),
      });

      const threadMsgs = messagesByChat[msg.chatId] || [];
      const latestMsg = threadMsgs[threadMsgs.length - 1];
      if (latestMsg && latestMsg.messageId === msg.messageId) {
        await updateDoc(doc(db, 'chats', msg.chatId), {
          lastMessageText: trimmed.slice(0, 450),
          updatedAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `chats/${msg.chatId}/messages/${msg.messageId}`
      );
    }
  };

  const scheduledDispatchRef = useRef({
    scheduledMessages: features.scheduledMessages,
    chats: resolvedChats,
    send: handleSendMessage,
  });
  scheduledDispatchRef.current = {
    scheduledMessages: features.scheduledMessages,
    chats: resolvedChats,
    send: handleSendMessage,
  };

  useEffect(() => {
    if (!account?.uid) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      const { scheduledMessages, chats: curChats, send } = scheduledDispatchRef.current;
      const due = scheduledMessages.filter((item) => item.scheduledForMs <= now);
      if (due.length === 0) return;
      const dueIds = new Set(due.map((d) => d.id));
      handleUpdateFeatures((prev) => ({
        ...prev,
        scheduledMessages: prev.scheduledMessages.filter((item) => !dueIds.has(item.id)),
      }));
      due.forEach((item) => {
        const target = curChats.find((c) => c.chatId === item.chatId);
        if (target) {
          send(target, { type: 'text', text: item.text }).catch(() => undefined);
        }
      });
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [account?.uid, handleUpdateFeatures]);

  const RINGING_TTL_MS = 45_000;

  const isCallActiveWindow = useCallback((c: CallLog, nowMs = Date.now()) => {
    if (c.status === 'connected') return true;
    if (c.status === 'ringing') {
      const age = nowMs - (c.createdAtMs || 0);
      return age >= -60_000 && age < RINGING_TTL_MS;
    }
    return false;
  }, []);

  const dismissCallPush = useCallback(
    (call: { callId: string; callerId?: string; calleeId?: string }) => {
      closeIncomingCallNotification(call.callId).catch(() => undefined);
      if (
        firebaseUser &&
        call.callerId === firebaseUser.uid &&
        call.calleeId &&
        call.calleeId !== MINGLE_ASSISTANT_ID
      ) {
        firebaseUser
          .getIdToken()
          .then((token) =>
            notifyServerOfCancelCall(token, {
              calleeId: call.calleeId!,
              callId: call.callId,
            })
          )
          .catch(() => undefined);
      }
    },
    [firebaseUser]
  );

  const handleStartCall = async (
    callType: CallType,
    target?: { uid: string; name: string; avatar?: string },
    opts?: {
      ghost?: boolean;
      callerNameOverride?: string;
      hideNumber?: boolean;
      skipPreCallPrompt?: boolean;
    }
  ) => {
    if (!account) return;
    if (!effectiveIsAdmin && isUserRestrictedOrBlocked(myModeration)) {
      setModActionNotice('Account restricted: Calling is temporarily disabled.');
      return;
    }
    if (!effectiveIsAdmin && myModeration?.blockCalls) {
      setModActionNotice('Calling blocked: An administrator has disabled your calls.');
      return;
    }
    const isPeerTargetCheck =
      Boolean(target?.uid) &&
      target!.uid !== MINGLE_ASSISTANT_ID &&
      target!.uid !== account.uid;

    if (
      isPeerTargetCheck &&
      suiteRef.current.nextLevel.parentalControlsEnabled &&
      suiteRef.current.nextLevel.parentalBlockUnknownCalls &&
      !directContactIds.includes(target!.uid)
    ) {
      setModActionNotice(
        'Parental Controls: Unknown calls are blocked. Add user to contacts or unlock with Parent PIN.'
      );
      return;
    }

    // Show Pre-Call Caller ID / Hide Number / Anonymous Call sheet for all peer calls
    if (isPeerTargetCheck && !opts?.skipPreCallPrompt) {
      setPendingCallRequest({ callType, target: target! });
      return;
    }

    const isGhost = Boolean(
      (opts?.ghost || (features.ghostCallEnabled && opts?.ghost !== false)) &&
        hasPremiumFeature(features, 'ghostCall')
    );
    const hideNumberFlag = Boolean(
      opts?.hideNumber && (hasPremiumFeature(features, 'hidePhoneNumber') || isGhost)
    );
    const hideIdentity = Boolean(isGhost || hideNumberFlag);
    setActiveCallIsGhost(isGhost);
    const nowCheck = Date.now();
    // Auto-expire any stale unanswered ringing calls so they never block new calls
    calls
      .filter((c) => c.status === 'ringing' && nowCheck - (c.createdAtMs || 0) >= RINGING_TTL_MS)
      .forEach((stale) => {
        dismissCallPush(stale);
        updateDoc(doc(db, 'calls', stale.callId), {
          status: 'missed',
          durationSec: 0,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      });

    if (calls.some((c) => isCallActiveWindow(c, nowCheck))) {
      return;
    }

    const isPeerTarget =
      Boolean(target?.uid) &&
      target!.uid !== MINGLE_ASSISTANT_ID &&
      target!.uid !== account.uid;

    const calleeId = isPeerTarget ? target!.uid : MINGLE_ASSISTANT_ID;
    const calleeName = isPeerTarget
      ? (target!.name || '').trim().slice(0, 80) || 'MingleWaveChat User'
      : MINGLE_ASSISTANT_NAME;
    const calleeAvatar = isPeerTarget ? (target!.avatar || '').slice(0, 50000) : '';
    const customName = (opts?.callerNameOverride || '').trim().slice(0, 80);
    const safeCallerName = isGhost
      ? customName || (features.ghostCallerName || '').trim().slice(0, 80) || 'Private Number'
      : customName || (account.displayName || '').trim().slice(0, 80) || 'User';
    const safeCallerAvatar = hideIdentity ? '' : (account.photoURL || '').slice(0, 50000);
    const safeCallerPhone = hideIdentity ? '' : (account.phone || '').trim().slice(0, 30);

    const callId = generateId('call');
    const now = Date.now();
    const callDoc: CallLog = {
      callId,
      callerId: account.uid,
      callerName: safeCallerName,
      callerAvatar: safeCallerAvatar,
      callerPhone: safeCallerPhone,
      isAnonymous: isGhost,
      hideNumber: hideIdentity,
      callerLabel: isGhost ? safeCallerName : '',
      calleeId,
      calleeName,
      calleeAvatar,
      participantIds: [account.uid, calleeId],
      callType,
      status: 'ringing',
      durationSec: 0,
      createdAtMs: now,
    };

    try {
      await setDoc(doc(db, 'calls', callId), {
        ...callDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Only Assistant calls auto-connect; peer-to-peer calls wait for recipient Accept
      if (!isPeerTarget) {
        if (callConnectTimerRef.current) window.clearTimeout(callConnectTimerRef.current);
        callConnectTimerRef.current = window.setTimeout(async () => {
          try {
            await updateDoc(doc(db, 'calls', callId), {
              status: 'connected',
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Call may already have ended
          }
        }, 1400);
      } else if (firebaseUser) {
        firebaseUser
          .getIdToken()
          .then((token) =>
            notifyServerOfIncomingCall(token, {
              calleeId,
              callId,
              callerName: safeCallerName,
              callType,
            })
          )
          .catch(() => undefined);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `calls/${callId}`);
    }
  };

  const handleStartGroupCall = async (chat: ChatThread, callType: CallType) => {
    if (!account) return;
    if (!effectiveIsAdmin && (isUserRestrictedOrBlocked(myModeration) || myModeration?.blockCalls)) {
      setModActionNotice('Calling blocked: An administrator has disabled your calls.');
      return;
    }
    if (entityModMap[makeEntityModDocId('group', chat.chatId)]?.suspended) {
      return;
    }
    const nowCheck = Date.now();
    calls
      .filter((c) => c.status === 'ringing' && nowCheck - (c.createdAtMs || 0) >= RINGING_TTL_MS)
      .forEach((stale) => {
        updateDoc(doc(db, 'calls', stale.callId), {
          status: 'missed',
          durationSec: 0,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      });

    if (calls.some((c) => isCallActiveWindow(c, nowCheck))) {
      return;
    }

    const recipients = chat.participantIds.filter(
      (id) => id !== account.uid && !isFakeDemoId(id)
    );
    const participantIds = Array.from(new Set([account.uid, ...recipients])).slice(0, 25);
    const primaryCalleeId = recipients[0] || account.uid;
    const safeCallerName =
      (account.displayName || '').trim().slice(0, 80) || 'User';
    const safeGroupTitle = (chat.title || 'Group Call').trim().slice(0, 100);

    const callId = generateId('call');
    const now = Date.now();
    const callDoc: CallLog = {
      callId,
      callerId: account.uid,
      callerName: safeCallerName,
      callerAvatar: (account.photoURL || '').slice(0, 50000),
      calleeId: primaryCalleeId,
      calleeName: safeGroupTitle.slice(0, 80),
      calleeAvatar: (chat.avatar || '').slice(0, 50000),
      participantIds,
      callType,
      status: 'ringing',
      durationSec: 0,
      isGroup: true,
      groupChatId: chat.chatId,
      groupTitle: safeGroupTitle,
      createdAtMs: now,
    };

    try {
      await setDoc(doc(db, 'calls', callId), {
        ...callDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (firebaseUser && recipients.length > 0) {
        firebaseUser
          .getIdToken()
          .then((token) =>
            Promise.allSettled(
              recipients.map((calleeId) =>
                notifyServerOfIncomingCall(token, {
                  calleeId,
                  callId,
                  callerName: `${safeCallerName} (${safeGroupTitle})`,
                  callType,
                })
              )
            )
          )
          .catch(() => undefined);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `calls/${callId}`);
    }
  };

  const handleCallFromChat = async (chat: ChatThread, callType: CallType) => {
    if (!account) return;
    if (chat.participantIds.includes(MINGLE_ASSISTANT_ID)) {
      await handleStartCall(callType);
      return;
    }
    if (chat.type === 'group') {
      await handleStartGroupCall(chat, callType);
      return;
    }
    const peerUid = chat.participantIds.find((id) => id !== account.uid);
    if (!peerUid) return;
    const peerName = getResolvedChatTitle(chat, account.uid);
    await handleStartCall(
      callType,
      {
        uid: peerUid,
        name: peerName,
        avatar: chat.avatar,
      },
      { ghost: hasPremiumFeature(features, 'ghostCall') && features.ghostCallEnabled }
    );
  };

  const handleLookupUser = useCallback(
    async (lookupKey: string): Promise<UserLookupProfile | null> => {
      const trimmed = (lookupKey || '').trim();
      if (!trimmed) return null;
      const resolvedKey = trimmed.startsWith('@')
        ? sanitizeUsernameLookupKey(trimmed)
        : trimmed;
      if (!resolvedKey) return null;
      try {
        const snap = await getDoc(doc(db, 'userLookup', resolvedKey));
        return snap.exists() ? (snap.data() as UserLookupProfile) : null;
      } catch (err) {
        throw new Error(err instanceof Error ? err.message : 'Lookup failed.');
      }
    },
    []
  );

  const handleStartDirectChat = useCallback(
    async (target: UserLookupProfile) => {
      if (!account) return;
      const existing = chats.find(
        (c) =>
          c.type === 'direct' &&
          c.participantIds.length === 2 &&
          c.participantIds.includes(account.uid) &&
          c.participantIds.includes(target.uid)
      );
      if (existing) {
        setActiveTab('chats');
        setSettingsSection(null);
        setActiveChatId(existing.chatId);
        return;
      }
      if (!effectiveIsAdmin && myModeration?.blockNewChats) {
        setModActionNotice('New chats blocked: An administrator has disabled starting new conversations.');
        throw new Error('Starting new chats is blocked by an administrator.');
      }
      if (
        target.uid !== MINGLE_ASSISTANT_ID &&
        suiteRef.current.nextLevel.parentalControlsEnabled &&
        suiteRef.current.nextLevel.parentalBlockUnknownCalls
      ) {
        setModActionNotice(
          'Parental Controls: New chats with unknown users are locked by Parent PIN.'
        );
        throw new Error('Parental Controls: New stranger chats are disabled.');
      }

      const sortedPair = [account.uid, target.uid].sort();
      const chatId = sanitizeId(`dir_${sortedPair[0]}_${sortedPair[1]}`);

      try {
        const existingSnap = await getDoc(doc(db, 'chats', chatId));
        if (existingSnap.exists()) {
          setActiveTab('chats');
          setSettingsSection(null);
          setActiveChatId(chatId);
          return;
        }
      } catch {
        // Proceed to create direct chat thread if pre-check fails
      }

      const now = Date.now();
      const safeTitle =
        (target.displayName || 'MingleWaveChat User').trim().slice(0, 100) ||
        'MingleWaveChat User';
      const safeMyName =
        (account.displayName || 'User').trim().slice(0, 80) || 'User';
      const newChat: ChatThread = {
        chatId,
        ownerId: account.uid,
        type: 'direct',
        title: safeTitle,
        subtitle: (target.about || 'MingleWaveChat user').slice(0, 140),
        avatar: (target.photoURL || '').slice(0, 50000),
        participantIds: [account.uid, target.uid],
        participantNames: [safeMyName, safeTitle.slice(0, 80)],
        pinnedBy: [],
        archivedBy: [],
        mutedBy: [],
        lastMessageText: '',
        lastMessageSenderId: '',
        lastMessageStatus: 'read',
        unreadCount: 0,
        disappearingMode: 'off',
        lastMessageAtMs: now,
      };

      try {
        await setDoc(doc(db, 'chats', chatId), {
          ...newChat,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        const verifySnap = await getDoc(doc(db, 'chats', chatId)).catch(() => null);
        if (!verifySnap?.exists()) {
          throw err instanceof Error
            ? err
            : new Error('Unable to start chat right now.');
        }
      }
      setActiveTab('chats');
      setSettingsSection(null);
      setActiveChatId(chatId);
    },
    [account, chats, effectiveIsAdmin, myModeration]
  );

  const handleCreateGroup = useCallback(
    async (payload: {
      title: string;
      subtitle: string;
      avatar: string;
      members: UserLookupProfile[];
    }) => {
      if (!account) return;
      if (!effectiveIsAdmin && (isUserRestrictedOrBlocked(myModeration) || myModeration?.blockGroups)) {
        setModActionNotice('Groups blocked: An administrator has disabled creating groups.');
        throw new Error('Creating groups is blocked by an administrator.');
      }
      const chatId = generateId('grp');
      const now = Date.now();
      const uniqueMembers = payload.members.filter((m) => m.uid !== account.uid);
      const participantIds = [account.uid, ...uniqueMembers.map((m) => m.uid)].slice(0, 25);
      const participantNames = [
        account.displayName,
        ...uniqueMembers.map((m) => m.displayName),
      ].slice(0, 25);

      const groupChat: ChatThread = {
        chatId,
        ownerId: account.uid,
        type: 'group',
        title: payload.title.slice(0, 100),
        subtitle: payload.subtitle.slice(0, 140),
        avatar: payload.avatar.slice(0, 50000),
        participantIds,
        participantNames,
        adminIds: [account.uid],
        whoCanSend: 'everyone',
        pinnedBy: [],
        archivedBy: [],
        mutedBy: [],
        lastMessageText: `${account.displayName} created group "${payload.title}"`,
        lastMessageSenderId: account.uid,
        lastMessageStatus: 'read',
        unreadCount: 0,
        disappearingMode: 'off',
        lastMessageAtMs: now,
      };

      await setDoc(doc(db, 'chats', chatId), {
        ...groupChat,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setActiveTab('chats');
      setSettingsSection(null);
      setActiveChatId(chatId);
    },
    [account, effectiveIsAdmin, myModeration]
  );

  const handleAddGroupMember = useCallback(
    async (chat: ChatThread, member: UserLookupProfile) => {
      if (!account || chat.participantIds.includes(member.uid)) return;
      if (chat.participantIds.length >= 25) {
        throw new Error('Group limit of 25 members reached.');
      }
      await updateDoc(doc(db, 'chats', chat.chatId), {
        participantIds: [...chat.participantIds, member.uid],
        participantNames: [...chat.participantNames, member.displayName],
        updatedAt: serverTimestamp(),
      });
    },
    [account]
  );

  const handleSubmitBugReport = useCallback(
    async (payload: {
      category: string;
      title: string;
      description: string;
      screenshotUrl: string;
    }) => {
      if (!account || !firebaseUser) return;
      const reportId = generateId('bug');
      const now = Date.now();
      const reportDoc: BugReport = {
        reportId,
        ownerId: account.uid,
        reporterName: account.displayName.slice(0, 80) || 'User',
        reporterEmail: account.email.slice(0, 200),
        category: payload.category.slice(0, 60),
        title: payload.title.slice(0, 120),
        description: payload.description.slice(0, 1500),
        deviceInfo: (typeof navigator !== 'undefined' ? navigator.userAgent : '').slice(0, 280),
        screenshotUrl: payload.screenshotUrl.slice(0, 250000),
        status: 'open',
        createdAtMs: now,
      };
      await setDoc(doc(db, 'bugReports', reportId), {
        ...reportDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      try {
        const idToken = await firebaseUser.getIdToken();
        await notifyServerOfBugReport(idToken, {
          reportId,
          title: reportDoc.title,
          category: reportDoc.category,
          reporterName: reportDoc.reporterName,
        });
      } catch {
        // Non-blocking background push trigger
      }
    },
    [account, firebaseUser]
  );

  const handleUpdateBugStatus = useCallback(
    async (reportId: string, nextStatus: 'open' | 'resolved') => {
      if (!account || !effectiveIsAdmin) return;
      await updateDoc(doc(db, 'bugReports', reportId), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    },
    [account, effectiveIsAdmin]
  );

  const handleSubmitUserReport = useCallback(
    async (payload: {
      targetUid: string;
      targetName: string;
      targetType: UserReportTargetType;
      chatId: string;
      category: UserReportCategory;
      reasonLabel: string;
      severity: UserReportSeverity;
      details: string;
      blockAndFlag: boolean;
    }): Promise<{ reportId: string }> => {
      if (!account || !firebaseUser) {
        throw new Error('Please sign in to submit a report.');
      }
      const created = await submitUserReportToFirestore({
        reporterUid: account.uid,
        reporterName: account.displayName,
        reporterEmail: account.email,
        ...payload,
      });

      if (payload.blockAndFlag) {
        const flagKey = payload.targetUid || payload.targetName;
        handleUpdateFeatures((prev) => ({
          ...prev,
          spamReportedUids: prev.spamReportedUids.includes(flagKey)
            ? prev.spamReportedUids
            : [flagKey, ...prev.spamReportedUids].slice(0, 50),
        }));
      }

      try {
        const idToken = await firebaseUser.getIdToken();
        await notifyServerOfBugReport(idToken, {
          reportId: created.reportId,
          title: `User Report: ${payload.targetName}`,
          category: `Safety · ${payload.reasonLabel}`,
          reporterName: account.displayName || 'User',
        });
      } catch {
        // Non-blocking background push trigger
      }

      return { reportId: created.reportId };
    },
    [account, firebaseUser, handleUpdateFeatures]
  );

  const handleUpdateUserReport = useCallback(
    async (
      reportId: string,
      patch: { status: UserReportStatus; adminNote?: string; severity?: UserReportSeverity }
    ) => {
      if (!account || !effectiveIsAdmin) {
        throw new Error('Verified admin access required to update user reports.');
      }
      await updateUserReportInFirestore(reportId, patch);
    },
    [account, effectiveIsAdmin]
  );

  const handleDeleteUserReport = useCallback(
    async (reportId: string) => {
      if (!account || !effectiveIsAdmin) {
        throw new Error('Verified admin access required to dismiss user reports.');
      }
      await deleteUserReportInFirestore(reportId);
      setAdminUserReportAlert((prev) => (prev?.reportId === reportId ? null : prev));
    },
    [account, effectiveIsAdmin]
  );

  const handleFetchStatusViews = useCallback(
    async (statusId: string): Promise<StatusViewRecord[]> => {
      if (!account) return [];
      try {
        const snap = await getDocs(
          query(
            collection(db, 'statuses', statusId, 'views'),
            where('statusOwnerId', '==', account.uid)
          )
        );
        return snap.docs
          .map((d) => {
            const vr = d.data() as StatusViewRecord;
            const peer = peerProfilesByUid[vr.viewerId];
            return {
              ...vr,
              viewerName: peer?.displayName || vr.viewerName,
              viewerAvatar: peer ? peer.photoURL : vr.viewerAvatar,
            };
          })
          .sort((a, b) => b.viewedAtMs - a.viewedAtMs);
      } catch {
        return [];
      }
    },
    [account, peerProfilesByUid]
  );

  const handleCreateChannel = useCallback(
    async (payload: { name: string; description: string; avatar: string }): Promise<Channel> => {
      if (!account) throw new Error('Not signed in');
      if (!effectiveIsAdmin && (isUserRestrictedOrBlocked(myModeration) || myModeration?.blockChannels)) {
        setModActionNotice('Channels blocked: An administrator has disabled creating channels.');
        throw new Error('Creating channels is blocked by an administrator.');
      }
      const channelId = generateId('ch');
      const now = Date.now();
      const ch: Channel = {
        channelId,
        ownerId: account.uid,
        ownerName: account.displayName.slice(0, 80) || 'Admin',
        name: payload.name.slice(0, 80),
        description: payload.description.slice(0, 300),
        avatar: payload.avatar.slice(0, 50000),
        followerCount: 1,
        lastPostText: 'Channel created',
        lastPostAtMs: now,
      };
      await setDoc(doc(db, 'channels', channelId), {
        ...ch,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'channels', channelId, 'followers', account.uid), {
        followerId: account.uid,
        channelId,
        channelOwnerId: account.uid,
        followerName: account.displayName.slice(0, 80) || 'Admin',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setFollowedChannelIds((prev) => new Set(prev).add(channelId));
      return ch;
    },
    [account, effectiveIsAdmin, myModeration]
  );

  const handleToggleFollowChannel = useCallback(
    async (channel: Channel, currentlyFollowing: boolean) => {
      if (!account) return;
      if (
        !currentlyFollowing &&
        !effectiveIsAdmin &&
        (isUserRestrictedOrBlocked(myModeration) || myModeration?.blockChannels)
      ) {
        setModActionNotice('Channels blocked: An administrator has disabled joining channels.');
        throw new Error('Following channels is blocked by an administrator.');
      }
      if (
        !currentlyFollowing &&
        entityModMap[makeEntityModDocId('channel', channel.channelId)]?.suspended
      ) {
        throw new Error('This channel has been suspended by an administrator.');
      }
      const followerRef = doc(db, 'channels', channel.channelId, 'followers', account.uid);
      const channelRef = doc(db, 'channels', channel.channelId);
      const [followerSnap, channelSnap] = await Promise.all([
        getDoc(followerRef),
        getDoc(channelRef),
      ]);
      const liveChannel = channelSnap.exists() ? (channelSnap.data() as Channel) : channel;
      const liveCount = Math.max(0, Number(liveChannel.followerCount) || 0);
      const isFollowingInDb = followerSnap.exists();

      if (currentlyFollowing || isFollowingInDb) {
        if (isFollowingInDb) {
          await deleteDoc(followerRef);
          if (liveCount > 0) {
            await updateDoc(channelRef, {
              followerCount: liveCount - 1,
              updatedAt: serverTimestamp(),
            });
          }
        }
        setFollowedChannelIds((prev) => {
          const next = new Set(prev);
          next.delete(channel.channelId);
          return next;
        });
      } else {
        await setDoc(followerRef, {
          followerId: account.uid,
          channelId: channel.channelId,
          channelOwnerId: liveChannel.ownerId,
          followerName: (account.displayName || '').trim().slice(0, 80) || 'Follower',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await updateDoc(channelRef, {
          followerCount: liveCount + 1,
          updatedAt: serverTimestamp(),
        });
        setFollowedChannelIds((prev) => new Set(prev).add(channel.channelId));
      }
    },
    [account, entityModMap, effectiveIsAdmin, myModeration]
  );

  const handleFetchChannelPosts = useCallback(
    async (channelId: string): Promise<ChannelPost[]> => {
      try {
        const snap = await getDocs(collection(db, 'channels', channelId, 'posts'));
        return snap.docs
          .map((d) => d.data() as ChannelPost)
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
      } catch {
        return [];
      }
    },
    []
  );

  const handleCreateChannelPost = useCallback(
    async (
      channel: Channel,
      payload: { type: 'text' | 'image' | 'video'; text: string; mediaUrl: string }
    ): Promise<ChannelPost> => {
      if (!account) throw new Error('Not signed in');
      if (!effectiveIsAdmin && (isUserRestrictedOrBlocked(myModeration) || myModeration?.blockChannels)) {
        setModActionNotice('Channels blocked: An administrator has disabled posting in channels.');
        throw new Error('Channel posting is blocked by an administrator.');
      }
      if (!effectiveIsAdmin && myModeration?.blockMedia && payload.type !== 'text') {
        setModActionNotice('Media blocked: Only text posts are allowed on your account.');
        throw new Error('Media posts are blocked by an administrator.');
      }
      if (entityModMap[makeEntityModDocId('channel', channel.channelId)]?.suspended) {
        throw new Error('This channel has been suspended by an administrator.');
      }
      const postId = generateId('cpost');
      const now = Date.now();
      const post: ChannelPost = {
        postId,
        channelId: channel.channelId,
        ownerId: account.uid,
        authorName: (account.displayName || '').trim().slice(0, 80) || channel.name,
        type: payload.type,
        text: payload.text.slice(0, 2000),
        mediaUrl: payload.mediaUrl.slice(0, 800000),
        reactionCount: 0,
        createdAtMs: now,
      };
      await setDoc(doc(db, 'channels', channel.channelId, 'posts', postId), {
        ...post,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'channels', channel.channelId), {
        lastPostText: (payload.text || `${payload.type} update`).slice(0, 300),
        lastPostAtMs: now,
        updatedAt: serverTimestamp(),
      });
      return post;
    },
    [account, entityModMap, effectiveIsAdmin, myModeration]
  );

  const handleDeleteChannelPost = useCallback(
    async (channelId: string, postId: string) => {
      await deleteDoc(doc(db, 'channels', channelId, 'posts', postId));
    },
    []
  );

  const handleReactChannelPost = useCallback(
    async (channelId: string, post: ChannelPost, delta: 1 | -1) => {
      const postRef = doc(db, 'channels', channelId, 'posts', post.postId);
      const snap = await getDoc(postRef);
      const liveCount = snap.exists()
        ? Math.max(0, Number((snap.data() as ChannelPost).reactionCount) || 0)
        : Math.max(0, post.reactionCount);
      const nextCount = delta === -1 ? Math.max(0, liveCount - 1) : liveCount + 1;
      if (nextCount === liveCount) return;
      await updateDoc(postRef, {
        reactionCount: nextCount,
        updatedAt: serverTimestamp(),
      });
    },
    []
  );

  const handleCreateCommunity = useCallback(
    async (payload: {
      name: string;
      description: string;
      avatar: string;
      visibility: CommunityVisibility;
      whoCanSend: SendPermission;
    }): Promise<Community> => {
      if (!account) throw new Error('Not signed in');
      if (!effectiveIsAdmin && (isUserRestrictedOrBlocked(myModeration) || myModeration?.blockCommunities)) {
        setModActionNotice('Communities blocked: An administrator has disabled creating communities.');
        throw new Error('Creating communities is blocked by an administrator.');
      }
      const communityId = generateId('comm');
      const announcementChatId = generateId('comm_ann');
      const now = Date.now();
      const safeOwnerName =
        (account.displayName || '').trim().slice(0, 80) || 'Admin';

      const announcementChat: ChatThread = {
        chatId: announcementChatId,
        ownerId: account.uid,
        type: 'community',
        title: `${payload.name.slice(0, 75)} · Announcements`,
        subtitle: payload.description.slice(0, 140),
        avatar: payload.avatar.slice(0, 50000),
        participantIds: [account.uid],
        participantNames: [safeOwnerName],
        adminIds: [account.uid],
        whoCanSend: payload.whoCanSend,
        isPrivate: payload.visibility === 'private',
        pinnedBy: [],
        archivedBy: [],
        mutedBy: [],
        lastMessageText: `Welcome to ${payload.name} Announcements!`,
        lastMessageSenderId: account.uid,
        lastMessageStatus: 'read',
        unreadCount: 0,
        disappearingMode: 'off',
        lastMessageAtMs: now,
      };

      const communityDoc: Community = {
        communityId,
        ownerId: account.uid,
        ownerName: safeOwnerName,
        name: payload.name.slice(0, 80),
        description: payload.description.slice(0, 300),
        avatar: payload.avatar.slice(0, 50000),
        announcementChatId,
        groupChatIds: [],
        memberIds: [account.uid],
        adminIds: [account.uid],
        visibility: payload.visibility,
        whoCanSend: payload.whoCanSend,
        createdAtMs: now,
      };

      await setDoc(doc(db, 'chats', announcementChatId), {
        ...announcementChat,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'communities', communityId), {
        ...communityDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return communityDoc;
    },
    [account, effectiveIsAdmin, myModeration]
  );

  const handleJoinCommunity = useCallback(
    async (community: Community) => {
      if (!account) return;
      if (!effectiveIsAdmin && (isUserRestrictedOrBlocked(myModeration) || myModeration?.blockCommunities)) {
        setModActionNotice('Communities blocked: An administrator has disabled joining communities.');
        throw new Error('Joining communities is blocked by an administrator.');
      }
      if (entityModMap[makeEntityModDocId('community', community.communityId)]?.suspended) {
        throw new Error('This community has been suspended by an administrator.');
      }
      const commRef = doc(db, 'communities', community.communityId);
      const commSnap = await getDoc(commRef);
      const liveComm = commSnap.exists() ? (commSnap.data() as Community) : community;
      if ((liveComm.visibility || 'public') === 'private') {
        throw new Error('This community is private. Only an admin can add you.');
      }
      if (!liveComm.memberIds.includes(account.uid)) {
        if (liveComm.memberIds.length >= 50) {
          throw new Error('This community has reached its 50-member limit.');
        }
        await updateDoc(commRef, {
          memberIds: [...liveComm.memberIds, account.uid],
          updatedAt: serverTimestamp(),
        });
      }

      const annRef = doc(db, 'chats', liveComm.announcementChatId);
      const annSnap = await getDoc(annRef);
      if (annSnap.exists()) {
        const annData = annSnap.data() as ChatThread;
        if (
          !annData.participantIds.includes(account.uid) &&
          annData.participantIds.length < 25
        ) {
          const safeName =
            (account.displayName || '').trim().slice(0, 80) || 'Member';
          await updateDoc(annRef, {
            participantIds: [...annData.participantIds, account.uid],
            participantNames: [...annData.participantNames, safeName].slice(0, 25),
            updatedAt: serverTimestamp(),
          });
        }
      }
    },
    [account, entityModMap, effectiveIsAdmin, myModeration]
  );

  const handleLeaveCommunity = useCallback(
    async (community: Community) => {
      if (!account) return;
      if (community.ownerId === account.uid) {
        throw new Error('Transfer ownership to another admin before leaving.');
      }
      const commRef = doc(db, 'communities', community.communityId);
      const commSnap = await getDoc(commRef);
      const liveComm = commSnap.exists() ? (commSnap.data() as Community) : community;
      if (!liveComm.memberIds.includes(account.uid)) return;

      const nextMembers = liveComm.memberIds.filter((id) => id !== account.uid);
      const nextAdmins = Array.from(
        new Set([
          liveComm.ownerId,
          ...(liveComm.adminIds || []).filter((id) => id !== account.uid),
        ])
      ).filter((id) => nextMembers.includes(id));

      await updateDoc(commRef, {
        memberIds: nextMembers,
        adminIds: nextAdmins.length > 0 ? nextAdmins : [liveComm.ownerId],
        updatedAt: serverTimestamp(),
      });

      const annRef = doc(db, 'chats', liveComm.announcementChatId);
      const annSnap = await getDoc(annRef).catch(() => null);
      if (annSnap?.exists()) {
        const ann = annSnap.data() as ChatThread;
        const idx = ann.participantIds.indexOf(account.uid);
        if (idx !== -1 && ann.ownerId !== account.uid) {
          const nextIds = ann.participantIds.filter((id) => id !== account.uid);
          const nextNames = ann.participantNames.filter((_, i) => i !== idx);
          const nextAnnAdmins = Array.from(
            new Set([
              ann.ownerId,
              ...(ann.adminIds || []).filter((id) => id !== account.uid),
            ])
          ).filter((id) => nextIds.includes(id));
          await updateDoc(annRef, {
            participantIds: nextIds,
            participantNames: nextNames,
            adminIds: nextAnnAdmins.length > 0 ? nextAnnAdmins : [ann.ownerId],
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }
    },
    [account]
  );

  const handleUpdateCommunitySettings = useCallback(
    async (
      community: Community,
      updates: Partial<
        Pick<Community, 'name' | 'description' | 'avatar' | 'visibility' | 'whoCanSend'>
      >
    ) => {
      if (!account) return;
      const isAdminUser =
        community.ownerId === account.uid ||
        (community.adminIds || []).includes(account.uid);
      if (!isAdminUser) {
        throw new Error('Only community admins can change settings.');
      }
      const commPayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      const annPayload: Record<string, unknown> = { updatedAt: serverTimestamp() };
      if (updates.name !== undefined) {
        const trimmed = updates.name.trim().slice(0, 80);
        commPayload.name = trimmed;
        annPayload.title = `${trimmed.slice(0, 75)} · Announcements`;
      }
      if (updates.description !== undefined) {
        const trimmed = updates.description.trim().slice(0, 300);
        commPayload.description = trimmed;
        annPayload.subtitle = trimmed.slice(0, 140);
      }
      if (updates.avatar !== undefined) {
        const safeAv = updates.avatar.slice(0, 50000);
        commPayload.avatar = safeAv;
        annPayload.avatar = safeAv;
      }
      if (updates.visibility !== undefined) {
        commPayload.visibility = updates.visibility;
        annPayload.isPrivate = updates.visibility === 'private';
      }
      if (updates.whoCanSend !== undefined) {
        commPayload.whoCanSend = updates.whoCanSend;
        annPayload.whoCanSend = updates.whoCanSend;
      }

      await updateDoc(doc(db, 'communities', community.communityId), commPayload);
      await updateDoc(doc(db, 'chats', community.announcementChatId), annPayload).catch(
        () => undefined
      );
    },
    [account]
  );

  const handleAddCommunityMember = useCallback(
    async (community: Community, member: UserLookupProfile) => {
      if (!account) return;
      const isAdminUser =
        community.ownerId === account.uid ||
        (community.adminIds || []).includes(account.uid);
      if (!isAdminUser) {
        throw new Error('Only community admins can add members.');
      }
      if (community.memberIds.includes(member.uid)) {
        throw new Error('User is already a member.');
      }
      if (community.memberIds.length >= 50) {
        throw new Error('Community limit of 50 members reached.');
      }
      await updateDoc(doc(db, 'communities', community.communityId), {
        memberIds: [...community.memberIds, member.uid],
        updatedAt: serverTimestamp(),
      });

      const annRef = doc(db, 'chats', community.announcementChatId);
      const annSnap = await getDoc(annRef).catch(() => null);
      if (annSnap?.exists()) {
        const ann = annSnap.data() as ChatThread;
        if (!ann.participantIds.includes(member.uid) && ann.participantIds.length < 25) {
          await updateDoc(annRef, {
            participantIds: [...ann.participantIds, member.uid],
            participantNames: [
              ...ann.participantNames,
              (member.displayName || 'Member').slice(0, 80),
            ].slice(0, 25),
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }
    },
    [account]
  );

  const handleToggleCommunityAdmin = useCallback(
    async (community: Community, targetUid: string, makeAdmin: boolean) => {
      if (!account) return;
      const commRef = doc(db, 'communities', community.communityId);
      const snap = await getDoc(commRef).catch(() => null);
      const liveComm: Community = snap?.exists() ? (snap.data() as Community) : community;
      const members = Array.isArray(liveComm.memberIds) ? liveComm.memberIds : [];
      const isAdminUser =
        liveComm.ownerId === account.uid ||
        (liveComm.adminIds || []).includes(account.uid);
      if (!isAdminUser) {
        throw new Error('Only community admins can manage admins.');
      }
      if (!members.includes(liveComm.ownerId)) {
        throw new Error('Community owner record is missing from members.');
      }
      if (!makeAdmin && targetUid === liveComm.ownerId) {
        throw new Error('Owner cannot be dismissed as admin.');
      }
      if (makeAdmin && !members.includes(targetUid)) {
        throw new Error('Selected user is no longer a member of this community.');
      }
      const nextSet = new Set([liveComm.ownerId, ...(liveComm.adminIds || [])]);
      if (makeAdmin) {
        nextSet.add(targetUid);
      } else {
        nextSet.delete(targetUid);
      }
      const nextAdmins = Array.from(nextSet)
        .filter((id) => members.includes(id))
        .slice(0, 50);
      try {
        await updateDoc(commRef, {
          adminIds: nextAdmins.length > 0 ? nextAdmins : [liveComm.ownerId],
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (code === 'permission-denied') {
          throw new Error('Permission denied by Firestore while updating community admins.');
        }
        throw err;
      }

      const annRef = doc(db, 'chats', liveComm.announcementChatId);
      const annSnap = await getDoc(annRef).catch(() => null);
      if (annSnap?.exists()) {
        const ann = annSnap.data() as ChatThread;
        const annAdmins = nextAdmins
          .filter((id) => ann.participantIds.includes(id))
          .slice(0, 25);
        if (annAdmins.length > 0) {
          await updateDoc(annRef, {
            adminIds: annAdmins,
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }
    },
    [account]
  );

  const handleTransferCommunityOwner = useCallback(
    async (community: Community, newOwnerUid: string) => {
      if (!account) return;
      if (community.ownerId !== account.uid) {
        throw new Error('Only the current owner can transfer ownership.');
      }
      if (!community.memberIds.includes(newOwnerUid)) {
        throw new Error('New owner must be a member of this community.');
      }
      const nextAdmins = Array.from(
        new Set([newOwnerUid, account.uid, ...(community.adminIds || [])])
      ).filter((id) => community.memberIds.includes(id));
      const newOwnerName = (
        peerProfilesByUid[newOwnerUid]?.displayName ||
        community.ownerName ||
        'Admin'
      ).slice(0, 80);

      await updateDoc(doc(db, 'communities', community.communityId), {
        ownerId: newOwnerUid,
        ownerName: newOwnerName,
        adminIds: nextAdmins,
        updatedAt: serverTimestamp(),
      });

      const annRef = doc(db, 'chats', community.announcementChatId);
      const annSnap = await getDoc(annRef).catch(() => null);
      if (annSnap?.exists()) {
        const ann = annSnap.data() as ChatThread;
        if (ann.participantIds.includes(newOwnerUid)) {
          const annAdmins = nextAdmins.filter((id) => ann.participantIds.includes(id));
          await updateDoc(annRef, {
            ownerId: newOwnerUid,
            adminIds: annAdmins.length > 0 ? annAdmins : [newOwnerUid],
            updatedAt: serverTimestamp(),
          }).catch(() => undefined);
        }
      }
    },
    [account, peerProfilesByUid]
  );

  const handleDeleteCommunity = useCallback(
    async (community: Community) => {
      if (!account) return;
      const isAdminUser =
        community.ownerId === account.uid ||
        (community.adminIds || []).includes(account.uid);
      if (!isAdminUser) {
        throw new Error('Only community admins can delete this community.');
      }
      const chatIdsToDelete = [
        community.announcementChatId,
        ...(community.groupChatIds || []),
      ];
      await Promise.allSettled(
        chatIdsToDelete.map((cid) => deleteDoc(doc(db, 'chats', cid)))
      );
      await deleteDoc(doc(db, 'communities', community.communityId));
      setActiveChatId((prev) => (prev && chatIdsToDelete.includes(prev) ? null : prev));
    },
    [account]
  );

  const handleAddGroupToCommunity = useCallback(
    async (
      community: Community,
      payload: { title: string; subtitle: string; whoCanSend: SendPermission }
    ) => {
      if (!account) return;
      const isAdminUser =
        community.ownerId === account.uid ||
        (community.adminIds || []).includes(account.uid);
      if (!isAdminUser) {
        throw new Error('Only community admins can add groups.');
      }
      const groupChatId = generateId('cgrp');
      const now = Date.now();
      const groupChat: ChatThread = {
        chatId: groupChatId,
        ownerId: account.uid,
        type: 'community',
        title: payload.title.slice(0, 100),
        subtitle: payload.subtitle.slice(0, 140) || `Part of ${community.name}`,
        avatar: community.avatar.slice(0, 50000),
        participantIds: [account.uid],
        participantNames: [account.displayName],
        adminIds: [account.uid],
        whoCanSend: payload.whoCanSend,
        isPrivate: (community.visibility || 'public') === 'private',
        pinnedBy: [],
        archivedBy: [],
        mutedBy: [],
        lastMessageText: `${account.displayName} added group "${payload.title}"`,
        lastMessageSenderId: account.uid,
        lastMessageStatus: 'read',
        unreadCount: 0,
        disappearingMode: 'off',
        lastMessageAtMs: now,
      };
      await setDoc(doc(db, 'chats', groupChatId), {
        ...groupChat,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'communities', community.communityId), {
        groupChatIds: [...community.groupChatIds, groupChatId].slice(0, 20),
        updatedAt: serverTimestamp(),
      });
    },
    [account]
  );

  const directContactIds = useMemo(() => {
    const ids = new Set<string>();
    chats.forEach((c) => {
      if (c.type !== 'direct') return;
      c.participantIds.forEach((pid) => {
        if (pid !== MINGLE_ASSISTANT_ID && pid !== account?.uid && !isFakeDemoId(pid)) {
          ids.add(pid);
        }
      });
    });
    return Array.from(ids);
  }, [chats, account?.uid]);

  const handleToggleLikeStatus = useCallback(
    async (status: StatusUpdate) => {
      if (!account) return;
      const currentLikes = status.likedBy || [];
      const nextLikes = currentLikes.includes(account.uid)
        ? currentLikes.filter((id) => id !== account.uid)
        : [...currentLikes, account.uid].slice(0, 50);
      try {
        await updateDoc(doc(db, 'statuses', status.statusId), {
          likedBy: nextLikes,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore transient update error
      }
    },
    [account]
  );

  const handleReplyToStatus = useCallback(
    async (status: StatusUpdate, replyText: string) => {
      if (!account || status.ownerId === account.uid) return;
      const trimmed = replyText.trim();
      if (!trimmed) return;
      const targetUid = status.ownerId;
      let targetChat = chats.find(
        (c) =>
          c.type === 'direct' &&
          c.participantIds.length === 2 &&
          c.participantIds.includes(account.uid) &&
          c.participantIds.includes(targetUid)
      );

      let chatId = targetChat?.chatId || '';
      const now = Date.now();
      const safeMyName = (account.displayName || 'User').trim().slice(0, 80) || 'User';
      const safePeerName = (status.authorName || 'Contact').trim().slice(0, 80) || 'Contact';

      if (!targetChat) {
        const sortedPair = [account.uid, targetUid].sort();
        chatId = sanitizeId(`dir_${sortedPair[0]}_${sortedPair[1]}`);
        const newChat: ChatThread = {
          chatId,
          ownerId: account.uid,
          type: 'direct',
          title: safePeerName,
          subtitle: 'MingleWaveChat user',
          avatar: (status.authorAvatar || '').slice(0, 50000),
          participantIds: [account.uid, targetUid],
          participantNames: [safeMyName, safePeerName],
          pinnedBy: [],
          archivedBy: [],
          mutedBy: [],
          lastMessageText: trimmed.slice(0, 450),
          lastMessageSenderId: account.uid,
          lastMessageStatus: 'sent',
          unreadCount: 0,
          disappearingMode: 'off',
          lastMessageAtMs: now,
        };
        await setDoc(doc(db, 'chats', chatId), {
          ...newChat,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        targetChat = newChat;
      }

      const msgId = generateId('msg');
      const quotedStatusText = (
        status.text ||
        (status.type === 'video'
          ? 'Video status'
          : status.type === 'image'
            ? 'Photo status'
            : 'Status update')
      ).slice(0, 200);

      await setDoc(doc(db, 'chats', chatId, 'messages', msgId), {
        messageId: msgId,
        chatId,
        senderId: account.uid,
        senderName: safeMyName,
        participantIds: targetChat.participantIds,
        type: 'text',
        text: trimmed.slice(0, 3800),
        mediaUrl: '',
        audioDurationSec: 0,
        replyToId: status.statusId,
        replyToSender: `${safePeerName} · Status`.slice(0, 80),
        replyToText: quotedStatusText,
        reactionEmoji: '',
        starredBy: [],
        deletedFor: [],
        isDeletedForEveryone: false,
        status: 'sent',
        createdAtMs: now,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'chats', chatId), {
        lastMessageText: trimmed.slice(0, 450),
        lastMessageSenderId: account.uid,
        lastMessageStatus: 'sent',
        lastMessageAtMs: now,
        updatedAt: serverTimestamp(),
      });

      if (firebaseUser && !isFakeDemoId(targetUid)) {
        firebaseUser
          .getIdToken()
          .then((token) =>
            notifyServerOfNewMessage(token, {
              recipientUids: [targetUid],
              chatId,
              senderName: safeMyName,
              preview: `Replied to status: ${trimmed}`.slice(0, 200),
            })
          )
          .catch(() => undefined);
      }

      playSendPop(account.notificationsEnabled);
      setActiveTab('chats');
      setSettingsSection(null);
      setActiveChatId(chatId);
    },
    [account, chats, firebaseUser]
  );

  const knownPeerIds = useMemo(() => {
    const ids = new Set<string>();
    chats.forEach((c) => {
      c.participantIds.forEach((pid) => {
        if (pid !== MINGLE_ASSISTANT_ID && pid !== account?.uid) {
          ids.add(pid);
        }
      });
    });
    return Array.from(ids);
  }, [chats, account?.uid]);

  const callContacts = useMemo(() => {
    if (!account) return [];
    const seen = new Set<string>();
    const list: Array<{ uid: string; name: string; avatar: string; subtitle?: string }> = [];
    resolvedChats.forEach((c) => {
      if (c.type !== 'direct' || c.participantIds.includes(MINGLE_ASSISTANT_ID)) return;
      const peerUid = c.participantIds.find((pid) => pid !== account.uid);
      if (!peerUid || seen.has(peerUid)) return;
      seen.add(peerUid);
      list.push({
        uid: peerUid,
        name: getResolvedChatTitle(c, account.uid),
        avatar: c.avatar,
        subtitle: c.subtitle,
      });
    });
    return list;
  }, [resolvedChats, account]);

  const resolvedCalls = useMemo(() => {
    if (!account) return calls;
    return calls.map((c) => {
      const resolveSide = (pid: string, fallbackName: string, fallbackAvatar: string) => {
        if (pid === MINGLE_ASSISTANT_ID) {
          return { name: MINGLE_ASSISTANT_NAME, avatar: '' };
        }
        if (pid === account.uid) {
          return {
            name: account.displayName || fallbackName,
            avatar: account.photoURL,
          };
        }
        const peer = peerProfilesByUid[pid];
        if (peer) {
          return {
            name: peer.displayName || fallbackName,
            avatar: peer.photoURL,
          };
        }
        return {
          name: fallbackName,
          avatar: fallbackAvatar && fallbackAvatar !== account.photoURL ? fallbackAvatar : '',
        };
      };
      // Preserve Ghost / Hidden-Number anonymity on receiver side (never leak real name/photo/phone)
      const isAnonIncoming = Boolean(c.isAnonymous && c.callerId !== account.uid);
      const isHiddenIncoming = Boolean(c.hideNumber && c.callerId !== account.uid);
      const baseCaller = resolveSide(c.callerId, c.callerName, c.callerAvatar);
      const caller = isAnonIncoming
        ? { name: c.callerLabel || c.callerName || 'Private Number', avatar: '' }
        : isHiddenIncoming
          ? { name: baseCaller.name, avatar: '' }
          : baseCaller;
      const callee = resolveSide(c.calleeId, c.calleeName, c.calleeAvatar);
      return {
        ...c,
        callerName: caller.name,
        callerAvatar: caller.avatar,
        callerPhone: isAnonIncoming || isHiddenIncoming ? '' : c.callerPhone || '',
        calleeName: callee.name,
        calleeAvatar: callee.avatar,
      };
    });
  }, [calls, account, peerProfilesByUid]);

  const activeCall = useMemo(() => {
    const nowMs = Date.now();
    const candidates = resolvedCalls
      .filter((c) => isCallActiveWindow(c, nowMs))
      .sort((a, b) => (b.createdAtMs || 0) - (a.createdAtMs || 0));
    return candidates[0] || null;
  }, [resolvedCalls, isCallActiveWindow]);

  // Automatically expire unanswered ringing calls after 45 seconds and dismiss push alerts
  useEffect(() => {
    if (!account) return;
    const nowMs = Date.now();
    const ringingCalls = calls.filter((c) => c.status === 'ringing');
    if (ringingCalls.length === 0) return;

    const expired = ringingCalls.filter(
      (c) => nowMs - (c.createdAtMs || 0) >= RINGING_TTL_MS
    );
    expired.forEach((c) => {
      dismissCallPush(c);
      updateDoc(doc(db, 'calls', c.callId), {
        status: 'missed',
        durationSec: 0,
        updatedAt: serverTimestamp(),
      }).catch(() => undefined);
    });

    const activeRinging = ringingCalls.filter(
      (c) => nowMs - (c.createdAtMs || 0) < RINGING_TTL_MS
    );
    if (activeRinging.length === 0) return;

    const nextExpiryMs = Math.min(
      ...activeRinging.map((c) =>
        Math.max(1000, RINGING_TTL_MS - (nowMs - (c.createdAtMs || 0)) + 250)
      )
    );
    const timer = window.setTimeout(() => {
      activeRinging.forEach((c) => {
        dismissCallPush(c);
        updateDoc(doc(db, 'calls', c.callId), {
          status: 'missed',
          durationSec: 0,
          updatedAt: serverTimestamp(),
        }).catch(() => undefined);
      });
    }, nextExpiryMs);

    return () => window.clearTimeout(timer);
  }, [account, calls, dismissCallPush]);

  // Listen to WebRTC signaling messages for active user-to-user call
  useEffect(() => {
    if (
      !account ||
      !activeCall ||
      activeCall.callerId === MINGLE_ASSISTANT_ID ||
      activeCall.calleeId === MINGLE_ASSISTANT_ID
    ) {
      setCallSignals([]);
      return;
    }

    const q = query(
      collection(db, 'calls', activeCall.callId, 'signals'),
      where('participantIds', 'array-contains', account.uid)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs
          .map((d) => d.data() as CallSignal)
          .sort((a, b) => a.createdAtMs - b.createdAtMs);
        setCallSignals(list);
      },
      (err) => {
        if (!auth.currentUser || isSigningOutRef.current) return;
        handleFirestoreError(err, OperationType.LIST, `calls/${activeCall.callId}/signals`);
      }
    );
    return unsub;
  }, [account, activeCall]);

  const handleSendCallSignal = useCallback(
    async (type: CallSignalType, payload: string) => {
      if (!account || !activeCall) return;
      const signalId = generateId('sig');
      try {
        await setDoc(doc(db, 'calls', activeCall.callId, 'signals', signalId), {
          signalId,
          callId: activeCall.callId,
          senderId: account.uid,
          participantIds: activeCall.participantIds,
          type,
          payload: payload.slice(0, 19900),
          createdAtMs: Date.now(),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Call may have ended before candidate flushed
      }
    },
    [account, activeCall]
  );

  const totalUnreadChats = useMemo(
    () =>
      resolvedChats.filter(
        (c) => !c.archivedBy.includes(account?.uid || '') && c.unreadCount > 0
      ).length,
    [resolvedChats, account?.uid]
  );

  const activeStatuses = useMemo(() => {
    return statuses
      .filter((st) => {
        if (!isStatusActive(st, statusNowMs)) return false;
        if (st.ownerId === account?.uid) return true;
        if (st.authorDisplayId === MINGLE_ASSISTANT_ID) return true;
        return directContactIds.includes(st.authorDisplayId) || directContactIds.includes(st.ownerId);
      })
      .map((st) => {
        if (st.authorDisplayId === MINGLE_ASSISTANT_ID) {
          return { ...st, authorAvatar: '' };
        }
        if (st.authorDisplayId === account?.uid) {
          return {
            ...st,
            authorName: account.displayName || st.authorName,
            authorAvatar: account.photoURL,
          };
        }
        const peer = peerProfilesByUid[st.authorDisplayId];
        if (peer) {
          return {
            ...st,
            authorName: peer.displayName || st.authorName,
            authorAvatar: peer.photoURL,
          };
        }
        return {
          ...st,
          authorAvatar:
            st.authorAvatar && st.authorAvatar !== account?.photoURL
              ? st.authorAvatar
              : '',
        };
      });
  }, [
    statuses,
    statusNowMs,
    account?.uid,
    account?.displayName,
    account?.photoURL,
    peerProfilesByUid,
    directContactIds,
  ]);

  const statusAuthorSet = useMemo(() => {
    const s = new Set<string>();
    activeStatuses.forEach((st) => s.add(st.authorDisplayId));
    return s;
  }, [activeStatuses]);

  const starredMessages = useMemo(() => {
    if (!account) return [];
    const out: { chatTitle: string; message: ChatMessage }[] = [];
    resolvedChats.forEach((ch) => {
      const msgs = messagesByChat[ch.chatId] || [];
      msgs.forEach((m) => {
        if (m.starredBy.includes(account.uid) && !m.isDeletedForEveryone) {
          out.push({
            chatTitle: getResolvedChatTitle(ch, account.uid),
            message: m,
          });
        }
      });
    });
    return out.sort((a, b) => b.message.createdAtMs - a.message.createdAtMs);
  }, [account, resolvedChats, messagesByChat]);

  const totalMessagesCount = useMemo(
    () =>
      Object.values(messagesByChat).reduce((sum, list) => sum + list.length, 0),
    [messagesByChat]
  );

  const handleOpenNexxoraSite = () => {
    setShowNexxoraSite(true);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('site', 'nexxoramsd');
      window.history.replaceState({}, document.title, url.toString());
    } catch {
      // Ignore history error
    }
  };

  const handleCloseNexxoraSite = () => {
    setShowNexxoraSite(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('site');
      if (url.hash === '#nexxoramsd') url.hash = '';
      window.history.replaceState({}, document.title, url.toString());
    } catch {
      // Ignore history error
    }
  };

  if (showNexxoraSite) {
    return (
      <NexxoraWebsite
        onBack={firebaseUser && account?.onboarded ? handleCloseNexxoraSite : undefined}
      />
    );
  }

  if (!authReady) {
    return (
      <div className="min-h-[100dvh] bg-[#EFF3F8] dark:bg-[#0B1220] flex flex-col items-center justify-center gap-3">
        <div className="w-14 h-14 rounded-2xl bg-[#2AABEE] text-white flex items-center justify-center shadow-md">
          <MessageCircle className="w-8 h-8" />
        </div>
        <p className="text-sm font-medium text-[#657A94] dark:text-[#7C92AD]">
          Loading MingleWaveChat...
        </p>
      </div>
    );
  }

  if (!firebaseUser || !account) {
    return (
      <LoginScreen
        onGoogleLogin={handleGoogleLogin}
        onGithubLogin={handleGithubLogin}
        onEmailLogin={handleEmailLogin}
        onEmailSignup={handleEmailSignup}
        onForgotPassword={handleForgotPassword}
        onQrLogin={handleQrLogin}
        pendingQrLogin={pendingQrLogin}
        loading={loginLoading}
        error={loginError}
        notice={loginNotice}
      />
    );
  }

  if (!account.onboarded) {
    const cleanOnboardingAccount =
      account.phone === '+91 98765 43210'
        ? { ...account, phone: '' }
        : account;
    return (
      <OnboardingProfileScreen
        account={cleanOnboardingAccount}
        onSaveProfile={handleCompleteOnboarding}
        onGetIdToken={async () => (firebaseUser ? firebaseUser.getIdToken() : '')}
      />
    );
  }

  const showMobileChat = activeTab === 'chats' && Boolean(activeChatId);

  const handleTriggerAiCallMe = async () => {
    if (!account) return;
    const callId = generateId('call');
    const now = Date.now();
    const callDoc: CallLog = {
      callId,
      callerId: MINGLE_ASSISTANT_ID,
      callerName: MINGLE_ASSISTANT_NAME,
      callerAvatar: '',
      calleeId: account.uid,
      calleeName: account.displayName || 'User',
      calleeAvatar: (account.photoURL || '').slice(0, 50000),
      participantIds: [MINGLE_ASSISTANT_ID, account.uid],
      callType: 'audio',
      status: 'ringing',
      durationSec: 0,
      createdAtMs: now,
    };
    setActiveCallIsGhost(false);
    try {
      await setDoc(doc(db, 'calls', callId), {
        ...callDoc,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      console.error('Failed to trigger AI call:', err);
    }
  };

  const handleForwardMessage = async (targetChatId: string, msg: ChatMessage) => {
    const targetChat = resolvedChats.find((c) => c.chatId === targetChatId);
    if (!targetChat) return;
    await handleSendMessage(targetChat, {
      type: msg.type,
      text: msg.text ? `Forwarded: ${msg.text}` : msg.text,
      mediaUrl: msg.mediaUrl || undefined,
      audioDurationSec: msg.audioDurationSec || undefined,
    });
  };

  const handleReportUser = (targetLabel: string) => {
    handleUpdateFeatures((prev) => ({
      ...prev,
      spamReportedUids: prev.spamReportedUids.includes(targetLabel)
        ? prev.spamReportedUids
        : [targetLabel, ...prev.spamReportedUids].slice(0, 50),
    }));
  };

  const handleSaveCallRecording = (item: CallRecordingItem) => {
    handleUpdateFeatures((prev) => ({
      ...prev,
      callRecordings: [item, ...prev.callRecordings].slice(0, 30),
    }));
  };

  const effectiveMyModStatus =
    account && !effectiveIsAdmin
      ? getEffectiveModerationStatus(myModeration)
      : 'active';

  if (
    account &&
    (effectiveMyModStatus === 'banned' || effectiveMyModStatus === 'suspended')
  ) {
    const isBanned = effectiveMyModStatus === 'banned';
    return (
      <div className="fixed inset-0 z-[100] bg-[#EFF3F8] dark:bg-[#080F1D] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-[26px] bg-white dark:bg-[#111B2E] border border-black/10 dark:border-white/10 shadow-2xl p-6 text-center space-y-4">
          <div
            className={`w-16 h-16 mx-auto rounded-2xl flex items-center justify-center ${
              isBanned
                ? 'bg-rose-500/15 text-rose-500'
                : 'bg-amber-500/15 text-amber-500'
            }`}
          >
            <ShieldCheck className="w-8 h-8" />
          </div>
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-[#0B1220] dark:text-white">
              {isBanned ? 'Account Permanently Banned' : 'Account Suspended'}
            </h1>
            <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
              {account.email}
            </p>
          </div>
          <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#0B1220] text-left space-y-1 text-xs">
            <div className="font-bold text-[#0B1220] dark:text-white">
              Moderation Notice
            </div>
            <p className="text-[#4D627B] dark:text-[#C5D3E8]">
              {myModeration?.reason ||
                (isBanned
                  ? 'Your account has been permanently banned by the administrator for violating platform policies.'
                  : 'Your account has been temporarily suspended by the administrator.')}
            </p>
          </div>
          <p className="text-[11px] text-[#657A94] dark:text-[#8DA2C0]">
            To submit an appeal, contact support at{' '}
            <span className="font-semibold text-[#1682FB]">
              support.nexxora.msd@gmail.com
            </span>
            .
          </p>
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="w-full py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-sm font-semibold cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  if (features.twoStepEnabled && features.twoStepPin && !twoStepVerified) {
    return (
      <AppLockModal
        mode="two_step"
        expectedPin={features.twoStepPin}
        biometricEnabled={false}
        onUnlock={() => {
          if (account?.uid) {
            try {
              sessionStorage.setItem(`mingle_2sv_${account.uid}`, '1');
            } catch {
              // Ignore storage errors
            }
          }
          setTwoStepVerified(true);
        }}
        onSignOut={() => void handleLogout()}
      />
    );
  }

  if (features.appPasscode && !appUnlocked) {
    return (
      <AppLockModal
        expectedPin={features.appPasscode}
        biometricEnabled={features.biometricLockEnabled}
        onUnlock={() => setAppUnlocked(true)}
      />
    );
  }

  // Mandatory Birth Date & Under-13 Parent Permission Gate for existing accounts missing DOB
  const verifiedAccountAge = account.dateOfBirth
    ? calculateAgeFromDob(account.dateOfBirth)
    : null;
  if (
    !account.dateOfBirth ||
    verifiedAccountAge === null ||
    (verifiedAccountAge < 13 && !account.parentalApproved)
  ) {
    const enteredAge = calculateAgeFromDob(dobGateInput);
    const needsParentGate = enteredAge !== null && enteredAge < 13;
    return (
      <div className="fixed inset-0 z-[95] bg-[#EFF3F8] dark:bg-[#0B1220] flex items-center justify-center p-4 overflow-y-auto">
        <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#17212B] border border-black/10 dark:border-white/10 shadow-2xl p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#1682FB]/15 text-[#1682FB] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-base font-bold text-[#0B1220] dark:text-white">
                Date of Birth Verification Required
              </h1>
              <p className="text-xs text-[#657A94] dark:text-[#8DA2C0]">
                Please confirm your Date of Birth for child safety and Parental Controls.
              </p>
            </div>
          </div>

          {dobGateError && (
            <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs font-semibold text-rose-600 dark:text-rose-400">
              {dobGateError}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#4D627B] dark:text-[#9DB2CB] mb-1">
              Your Birth Date (Date of Birth) *
            </label>
            <input
              type="date"
              max={new Date().toISOString().split('T')[0]}
              value={dobGateInput || account.dateOfBirth || ''}
              onChange={(e) => {
                setDobGateError('');
                setDobGateInput(e.target.value);
              }}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-white"
            />
          </div>

          {needsParentGate && (
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-2.5 text-xs">
              <div className="font-bold text-rose-600 dark:text-rose-400">
                Age under 13 ({enteredAge} yrs): Parent / Guardian approval is required
              </div>
              <p className="text-[11px] text-[#4D627B] dark:text-[#9FB0BA]">
                To keep this account active, enter a Parent / Guardian (18+) Date of Birth and a 4-digit Parent PIN:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] font-semibold mb-1">
                    Guardian DOB (18+)
                  </label>
                  <input
                    type="date"
                    max={new Date().toISOString().split('T')[0]}
                    value={dobGateGuardianInput}
                    onChange={(e) => {
                      setDobGateError('');
                      setDobGateGuardianInput(e.target.value);
                    }}
                    className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-[#0E1621] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] font-semibold mb-1">
                    Set 4-Digit Parent PIN
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={dobGatePinInput}
                    onChange={(e) => {
                      setDobGateError('');
                      setDobGatePinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                    }}
                    placeholder="1234"
                    className="w-full px-2.5 py-2 rounded-lg bg-white dark:bg-[#0E1621] text-xs font-mono tracking-widest"
                  />
                </div>
              </div>
              <label className="flex items-start gap-2 text-[11px] cursor-pointer">
                <input
                  type="checkbox"
                  checked={dobGateConsent}
                  onChange={(e) => {
                    setDobGateError('');
                    setDobGateConsent(e.target.checked);
                  }}
                  className="mt-0.5 accent-[#1682FB]"
                />
                <span>
                  Access is approved with Parent / Guardian supervision and Parental Controls enabled.
                </span>
              </label>
            </div>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              disabled={dobGateBusy}
              onClick={async () => {
                setDobGateError('');
                const effectiveDob = dobGateInput || account.dateOfBirth || '';
                const age = calculateAgeFromDob(effectiveDob);
                if (age === null) {
                  setDobGateError('Please select a valid Birth Date.');
                  return;
                }
                let approved = false;
                if (age < 13) {
                  const gAge = calculateAgeFromDob(dobGateGuardianInput);
                  if (gAge === null || gAge < 18) {
                    setDobGateError(
                      `Age requirement (${age} yrs — Under 13): Parent / Guardian (18+) approval is required.`
                    );
                    return;
                  }
                  if (!/^\d{4}$/.test(dobGatePinInput.trim())) {
                    setDobGateError('Please set a 4-digit Parent Control PIN.');
                    return;
                  }
                  if (!dobGateConsent) {
                    setDobGateError('Please check the Parent / Guardian consent box.');
                    return;
                  }
                  approved = true;
                }
                setDobGateBusy(true);
                try {
                  await handleUpdateAccount({
                    dateOfBirth: effectiveDob,
                    parentalApproved: approved,
                  });
                  if (approved) {
                    handleUpdateSuite((prev) => ({
                      ...prev,
                      nextLevel: {
                        ...prev.nextLevel,
                        parentalControlsEnabled: true,
                        parentalPin: dobGatePinInput.trim(),
                        parentalBlockPublicDiscovery: true,
                        parentalBlockPayments: true,
                        parentalBlockExternalLinks: true,
                        parentalBlockUnknownCalls: true,
                        parentalSafeWordFilter: true,
                        parentalDailyLimitMin: prev.nextLevel.parentalDailyLimitMin || 90,
                        parentalDailyUsageDate: getTodayDateKey(),
                      },
                    }));
                    savePendingParentalSetup({
                      dob: effectiveDob,
                      parentalApproved: true,
                      parentPin: dobGatePinInput.trim(),
                    });
                    clearPendingParentalSetup();
                  }
                } catch (err) {
                  setDobGateError(
                    err instanceof Error ? err.message : 'Unable to save Birth Date.'
                  );
                } finally {
                  setDobGateBusy(false);
                }
              }}
              className="flex-1 py-2.5 rounded-xl bg-[#1682FB] text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              {dobGateBusy ? 'Saving...' : 'Verify & Continue'}
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="px-4 py-2.5 rounded-xl bg-black/5 dark:bg-white/10 text-xs font-semibold text-[#4D627B] dark:text-[#CBD5E1] cursor-pointer"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Real Daily Screen Time Limit Lock Overlay
  const screenTimeLimitReached = Boolean(
    suite.nextLevel.parentalControlsEnabled &&
      suite.nextLevel.parentalDailyLimitMin > 0 &&
      suite.nextLevel.parentalDailyUsageDate === getTodayDateKey() &&
      (suite.nextLevel.parentalDailyUsedMin || 0) >=
        suite.nextLevel.parentalDailyLimitMin + (suite.nextLevel.parentalBonusMin || 0)
  );
  if (screenTimeLimitReached) {
    const allowedTotal =
      suite.nextLevel.parentalDailyLimitMin + (suite.nextLevel.parentalBonusMin || 0);
    return (
      <div className="fixed inset-0 z-[96] bg-[#0B1220]/95 backdrop-blur-md flex items-center justify-center p-4">
        <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#17212B] p-6 space-y-4 text-center shadow-2xl border border-white/10">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-[#0B1220] dark:text-white">
              Daily Screen Time Limit Reached
            </h2>
            <p className="text-xs text-[#657A94] dark:text-[#8DA2C0] mt-1">
              Used {suite.nextLevel.parentalDailyUsedMin} of {allowedTotal} min today. Parent PIN is required to extend time.
            </p>
          </div>
          {screenLimitError && (
            <div className="text-xs font-semibold text-rose-500">{screenLimitError}</div>
          )}
          <input
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={screenLimitPinInput}
            onChange={(e) => {
              setScreenLimitError('');
              setScreenLimitPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
            }}
            placeholder="Enter 4-Digit Parent PIN"
            className="w-full px-4 py-3 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-center text-base font-mono font-bold tracking-[0.35em]"
          />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                if (
                  suite.nextLevel.parentalPin &&
                  screenLimitPinInput !== suite.nextLevel.parentalPin
                ) {
                  setScreenLimitError('Incorrect Parent PIN.');
                  return;
                }
                handleUpdateSuite((prev) => ({
                  ...prev,
                  nextLevel: {
                    ...prev.nextLevel,
                    parentalBonusMin: (prev.nextLevel.parentalBonusMin || 0) + 30,
                  },
                }));
                setScreenLimitPinInput('');
                setScreenLimitError('');
              }}
              className="py-2.5 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
            >
              +30 Min Unlock
            </button>
            <button
              type="button"
              onClick={() => {
                if (
                  suite.nextLevel.parentalPin &&
                  screenLimitPinInput !== suite.nextLevel.parentalPin
                ) {
                  setScreenLimitError('Incorrect Parent PIN.');
                  return;
                }
                handleUpdateSuite((prev) => ({
                  ...prev,
                  nextLevel: {
                    ...prev.nextLevel,
                    parentalDailyLimitMin: 0,
                  },
                }));
                setScreenLimitPinInput('');
                setScreenLimitError('');
              }}
              className="py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              Disable Limit
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{ height: 'var(--visual-viewport-height, 100dvh)' }}
      className="fixed inset-0 w-full overflow-hidden bg-[#EFF3F8] dark:bg-[#0E1621] flex"
    >
      {effectiveMyModStatus === 'restricted' && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-50 w-[94%] max-w-xl px-4 py-2 rounded-2xl bg-orange-500 text-white text-xs font-semibold shadow-lg text-center">
          Account Restricted: Messaging, calling, and posting are disabled
          {myModeration?.restrictedUntilMs
            ? ` until ${new Date(myModeration.restrictedUntilMs).toLocaleString()}`
            : ''}
          {myModeration?.reason ? ` · ${myModeration.reason}` : ''}
        </div>
      )}
      {account &&
        !effectiveIsAdmin &&
        myModeration?.warningMessage &&
        dismissedWarningMsg !== myModeration.warningMessage && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[72] w-[94%] max-w-lg px-4 py-3 rounded-2xl bg-amber-500 text-[#0B1220] text-xs font-semibold shadow-2xl flex items-start justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <div className="uppercase text-[10px] font-bold tracking-wider opacity-80">
                Official Admin Warning
              </div>
              <div className="break-words">{myModeration.warningMessage}</div>
            </div>
            <button
              type="button"
              onClick={() => setDismissedWarningMsg(myModeration.warningMessage || '')}
              className="px-2.5 py-1 rounded-full bg-black/15 hover:bg-black/25 text-[11px] font-bold shrink-0 cursor-pointer"
            >
              OK
            </button>
          </div>
        )}
      {modActionNotice && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[75] w-[92%] max-w-md px-4 py-2.5 rounded-2xl bg-rose-600 text-white text-xs font-semibold shadow-xl flex items-center justify-between gap-3">
          <span>{modActionNotice}</span>
          <button
            type="button"
            onClick={() => setModActionNotice('')}
            className="text-white/80 hover:text-white font-bold cursor-pointer"
            aria-label="Close notice"
          >
            ×
          </button>
        </div>
      )}
      {/* Telegram Desktop Left Folder Rail */}
      <aside className="hidden md:flex flex-col items-center justify-between w-[62px] lg:w-[68px] py-3 bg-[#F4F4F5] dark:bg-[#0E1621] border-r border-black/[0.07] dark:border-white/[0.07] shrink-0">
        <div className="flex flex-col items-center gap-2">
          {(
            [
              { id: 'chats', label: 'All Chats', icon: MessageCircle, badge: totalUnreadChats },
              { id: 'updates', label: 'Updates', icon: CircleDot, badge: 0 },
              { id: 'communities', label: 'Groups', icon: Users, badge: 0 },
              { id: 'calls', label: 'Calls', icon: Phone, badge: 0 },
              { id: 'game', label: 'Games Hub', icon: Gamepad2, badge: 0 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = settingsSection === null && activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSettingsSection(null);
                  setActiveTab(item.id);
                }}
                title={item.label}
                aria-label={item.label}
                className={`relative w-11 h-11 rounded-2xl flex items-center justify-center transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#3390EC]/15 text-[#3390EC]'
                    : 'text-[#707579] dark:text-[#7F91A4] hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                <Icon className="w-5 h-5" />
                {item.badge > 0 && (
                  <span className="absolute top-1 right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#3390EC] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() =>
              handleUpdateAccount({
                theme: account.theme === 'dark' ? 'light' : 'dark',
              })
            }
            title="Toggle theme"
            aria-label="Toggle theme"
            className="w-11 h-11 rounded-full text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/5 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
          >
            {account.theme === 'dark' ? (
              <Sun className="w-5 h-5" />
            ) : (
              <Moon className="w-5 h-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setSettingsSection('starred')}
            title="Starred messages"
            aria-label="Starred messages"
            className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer ${
              settingsSection === 'starred'
                ? 'bg-[#E3F1FF] dark:bg-[#1682FB]/20 text-[#1668C7] dark:text-[#1682FB]'
                : 'text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <Star className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowPowerHub(true)}
            title="Pro Power Hub"
            aria-label="Open Pro Power Hub"
            className="w-11 h-11 rounded-full text-amber-500 hover:bg-amber-500/15 flex items-center justify-center cursor-pointer"
          >
            <Crown className={`w-5 h-5 ${features.isPremium ? 'fill-amber-400' : ''}`} />
          </button>

          {effectiveIsAdmin && (
            <button
              type="button"
              onClick={() => setShowAdminPanel(true)}
              title="Super Admin Control Center"
              aria-label="Open Super Admin Control Center"
              className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer ${
                showAdminPanel
                  ? 'bg-[#1682FB] text-white'
                  : 'text-[#1682FB] hover:bg-[#1682FB]/15'
              }`}
            >
              <ShieldCheck className="w-5 h-5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => setSettingsSection('permissions')}
            title="App Permissions & APK"
            aria-label="App Permissions & APK"
            className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer ${
              settingsSection === 'permissions'
                ? 'bg-[#E3F1FF] dark:bg-[#1682FB]/20 text-[#1668C7] dark:text-[#1682FB]'
                : 'text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <Lock className="w-5 h-5 text-[#1682FB]" />
          </button>

          <button
            type="button"
            onClick={() => setSettingsSection('main')}
            title="Settings"
            aria-label="Settings"
            className={`w-11 h-11 rounded-full flex items-center justify-center cursor-pointer ${
              settingsSection !== null && settingsSection !== 'starred' && settingsSection !== 'permissions'
                ? 'bg-[#E3F1FF] dark:bg-[#1682FB]/20 text-[#1668C7] dark:text-[#1682FB]'
                : 'text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <Settings className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setSettingsSection('profile')}
            title="Profile"
            aria-label="Profile"
            className="mt-1 rounded-full cursor-pointer"
          >
            <Avatar src={account.photoURL} name={account.displayName} size="xs" />
          </button>
        </div>
      </aside>

      {/* Full-Screen Games Hub View when Game tab is active */}
      {settingsSection === null && activeTab === 'game' ? (
        <main className="flex-1 min-w-0 min-h-0 h-full">
          <GamesHub
            currentUser={account}
            chats={resolvedChats}
            initialRoomId={initialMcRoomId}
            onGetIdToken={async () => (firebaseUser ? firebaseUser.getIdToken() : '')}
            onRefreshPremiumStatus={refreshPremiumStatus}
            onSendInviteToChat={async (targetChat, roomId, roomName, mode: McMode) => {
              const link = `${window.location.origin}/?mcRoom=${encodeURIComponent(roomId)}`;
              await handleSendMessage(targetChat, {
                type: 'text',
                text: `Join my MingleCraft 3D world "${roomName}" (${mode.toUpperCase()})! Room Code: ${roomId}\nPlay here: ${link}`,
              });
            }}
            onExitHub={() => {
              setInitialMcRoomId(null);
              setActiveTab('chats');
            }}
          />
        </main>
      ) : (
      <>
      {/* Left/Middle List Column */}
      <section
        className={`w-full md:w-[325px] lg:w-[390px] xl:w-[420px] min-w-0 min-h-0 h-full border-r border-black/10 dark:border-white/10 shrink-0 flex-col bg-white dark:bg-[#0B1220] ${
          showMobileChat ? 'hidden md:flex' : 'flex'
        }`}
      >
        {settingsSection !== null || activeTab === 'settings' ? (
          <SettingsView
            account={account}
            isAdmin={effectiveIsAdmin}
            starredMessages={starredMessages}
            bugReports={bugReports}
            totalMessagesCount={totalMessagesCount}
            callsCount={calls.length}
            autoSpeak={autoSpeak}
            onToggleAutoSpeak={() => setAutoSpeak((v) => !v)}
            preferredLanguage={preferredLanguage}
            onChangeLanguage={handleChangeLanguage}
            assistantVoice={assistantVoice}
            onChangeVoice={handleChangeVoice}
            initialSection={settingsSection || 'main'}
            onClose={() => {
              setSettingsSection(null);
              if (activeTab === 'settings') setActiveTab('chats');
            }}
            onUpdateAccount={handleUpdateAccount}
            hasPasswordProvider={hasPasswordProvider}
            onChangePassword={handleChangePassword}
            onSendPasswordReset={handleSendPasswordReset}
            emailVerified={authEmailVerified}
            onSendEmailVerification={handleSendEmailVerification}
            onRefreshEmailVerification={handleRefreshEmailVerification}
            onSubmitBugReport={handleSubmitBugReport}
            onUpdateBugStatus={handleUpdateBugStatus}
            onGetIdToken={async () => (firebaseUser ? firebaseUser.getIdToken() : '')}
            onOpenChat={(cid) => {
              setActiveTab('chats');
              handleSelectChat(cid);
            }}
            onOpenNexxoraSite={handleOpenNexxoraSite}
            onExportAllChats={handleExportAllChats}
            onQrLogin={handleQrLogin}
            features={features}
            onUpdateFeatures={handleUpdateFeatures}
            onOpenPremium={() => setShowPremiumModal(true)}
            onOpenAdminPanel={() => setShowAdminPanel(true)}
            onLockNow={() => setAppUnlocked(false)}
            profileViews={profileViews}
            onClearProfileViews={handleClearProfileViews}
            onToggleIncognito={handleToggleIncognito}
            parentalActive={Boolean(suite.nextLevel.parentalControlsEnabled)}
            onOpenParentalControls={() => setSuperSuiteTab('nextlevel')}
            fontFamily={suite.appearance.fontFamily}
            onChangeFontFamily={(nextFont) =>
              handleUpdateSuite((prev) => ({
                ...prev,
                appearance: { ...prev.appearance, fontFamily: nextFont },
              }))
            }
            onLogout={handleLogout}
            onDeleteAccount={async () => {
              if (!firebaseUser || !account) return;
              try {
                // Delete user lookup record
                if (account.phone) {
                  const pKey = sanitizePhoneLookupKey(account.phone);
                  if (pKey) {
                    await deleteDoc(doc(db, 'userLookup', pKey)).catch(() => undefined);
                  }
                }
                if (account.username) {
                  const unKey = sanitizeUsernameLookupKey(account.username);
                  if (unKey) {
                    await deleteDoc(doc(db, 'userLookup', unKey)).catch(() => undefined);
                  }
                }
                if (account.email && !account.email.endsWith('@mingle.local')) {
                  const eKey = sanitizeEmailLookupKey(account.email);
                  await deleteDoc(doc(db, 'userLookup', eKey)).catch(() => undefined);
                }
                const uKey = sanitizeId(`uid_${firebaseUser.uid}`);
                if (uKey) {
                  await deleteDoc(doc(db, 'userLookup', uKey)).catch(() => undefined);
                }
                // Delete user doc
                await deleteDoc(doc(db, 'users', firebaseUser.uid)).catch(() => undefined);
                // Delete Firebase Auth user
                await firebaseUser.delete().catch(async () => {
                  await handleLogout();
                });
                await handleLogout();
              } catch {
                // Fallback signout
                await handleLogout();
              }
            }}
          />
        ) : activeTab === 'chats' ? (
          <ChatListPane
            currentUid={account.uid}
            currentUser={account}
            onToggleTheme={() =>
              handleUpdateAccount({
                theme: account.theme === 'dark' ? 'light' : 'dark',
              })
            }
            chats={resolvedChats}
            activeChatId={activeChat?.chatId || null}
            typingChatIds={typingChatIds}
            onlineUidSet={onlineUidSet}
            activityByChatId={activityByChatId}
            statusAuthorSet={statusAuthorSet}
            onSelectChat={handleSelectChat}
            onOpenNewChat={() => setNewChatModalMode('direct')}
            onOpenNewGroup={() => setNewChatModalMode('group')}
            onOpenSettings={() => setSettingsSection('main')}
            onOpenGame={() => {
              setSettingsSection(null);
              setActiveTab('game');
            }}
            onOpenStarred={() => setSettingsSection('starred')}
            onOpenLinkedDevices={() => setSettingsSection('devices')}
            onOpenPermissions={() => setSettingsSection('permissions')}
            onOpenPremium={() => setShowPremiumModal(true)}
            onOpenAiToolkit={() => setShowAiToolkit(true)}
            onOpenGlobalDiscovery={() => setShowGlobalDiscovery(true)}
            onOpenSuperSuite={() => setSuperSuiteTab('business')}
            onOpenPowerHub={() => setShowPowerHub(true)}
            isAdmin={effectiveIsAdmin}
            onOpenAdminPanel={() => setShowAdminPanel(true)}
            isPremium={features.isPremium}
            showGoldenCrown={features.showGoldenCrown}
            peerProfilesByUid={peerProfilesByUid}
            incognitoMode={Boolean(
              hasPremiumFeature(features, 'incognitoMode') && features.incognitoMode
            )}
            canUseIncognito={hasPremiumFeature(features, 'incognitoMode')}
            onToggleIncognito={handleToggleIncognito}
            onQuickCameraStatus={() => {
              setActiveTab('updates');
              setOpenStatusComposer(true);
            }}
            onTogglePin={(chat) => handleToggleChatArrayField(chat, 'pinnedBy')}
            onToggleArchive={(chat) => handleToggleChatArrayField(chat, 'archivedBy')}
            onToggleMute={(chat) => handleToggleChatArrayField(chat, 'mutedBy')}
            onToggleLock={(chat) => handleToggleChatArrayField(chat, 'lockedBy')}
            onDeleteChat={handleDeleteChat}
            onLeaveChat={handleLeaveChat}
            entityModMap={entityModMap}
          />
        ) : activeTab === 'updates' ? (
          <UpdatesTab
            currentUser={account}
            statuses={activeStatuses}
            channels={channels}
            followedChannelIds={followedChannelIds}
            openComposerTrigger={openStatusComposer}
            onCloseComposerTrigger={() => setOpenStatusComposer(false)}
            onCreateStatus={async ({ type, text, bgColor, mediaUrl }) => {
              if (!effectiveIsAdmin && isUserRestrictedOrBlocked(myModeration)) {
                setModActionNotice('Account restricted: Status posting is temporarily disabled.');
                return;
              }
              if (!effectiveIsAdmin && myModeration?.blockStatus) {
                setModActionNotice('Status blocked: An administrator has disabled your status updates.');
                throw new Error('Status posting blocked by administrator.');
              }
              const statusId = generateId('st');
              const now = Date.now();
              const visibleToIds = Array.from(
                new Set([account.uid, ...directContactIds])
              ).slice(0, 50);
              try {
                await setDoc(doc(db, 'statuses', statusId), {
                  statusId,
                  ownerId: account.uid,
                  authorDisplayId: account.uid,
                  authorName: account.displayName,
                  authorAvatar: account.photoURL,
                  visibleToIds,
                  type,
                  text: text.slice(0, 400),
                  bgColor,
                  mediaUrl,
                  viewerIds: [],
                  likedBy: [],
                  createdAtMs: now,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              } catch (err) {
                handleFirestoreError(err, OperationType.CREATE, `statuses/${statusId}`);
              }
            }}
            onMarkStatusViewed={async (status) => {
              const f = featuresRef.current;
              const isIncognito = Boolean(
                hasPremiumFeature(f, 'incognitoMode') && f.incognitoMode
              );
              // Stealth Incognito Mode: never record status views
              if (isIncognito && status.ownerId !== account.uid) {
                return;
              }
              if (!status.viewerIds.includes(account.uid)) {
                try {
                  await updateDoc(doc(db, 'statuses', status.statusId), {
                    viewerIds: [...status.viewerIds, account.uid].slice(0, 50),
                    updatedAt: serverTimestamp(),
                  });
                } catch {
                  // Ignore
                }
              }
              if (status.ownerId !== account.uid) {
                try {
                  await setDoc(
                    doc(db, 'statuses', status.statusId, 'views', account.uid),
                    {
                      viewerId: account.uid,
                      statusId: status.statusId,
                      statusOwnerId: status.ownerId,
                      viewerName: account.displayName.slice(0, 80) || 'Viewer',
                      viewerAvatar: account.photoURL.slice(0, 50000),
                      viewedAtMs: Date.now(),
                      createdAt: serverTimestamp(),
                      updatedAt: serverTimestamp(),
                    }
                  );
                } catch {
                  // Ignore duplicate view write errors
                }
              }
            }}
            onToggleLikeStatus={handleToggleLikeStatus}
            onReplyToStatus={handleReplyToStatus}
            onFetchStatusViews={handleFetchStatusViews}
            onDeleteStatus={async (status) => {
              if (status.ownerId !== account.uid) return;
              try {
                await deleteDoc(doc(db, 'statuses', status.statusId));
              } catch (err) {
                handleFirestoreError(
                  err,
                  OperationType.DELETE,
                  `statuses/${status.statusId}`
                );
              }
            }}
            onCreateChannel={handleCreateChannel}
            onToggleFollowChannel={handleToggleFollowChannel}
            onFetchChannelPosts={handleFetchChannelPosts}
            onCreateChannelPost={handleCreateChannelPost}
            onDeleteChannelPost={handleDeleteChannelPost}
            onReactChannelPost={handleReactChannelPost}
            features={features}
            onUpdateFeatures={handleUpdateFeatures}
            entityModMap={entityModMap}
          />
        ) : activeTab === 'communities' ? (
          <CommunitiesTab
            currentUser={account}
            communities={communities}
            chats={resolvedChats}
            peerProfilesByUid={peerProfilesByUid}
            onCreateCommunity={handleCreateCommunity}
            onJoinCommunity={handleJoinCommunity}
            onLeaveCommunity={handleLeaveCommunity}
            onUpdateCommunitySettings={handleUpdateCommunitySettings}
            onAddCommunityMember={handleAddCommunityMember}
            onToggleCommunityAdmin={handleToggleCommunityAdmin}
            onTransferCommunityOwner={handleTransferCommunityOwner}
            onDeleteCommunity={handleDeleteCommunity}
            onLookupUser={handleLookupUser}
            onAddGroupToCommunity={handleAddGroupToCommunity}
            onOpenChat={(cid) => {
              setActiveTab('chats');
              handleSelectChat(cid);
            }}
            entityModMap={entityModMap}
          />
        ) : (
          <CallsTab
            currentUid={account.uid}
            calls={resolvedCalls}
            contacts={callContacts}
            features={features}
            onUpdateFeatures={handleUpdateFeatures}
            onStartCall={handleStartCall}
            onTriggerAiCallMe={handleTriggerAiCallMe}
            onOpenPremium={() => setShowPremiumModal(true)}
            onClearCalls={async () => {
              const deletable = calls.filter(
                (c) => c.callerId === account.uid || c.calleeId === account.uid
              );
              try {
                for (let i = 0; i < deletable.length; i += 400) {
                  const batch = writeBatch(db);
                  deletable.slice(i, i + 400).forEach((c) => {
                    batch.delete(doc(db, 'calls', c.callId));
                  });
                  await batch.commit();
                }
              } catch (err) {
                console.error('Failed to clear call log:', err);
              }
            }}
          />
        )}

        {/* Mobile Bottom Tab Bar (Telegram Clean Tab Style) */}
        {!showMobileChat && settingsSection === null && (
          <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 min-h-[60px] pb-safe bg-white/95 dark:bg-[#17212B]/95 backdrop-blur-md border-t border-black/[0.07] dark:border-white/[0.07] grid grid-cols-6 items-center">
            {(
              [
                { id: 'chats', label: 'Chats', icon: MessageCircle, badge: totalUnreadChats },
                { id: 'updates', label: 'Updates', icon: CircleDot, badge: 0 },
                { id: 'communities', label: 'Groups', icon: Users, badge: 0 },
                { id: 'calls', label: 'Calls', icon: Phone, badge: 0 },
                { id: 'game', label: 'Games', icon: Gamepad2, badge: 0 },
                { id: 'settings', label: 'Settings', icon: Settings, badge: 0 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    if (tab.id === 'chats') {
                      setActiveChatId(null);
                    }
                    setActiveTab(tab.id);
                  }}
                  className={`flex flex-col items-center justify-center py-1.5 gap-0.5 cursor-pointer min-w-0 ${
                    active ? 'text-[#3390EC]' : 'text-[#707579] dark:text-[#7F91A4]'
                  }`}
                >
                  <div className="relative p-1">
                    <Icon className="w-5 h-5" />
                    {tab.badge > 0 && (
                      <span className="absolute -top-0.5 -right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-[#3390EC] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                        {tab.badge}
                      </span>
                    )}
                  </div>
                  <span
                    className={`text-[10.5px] truncate max-w-full px-0.5 ${
                      active ? 'font-bold text-[#3390EC]' : 'font-medium'
                    }`}
                  >
                    {tab.label}
                  </span>
                </button>
              );
            })}
          </nav>
        )}
      </section>

      {/* Right Main Conversation Area */}
      <main
        className={`flex-1 min-w-0 min-h-0 h-full flex-col bg-[#D9E6F2] dark:bg-[#0E1621] ${
          showMobileChat ? 'flex' : 'hidden md:flex'
        }`}
      >
        {activeChat ? (
          <ChatRoom
            currentUser={account}
            chat={activeChat}
            messages={activeMessages}
            isTyping={Boolean(typingChatIds[activeChat.chatId])}
            peerOnline={activePeerOnline}
            peerLastSeenMs={activeDirectPeerProfile?.lastSeenMs || 0}
            peerIsPremium={Boolean(
              activeDirectPeerProfile?.isPremium &&
                activeDirectPeerProfile.showGoldenCrown !== false
            )}
            peerActivity={activityByChatId[activeChat.chatId] || null}
            onBroadcastActivity={(type) => handleBroadcastActivity(activeChat.chatId, type)}
            autoSpeak={autoSpeak}
            preferredLanguage={preferredLanguage}
            onChangeLanguage={handleChangeLanguage}
            assistantVoice={assistantVoice}
            onChangeVoice={handleChangeVoice}
            onToggleAutoSpeak={() => setAutoSpeak((v) => !v)}
            onBack={() => setActiveChatId(null)}
            onSendMessage={(payload) => handleSendMessage(activeChat, payload)}
            onStartCall={(callType) => handleCallFromChat(activeChat, callType)}
            isEntitySuspended={Boolean(
              (activeChat.type === 'group' || activeChat.type === 'community') &&
                entityModMap[makeEntityModDocId('group', activeChat.chatId)]?.suspended
            )}
            entitySuspendedReason={
              entityModMap[makeEntityModDocId('group', activeChat.chatId)]?.reason || ''
            }
            parentalBlockExternalLinks={Boolean(
              suite.nextLevel.parentalControlsEnabled && suite.nextLevel.parentalBlockExternalLinks
            )}
            parentalSafeWordFilter={Boolean(
              suite.nextLevel.parentalControlsEnabled && suite.nextLevel.parentalSafeWordFilter
            )}
            onEditMessage={handleEditMessage}
            onToggleStar={async (msg) => {
              const next = msg.starredBy.includes(account.uid)
                ? msg.starredBy.filter((id) => id !== account.uid)
                : [...msg.starredBy, account.uid];
              try {
                await updateDoc(
                  doc(db, 'chats', msg.chatId, 'messages', msg.messageId),
                  {
                    starredBy: next,
                    updatedAt: serverTimestamp(),
                  }
                );
              } catch (err) {
                console.error('Failed to toggle star:', err);
              }
            }}
            onReactMessage={async (msg, emoji) => {
              try {
                await updateDoc(
                  doc(db, 'chats', msg.chatId, 'messages', msg.messageId),
                  {
                    reactionEmoji: emoji,
                    updatedAt: serverTimestamp(),
                  }
                );
              } catch (err) {
                console.error('Failed to react to message:', err);
              }
            }}
            onDeleteMessage={async (msg, forEveryone) => {
              const msgRef = doc(db, 'chats', msg.chatId, 'messages', msg.messageId);
              try {
                if (forEveryone && msg.senderId === account.uid) {
                  await updateDoc(msgRef, {
                    isDeletedForEveryone: true,
                    text: '',
                    mediaUrl: '',
                    updatedAt: serverTimestamp(),
                  });
                } else {
                  await updateDoc(msgRef, {
                    deletedFor: Array.from(new Set([...msg.deletedFor, account.uid])),
                    updatedAt: serverTimestamp(),
                  });
                }
              } catch (err) {
                console.error('Failed to delete message:', err);
              }
            }}
            onOpenChatInfo={() => setShowChatInfo(true)}
            onToggleMute={() => handleToggleChatArrayField(activeChat, 'mutedBy')}
            onSetDisappearing={async (mode: DisappearingMode) => {
              try {
                await updateDoc(doc(db, 'chats', activeChat.chatId), {
                  disappearingMode: mode,
                  updatedAt: serverTimestamp(),
                });
              } catch (err) {
                console.error('Failed to update disappearing mode:', err);
              }
            }}
            onClearChat={() => handleClearChat(activeChat)}
            onDeleteChat={() => handleDeleteChat(activeChat)}
            onLeaveChat={() => handleLeaveChat(activeChat)}
            onViewImage={(url, caption) => setLightbox({ url, caption })}
            features={features}
            onUpdateFeatures={handleUpdateFeatures}
            allChats={resolvedChats}
            onForwardMessage={handleForwardMessage}
            onScheduleMessage={(msgText, scheduledForMs) => {
              handleUpdateFeatures((prev) => ({
                ...prev,
                scheduledMessages: [
                  {
                    id: `sch_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                    chatId: activeChat.chatId,
                    chatTitle: getResolvedChatTitle(activeChat, account.uid),
                    text: msgText,
                    scheduledForMs,
                    createdAtMs: Date.now(),
                  },
                  ...prev.scheduledMessages,
                ].slice(0, 30),
              }));
            }}
            onOpenPremium={() => setShowPremiumModal(true)}
            onReportUser={handleReportUser}
            onSubmitUserReport={handleSubmitUserReport}
          />
        ) : (
          <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-[#C8DFC6] dark:bg-[#0E1621]">
            <div className="px-5 py-2 rounded-full bg-black/30 dark:bg-white/10 backdrop-blur-sm text-white text-sm font-medium shadow-xs">
              Select a chat to start messaging
            </div>
          </div>
        )}
      </main>
      </>
      )}

      {showChatInfo && activeChat && (
        <ChatInfoModal
          currentUid={account.uid}
          chat={activeChat}
          peerProfilesByUid={peerProfilesByUid}
          onClose={() => setShowChatInfo(false)}
          onStartCall={(callType) => handleCallFromChat(activeChat, callType)}
          onClearChat={() => handleClearChat(activeChat)}
          onDeleteChat={handleDeleteChat}
          onLeaveChat={handleLeaveChat}
          onUpdateChatSettings={handleUpdateChatSettings}
          onToggleChatAdmin={handleToggleChatAdmin}
          onBatchToggleChatAdmins={handleBatchToggleChatAdmins}
          onTransferChatOwner={handleTransferChatOwner}
          onRemoveGroupMember={handleRemoveGroupMember}
          onBatchRemoveGroupMembers={handleBatchRemoveGroupMembers}
          onLookupUser={handleLookupUser}
          onAddGroupMember={handleAddGroupMember}
          features={features}
          onUpdateFeatures={handleUpdateFeatures}
          onReportUser={handleReportUser}
          onSubmitUserReport={handleSubmitUserReport}
          onRecordProfileView={handleRecordProfileView}
          onOpenPremium={() => {
            setShowChatInfo(false);
            setShowPremiumModal(true);
          }}
          incognitoMode={Boolean(
            hasPremiumFeature(features, 'incognitoMode') && features.incognitoMode
          )}
          canUseIncognito={hasPremiumFeature(features, 'incognitoMode')}
          onToggleIncognito={handleToggleIncognito}
        />
      )}

      {newChatModalMode !== null && (
        <NewChatModal
          currentUser={account}
          initialMode={newChatModalMode}
          onClose={() => setNewChatModalMode(null)}
          onLookupUser={handleLookupUser}
          onStartDirectChat={handleStartDirectChat}
          onCreateGroup={handleCreateGroup}
        />
      )}

      {lightbox && (
        <ImageLightbox
          url={lightbox.url}
          caption={lightbox.caption}
          onClose={() => setLightbox(null)}
        />
      )}

      {activeCall && (
        <CallScreen
          call={activeCall}
          currentUid={account.uid}
          userName={account.displayName}
          notificationsEnabled={account.notificationsEnabled}
          preferredLanguage={preferredLanguage}
          assistantVoice={assistantVoice}
          onChangeVoice={handleChangeVoice}
          callSignals={callSignals}
          onSendSignal={handleSendCallSignal}
          announceCallerName={features.announceCallerName}
          isGhostCall={
            activeCallIsGhost ||
            (hasPremiumFeature(features, 'ghostCall') && features.ghostCallEnabled)
          }
          isPremium={features.isPremium}
          canSummarizeCalls={hasPremiumFeature(features, 'aiCallSummaries')}
          onSaveRecording={handleSaveCallRecording}
          onOpenPremium={() => setShowPremiumModal(true)}
          onAccept={async () => {
            try {
              await updateDoc(doc(db, 'calls', activeCall.callId), {
                status: 'connected',
                updatedAt: serverTimestamp(),
              });
            } catch {
              // Call may have already ended or timed out
            }
          }}
          onDecline={async () => {
            if (callConnectTimerRef.current) window.clearTimeout(callConnectTimerRef.current);
            dismissCallPush(activeCall);
            try {
              await updateDoc(doc(db, 'calls', activeCall.callId), {
                status: 'declined',
                durationSec: 0,
                updatedAt: serverTimestamp(),
              });
            } catch {
              // Call may already have reached a terminal status
            }
          }}
          onEnd={async (durationSec) => {
            if (callConnectTimerRef.current) window.clearTimeout(callConnectTimerRef.current);
            dismissCallPush(activeCall);
            try {
              await updateDoc(doc(db, 'calls', activeCall.callId), {
                status: activeCall.status === 'connected' ? 'ended' : 'missed',
                durationSec,
                updatedAt: serverTimestamp(),
              });
            } catch {
              // Peer may already have ended or declined concurrently
            }
          }}
          onSaveVoiceQa={async (question, answer) => {
            if (!activeChat) return;
            const now = Date.now();
            const qId = generateId('msg');
            const aId = generateId('msg');
            const safeSender =
              (account.displayName || '').trim().slice(0, 80) || 'User';
            try {
              await setDoc(doc(db, 'chats', activeChat.chatId, 'messages', qId), {
                messageId: qId,
                chatId: activeChat.chatId,
                senderId: account.uid,
                senderName: safeSender,
                participantIds: activeChat.participantIds,
                type: 'text',
                text: question.slice(0, 4000),
                mediaUrl: '',
                audioDurationSec: 0,
                replyToId: '',
                replyToSender: '',
                replyToText: '',
                reactionEmoji: '',
                starredBy: [],
                deletedFor: [],
                isDeletedForEveryone: false,
                status: 'read',
                createdAtMs: now,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              await setDoc(doc(db, 'chats', activeChat.chatId, 'messages', aId), {
                messageId: aId,
                chatId: activeChat.chatId,
                senderId: MINGLE_ASSISTANT_ID,
                senderName: MINGLE_ASSISTANT_NAME,
                participantIds: activeChat.participantIds,
                type: 'text',
                text: answer.slice(0, 4000),
                mediaUrl: '',
                audioDurationSec: 0,
                replyToId: '',
                replyToSender: '',
                replyToText: '',
                reactionEmoji: '',
                starredBy: [],
                deletedFor: [],
                isDeletedForEveryone: false,
                status: 'read',
                createdAtMs: now + 1,
                createdAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
              await updateDoc(doc(db, 'chats', activeChat.chatId), {
                lastMessageText: answer.slice(0, 450),
                lastMessageSenderId: MINGLE_ASSISTANT_ID,
                lastMessageStatus: 'read',
                lastMessageAtMs: now + 1,
                updatedAt: serverTimestamp(),
              });
            } catch {
              // Ignore secondary chat log failure during call
            }
          }}
        />
      )}

      {adminBugAlert && effectiveIsAdmin && (
        <div className="fixed top-3 right-3 left-3 sm:left-auto sm:max-w-sm z-[70] rounded-2xl bg-[#0B1220] dark:bg-[#17212B] text-white p-3.5 shadow-xl border border-[#1682FB]/50 flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wide text-[#2AABEE]">
              New Bug Report · Admin Alert
            </div>
            <div className="text-sm font-semibold truncate">{adminBugAlert.title}</div>
            <div className="text-xs text-[#9DB2CB] truncate">
              {adminBugAlert.reporterName} · {adminBugAlert.category}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setSettingsSection('report_bug');
                setAdminBugAlert(null);
              }}
              className="px-3 py-1.5 rounded-full bg-[#3390EC] hover:brightness-110 text-white text-xs font-semibold cursor-pointer"
            >
              View
            </button>
            <button
              type="button"
              onClick={() => setAdminBugAlert(null)}
              className="px-2 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs cursor-pointer"
              aria-label="Dismiss alert"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {adminUserReportAlert && effectiveIsAdmin && (
        <div
          className={`fixed right-3 left-3 sm:left-auto sm:max-w-sm z-[70] rounded-2xl bg-[#1C1219] text-white p-3.5 shadow-xl border border-rose-500/60 flex items-start justify-between gap-3 ${
            adminBugAlert ? 'top-24' : 'top-3'
          }`}
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="text-[11px] font-bold uppercase tracking-wide text-rose-400">
              New User Report · Safety Alert
            </div>
            <div className="text-sm font-semibold truncate">
              {adminUserReportAlert.targetName} · {adminUserReportAlert.reasonLabel}
            </div>
            <div className="text-xs text-rose-200/80 truncate">
              Reported by {adminUserReportAlert.reporterName}
              {adminUserReportAlert.severity === 'high' ? ' · HIGH RISK' : ''}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setAdminInitialTab('safety');
                setAdminInitialSafetyView('reports');
                setShowAdminPanel(true);
                setAdminUserReportAlert(null);
              }}
              className="px-3 py-1.5 rounded-full bg-rose-500 hover:bg-rose-600 text-white text-xs font-semibold cursor-pointer"
            >
              Review Now
            </button>
            <button
              type="button"
              onClick={() => setAdminUserReportAlert(null)}
              className="px-2 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs cursor-pointer"
              aria-label="Dismiss user report alert"
            >
              ×
            </button>
          </div>
        </div>
      )}

      {showPremiumModal && (
        <PremiumModal
          features={features}
          onUpdateFeatures={handleUpdateFeatures}
          contactsCount={callContacts.length}
          callsCount={resolvedCalls.length}
          premiumStatus={premiumStatus}
          premiumLoading={premiumLoading}
          onGetIdToken={async () => (firebaseUser ? firebaseUser.getIdToken() : '')}
          onRefreshPremiumStatus={refreshPremiumStatus}
          userUid={firebaseUser?.uid || account?.uid || ''}
          userName={account?.displayName || ''}
          userEmail={account?.email || ''}
          userPhone={account?.phone || ''}
          onClose={() => setShowPremiumModal(false)}
        />
      )}

      {showAiToolkit && (
        <AiToolkitModal
          suite={suite}
          onUpdateSuite={handleUpdateSuite}
          activeChat={activeChat}
          activeMessages={activeMessages}
          onInsertTextIntoChat={(txt) => {
            if (activeChat) {
              void handleSendMessage(activeChat, { type: 'text', text: txt });
            }
          }}
          onClose={() => setShowAiToolkit(false)}
        />
      )}

      {showGlobalDiscovery && (
        <GlobalDiscoveryModal
          currentUid={account?.uid || ''}
          chats={resolvedChats}
          messagesByChat={messagesByChat}
          contacts={callContacts.map((c) => ({
            contactId: c.uid,
            ownerId: account?.uid || '',
            targetUid: c.uid,
            name: c.name,
            phone: peerProfilesByUid[c.uid]?.phone || '',
            about: peerProfilesByUid[c.uid]?.about || c.subtitle || '',
            avatar: c.avatar,
            isBlocked: false,
            isOnline: onlineUidSet.has(c.uid),
            lastSeenText: '',
          }))}
          channels={channels}
          communities={communities}
          suite={suite}
          onUpdateSuite={handleUpdateSuite}
          onOpenChat={(cid) => {
            const found = resolvedChats.find((ch) => ch.chatId === cid);
            if (found) handleSelectChat(found.chatId);
          }}
          onClose={() => setShowGlobalDiscovery(false)}
        />
      )}

      {superSuiteTab && (
        <SuperSuiteModal
          initialTab={superSuiteTab}
          account={account}
          chats={resolvedChats}
          messagesByChat={messagesByChat}
          suite={suite}
          onUpdateSuite={handleUpdateSuite}
          onThemeChange={(mode) => {
            if (account) void handleUpdateAccount({ theme: mode });
          }}
          isMinorAccount={Boolean(
            account?.dateOfBirth && (calculateAgeFromDob(account.dateOfBirth) ?? 99) < 13
          )}
          onOpenGamesHub={() => {
            setSuperSuiteTab(null);
            setSettingsSection(null);
            setActiveTab('game');
          }}
          onClose={() => setSuperSuiteTab(null)}
        />
      )}

      {pendingCallRequest && (
        <PreCallModal
          callType={pendingCallRequest.callType}
          targetName={pendingCallRequest.target.name}
          targetAvatar={pendingCallRequest.target.avatar}
          defaultDisplayName={account.displayName}
          defaultPhone={account.phone || ''}
          canUseGhostCall={hasPremiumFeature(features, 'ghostCall')}
          canHideNumber={hasPremiumFeature(features, 'hidePhoneNumber')}
          initialGhost={features.ghostCallEnabled}
          initialAlias={features.ghostCallerName || 'Anonymous Caller'}
          initialHideNumber={features.ghostHideNumber}
          onOpenPremium={() => {
            setPendingCallRequest(null);
            setShowPremiumModal(true);
          }}
          onClose={() => setPendingCallRequest(null)}
          onConfirm={(opts) => {
            const req = pendingCallRequest;
            setPendingCallRequest(null);
            if (opts.saveDefaults) {
              handleUpdateFeatures((prev) => ({
                ...prev,
                ghostCallEnabled: opts.ghost,
                ghostCallerName: opts.callerNameOverride,
                ghostHideNumber: opts.hideNumber,
              }));
            }
            void handleStartCall(opts.callType, req.target, {
              ghost: opts.ghost,
              callerNameOverride: opts.callerNameOverride,
              hideNumber: opts.hideNumber,
              skipPreCallPrompt: true,
            });
          }}
        />
      )}

      {showPowerHub && (
        <AdvancedHubModal
          account={account}
          chats={resolvedChats}
          features={features}
          isPremium={features.isPremium}
          onUpdateFeatures={handleUpdateFeatures}
          onOpenPremium={() => {
            setShowPowerHub(false);
            setShowPremiumModal(true);
          }}
          onClose={() => setShowPowerHub(false)}
        />
      )}

      {/* Global Maintenance / Announcement Banner (Admin Console Controlled) */}
      {(adminBanners.maintenance?.enabled ||
        (adminBanners.announcement?.active &&
          adminBanners.announcement.message.trim() &&
          adminBanners.announcement.updatedAtMs !== dismissedAnnouncementAt)) && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-2xl space-y-1.5 pointer-events-none">
          {adminBanners.maintenance?.enabled && (
            <div className="pointer-events-auto px-4 py-2 rounded-2xl bg-amber-500 text-white shadow-lg text-xs font-semibold flex items-center justify-between gap-3">
              <span className="truncate">
                Maintenance Mode: {adminBanners.maintenance.message}
                {adminBanners.maintenance.estimatedReturn
                  ? ` (ETA: ${adminBanners.maintenance.estimatedReturn})`
                  : ''}
              </span>
              {effectiveIsAdmin && (
                <button
                  type="button"
                  onClick={() => setShowAdminPanel(true)}
                  className="px-2 py-0.5 rounded-lg bg-white/20 hover:bg-white/30 text-[10px] font-bold shrink-0 cursor-pointer"
                >
                  Manage
                </button>
              )}
            </div>
          )}
          {adminBanners.announcement?.active &&
            adminBanners.announcement.message.trim() &&
            adminBanners.announcement.updatedAtMs !== dismissedAnnouncementAt && (
              <div
                className={`pointer-events-auto px-4 py-2 rounded-2xl shadow-lg text-white text-xs font-medium flex items-center justify-between gap-3 ${
                  adminBanners.announcement.severity === 'warning'
                    ? 'bg-rose-600'
                    : adminBanners.announcement.severity === 'update'
                    ? 'bg-emerald-600'
                    : 'bg-[#1682FB]'
                }`}
              >
                <span className="truncate">
                  <strong className="mr-1.5">{adminBanners.announcement.title}:</strong>
                  {adminBanners.announcement.message}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDismissedAnnouncementAt(adminBanners.announcement?.updatedAtMs || Date.now())
                  }
                  className="px-1.5 py-0.5 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-bold shrink-0 cursor-pointer"
                  aria-label="Dismiss announcement"
                >
                  ×
                </button>
              </div>
            )}
        </div>
      )}

      {myAdminAccount?.active && !authEmailVerified && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[65] w-[94%] max-w-lg rounded-2xl bg-[#0B1220] dark:bg-[#17212B] border border-[#1682FB]/50 shadow-2xl px-4 py-3 text-white flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-[#2AABEE]">
              Admin Role Assigned ({myAdminAccount.role})
            </div>
            <div className="text-[11px] text-[#B8C7D9]">
              Verify your email to unlock the Admin Panel.
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleSendEmailVerification().catch(() => undefined)}
              className="px-2.5 py-1.5 rounded-xl bg-[#1682FB] text-white text-[11px] font-semibold cursor-pointer"
            >
              Send Verify Email
            </button>
            <button
              type="button"
              onClick={() => void handleRefreshEmailVerification().catch(() => undefined)}
              className="px-2.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-semibold cursor-pointer"
            >
              Refresh
            </button>
          </div>
        </div>
      )}

      {showAdminPanel && effectiveIsAdmin && (
        <AdminPanelModal
          isAdmin={effectiveIsAdmin}
          isOwnerAdmin={effectiveIsOwnerAdmin}
          ownerEmailVerified={authEmailVerified}
          adminAccounts={adminAccounts}
          entityModMap={entityModMap}
          account={account}
          chats={resolvedChats}
          messagesByChat={messagesByChat}
          channels={channels}
          communities={communities}
          calls={resolvedCalls}
          bugReports={bugReports}
          userReports={userReports}
          peerProfilesByUid={peerProfilesByUid}
          onlineUidSet={onlineUidSet}
          premiumStatus={premiumStatus}
          initialTab={adminInitialTab}
          initialSafetyView={adminInitialSafetyView}
          onUpdateBugStatus={handleUpdateBugStatus}
          onUpdateUserReport={handleUpdateUserReport}
          onDeleteUserReport={handleDeleteUserReport}
          onRefreshEmailVerification={handleRefreshEmailVerification}
          onSendEmailVerification={handleSendEmailVerification}
          onOpenPremium={() => setShowPremiumModal(true)}
          onClose={() => {
            setShowAdminPanel(false);
            setAdminInitialTab('overview');
            setAdminInitialSafetyView('tickets');
          }}
        />
      )}
    </div>
  );
}
