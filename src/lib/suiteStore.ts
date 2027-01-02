// Persistent per-user state store for extended MingleWaveChat Suite:
// - Extended Profile & Account controls
// - Granular Notifications matrix & Quiet Hours
// - Storage & Data Saver preferences
// - Appearance & Customization (AMOLED, Accent, Fonts, RTL, Layout Density)
// - Advanced App Settings (Auto-lock, Proxy, Accessibility, Shortcuts)
// - Business & Shopping Suite (Catalog, Cart, Orders, CRM, Coupons, Invoices, Appointments)
// - Payments & Money Tracker (UPI QR/Links, Requests, Split Bills, Expenses, PIN)
// - AI Builder & Smart Automation (Custom Bots, Knowledge Notes, Smart Reminders, Auto-Replies)
// - Extra Next-Level Features (SOS, Live Audio Rooms, Shared Tasks/Calendar, Gifts, Creator Mode, Parental Controls)

export interface ExtendedProfileSettings {
  coverColor: string;
  coverUrl: string;
  bio: string;
  website: string;
  extraUsernames: string[];
  dob: string;
  gender: string;
  region: string;
  language: string;
  profileTheme: 'emerald' | 'midnight' | 'sunset' | 'royal' | 'minimal';
  profilePrivacy: 'public' | 'contacts' | 'private';
  verificationStatus: 'none' | 'pending' | 'verified';
  loginHistory: { id: string; device: string; location: string; atMs: number }[];
  deactivated: boolean;
}

export interface NotificationSettings {
  allEnabled: boolean;
  messages: boolean;
  groups: boolean;
  channels: boolean;
  calls: boolean;
  missedCalls: boolean;
  contactJoined: boolean;
  birthdays: boolean;
  security: boolean;
  loginAlerts: boolean;
  deviceAlerts: boolean;
  mentions: boolean;
  replies: boolean;
  reactions: boolean;
  soundName: string;
  vibration: 'off' | 'short' | 'default' | 'long';
  ledColor: string;
  previewMode: 'full' | 'name_only' | 'hidden';
  lockScreenPrivacy: boolean;
  priority: 'low' | 'normal' | 'high';
  dndEnabled: boolean;
  dndStart: string;
  dndEnd: string;
  quietHoursEnabled: boolean;
  customCategories: { id: string; name: string; muted: boolean }[];
  history: { id: string; title: string; body: string; atMs: number }[];
  mutedChatIds: string[];
}

export interface StorageSettings {
  uploadQuality: 'auto' | 'data_saver' | 'hd';
  downloadQuality: 'auto' | 'data_saver' | 'original';
  dataSaver: boolean;
  lowDataMode: boolean;
  wifiOnlyDownloads: boolean;
  mobileDataAllowed: boolean;
  backgroundDataAllowed: boolean;
  autoDownloadLimitMb: number;
  autoCleanupDays: number;
  downloadLocation: string;
  cacheClearedAtMs: number;
}

export interface AppearanceSettings {
  themeMode: 'light' | 'dark' | 'amoled' | 'auto';
  accentColor: string;
  fontFamily:
    | 'default'
    | 'poppins'
    | 'outfit'
    | 'sora'
    | 'space_grotesk'
    | 'nunito'
    | 'playfair'
    | 'lora'
    | 'mono'
    | 'caveat'
    | 'inter'
    | 'serif'
    | 'rounded';
  appIcon: 'classic' | 'midnight' | 'gold' | 'neon';
  splashStyle: 'wave' | 'minimal' | 'glow';
  chatTheme: 'classic' | 'emerald' | 'ocean' | 'rose' | 'slate';
  emojiPack: 'native' | 'minimal' | 'expressive';
  animatedUi: boolean;
  layoutDensity: 'compact' | 'comfortable' | 'large';
  compactNavBar: boolean;
  rtlEnabled: boolean;
  customHomeTitle: string;
  customNotifIcon: 'wave' | 'bell' | 'dot';
  profileLayout: 'card' | 'banner' | 'compact';
}

export interface AdvancedSettings {
  autoLockMinutes: number;
  batterySaver: boolean;
  backgroundActivity: boolean;
  proxyHost: string;
  proxyPort: string;
  fontScale: number; // 0.9 - 1.25
  reducedMotion: boolean;
  highContrast: boolean;
  screenReaderHints: boolean;
  keyboardShortcuts: boolean;
  autoUpdates: boolean;
  betaFeatures: boolean;
  experimentalFeatures: boolean;
}

export interface ProductItem {
  id: string;
  title: string;
  category: string;
  priceInr: number;
  description: string;
  photoEmoji: string;
  photoUrl?: string;
  videoUrl?: string;
  inStock: boolean;
}

export interface CartItem {
  productId: string;
  qty: number;
}

export interface ShopOrder {
  id: string;
  items: { title: string; qty: number; priceInr: number }[];
  totalInr: number;
  discountInr: number;
  couponCode?: string;
  status: 'placed' | 'packed' | 'shipped' | 'delivered' | 'refund_requested' | 'refunded';
  createdAtMs: number;
  invoiceNo: string;
}

export interface CrmCustomer {
  id: string;
  name: string;
  phone: string;
  label: 'VIP' | 'New' | 'Lead' | 'Repeat';
  note: string;
  ordersCount: number;
}

export interface BusinessAppointment {
  id: string;
  customerName: string;
  service: string;
  dateTime: string;
  status: 'confirmed' | 'completed' | 'cancelled';
}

export interface BusinessSettings {
  enabled: boolean;
  name: string;
  category: string;
  verifiedBadge: boolean;
  greetingMessage: string;
  awayMessage: string;
  quickReplies: { id: string; shortcut: string; text: string }[];
  catalog: ProductItem[];
  cart: CartItem[];
  orders: ShopOrder[];
  customers: CrmCustomer[];
  coupons: { code: string; percentOff: number; active: boolean }[];
  loyaltyPoints: number;
  appointments: BusinessAppointment[];
  broadcasts: { id: string; message: string; sentAtMs: number; recipients: number }[];
  botRules: { id: string; keyword: string; reply: string }[];
  adBudgetInr: number;
}

export interface PaymentTransaction {
  id: string;
  type: 'send' | 'receive' | 'request' | 'refund' | 'bill_split' | 'subscription' | 'gift';
  counterparty: string;
  amount: number;
  currency: string;
  note: string;
  status: 'completed' | 'pending' | 'requested' | 'refunded';
  atMs: number;
  refId: string;
}

export interface SplitBillEntry {
  id: string;
  title: string;
  totalAmount: number;
  members: string[];
  perPerson: number;
  settled: boolean;
  atMs: number;
}

export interface PaymentsState {
  upiId: string;
  paymentPin: string;
  merchantMode: boolean;
  currency: 'INR' | 'USD' | 'EUR' | 'AED';
  transactions: PaymentTransaction[];
  splitBills: SplitBillEntry[];
  paymentLinks: { id: string; label: string; amount: number; url: string }[];
}

export interface CustomAiBot {
  id: string;
  name: string;
  role: string;
  systemPrompt: string;
  active: boolean;
}

export interface SmartReminderItem {
  id: string;
  text: string;
  dueLabel: string;
  done: boolean;
  createdAtMs: number;
}

export interface KnowledgeNoteItem {
  id: string;
  title: string;
  content: string;
  createdAtMs: number;
}

export interface AiAutomationState {
  autoReplyEnabled: boolean;
  autoReplyTemplate: string;
  autoReplyRules: { id: string; trigger: string; response: string }[];
  customBots: CustomAiBot[];
  smartReminders: SmartReminderItem[];
  knowledgeNotes: KnowledgeNoteItem[];
}

export interface AudioRoomItem {
  id: string;
  title: string;
  topic: string;
  hostName: string;
  listeners: number;
  joined: boolean;
  live: boolean;
}

export interface SharedTaskItem {
  id: string;
  title: string;
  assignee: string;
  done: boolean;
  due?: string;
}

export interface SharedEventItem {
  id: string;
  title: string;
  dateTime: string;
  location: string;
}

export interface SosContactItem {
  id: string;
  name: string;
  phone: string;
}

export interface NextLevelState {
  liveLocationSharing: boolean;
  nearbyOptIn: boolean;
  nearbyGroupsOptIn: boolean;
  nearbyBusinessOptIn: boolean;
  walkieTalkieMode: boolean;
  audioRooms: AudioRoomItem[];
  sharedMusicTrack: string;
  sharedMusicPlaying: boolean;
  sharedDocText: string;
  sharedTasks: SharedTaskItem[];
  sharedEvents: SharedEventItem[];
  businessCardTagline: string;
  inAppBrowserUrl: string;
  sosContacts: SosContactItem[];
  suspiciousWarningEnabled: boolean;
  parentalControlsEnabled: boolean;
  parentalPin: string;
  parentalDailyLimitMin: number;
  parentalBlockPublicDiscovery: boolean;
  parentalBlockPayments: boolean;
  parentalBlockExternalLinks: boolean;
  parentalBlockUnknownCalls: boolean;
  parentalSafeWordFilter: boolean;
  parentalDailyUsageDate: string;
  parentalDailyUsedMin: number;
  parentalBonusMin: number;
  familyAccountNames: string[];
  reputationScore: number;
  creatorMode: boolean;
  creatorSubPriceInr: number;
  giftsSent: { id: string; gift: string; to: string; atMs: number }[];
  avatarStyle: 'classic' | 'pulse' | 'orbit' | 'glow';
  smartOrganizeMode: 'all' | 'unread' | 'priority' | 'groups' | 'business';
}

export interface MingleSuiteState {
  profile: ExtendedProfileSettings;
  notifications: NotificationSettings;
  storage: StorageSettings;
  appearance: AppearanceSettings;
  advanced: AdvancedSettings;
  business: BusinessSettings;
  payments: PaymentsState;
  ai: AiAutomationState;
  nextLevel: NextLevelState;
  recentSearches: string[];
}

export const DEFAULT_SUITE_STATE: MingleSuiteState = {
  profile: {
    coverColor: 'from-emerald-600 via-teal-600 to-cyan-700',
    coverUrl: '',
    bio: '',
    website: '',
    extraUsernames: [],
    dob: '',
    gender: '',
    region: 'India',
    language: 'English',
    profileTheme: 'emerald',
    profilePrivacy: 'public',
    verificationStatus: 'none',
    loginHistory: [],
    deactivated: false,
  },
  notifications: {
    allEnabled: true,
    messages: true,
    groups: true,
    channels: true,
    calls: true,
    missedCalls: true,
    contactJoined: false,
    birthdays: true,
    security: true,
    loginAlerts: true,
    deviceAlerts: true,
    mentions: true,
    replies: true,
    reactions: true,
    soundName: 'Chime',
    vibration: 'default',
    ledColor: '#1682FB',
    previewMode: 'full',
    lockScreenPrivacy: false,
    priority: 'normal',
    dndEnabled: false,
    dndStart: '22:00',
    dndEnd: '07:00',
    quietHoursEnabled: false,
    customCategories: [
      { id: 'cat_work', name: 'Work', muted: false },
      { id: 'cat_family', name: 'Family', muted: false },
    ],
    history: [],
    mutedChatIds: [],
  },
  storage: {
    uploadQuality: 'auto',
    downloadQuality: 'auto',
    dataSaver: false,
    lowDataMode: false,
    wifiOnlyDownloads: false,
    mobileDataAllowed: true,
    backgroundDataAllowed: true,
    autoDownloadLimitMb: 25,
    autoCleanupDays: 30,
    downloadLocation: 'Downloads/MingleWaveChat',
    cacheClearedAtMs: 0,
  },
  appearance: {
    themeMode: 'dark',
    accentColor: '#1682FB',
    fontFamily: 'default',
    appIcon: 'classic',
    splashStyle: 'wave',
    chatTheme: 'classic',
    emojiPack: 'native',
    animatedUi: true,
    layoutDensity: 'comfortable',
    compactNavBar: false,
    rtlEnabled: false,
    customHomeTitle: '',
    customNotifIcon: 'wave',
    profileLayout: 'card',
  },
  advanced: {
    autoLockMinutes: 5,
    batterySaver: false,
    backgroundActivity: true,
    proxyHost: '',
    proxyPort: '',
    fontScale: 1,
    reducedMotion: false,
    highContrast: false,
    screenReaderHints: true,
    keyboardShortcuts: true,
    autoUpdates: true,
    betaFeatures: false,
    experimentalFeatures: false,
  },
  business: {
    enabled: false,
    name: '',
    category: 'Retail & Services',
    verifiedBadge: false,
    greetingMessage: 'Hello! Thanks for messaging us. How can we help today?',
    awayMessage: 'We are currently away and will respond soon.',
    quickReplies: [
      { id: 'qr_1', shortcut: '/hi', text: 'Hello! Welcome to our store. How can I assist you?' },
      { id: 'qr_2', shortcut: '/price', text: 'Please share the product name and I will send the latest price.' },
    ],
    catalog: [
      {
        id: 'prod_1',
        title: 'Starter Digital Service Pack',
        category: 'Services',
        priceInr: 499,
        description: 'Custom setup, branding guidance, and priority chat support.',
        photoEmoji: '📦',
        inStock: true,
      },
      {
        id: 'prod_2',
        title: 'Premium Consulting Session',
        category: 'Consulting',
        priceInr: 999,
        description: '1-on-1 video strategy call with action summary.',
        photoEmoji: '🎯',
        inStock: true,
      },
    ],
    cart: [],
    orders: [],
    customers: [],
    coupons: [{ code: 'WELCOME10', percentOff: 10, active: true }],
    loyaltyPoints: 50,
    appointments: [],
    broadcasts: [],
    botRules: [
      { id: 'br_1', keyword: 'hours', reply: 'We are open Monday to Saturday, 9:00 AM - 8:00 PM.' },
    ],
    adBudgetInr: 0,
  },
  payments: {
    upiId: '',
    paymentPin: '',
    merchantMode: false,
    currency: 'INR',
    transactions: [],
    splitBills: [],
    paymentLinks: [],
  },
  ai: {
    autoReplyEnabled: false,
    autoReplyTemplate: 'Thanks for your message! I will reply shortly.',
    autoReplyRules: [],
    customBots: [
      {
        id: 'bot_support',
        name: 'Customer Helper',
        role: 'Customer Support',
        systemPrompt: 'Answer politely, keep responses under 3 sentences, and help resolve user issues.',
        active: true,
      },
    ],
    smartReminders: [],
    knowledgeNotes: [],
  },
  nextLevel: {
    liveLocationSharing: false,
    nearbyOptIn: false,
    nearbyGroupsOptIn: false,
    nearbyBusinessOptIn: false,
    walkieTalkieMode: false,
    audioRooms: [
      {
        id: 'room_tech',
        title: 'Tech & Creators Hangout',
        topic: 'Apps, AI & Design',
        hostName: 'Mingle Community',
        listeners: 18,
        joined: false,
        live: true,
      },
    ],
    sharedMusicTrack: 'Lo-Fi Calm Waves',
    sharedMusicPlaying: false,
    sharedDocText: '# Shared Notes\n- Write ideas together here.\n- Copy or export anytime.',
    sharedTasks: [],
    sharedEvents: [],
    businessCardTagline: 'Available on MingleWaveChat',
    inAppBrowserUrl: 'https://example.com',
    sosContacts: [],
    suspiciousWarningEnabled: true,
    parentalControlsEnabled: false,
    parentalPin: '',
    parentalDailyLimitMin: 120,
    parentalBlockPublicDiscovery: true,
    parentalBlockPayments: true,
    parentalBlockExternalLinks: true,
    parentalBlockUnknownCalls: true,
    parentalSafeWordFilter: true,
    parentalDailyUsageDate: '',
    parentalDailyUsedMin: 0,
    parentalBonusMin: 0,
    familyAccountNames: [],
    reputationScore: 100,
    creatorMode: false,
    creatorSubPriceInr: 99,
    giftsSent: [],
    avatarStyle: 'classic',
    smartOrganizeMode: 'all',
  },
  recentSearches: [],
};

function getSuiteKey(uid: string): string {
  return `mw_suite_v1_${uid || 'anon'}`;
}

export function loadSuiteState(uid: string): MingleSuiteState {
  if (typeof window === 'undefined') return DEFAULT_SUITE_STATE;
  try {
    const raw = window.localStorage.getItem(getSuiteKey(uid));
    if (!raw) return DEFAULT_SUITE_STATE;
    const p = JSON.parse(raw) as Partial<MingleSuiteState>;
    return {
      profile: { ...DEFAULT_SUITE_STATE.profile, ...(p.profile || {}) },
      notifications: { ...DEFAULT_SUITE_STATE.notifications, ...(p.notifications || {}) },
      storage: { ...DEFAULT_SUITE_STATE.storage, ...(p.storage || {}) },
      appearance: { ...DEFAULT_SUITE_STATE.appearance, ...(p.appearance || {}) },
      advanced: { ...DEFAULT_SUITE_STATE.advanced, ...(p.advanced || {}) },
      business: { ...DEFAULT_SUITE_STATE.business, ...(p.business || {}) },
      payments: { ...DEFAULT_SUITE_STATE.payments, ...(p.payments || {}) },
      ai: { ...DEFAULT_SUITE_STATE.ai, ...(p.ai || {}) },
      nextLevel: { ...DEFAULT_SUITE_STATE.nextLevel, ...(p.nextLevel || {}) },
      recentSearches: Array.isArray(p.recentSearches) ? p.recentSearches.slice(0, 12) : [],
    };
  } catch {
    return DEFAULT_SUITE_STATE;
  }
}

export function saveSuiteState(uid: string, state: MingleSuiteState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getSuiteKey(uid), JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export const FONT_STYLE_OPTIONS: {
  id: AppearanceSettings['fontFamily'];
  name: string;
  vibe: string;
  css: string;
}[] = [
  { id: 'default', name: 'Plus Jakarta Sans', vibe: 'Modern Clean', css: "'Plus Jakarta Sans', -apple-system, sans-serif" },
  { id: 'poppins', name: 'Poppins', vibe: 'Geometric Bold', css: "'Poppins', sans-serif" },
  { id: 'outfit', name: 'Outfit', vibe: 'Sleek Rounded', css: "'Outfit', sans-serif" },
  { id: 'sora', name: 'Sora', vibe: 'Futuristic', css: "'Sora', sans-serif" },
  { id: 'space_grotesk', name: 'Space Grotesk', vibe: 'Editorial Tech', css: "'Space Grotesk', sans-serif" },
  { id: 'nunito', name: 'Nunito', vibe: 'Soft Friendly', css: "'Nunito', sans-serif" },
  { id: 'playfair', name: 'Playfair Display', vibe: 'Luxury Serif', css: "'Playfair Display', Georgia, serif" },
  { id: 'lora', name: 'Lora', vibe: 'Classic Book', css: "'Lora', Georgia, serif" },
  { id: 'mono', name: 'JetBrains Mono', vibe: 'Developer Mono', css: "'JetBrains Mono', ui-monospace, monospace" },
  { id: 'caveat', name: 'Caveat', vibe: 'Handwritten', css: "'Caveat', cursive" },
];

export function applyAppearanceToDocument(
  appearance: AppearanceSettings,
  advanced: AdvancedSettings
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.style.setProperty('--mw-accent', appearance.accentColor || '#1682FB');
  root.dir = appearance.rtlEnabled ? 'rtl' : 'ltr';
  const fontMap: Record<AppearanceSettings['fontFamily'], string> = {
    default: "'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif",
    poppins: "'Poppins', sans-serif",
    outfit: "'Outfit', sans-serif",
    sora: "'Sora', sans-serif",
    space_grotesk: "'Space Grotesk', sans-serif",
    nunito: "'Nunito', sans-serif",
    playfair: "'Playfair Display', Georgia, serif",
    lora: "'Lora', Georgia, serif",
    inter: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    serif: "'Lora', Georgia, Cambria, 'Times New Roman', serif",
    mono: "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace",
    caveat: "'Caveat', cursive",
    rounded: "'Outfit', 'Nunito', system-ui, sans-serif",
  };
  root.style.setProperty('--mw-font', fontMap[appearance.fontFamily] || fontMap.default);
  root.dataset.mwFont = appearance.fontFamily || 'default';
  root.style.setProperty('--mw-scale', String(advanced.fontScale || 1));
  root.dataset.mwDensity = appearance.layoutDensity;
  root.dataset.mwAmoled = appearance.themeMode === 'amoled' ? 'true' : 'false';
  root.dataset.mwContrast = advanced.highContrast ? 'true' : 'false';
  root.dataset.mwReducedMotion = advanced.reducedMotion ? 'true' : 'false';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ACCENT_PRESETS: { name: string; color: string }[] = [
  { name: 'Wave Green', color: '#1682FB' },
  { name: 'Ocean Blue', color: '#0284C7' },
  { name: 'Royal Violet', color: '#7C3AED' },
  { name: 'Sunset Rose', color: '#E11D48' },
  { name: 'Amber Gold', color: '#D97706' },
  { name: 'Teal Mist', color: '#0F766E' },
];

export function calculateAgeFromDob(dob: string): number | null {
  const clean = (dob || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const birth = new Date(y, m - 1, d);
  if (
    birth.getFullYear() !== y ||
    birth.getMonth() !== m - 1 ||
    birth.getDate() !== d
  ) {
    return null;
  }
  const today = new Date();
  if (birth.getTime() > today.getTime()) return null;
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() - (m - 1);
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age -= 1;
  }
  return age >= 0 && age <= 125 ? age : null;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const SAFE_FILTER_WORDS = [
  'fuck',
  'shit',
  'bitch',
  'asshole',
  'bastard',
  'madarchod',
  'behenchod',
  'chutiya',
  'gaand',
  'harami',
  'kamina',
  'gandu',
  'porn',
  'nude',
  'xxx',
];

export function maskProfanity(text: string): string {
  if (!text) return text;
  let out = text;
  for (const w of SAFE_FILTER_WORDS) {
    const re = new RegExp(`\\b${w}\\w*\\b`, 'gi');
    out = out.replace(re, (m) => `${m[0]}${'*'.repeat(Math.max(2, m.length - 1))}`);
  }
  return out;
}

const PENDING_DOB_STORAGE_KEY = 'mw_pending_dob_parental_v1';

export interface PendingParentalSetup {
  dob: string;
  parentalApproved: boolean;
  parentPin?: string;
  guardianEmail?: string;
}

export function savePendingParentalSetup(setup: PendingParentalSetup): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PENDING_DOB_STORAGE_KEY, JSON.stringify(setup));
  } catch {
    // Ignore storage errors
  }
}

export function loadPendingParentalSetup(): PendingParentalSetup | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PENDING_DOB_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PendingParentalSetup>;
    if (!parsed.dob) return null;
    return {
      dob: parsed.dob,
      parentalApproved: Boolean(parsed.parentalApproved),
      parentPin: parsed.parentPin || undefined,
      guardianEmail: parsed.guardianEmail || undefined,
    };
  } catch {
    return null;
  }
}

export function clearPendingParentalSetup(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(PENDING_DOB_STORAGE_KEY);
  } catch {
    // Ignore
  }
}
