// Centralized persistent feature store for MingleWaveChat
// Covers Premium protection, Truecaller-style spam blocking, Privacy checkup,
// App Lock, Multiple Accounts, Call Recordings, Scheduled Messages/Calls,
// Custom Stickers, View Once tracking, Polls/Events, Group & Channel extras.

export type VisibilityOption = 'everyone' | 'contacts' | 'nobody';

export interface BlockedNumberEntry {
  id: string;
  phone: string;
  label: string;
  reason: 'spam' | 'scam' | 'telemarketer' | 'manual';
  addedAtMs: number;
  addedBy?: string;
}

export interface FamilyMemberEntry {
  id: string;
  name: string;
  phone: string;
  spamProtectionEnabled: boolean;
  addedAtMs: number;
}

export interface CallRecordingItem {
  id: string;
  callId: string;
  peerName: string;
  callType: 'audio' | 'video';
  durationSec: number;
  createdAtMs: number;
  transcript: string;
  summary: string;
  audioDataUrl?: string;
}

export interface ScheduledCallItem {
  id: string;
  title: string;
  peerName: string;
  callType: 'audio' | 'video';
  scheduledForMs: number;
  link: string;
  createdAtMs: number;
}

export interface ScheduledMessageItem {
  id: string;
  chatId: string;
  chatTitle: string;
  text: string;
  scheduledForMs: number;
  createdAtMs: number;
}

export interface CustomStickerItem {
  id: string;
  label: string;
  dataUrl: string;
  createdAtMs: number;
}

export interface ProfileViewerEntry {
  id: string;
  name: string;
  viewedAtMs: number;
  source: 'Profile' | 'Chat' | 'Status' | 'Channel';
}

export interface SavedAccountEntry {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  lastUsedMs: number;
}

export interface GroupExtras {
  topics: string[];
  welcomeMessage: string;
  requireApproval: boolean;
  antiSpamEnabled: boolean;
  hideMemberList: boolean;
  isPublic: boolean;
  adminPermissions: {
    canPin: boolean;
    canModerate: boolean;
    canInvite: boolean;
    canManageTopics: boolean;
  };
  pendingRequests: string[];
}

export interface ChannelExtras {
  isPrivate: boolean;
  viewsCount: number;
  comments: { id: string; author: string; text: string; createdAtMs: number }[];
  stories: { id: string; text: string; color: string; createdAtMs: number }[];
  giveawayTitle: string;
  giveawayEntries: string[];
  monetizationEnabled: boolean;
  paidContentPrice: string;
  subscriptionsEnabled: boolean;
  subscriberCountBoost: number;
}

export type PremiumPlanId =
  | 'starter'
  | 'privacy'
  | 'guard'
  | 'max'
  | 'monthly'
  | 'quarterly'
  | 'yearly';

export type CanonicalPremiumPlanId = 'starter' | 'privacy' | 'guard' | 'max';
export type PremiumProvider = 'gpay' | 'phonepe' | 'card' | 'redeem' | 'coins' | 'admin';

export const COIN_PREMIUM_COST = 10000;

export interface CoinPremiumOption {
  planId: CanonicalPremiumPlanId;
  shortLabel: string;
  planName: string;
  durationLabel: string;
  durationDays: number;
  tagline: string;
}

export const COIN_PREMIUM_OPTIONS: CoinPremiumOption[] = [
  {
    planId: 'starter',
    shortLabel: 'Basic',
    planName: 'Basic Shield',
    durationLabel: '5 Months',
    durationDays: 150,
    tagline: 'No Ads, Crown Badge & Profile Viewers for 5 months',
  },
  {
    planId: 'privacy',
    shortLabel: 'Pro',
    planName: 'Privacy Pro',
    durationLabel: '2.5 Months',
    durationDays: 75,
    tagline: 'Basic + Hide Phone, Ghost Call & Incognito for 2.5 months',
  },
  {
    planId: 'guard',
    shortLabel: 'Plus',
    planName: 'TrueGuard Plus',
    durationLabel: '1 Month',
    durationDays: 30,
    tagline: 'Privacy + Spam Shield, Backups & Family Guard for 1 month',
  },
  {
    planId: 'max',
    shortLabel: 'Max',
    planName: 'Ultimate Max',
    durationLabel: '20 Days',
    durationDays: 20,
    tagline: 'Everything unlocked + AI Call Assistant & Summaries for 20 days',
  },
];

export type PremiumFeatureKey =
  | 'noAds'
  | 'premiumBadge'
  | 'whoViewedProfile'
  | 'hidePhoneNumber'
  | 'ghostCall'
  | 'incognitoMode'
  | 'advancedSpamBlock'
  | 'backups'
  | 'familyProtection'
  | 'aiCallAssistant'
  | 'aiCallSummaries';

export interface PremiumPlanSpec {
  id: CanonicalPremiumPlanId;
  name: string;
  groupLabel: string;
  tagline: string;
  amountPaise: number;
  amountInr: number;
  currency: 'INR';
  durationDays: number;
  badge: string;
  tierRank: number;
  features: PremiumFeatureKey[];
  highlights: string[];
}

export interface PremiumHistoryEntry {
  orderId: string;
  paymentId: string;
  planId: PremiumPlanId;
  planName: string;
  amountInr: number;
  currency: 'INR';
  provider: PremiumProvider;
  activatedAtMs: number;
  expiresAtMs: number;
  status: 'active' | 'revoked';
}

export interface UpiProofRequestItem {
  requestId: string;
  uid: string;
  email: string;
  planId: PremiumPlanId;
  amountInr: number;
  app: 'gpay' | 'phonepe';
  utr: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAtMs: number;
  reviewedAtMs?: number;
}

export interface AdminRedeemCodeSummary {
  id: string;
  maskedCode: string;
  planId: PremiumPlanId;
  status: 'active' | 'redeemed' | 'revoked' | 'expired';
  createdAtMs: number;
  expiresAtMs?: number;
  redeemedByEmail?: string;
  redeemedAtMs?: number;
}

export interface PremiumAdminSubscriber {
  uid: string;
  email: string;
  planId: PremiumPlanId;
  provider: PremiumProvider;
  expiresAtMs: number;
  paymentId: string;
}

export interface PremiumStatusSnapshot {
  upiConfigured: boolean;
  merchantUpiId: string;
  merchantName: string;
  cardConfigured: boolean;
  cardMode: 'test' | 'live' | 'unconfigured';
  redeemEnabled: boolean;
  isPremium: boolean;
  planId: PremiumPlanId | '';
  canonicalPlanId?: CanonicalPremiumPlanId | '';
  planName: string;
  tierRank?: number;
  unlockedFeatures?: PremiumFeatureKey[];
  provider: PremiumProvider | '';
  activatedAtMs: number;
  expiresAtMs: number;
  orderId: string;
  paymentId: string;
  amountInr: number;
  history: PremiumHistoryEntry[];
  myPendingUpi: UpiProofRequestItem[];
  plans: PremiumPlanSpec[];
  isAdmin: boolean;
  adminSubscribers?: PremiumAdminSubscriber[];
  adminPendingUpi?: UpiProofRequestItem[];
  adminRedeemCodes?: AdminRedeemCodeSummary[];
}

export const STARTER_FEATURES: PremiumFeatureKey[] = [
  'noAds',
  'premiumBadge',
  'whoViewedProfile',
];

export const PRIVACY_FEATURES: PremiumFeatureKey[] = [
  ...STARTER_FEATURES,
  'hidePhoneNumber',
  'ghostCall',
  'incognitoMode',
];

export const GUARD_FEATURES: PremiumFeatureKey[] = [
  ...PRIVACY_FEATURES,
  'advancedSpamBlock',
  'backups',
  'familyProtection',
];

export const MAX_FEATURES: PremiumFeatureKey[] = [
  ...GUARD_FEATURES,
  'aiCallAssistant',
  'aiCallSummaries',
];

export const DEFAULT_PREMIUM_PLANS: PremiumPlanSpec[] = [
  {
    id: 'starter',
    name: 'Basic Shield',
    groupLabel: 'Group 1 · Ad-Free & Identity',
    tagline: 'Entry pack · Clean ad-free chat & crown badge',
    amountPaise: 4900,
    amountInr: 49,
    currency: 'INR',
    durationDays: 30,
    badge: 'Starter',
    tierRank: 1,
    features: STARTER_FEATURES,
    highlights: ['No Advertisements', 'Premium Crown Badge', 'Who Viewed Your Profile'],
  },
  {
    id: 'privacy',
    name: 'Privacy Pro',
    groupLabel: 'Group 2 · Stealth & Privacy',
    tagline: 'Basic + Ghost Call & Incognito stealth mode',
    amountPaise: 9900,
    amountInr: 99,
    currency: 'INR',
    durationDays: 30,
    badge: 'Popular',
    tierRank: 2,
    features: PRIVACY_FEATURES,
    highlights: [
      'All Basic Shield perks',
      'Hide Phone Number',
      'Ghost Call (Anonymous)',
      'Incognito Mode',
    ],
  },
  {
    id: 'guard',
    name: 'TrueGuard Plus',
    groupLabel: 'Group 3 · Spam & Family',
    tagline: 'Privacy + Spam Shield, Backups & Family Guard',
    amountPaise: 17900,
    amountInr: 179,
    currency: 'INR',
    durationDays: 60,
    badge: 'Best Value',
    tierRank: 3,
    features: GUARD_FEATURES,
    highlights: [
      'All Privacy Pro perks',
      'Advanced Spam Auto-Block',
      'Contact / Call / Block Backups',
      'Family Protection & Sync',
    ],
  },
  {
    id: 'max',
    name: 'Ultimate Max',
    groupLabel: 'All 4 Groups · Full Power',
    tagline: 'Everything unlocked · AI Call Assistant & Summaries',
    amountPaise: 49900,
    amountInr: 499,
    currency: 'INR',
    durationDays: 180,
    badge: 'All Unlocked',
    tierRank: 4,
    features: MAX_FEATURES,
    highlights: [
      'ALL Basic, Privacy & Guard perks',
      'AI Call Assistant (Talks in Call)',
      'AI Call Recording Summaries',
      'Max Protection for 6 Months',
    ],
  },
];

export function normalizePremiumPlanId(
  planId: PremiumPlanId | string | undefined
): CanonicalPremiumPlanId | '' {
  switch (planId) {
    case 'starter':
      return 'starter';
    case 'privacy':
    case 'monthly':
      return 'privacy';
    case 'guard':
    case 'quarterly':
      return 'guard';
    case 'max':
    case 'yearly':
      return 'max';
    default:
      return '';
  }
}

export function getPlanSpecById(
  planId: PremiumPlanId | string | undefined
): PremiumPlanSpec | null {
  const canonical = normalizePremiumPlanId(planId);
  if (!canonical) return null;
  return DEFAULT_PREMIUM_PLANS.find((p) => p.id === canonical) || null;
}

export function getPlanRequiredForFeature(key: PremiumFeatureKey): PremiumPlanSpec {
  return (
    DEFAULT_PREMIUM_PLANS.find((p) => p.features.includes(key)) ||
    DEFAULT_PREMIUM_PLANS[DEFAULT_PREMIUM_PLANS.length - 1]
  );
}

export function hasPremiumFeature(
  state: Pick<MingleFeatureState, 'isPremium' | 'premiumPlanId'> | null | undefined,
  key: PremiumFeatureKey
): boolean {
  if (!state?.isPremium) return false;
  const spec = getPlanSpecById(state.premiumPlanId);
  if (!spec) {
    // If legacy/unknown verified active plan without mapped ID, grant starter perks only safely
    return STARTER_FEATURES.includes(key);
  }
  return spec.features.includes(key);
}

export interface MingleFeatureState {
  // Premium Plan (Strictly server-verified via /api/premium/status)
  isPremium: boolean;
  premiumActivatedAtMs: number;
  premiumExpiresAtMs: number;
  premiumPlanId: PremiumPlanId | '';
  premiumPaymentId: string;

  // Privacy & Security
  hidePhoneNumber: boolean;
  aboutVisibility: VisibilityOption;
  onlineVisibility: VisibilityOption;
  groupsAddVisibility: VisibilityOption;
  silenceUnknownCallers: boolean;
  announceCallerName: boolean;
  twoStepEnabled: boolean;
  twoStepPin: string;
  appPasscode: string;
  biometricLockEnabled: boolean;
  incognitoMode: boolean;
  ghostCallEnabled: boolean;
  ghostCallerName: string;
  ghostHideNumber: boolean;
  showGoldenCrown: boolean;
  undoSendEnabled: boolean;
  hideTypingStatus: boolean;
  screenPrivacyBlur: boolean;
  disableLinkPreviews: boolean;
  blockUnknownMessages: boolean;
  encryptedBackupsEnabled: boolean;
  autoBlockSpam: boolean;
  familyProtectionEnabled: boolean;
  remoteFamilySpamSync: boolean;
  aiCallAutoListen: boolean;

  // Lists & Records
  blockedNumbers: BlockedNumberEntry[];
  spamReportedUids: string[];
  familyMembers: FamilyMemberEntry[];
  callRecordings: CallRecordingItem[];
  scheduledCalls: ScheduledCallItem[];
  scheduledMessages: ScheduledMessageItem[];
  customStickers: CustomStickerItem[];
  profileViewers: ProfileViewerEntry[];
  savedAccounts: SavedAccountEntry[];
  pinnedMessageByChat: Record<string, { messageId: string; text: string; senderName: string }>;
  openedViewOnceIds: string[];
  pollVotesByMessageId: Record<string, Record<string, number>>; // messageId -> { voterKey: optionIdx }
  eventRsvpByMessageId: Record<string, 'going' | 'maybe' | 'not_going'>;
  groupExtrasByChat: Record<string, GroupExtras>;
  channelExtrasById: Record<string, ChannelExtras>;
  callLinks: { id: string; label: string; url: string; createdAtMs: number }[];
  messageEditHistory: Record<string, { text: string; editedAtMs: number }[]>;
  messageReminders: {
    id: string;
    chatId: string;
    messageId: string;
    text: string;
    dueLabel: string;
    kind: 'reminder' | 'followup';
    done: boolean;
    createdAtMs: number;
  }[];
  snoozedMessageIds: string[];
  conversationNotes: Record<string, string>;
  conversationLabels: Record<string, string[]>;
}

export const DEFAULT_GROUP_EXTRAS: GroupExtras = {
  topics: ['General', 'Announcements', 'Media'],
  welcomeMessage: 'Welcome to the group! Please keep chats respectful.',
  requireApproval: false,
  antiSpamEnabled: true,
  hideMemberList: false,
  isPublic: false,
  adminPermissions: {
    canPin: true,
    canModerate: true,
    canInvite: true,
    canManageTopics: true,
  },
  pendingRequests: [],
};

export const DEFAULT_CHANNEL_EXTRAS: ChannelExtras = {
  isPrivate: false,
  viewsCount: 1,
  comments: [],
  stories: [],
  giveawayTitle: '',
  giveawayEntries: [],
  monetizationEnabled: false,
  paidContentPrice: '₹99/mo',
  subscriptionsEnabled: false,
  subscriberCountBoost: 0,
};

export const DEFAULT_FEATURE_STATE: MingleFeatureState = {
  isPremium: false,
  premiumActivatedAtMs: 0,
  premiumExpiresAtMs: 0,
  premiumPlanId: '',
  premiumPaymentId: '',
  hidePhoneNumber: false,
  aboutVisibility: 'everyone',
  onlineVisibility: 'everyone',
  groupsAddVisibility: 'everyone',
  silenceUnknownCallers: false,
  announceCallerName: true,
  twoStepEnabled: false,
  twoStepPin: '',
  appPasscode: '',
  biometricLockEnabled: false,
  incognitoMode: false,
  ghostCallEnabled: false,
  ghostCallerName: 'Anonymous Caller',
  ghostHideNumber: true,
  showGoldenCrown: true,
  undoSendEnabled: true,
  hideTypingStatus: false,
  screenPrivacyBlur: false,
  disableLinkPreviews: false,
  blockUnknownMessages: false,
  encryptedBackupsEnabled: true,
  autoBlockSpam: true,
  familyProtectionEnabled: false,
  remoteFamilySpamSync: false,
  aiCallAutoListen: true,
  blockedNumbers: [],
  spamReportedUids: [],
  familyMembers: [],
  callRecordings: [],
  scheduledCalls: [],
  scheduledMessages: [],
  customStickers: [],
  profileViewers: [],
  savedAccounts: [],
  pinnedMessageByChat: {},
  openedViewOnceIds: [],
  pollVotesByMessageId: {},
  eventRsvpByMessageId: {},
  groupExtrasByChat: {},
  channelExtrasById: {},
  callLinks: [],
  messageEditHistory: {},
  messageReminders: [],
  snoozedMessageIds: [],
  conversationNotes: {},
  conversationLabels: {},
};

function getStorageKey(uid: string): string {
  return `mw_features_v2_${uid || 'anon'}`;
}

export function loadFeatureState(uid: string): MingleFeatureState {
  if (typeof window === 'undefined') return { ...DEFAULT_FEATURE_STATE };
  try {
    const raw = window.localStorage.getItem(getStorageKey(uid));
    if (!raw) return { ...DEFAULT_FEATURE_STATE };
    const parsed = JSON.parse(raw) as Partial<MingleFeatureState>;
    return {
      ...DEFAULT_FEATURE_STATE,
      ...parsed,
      // Never trust localStorage for paid Premium entitlement — server /api/premium/status is authoritative
      isPremium: false,
      premiumActivatedAtMs: 0,
      premiumExpiresAtMs: 0,
      premiumPlanId: '',
      premiumPaymentId: '',
      twoStepEnabled:
        typeof parsed.twoStepEnabled === 'boolean'
          ? parsed.twoStepEnabled
          : Boolean(parsed.twoStepPin),
      blockedNumbers: Array.isArray(parsed.blockedNumbers) ? parsed.blockedNumbers : [],
      spamReportedUids: Array.isArray(parsed.spamReportedUids) ? parsed.spamReportedUids : [],
      familyMembers: Array.isArray(parsed.familyMembers) ? parsed.familyMembers : [],
      callRecordings: Array.isArray(parsed.callRecordings) ? parsed.callRecordings : [],
      scheduledCalls: Array.isArray(parsed.scheduledCalls) ? parsed.scheduledCalls : [],
      scheduledMessages: Array.isArray(parsed.scheduledMessages) ? parsed.scheduledMessages : [],
      customStickers: Array.isArray(parsed.customStickers) ? parsed.customStickers : [],
      profileViewers: Array.isArray(parsed.profileViewers) ? parsed.profileViewers : [],
      savedAccounts: Array.isArray(parsed.savedAccounts) ? parsed.savedAccounts : [],
      openedViewOnceIds: Array.isArray(parsed.openedViewOnceIds) ? parsed.openedViewOnceIds : [],
      callLinks: Array.isArray(parsed.callLinks) ? parsed.callLinks : [],
      messageReminders: Array.isArray(parsed.messageReminders) ? parsed.messageReminders : [],
      snoozedMessageIds: Array.isArray(parsed.snoozedMessageIds) ? parsed.snoozedMessageIds : [],
      messageEditHistory:
        parsed.messageEditHistory && typeof parsed.messageEditHistory === 'object'
          ? parsed.messageEditHistory
          : {},
      conversationNotes:
        parsed.conversationNotes && typeof parsed.conversationNotes === 'object'
          ? parsed.conversationNotes
          : {},
      conversationLabels:
        parsed.conversationLabels && typeof parsed.conversationLabels === 'object'
          ? parsed.conversationLabels
          : {},
      pinnedMessageByChat:
        parsed.pinnedMessageByChat && typeof parsed.pinnedMessageByChat === 'object'
          ? parsed.pinnedMessageByChat
          : {},
      pollVotesByMessageId:
        parsed.pollVotesByMessageId && typeof parsed.pollVotesByMessageId === 'object'
          ? parsed.pollVotesByMessageId
          : {},
      eventRsvpByMessageId:
        parsed.eventRsvpByMessageId && typeof parsed.eventRsvpByMessageId === 'object'
          ? parsed.eventRsvpByMessageId
          : {},
      groupExtrasByChat:
        parsed.groupExtrasByChat && typeof parsed.groupExtrasByChat === 'object'
          ? parsed.groupExtrasByChat
          : {},
      channelExtrasById:
        parsed.channelExtrasById && typeof parsed.channelExtrasById === 'object'
          ? parsed.channelExtrasById
          : {},
    };
  } catch {
    return { ...DEFAULT_FEATURE_STATE };
  }
}

export function saveFeatureState(uid: string, state: MingleFeatureState): void {
  if (typeof window === 'undefined') return;
  try {
    // Strip oversized inline audio blobs & server-controlled entitlement fields before persisting
    const leanState: MingleFeatureState = {
      ...state,
      isPremium: false,
      premiumActivatedAtMs: 0,
      premiumExpiresAtMs: 0,
      premiumPlanId: '',
      premiumPaymentId: '',
      callRecordings: state.callRecordings.slice(0, 30).map((r) => ({
        ...r,
        audioDataUrl:
          r.audioDataUrl && r.audioDataUrl.length < 180_000 ? r.audioDataUrl : undefined,
      })),
    };
    window.localStorage.setItem(getStorageKey(uid), JSON.stringify(leanState));
  } catch {
    // Ignore storage quota exceeded errors gracefully
  }
}

export function maskPhoneNumber(phone: string, hide: boolean): string {
  if (!hide || !phone) return phone;
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return 'Hidden';
  const last2 = digits.slice(-2);
  return `+91 ••••••••${last2}`;
}

export interface SpamRiskAssessment {
  risk: 'safe' | 'blocked' | 'suspicious' | 'unknown';
  score: number;
  label: string;
}

export function assessPhoneSpamRisk(
  rawPhone: string,
  blockedNumbers: BlockedNumberEntry[]
): SpamRiskAssessment {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return { risk: 'unknown', score: 0, label: 'No number' };
  const last10 = digits.slice(-10);
  const blocked = blockedNumbers.find(
    (b) => b.phone.replace(/\D/g, '').slice(-10) === last10
  );
  if (blocked) {
    return {
      risk: 'blocked',
      score: 98,
      label: `Blocked · ${blocked.label || blocked.reason.toUpperCase()}`,
    };
  }
  if (/^(140|160|1800|1860)/.test(digits)) {
    return { risk: 'suspicious', score: 78, label: 'Likely telemarketer / promo' };
  }
  if (/(\d)\1{5,}/.test(last10)) {
    return { risk: 'suspicious', score: 65, label: 'Unusual repeating pattern' };
  }
  if (last10.length === 10) {
    return { risk: 'safe', score: 8, label: 'Low risk · Safe to call' };
  }
  return { risk: 'unknown', score: 25, label: 'Verify before answering' };
}

// --- Structured Chat Message Codecs (Zero Firestore Schema Changes Needed) ---

export const VIEW_ONCE_PREFIX = '[[VIEW_ONCE]]';
export const POLL_PREFIX = '[[POLL]]';
export const EVENT_PREFIX = '[[EVENT]]';
export const CONTACT_PREFIX = '[[CONTACT]]';

export interface PollPayload {
  question: string;
  options: string[];
  isQuiz?: boolean;
  correctIndex?: number;
  isAnonymous?: boolean;
}

export interface EventPayload {
  title: string;
  dateTime: string;
  location: string;
  description: string;
}

export interface ContactCardPayload {
  name: string;
  phone: string;
  note?: string;
}

export function isViewOnceText(text: string): boolean {
  return (text || '').startsWith(VIEW_ONCE_PREFIX);
}

export function stripViewOncePrefix(text: string): string {
  return isViewOnceText(text) ? text.slice(VIEW_ONCE_PREFIX.length).trim() : text;
}

export function encodePollMessage(payload: PollPayload): string {
  return `${POLL_PREFIX}${JSON.stringify(payload)}`;
}

export function decodePollMessage(text: string): PollPayload | null {
  if (!text?.startsWith(POLL_PREFIX)) return null;
  try {
    const obj = JSON.parse(text.slice(POLL_PREFIX.length)) as Partial<PollPayload>;
    if (!obj.question || !Array.isArray(obj.options) || obj.options.length < 2) return null;
    return {
      question: String(obj.question).slice(0, 200),
      options: obj.options.map((o) => String(o).slice(0, 80)).slice(0, 6),
      isQuiz: Boolean(obj.isQuiz),
      correctIndex: typeof obj.correctIndex === 'number' ? obj.correctIndex : 0,
      isAnonymous: Boolean(obj.isAnonymous),
    };
  } catch {
    return null;
  }
}

export function encodeEventMessage(payload: EventPayload): string {
  return `${EVENT_PREFIX}${JSON.stringify(payload)}`;
}

export function decodeEventMessage(text: string): EventPayload | null {
  if (!text?.startsWith(EVENT_PREFIX)) return null;
  try {
    const obj = JSON.parse(text.slice(EVENT_PREFIX.length)) as Partial<EventPayload>;
    if (!obj.title) return null;
    return {
      title: String(obj.title).slice(0, 120),
      dateTime: String(obj.dateTime || '').slice(0, 60),
      location: String(obj.location || '').slice(0, 120),
      description: String(obj.description || '').slice(0, 240),
    };
  } catch {
    return null;
  }
}

export function encodeContactCard(payload: ContactCardPayload): string {
  return `${CONTACT_PREFIX}${JSON.stringify(payload)}`;
}

export function decodeContactCard(text: string): ContactCardPayload | null {
  if (!text?.startsWith(CONTACT_PREFIX)) return null;
  try {
    const obj = JSON.parse(text.slice(CONTACT_PREFIX.length)) as Partial<ContactCardPayload>;
    if (!obj.name || !obj.phone) return null;
    return {
      name: String(obj.name).slice(0, 80),
      phone: String(obj.phone).slice(0, 30),
      note: obj.note ? String(obj.note).slice(0, 120) : undefined,
    };
  } catch {
    return null;
  }
}

export function generateCustomStickerDataUrl(
  emoji: string,
  caption: string,
  bgColor: string
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(12, 12, 232, 232, 48);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '104px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
  ctx.fillText(emoji || '✨', 128, caption ? 108 : 132);

  if (caption.trim()) {
    ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText(caption.trim().slice(0, 16), 128, 198);
  }
  return canvas.toDataURL('image/png', 0.85);
}

export const BUILTIN_STICKERS: { id: string; emoji: string; label: string; bg: string }[] = [
  { id: 'st_hi', emoji: '👋', label: 'Hii!', bg: '#1682FB' },
  { id: 'st_love', emoji: '❤️', label: 'Love it', bg: '#E11D48' },
  { id: 'st_lol', emoji: '😂', label: 'HAHA!', bg: '#F59E0B' },
  { id: 'st_fire', emoji: '🔥', label: 'Super!', bg: '#EA580C' },
  { id: 'st_ok', emoji: '👌', label: 'Done!', bg: '#0284C7' },
  { id: 'st_thx', emoji: '🙏', label: 'Thanks', bg: '#7C3AED' },
  { id: 'st_salam', emoji: '🌙', label: 'Hello!', bg: '#0F766E' },
  { id: 'st_cool', emoji: '😎', label: 'Boss!', bg: '#1E293B' },
];

export const BUILTIN_GIFS: { id: string; title: string; emoji: string; bg: string; tag: string }[] = [
  { id: 'gif_dance', title: 'Happy Dance', emoji: '🕺🎉', bg: 'from-emerald-500 to-teal-600', tag: 'celebrate' },
  { id: 'gif_clap', title: 'Big Applause', emoji: '👏✨', bg: 'from-amber-500 to-orange-600', tag: 'bravo' },
  { id: 'gif_heart', title: 'Sending Love', emoji: '💖💫', bg: 'from-rose-500 to-pink-600', tag: 'love' },
  { id: 'gif_laugh', title: 'LOL Mood', emoji: '🤣🔥', bg: 'from-violet-500 to-indigo-600', tag: 'funny' },
  { id: 'gif_call', title: 'Call Me!', emoji: '📞⚡', bg: 'from-sky-500 to-cyan-600', tag: 'call' },
  { id: 'gif_good', title: 'Good Morning', emoji: '☀️🌸', bg: 'from-yellow-400 to-orange-500', tag: 'morning' },
];

export function downloadJsonFile(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
}
