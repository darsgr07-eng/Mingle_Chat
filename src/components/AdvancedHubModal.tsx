import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Crown,
  Flame,
  FolderKanban,
  Globe2,
  GraduationCap,
  Inbox,
  KeyRound,
  Layers,
  Lock,
  MapPin,
  Mic,
  PhoneCall,
  Plus,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  Video,
  X,
} from 'lucide-react';
import { downloadJsonFile, type MingleFeatureState } from '../lib/features';
import type { ChatThread, UserAccount } from '../types/whatsapp';

export type PowerHubTab =
  | 'inbox'
  | 'media'
  | 'calls'
  | 'security'
  | 'social'
  | 'global';

interface HubTask {
  id: string;
  text: string;
  done: boolean;
  category: string;
}

interface HubRule {
  id: string;
  trigger: string;
  action: string;
  enabled: boolean;
}

interface HubContactMeta {
  id: string;
  name: string;
  nickname: string;
  label: 'VIP' | 'Work' | 'Family' | 'Friend';
  birthday: string;
  note: string;
}

interface HubState {
  // Inbox & Automation
  activeInboxFolder: string;
  customFolders: string[];
  autoArchiveDays: number;
  vacationReplyEnabled: boolean;
  vacationReplyText: string;
  greetingReplyEnabled: boolean;
  greetingReplyText: string;
  automationRules: HubRule[];
  // Media & Voice
  voiceSpeedProfile: string;
  voiceNoiseRemoval: boolean;
  autoChapters: boolean;
  videoWatermark: boolean;
  privateVaultLocked: boolean;
  allowMediaDownloads: boolean;
  portraitBlur: boolean;
  audioFolders: string[];
  // Calls & Contacts
  callForwardNumber: string;
  callWaitingEnabled: boolean;
  holdMusicEnabled: boolean;
  liveCaptionsEnabled: boolean;
  interpreterMode: boolean;
  lowBandwidthCalling: boolean;
  meetingAccessCode: string;
  meetingWaitingRoom: boolean;
  contactMeta: HubContactMeta[];
  // Location & Security
  liveLocationMinutes: number;
  liveLocationPaused: boolean;
  safeArrivalAlerts: boolean;
  privacyZoneRadiusM: number;
  sosNumber: string;
  loginAlerts: boolean;
  recoveryCodes: string[];
  // Gamification, Social, Study & Productivity
  xp: number;
  streakDays: number;
  lastClaimDate: string;
  journalEntry: string;
  studyFlashcards: { id: string; front: string; back: string }[];
  tasks: HubTask[];
  habits: { id: string; name: string; count: number }[];
  socialPosts: { id: string; author: string; text: string; likes: number; atMs: number }[];
  // Global, Multi-Device & Developer
  uiLanguage: string;
  displayCurrency: string;
  easyReadMode: boolean;
  dyslexiaFont: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
  devApiKey: string;
  webhookUrl: string;
  maintenanceMode: boolean;
  nextGenArCalls: boolean;
  nextGenSpatialAudio: boolean;
  nextGenAiReceptionist: boolean;
}

const DEFAULT_HUB_STATE: HubState = {
  activeInboxFolder: 'Unified',
  customFolders: ['VIP', 'Work', 'Family', 'Orders'],
  autoArchiveDays: 30,
  vacationReplyEnabled: false,
  vacationReplyText: 'I am away right now and will reply soon.',
  greetingReplyEnabled: false,
  greetingReplyText: 'Thanks for messaging! How can I help you today?',
  automationRules: [
    { id: 'r1', trigger: 'price', action: 'Auto-reply with catalog & quote info', enabled: true },
    { id: 'r2', trigger: 'urgent', action: 'Tag as Priority & alert immediately', enabled: true },
  ],
  voiceSpeedProfile: '1.25x',
  voiceNoiseRemoval: true,
  autoChapters: true,
  videoWatermark: false,
  privateVaultLocked: true,
  allowMediaDownloads: true,
  portraitBlur: true,
  audioFolders: ['Voice Notes', 'Meetings', 'Ideas'],
  callForwardNumber: '',
  callWaitingEnabled: true,
  holdMusicEnabled: true,
  liveCaptionsEnabled: true,
  interpreterMode: false,
  lowBandwidthCalling: false,
  meetingAccessCode: 'MW-' + String(1000 + Math.floor(Math.random() * 9000)),
  meetingWaitingRoom: true,
  contactMeta: [],
  liveLocationMinutes: 30,
  liveLocationPaused: false,
  safeArrivalAlerts: true,
  privacyZoneRadiusM: 250,
  sosNumber: '',
  loginAlerts: true,
  recoveryCodes: [],
  xp: 240,
  streakDays: 3,
  lastClaimDate: '',
  journalEntry: '',
  studyFlashcards: [
    { id: 'fc1', front: 'E2EE', back: 'End-to-End Encryption keeps chats private.' },
  ],
  tasks: [],
  habits: [
    { id: 'h1', name: 'Read 15 mins', count: 2 },
    { id: 'h2', name: 'Hydrate', count: 5 },
  ],
  socialPosts: [],
  uiLanguage: 'English',
  displayCurrency: 'INR',
  easyReadMode: false,
  dyslexiaFont: false,
  highContrast: false,
  reducedMotion: false,
  devApiKey: '',
  webhookUrl: '',
  maintenanceMode: false,
  nextGenArCalls: false,
  nextGenSpatialAudio: true,
  nextGenAiReceptionist: false,
};

function loadHubState(uid: string): HubState {
  try {
    const raw = window.localStorage.getItem(`mw_power_hub_v1_${uid || 'anon'}`);
    if (!raw) return DEFAULT_HUB_STATE;
    const parsed = JSON.parse(raw) as Partial<HubState>;
    return { ...DEFAULT_HUB_STATE, ...parsed };
  } catch {
    return DEFAULT_HUB_STATE;
  }
}

interface AdvancedHubModalProps {
  initialTab?: PowerHubTab;
  account: UserAccount | null;
  chats: ChatThread[];
  features: MingleFeatureState;
  isPremium: boolean;
  onUpdateFeatures: (updater: (prev: MingleFeatureState) => MingleFeatureState) => void;
  onOpenPremium: () => void;
  onClose: () => void;
}

const HUB_TABS: {
  id: PowerHubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'inbox', label: 'Inbox & Auto', icon: Inbox },
  { id: 'media', label: 'Voice & Media', icon: Mic },
  { id: 'calls', label: 'Calls & Contacts', icon: PhoneCall },
  { id: 'security', label: 'Location & Sec', icon: ShieldCheck },
  { id: 'social', label: 'Social & Study', icon: Trophy },
  { id: 'global', label: 'Global & Lab', icon: Globe2 },
];

const INBOX_FOLDERS = [
  'Unified',
  'Priority',
  'VIP',
  'Important',
  'Unknown',
  'Business',
  'Personal',
  'Groups',
  'Unread',
  'Unanswered',
  'Scheduled',
  'Drafts',
  'Spam',
  'Archived',
];

const GLOBAL_LANGUAGES = [
  'English', 'Hindi', 'Urdu', 'Kashmiri', 'Arabic', 'Spanish', 'French', 'German',
  'Portuguese', 'Russian', 'Chinese', 'Japanese', 'Korean', 'Turkish', 'Italian',
  'Bengali', 'Punjabi', 'Tamil', 'Telugu', 'Marathi', 'Gujarati', 'Malayalam',
];

const PHISHING_PATTERNS = [/bit\.ly/i, /tinyurl/i, /free-gift/i, /claim-prize/i, /login-verify/i, /kyc-update/i];

export const AdvancedHubModal: React.FC<AdvancedHubModalProps> = ({
  initialTab = 'inbox',
  account,
  chats,
  features,
  isPremium,
  onUpdateFeatures,
  onOpenPremium,
  onClose,
}) => {
  const uid = account?.uid || 'anon';
  const [tab, setTab] = useState<PowerHubTab>(initialTab);
  const [hub, setHub] = useState<HubState>(() => loadHubState(uid));
  const [query, setQuery] = useState('');
  const [toast, setToast] = useState('');

  // Inputs
  const [folderInput, setFolderInput] = useState('');
  const [ruleTrigger, setRuleTrigger] = useState('');
  const [ruleAction, setRuleAction] = useState('');
  const [audioFolderInput, setAudioFolderInput] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactNick, setContactNick] = useState('');
  const [contactLabel, setContactLabel] = useState<HubContactMeta['label']>('VIP');
  const [contactBday, setContactBday] = useState('');
  const [urlCheck, setUrlCheck] = useState('');
  const [urlResult, setUrlResult] = useState('');
  const [taskInput, setTaskInput] = useState('');
  const [postInput, setPostInput] = useState('');
  const [cardFront, setCardFront] = useState('');
  const [cardBack, setCardBack] = useState('');
  const [flippedCardId, setFlippedCardId] = useState<string | null>(null);

  // Pomodoro Timer
  const [pomoSec, setPomoSec] = useState(25 * 60);
  const [pomoRunning, setPomoRunning] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(`mw_power_hub_v1_${uid}`, JSON.stringify(hub));
    } catch {
      // Ignore storage quota issues
    }
  }, [hub, uid]);

  useEffect(() => {
    if (!pomoRunning) return;
    const t = window.setInterval(() => {
      setPomoSec((s) => {
        if (s <= 1) {
          setPomoRunning(false);
          return 25 * 60;
        }
        return s - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [pomoRunning]);

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2500);
  };

  const requirePro = (label: string): boolean => {
    if (isPremium) return true;
    flash(`${label} requires Premium — opening plans.`);
    onOpenPremium();
    return false;
  };

  const update = (patch: Partial<HubState>) =>
    setHub((prev) => ({ ...prev, ...patch }));

  const securityScore = useMemo(() => {
    let score = 45;
    if (features.twoStepEnabled && features.twoStepPin) score += 15;
    if (features.appPasscode) score += 10;
    if (features.autoBlockSpam) score += 10;
    if (hub.loginAlerts) score += 10;
    if (hub.recoveryCodes.length > 0) score += 10;
    return Math.min(100, score);
  }, [features, hub.loginAlerts, hub.recoveryCodes.length]);

  const level = Math.floor(hub.xp / 100) + 1;
  const unreadCount = chats.reduce((acc, c) => acc + (c.unreadCount || 0), 0);
  const groupCount = chats.filter((c) => c.type === 'group' || c.type === 'community').length;
  const archivedCount = chats.filter((c) => c.archivedBy.includes(uid)).length;

  const worldClocks = [
    { city: 'Srinagar / Delhi', tz: 'Asia/Kolkata' },
    { city: 'Dubai', tz: 'Asia/Dubai' },
    { city: 'London', tz: 'Europe/London' },
    { city: 'New York', tz: 'America/New_York' },
  ];

  const handleClaimDaily = () => {
    const today = new Date().toISOString().slice(0, 10);
    if (hub.lastClaimDate === today) {
      flash('Daily reward already claimed today.');
      return;
    }
    setHub((p) => ({
      ...p,
      xp: p.xp + 50,
      streakDays: p.streakDays + 1,
      lastClaimDate: today,
    }));
    flash('+50 XP Daily Reward claimed!');
  };

  const handleGenerateCodes = () => {
    if (!requirePro('Recovery Codes')) return;
    const codes = Array.from({ length: 6 }, () =>
      Math.random().toString(36).slice(2, 6).toUpperCase() +
      '-' +
      Math.random().toString(36).slice(2, 6).toUpperCase()
    );
    update({ recoveryCodes: codes });
    flash('Generated 6 backup recovery codes.');
  };

  const handleCheckUrl = () => {
    const raw = urlCheck.trim();
    if (!raw) return;
    const risky = PHISHING_PATTERNS.some((p) => p.test(raw)) || raw.startsWith('http://');
    setUrlResult(
      risky
        ? 'Warning: Suspicious or unencrypted URL detected. Avoid entering passwords.'
        : 'Looks safe: HTTPS connection with no common phishing signature.'
    );
  };

  const handleSwitch = (
    label: string,
    checked: boolean,
    onToggle: () => void,
    pro = false
  ) => (
    <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between gap-3">
      <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
        <span className="text-xs font-semibold">{label}</span>
        {pro && (
          <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-600 dark:text-amber-300 text-[9px] font-bold uppercase">
            <Crown className="w-2.5 h-2.5" />
            <span>{isPremium ? 'PRO' : 'Premium'}</span>
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={() => {
          if (pro && !requirePro(label)) return;
          onToggle();
        }}
        className={`w-10 h-5.5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
          checked && (!pro || isPremium)
            ? 'bg-[#1682FB] justify-end'
            : 'bg-[#CBD5E1] dark:bg-[#2B3750] justify-start'
        }`}
      >
        <span className="w-4.5 h-4.5 rounded-full bg-white shadow-xs block" />
      </button>
    </div>
  );

  const qMatch = (label: string) =>
    !query.trim() || label.toLowerCase().includes(query.toLowerCase());

  return (
    <div className="fixed inset-0 z-[65] flex items-center justify-center p-2 sm:p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-4xl h-[90vh] max-h-[820px] rounded-3xl bg-white dark:bg-[#0B1220] text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#1668C7] via-[#1B7CE8] to-[#1682FB] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5 text-amber-300 fill-amber-300" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold truncate">
                  Pro Power Hub
                </h2>
                <span className="px-2 py-0.5 rounded-full bg-amber-400/25 text-amber-200 text-[10px] font-bold uppercase">
                  {isPremium ? 'PRO Active' : 'Free · Upgrade for Pro'}
                </span>
              </div>
              <p className="text-[11px] text-white/80 truncate">
                Inbox, automation, voice studio, call pro, security, study, social & labs
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close Pro Power Hub"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search + Tabs */}
        <div className="px-4 pt-3 pb-2 border-b border-black/10 dark:border-white/10 space-y-2.5 shrink-0">
          <div className="relative">
            <Search className="w-4 h-4 text-[#7C92AD] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tools (e.g., auto-reply, watermark, captions, SOS, API...)"
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] text-xs focus:outline-none focus:ring-1 focus:ring-[#1682FB]"
            />
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {HUB_TABS.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition-colors ${
                    active
                      ? 'bg-[#1682FB] text-white'
                      : 'bg-[#EFF3F8] dark:bg-[#17212B] text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/5 dark:hover:bg-white/5'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Toast */}
        {toast && (
          <div className="mx-4 mt-2.5 px-3 py-2 rounded-xl bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] text-xs font-semibold flex items-center gap-2 shrink-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{toast}</span>
          </div>
        )}

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* TAB 1: INBOX & AUTOMATION */}
          {tab === 'inbox' && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-[#657A94] flex items-center gap-1.5">
                    <FolderKanban className="w-3.5 h-3.5 text-[#1682FB]" />
                    <span>Smart Inbox Folders</span>
                  </h3>
                  <span className="text-[11px] text-[#657A94]">
                    {unreadCount} unread · {groupCount} groups · {archivedCount} archived
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {[...INBOX_FOLDERS, ...hub.customFolders].map((folder) => (
                    <button
                      key={folder}
                      type="button"
                      onClick={() => {
                        update({ activeInboxFolder: folder });
                        flash(`Switched inbox view to "${folder}".`);
                      }}
                      className={`px-3 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                        hub.activeInboxFolder === folder
                          ? 'bg-[#1682FB] text-white'
                          : 'bg-[#EFF3F8] dark:bg-[#17212B] text-[#4D627B] dark:text-[#9DB2CB]'
                      }`}
                    >
                      {folder}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <input
                    value={folderInput}
                    onChange={(e) => setFolderInput(e.target.value)}
                    placeholder="Add custom folder (e.g., Clients)"
                    className="flex-1 px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!folderInput.trim()) return;
                      update({
                        customFolders: Array.from(
                          new Set([...hub.customFolders, folderInput.trim()])
                        ),
                      });
                      setFolderInput('');
                      flash('Custom folder created.');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                {qMatch('Golden Crown Badge on Chats') &&
                  handleSwitch(
                    'Show Golden Crown on Chats',
                    features.showGoldenCrown,
                    () =>
                      onUpdateFeatures((p) => ({
                        ...p,
                        showGoldenCrown: !p.showGoldenCrown,
                      })),
                    true
                  )}
                {qMatch('Undo Send') &&
                  handleSwitch(
                    'Undo Send (5s Cancel Window)',
                    features.undoSendEnabled,
                    () =>
                      onUpdateFeatures((p) => ({
                        ...p,
                        undoSendEnabled: !p.undoSendEnabled,
                      })),
                    false
                  )}
                {qMatch('Vacation Auto Reply') &&
                  handleSwitch(
                    'Vacation Auto-Reply',
                    hub.vacationReplyEnabled,
                    () => update({ vacationReplyEnabled: !hub.vacationReplyEnabled }),
                    true
                  )}
                {qMatch('Greeting Auto Reply') &&
                  handleSwitch(
                    'Automatic Greeting Message',
                    hub.greetingReplyEnabled,
                    () => update({ greetingReplyEnabled: !hub.greetingReplyEnabled }),
                    true
                  )}
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold flex items-center gap-1.5">
                    <Bot className="w-4 h-4 text-[#1682FB]" />
                    <span>Keyword Automation Workflows</span>
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-600 dark:text-amber-300 text-[9px] font-bold uppercase">
                      Premium
                    </span>
                  </h3>
                </div>
                <div className="grid sm:grid-cols-3 gap-2">
                  <input
                    value={ruleTrigger}
                    onChange={(e) => setRuleTrigger(e.target.value)}
                    placeholder="Keyword (e.g., invoice)"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  />
                  <input
                    value={ruleAction}
                    onChange={(e) => setRuleAction(e.target.value)}
                    placeholder="Auto-action / reply"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs sm:col-span-2"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!requirePro('Automation Workflows')) return;
                    if (!ruleTrigger.trim() || !ruleAction.trim()) return;
                    update({
                      automationRules: [
                        {
                          id: `r_${Date.now()}`,
                          trigger: ruleTrigger.trim(),
                          action: ruleAction.trim(),
                          enabled: true,
                        },
                        ...hub.automationRules,
                      ],
                    });
                    setRuleTrigger('');
                    setRuleAction('');
                    flash('Automation rule added.');
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                >
                  Save Rule
                </button>
                <div className="space-y-1.5">
                  {hub.automationRules.map((rule) => (
                    <div
                      key={rule.id}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-[#1682FB]">#{rule.trigger}</span>
                        <span className="mx-1.5 text-[#7C92AD]">→</span>
                        <span className="truncate">{rule.action}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          update({
                            automationRules: hub.automationRules.filter((r) => r.id !== rule.id),
                          })
                        }
                        className="p-1 text-red-500 hover:bg-red-500/10 rounded-lg cursor-pointer shrink-0"
                        aria-label="Delete rule"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold">Auto-Archive Inactive Chats & Reminders</div>
                  <div className="text-[11px] text-[#657A94]">
                    {features.messageReminders.length} saved message reminder(s) · Cleanup threshold: {hub.autoArchiveDays} days
                  </div>
                </div>
                <select
                  value={hub.autoArchiveDays}
                  onChange={(e) => update({ autoArchiveDays: Number(e.target.value) })}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0B1220] text-xs font-semibold"
                >
                  {[7, 14, 30, 60, 90].map((d) => (
                    <option key={d} value={d}>{d} days</option>
                  ))}
                </select>
              </div>
            </>
          )}

          {/* TAB 2: VOICE & MEDIA */}
          {tab === 'media' && (
            <>
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Mic className="w-4 h-4 text-[#1682FB]" />
                  <span>Voice Playback Speed Profile</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {['0.75x', '1.0x', '1.25x', '1.5x', '2.0x', '2.5x'].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => update({ voiceSpeedProfile: spd })}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold cursor-pointer ${
                        hub.voiceSpeedProfile === spd
                          ? 'bg-[#1682FB] text-white'
                          : 'bg-white dark:bg-[#0B1220]'
                      }`}
                    >
                      {spd}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                {handleSwitch('Voice Noise Removal', hub.voiceNoiseRemoval, () =>
                  update({ voiceNoiseRemoval: !hub.voiceNoiseRemoval }), true
                )}
                {handleSwitch('Auto Audio Chapters & Summary', hub.autoChapters, () =>
                  update({ autoChapters: !hub.autoChapters }), true
                )}
                {handleSwitch('Private Media Vault Lock', hub.privateVaultLocked, () =>
                  update({ privateVaultLocked: !hub.privateVaultLocked }), true
                )}
                {handleSwitch('Media Watermark Controls', hub.videoWatermark, () =>
                  update({ videoWatermark: !hub.videoWatermark }), true
                )}
                {handleSwitch('Allow Shared Media Downloads', hub.allowMediaDownloads, () =>
                  update({ allowMediaDownloads: !hub.allowMediaDownloads }), false
                )}
                {handleSwitch('Video Portrait Blur & Stabilization', hub.portraitBlur, () =>
                  update({ portraitBlur: !hub.portraitBlur }), true
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <Video className="w-4 h-4 text-[#1682FB]" />
                  <span>Audio Notes Library Folders</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {hub.audioFolders.map((f) => (
                    <span
                      key={f}
                      className="px-3 py-1 rounded-full bg-white dark:bg-[#0B1220] text-xs font-semibold"
                    >
                      {f}
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={audioFolderInput}
                    onChange={(e) => setAudioFolderInput(e.target.value)}
                    placeholder="New audio folder..."
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!audioFolderInput.trim()) return;
                      update({ audioFolders: [...hub.audioFolders, audioFolderInput.trim()] });
                      setAudioFolderInput('');
                      flash('Audio folder added.');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                  >
                    Create
                  </button>
                </div>
              </div>
            </>
          )}

          {/* TAB 3: CALLS & CONTACTS PRO */}
          {tab === 'calls' && (
            <>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {handleSwitch('Call Waiting Queue', hub.callWaitingEnabled, () =>
                  update({ callWaitingEnabled: !hub.callWaitingEnabled }), false
                )}
                {handleSwitch('Call Hold Music', hub.holdMusicEnabled, () =>
                  update({ holdMusicEnabled: !hub.holdMusicEnabled }), true
                )}
                {handleSwitch('Live Call Captions & Subtitles', hub.liveCaptionsEnabled, () =>
                  update({ liveCaptionsEnabled: !hub.liveCaptionsEnabled }), true
                )}
                {handleSwitch('Real-Time Interpreter Mode', hub.interpreterMode, () =>
                  update({ interpreterMode: !hub.interpreterMode }), true
                )}
                {handleSwitch('Low-Bandwidth Calling Fallback', hub.lowBandwidthCalling, () =>
                  update({ lowBandwidthCalling: !hub.lowBandwidthCalling }), false
                )}
                {handleSwitch('Meeting Waiting Room', hub.meetingWaitingRoom, () =>
                  update({ meetingWaitingRoom: !hub.meetingWaitingRoom }), true
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] grid sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase text-[#657A94]">
                    Call Forwarding Number (Pro)
                  </label>
                  <input
                    value={hub.callForwardNumber}
                    onChange={(e) => update({ callForwardNumber: e.target.value })}
                    placeholder="+91 98XXXXXX00"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase text-[#657A94]">
                    Meeting Access Code
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={hub.meetingAccessCode}
                      readOnly
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs font-mono font-bold"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(hub.meetingAccessCode).catch(() => undefined);
                        flash('Meeting access code copied!');
                      }}
                      className="px-3 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
                <h3 className="text-xs font-bold flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-[#1682FB]" />
                  <span>Contact Nicknames, Labels & Birthdays</span>
                </h3>
                <div className="grid sm:grid-cols-4 gap-2">
                  <input
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder="Contact name"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  />
                  <input
                    value={contactNick}
                    onChange={(e) => setContactNick(e.target.value)}
                    placeholder="Nickname"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  />
                  <select
                    value={contactLabel}
                    onChange={(e) => setContactLabel(e.target.value as HubContactMeta['label'])}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  >
                    {(['VIP', 'Work', 'Family', 'Friend'] as const).map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                  <input
                    type="date"
                    value={contactBday}
                    onChange={(e) => setContactBday(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!contactName.trim()) return;
                    update({
                      contactMeta: [
                        {
                          id: `cm_${Date.now()}`,
                          name: contactName.trim(),
                          nickname: contactNick.trim() || contactName.trim(),
                          label: contactLabel,
                          birthday: contactBday,
                          note: '',
                        },
                        ...hub.contactMeta,
                      ],
                    });
                    setContactName('');
                    setContactNick('');
                    setContactBday('');
                    flash('Contact profile saved.');
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                >
                  Save Contact Tag
                </button>
                <div className="space-y-1.5">
                  {hub.contactMeta.map((c) => (
                    <div
                      key={c.id}
                      className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold">{c.nickname}</span>
                        <span className="text-[#657A94] ml-1.5">({c.name})</span>
                        <span className="ml-2 px-1.5 py-0.5 rounded-full bg-[#1682FB]/15 text-[#1682FB] text-[10px] font-bold">
                          {c.label}
                        </span>
                        {c.birthday && (
                          <span className="ml-2 text-[#657A94]">🎂 {c.birthday}</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          update({ contactMeta: hub.contactMeta.filter((x) => x.id !== c.id) })
                        }
                        className="p-1 text-red-500 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* TAB 4: LOCATION & SECURITY */}
          {tab === 'security' && (
            <>
              <div className="p-4 rounded-2xl bg-gradient-to-r from-[#1668C7]/15 to-[#1682FB]/5 border border-[#1682FB]/25 flex items-center justify-between gap-3">
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-[#1668C7] dark:text-[#2AABEE]">
                    Account Security Score
                  </div>
                  <div className="text-2xl font-extrabold tabular-nums mt-0.5">
                    {securityScore} / 100
                  </div>
                  <div className="text-[11px] text-[#657A94]">
                    Enable 2-Step PIN, App Lock & Recovery Codes to reach 100%.
                  </div>
                </div>
                <ShieldCheck className="w-10 h-10 text-[#1682FB] shrink-0" />
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                {handleSwitch('Login Location Alerts', hub.loginAlerts, () =>
                  update({ loginAlerts: !hub.loginAlerts }), false
                )}
                {handleSwitch('Safe Arrival Notifications', hub.safeArrivalAlerts, () =>
                  update({ safeArrivalAlerts: !hub.safeArrivalAlerts }), true
                )}
                {handleSwitch('Pause Live Location Sharing', hub.liveLocationPaused, () =>
                  update({ liveLocationPaused: !hub.liveLocationPaused }), false
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#1682FB]" />
                  <span>Live Location Timer & Privacy Zone</span>
                </div>
                <div className="grid sm:grid-cols-3 gap-2">
                  <select
                    value={hub.liveLocationMinutes}
                    onChange={(e) => update({ liveLocationMinutes: Number(e.target.value) })}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs font-semibold"
                  >
                    <option value={15}>15 minutes</option>
                    <option value={30}>30 minutes</option>
                    <option value={60}>1 hour</option>
                    <option value={480}>8 hours</option>
                  </select>
                  <select
                    value={hub.privacyZoneRadiusM}
                    onChange={(e) => update({ privacyZoneRadiusM: Number(e.target.value) })}
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs font-semibold"
                  >
                    <option value={100}>100m Privacy Zone</option>
                    <option value={250}>250m Privacy Zone</option>
                    <option value={500}>500m Privacy Zone</option>
                    <option value={1000}>1km Privacy Zone</option>
                  </select>
                  <input
                    value={hub.sosNumber}
                    onChange={(e) => update({ sosNumber: e.target.value })}
                    placeholder="Emergency SOS phone"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  />
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-amber-500" />
                  <span>Phishing URL & Link Scanner</span>
                </div>
                <div className="flex gap-2">
                  <input
                    value={urlCheck}
                    onChange={(e) => setUrlCheck(e.target.value)}
                    placeholder="Paste any suspicious link to scan..."
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleCheckUrl}
                    className="px-3.5 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                  >
                    Scan
                  </button>
                </div>
                {urlResult && (
                  <p className={`text-xs font-semibold ${urlResult.startsWith('Warning') ? 'text-red-500' : 'text-[#1682FB]'}`}>
                    {urlResult}
                  </p>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-[#1682FB]" />
                    <span>Secure Account Recovery Codes (Pro)</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleGenerateCodes}
                    className="px-3 py-1.5 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                  >
                    Generate
                  </button>
                </div>
                {hub.recoveryCodes.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {hub.recoveryCodes.map((code) => (
                      <code
                        key={code}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0B1220] text-xs font-mono text-center font-bold"
                      >
                        {code}
                      </code>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* TAB 5: SOCIAL, COMMUNITY, STUDY & PRODUCTIVITY */}
          {tab === 'social' && (
            <>
              <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-transparent border border-amber-500/25 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="w-11 h-11 rounded-2xl bg-amber-500/20 text-amber-600 dark:text-amber-300 flex items-center justify-center">
                    <Award className="w-6 h-6" />
                  </span>
                  <div>
                    <div className="text-sm font-extrabold flex items-center gap-1.5">
                      <span>Level {level} · {hub.xp} XP</span>
                      <span className="inline-flex items-center gap-0.5 text-xs text-orange-500">
                        <Flame className="w-3.5 h-3.5" />
                        <span>{hub.streakDays}d</span>
                      </span>
                    </div>
                    <div className="text-[11px] text-[#657A94]">
                      Community reputation & daily challenge streaks
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleClaimDaily}
                  className="px-3.5 py-2 rounded-xl bg-amber-500 text-white text-xs font-bold cursor-pointer"
                >
                  Claim +50 XP
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {/* Personal Task Manager */}
                <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <Check className="w-4 h-4 text-[#1682FB]" />
                    <span>Personal Tasks & Planner</span>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      value={taskInput}
                      onChange={(e) => setTaskInput(e.target.value)}
                      placeholder="Add task..."
                      className="flex-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!taskInput.trim()) return;
                        update({
                          tasks: [
                            { id: `t_${Date.now()}`, text: taskInput.trim(), done: false, category: 'Personal' },
                            ...hub.tasks,
                          ],
                          xp: hub.xp + 5,
                        });
                        setTaskInput('');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                    >
                      Add
                    </button>
                  </div>
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {hub.tasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() =>
                          update({
                            tasks: hub.tasks.map((x) =>
                              x.id === t.id ? { ...x, done: !x.done } : x
                            ),
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#0B1220] text-xs text-left flex items-center gap-2 cursor-pointer"
                      >
                        <CheckCircle2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            t.done ? 'text-[#1682FB]' : 'text-[#7C92AD]'
                          }`}
                        />
                        <span className={t.done ? 'line-through opacity-60' : ''}>{t.text}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Focus Mode Pomodoro */}
                <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] flex flex-col items-center justify-center gap-2 text-center">
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-[#1682FB]" />
                    <span>Focus Mode · Pomodoro Timer</span>
                  </div>
                  <div className="text-3xl font-extrabold font-mono tabular-nums text-[#1682FB]">
                    {String(Math.floor(pomoSec / 60)).padStart(2, '0')}:
                    {String(pomoSec % 60).padStart(2, '0')}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPomoRunning((v) => !v)}
                      className="px-4 py-1.5 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                    >
                      {pomoRunning ? 'Pause' : 'Start'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPomoRunning(false);
                        setPomoSec(25 * 60);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0B1220] text-xs font-semibold cursor-pointer"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              </div>

              {/* Flashcards */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-[#1682FB]" />
                  <span>Study Flashcards & Learning Hub</span>
                </div>
                <div className="grid sm:grid-cols-3 gap-2">
                  <input
                    value={cardFront}
                    onChange={(e) => setCardFront(e.target.value)}
                    placeholder="Question / Term"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  />
                  <input
                    value={cardBack}
                    onChange={(e) => setCardBack(e.target.value)}
                    placeholder="Answer / Definition"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!cardFront.trim() || !cardBack.trim()) return;
                      update({
                        studyFlashcards: [
                          { id: `fc_${Date.now()}`, front: cardFront.trim(), back: cardBack.trim() },
                          ...hub.studyFlashcards,
                        ],
                      });
                      setCardFront('');
                      setCardBack('');
                      flash('Flashcard saved.');
                    }}
                    className="px-3 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                  >
                    Add Card
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {hub.studyFlashcards.map((fc) => {
                    const flipped = flippedCardId === fc.id;
                    return (
                      <button
                        key={fc.id}
                        type="button"
                        onClick={() => setFlippedCardId(flipped ? null : fc.id)}
                        className="px-3.5 py-2 rounded-xl bg-white dark:bg-[#0B1220] border border-black/10 dark:border-white/10 text-xs font-semibold cursor-pointer"
                      >
                        {flipped ? fc.back : fc.front}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Public Post Draft */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <BookOpen className="w-4 h-4 text-[#1682FB]" />
                  <span>Social Feed & Creator Notes</span>
                </div>
                <div className="flex gap-2">
                  <input
                    value={postInput}
                    onChange={(e) => setPostInput(e.target.value)}
                    placeholder="Share a quick creator update..."
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!postInput.trim()) return;
                      update({
                        socialPosts: [
                          {
                            id: `sp_${Date.now()}`,
                            author: account?.displayName || 'Me',
                            text: postInput.trim(),
                            likes: 1,
                            atMs: Date.now(),
                          },
                          ...hub.socialPosts,
                        ],
                        xp: hub.xp + 10,
                      });
                      setPostInput('');
                      flash('Post saved to your feed (+10 XP).');
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                  >
                    Post
                  </button>
                </div>
              </div>
            </>
          )}

          {/* TAB 6: GLOBAL, ACCESSIBILITY, DEVICES, DEV API & NEXT-GEN LAB */}
          {tab === 'global' && (
            <>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
                {worldClocks.map((c) => (
                  <div
                    key={c.city}
                    className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] text-center"
                  >
                    <div className="text-[10.5px] font-semibold text-[#657A94]">{c.city}</div>
                    <div className="text-sm font-extrabold tabular-nums mt-0.5">
                      {new Intl.DateTimeFormat('en-US', {
                        timeZone: c.tz,
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date())}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-1.5">
                  <label className="text-[11px] font-bold uppercase text-[#657A94]">
                    Global Interface Language
                  </label>
                  <select
                    value={hub.uiLanguage}
                    onChange={(e) => {
                      update({ uiLanguage: e.target.value });
                      flash(`Language preference set to ${e.target.value}.`);
                    }}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs font-semibold"
                  >
                    {GLOBAL_LANGUAGES.map((l) => (
                      <option key={l} value={l}>{l}</option>
                    ))}
                  </select>
                </div>
                <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-1.5">
                  <label className="text-[11px] font-bold uppercase text-[#657A94]">
                    Display Currency
                  </label>
                  <select
                    value={hub.displayCurrency}
                    onChange={(e) => update({ displayCurrency: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs font-semibold"
                  >
                    {['INR', 'USD', 'EUR', 'GBP', 'AED', 'SAR'].map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-2.5">
                {handleSwitch('Easy Reading Mode', hub.easyReadMode, () =>
                  update({ easyReadMode: !hub.easyReadMode }), false
                )}
                {handleSwitch('Dyslexia-Friendly Fonts', hub.dyslexiaFont, () =>
                  update({ dyslexiaFont: !hub.dyslexiaFont }), false
                )}
                {handleSwitch('High Contrast Theme', hub.highContrast, () =>
                  update({ highContrast: !hub.highContrast }), false
                )}
                {handleSwitch('Reduced Motion', hub.reducedMotion, () =>
                  update({ reducedMotion: !hub.reducedMotion }), false
                )}
                {handleSwitch('AR Video Calling (Lab)', hub.nextGenArCalls, () =>
                  update({ nextGenArCalls: !hub.nextGenArCalls }), true
                )}
                {handleSwitch('Spatial Audio Conversations (Lab)', hub.nextGenSpatialAudio, () =>
                  update({ nextGenSpatialAudio: !hub.nextGenSpatialAudio }), true
                )}
                {handleSwitch('AI Virtual Receptionist (Lab)', hub.nextGenAiReceptionist, () =>
                  update({ nextGenAiReceptionist: !hub.nextGenAiReceptionist }), true
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold flex items-center gap-1.5">
                    <Code2 className="w-4 h-4 text-[#1682FB]" />
                    <span>Developer API Keys & Webhooks (Pro)</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!requirePro('Developer API')) return;
                      update({
                        devApiKey: `mw_live_${Math.random().toString(36).slice(2, 14)}${Math.random().toString(36).slice(2, 10)}`,
                      });
                      flash('New API key generated.');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                  >
                    Generate Key
                  </button>
                </div>
                {hub.devApiKey && (
                  <code className="block px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs font-mono break-all">
                    {hub.devApiKey}
                  </code>
                )}
                <input
                  value={hub.webhookUrl}
                  onChange={(e) => update({ webhookUrl: e.target.value })}
                  placeholder="https://your-server.com/webhook"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#0B1220] text-xs"
                />
              </div>

              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-[#1682FB]" />
                  <span>
                    <strong>{chats.length}</strong> chats synced · <Activity className="w-3.5 h-3.5 inline text-[#1682FB]" /> Multi-device ready
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadJsonFile('minglewavechat-power-hub.json', hub);
                      flash('Power Hub settings exported.');
                    }}
                    className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#0B1220] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Export</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => flash('QR Device Handoff ready in Linked Devices.')}
                    className="px-3 py-1.5 rounded-xl bg-[#1682FB] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Link Device</span>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 border-t border-black/10 dark:border-white/10 bg-[#F4F7FB] dark:bg-[#0D151B] flex items-center justify-between gap-2 shrink-0 text-[11px]">
          <span className="text-[#657A94] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#1682FB]" />
            <span>High-level automation, voice, call, security & lab features unlock with Premium.</span>
          </span>
          {!isPremium && (
            <button
              type="button"
              onClick={onOpenPremium}
              className="px-3 py-1.5 rounded-full bg-amber-500 text-white font-bold flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Lock className="w-3 h-3" />
              <span>Upgrade</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
