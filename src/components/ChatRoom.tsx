import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  BarChart2,
  Bell,
  Calendar,
  Camera,
  Check,
  CheckCheck,
  ChevronDown,
  Clock,
  Code2,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  Forward,
  Globe,
  History,
  Image as ImageIcon,
  Info,
  Languages,
  Loader2,
  Lock,
  MapPin,
  MessageCircle,
  Mic,
  MoreVertical,
  Music,
  Package,
  Paperclip,
  Pause,
  Pencil,
  Phone,
  Pin,
  Play,
  Printer,
  Reply,
  Search,
  Send,
  Smile,
  Sparkles,
  Square,
  Star,
  StickyNote,
  Timer,
  Trash2,
  Undo2,
  UserPlus,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { ReportUserModal, type ReportTargetInfo } from './ReportUserModal';
import {
  type UserReportCategory,
  type UserReportSeverity,
  type UserReportTargetType,
} from '../lib/reportsFirestore';
import {
  ASSETS,
  compressImageToDataUrl,
  formatBubbleTime,
  formatDuration,
  getResolvedChatTitle,
  MINGLE_ASSISTANT_ID,
  QUICK_EMOJIS,
  REACTION_EMOJIS,
  WALLPAPERS,
} from '../lib/seedData';
import {
  ASSISTANT_VOICES,
  getAssistantVoiceOption,
  speakAssistantText,
  stopActiveSpeech,
  type AssistantVoiceId,
  type PreferredLanguage,
} from '../lib/sound';
import {
  buildStudioAudioBlob,
  decodeStudioAudioMeta,
  exportImageDataUrlAsPng,
  getStudioAudio,
  saveStudioAudio,
} from '../lib/audioStudio';
import {
  apiFetch,
  isStaticMissingBackendResponse,
  markStaticBackendMissing,
  shouldBypassMissingBackend,
} from '../lib/api';
import {
  generateGeminiTranscribe,
  generateGeminiTranslate,
  getStoredGeminiApiKey,
} from '../lib/geminiClient';
import {
  BUILTIN_GIFS,
  BUILTIN_STICKERS,
  decodeContactCard,
  decodeEventMessage,
  decodePollMessage,
  encodeContactCard,
  encodeEventMessage,
  encodePollMessage,
  generateCustomStickerDataUrl,
  hasPremiumFeature,
  isViewOnceText,
  stripViewOncePrefix,
  VIEW_ONCE_PREFIX,
  type MingleFeatureState,
} from '../lib/features';
import {
  hasFormattingSyntax,
  renderFormattedMessage,
  stripFormattingMarkers,
} from '../lib/textFormat';
import { maskProfanity } from '../lib/suiteStore';
import type {
  CallType,
  ChatMessage,
  ChatThread,
  DisappearingMode,
  PeerActivityType,
  UserAccount,
} from '../types/whatsapp';

export type AssistantStudioMode = 'chat' | 'image' | 'audio' | 'website';

const URL_MATCH_REGEX = /(https?:\/\/[^\s<>"')]+|www\.[^\s<>"')]+)/gi;
const MAX_INLINE_FILE_BYTES = 140 * 1024; // ~140 KB raw fits safely under Firestore's 200k char mediaUrl limit

function toSafeHttpUrl(raw: string): string | null {
  const candidate = raw.toLowerCase().startsWith('www.') ? `https://${raw}` : raw;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
}

function isApkDownloadUrl(href: string): boolean {
  try {
    const parsed = new URL(href);
    return parsed.pathname.toLowerCase().endsWith('.apk');
  } catch {
    return false;
  }
}

function getDownloadFileName(text: string, fallback = 'file'): string {
  const cleaned = text.replace(/\s*\(\d+(\.\d+)?\s*(B|KB|MB)\)\s*$/i, '').trim();
  return cleaned || fallback;
}

function getApkFileNameFromUrl(href: string): string {
  try {
    const seg = new URL(href).pathname.split('/').pop() || 'app.apk';
    return decodeURIComponent(seg);
  } catch {
    return 'app.apk';
  }
}

function extractApkUrls(text: string): string[] {
  const found: string[] = [];
  const matches = text.match(URL_MATCH_REGEX) || [];
  for (const m of matches) {
    const trimmed = m.replace(/[.,;:!?]+$/, '');
    const href = toSafeHttpUrl(trimmed);
    if (href && isApkDownloadUrl(href) && !found.includes(href)) {
      found.push(href);
    }
  }
  return found;
}

function renderMessageTextWithLinks(
  text: string,
  opts?: { blockLinks?: boolean; safeWordFilter?: boolean }
): React.ReactNode {
  const safeText = opts?.safeWordFilter ? maskProfanity(text) : text;
  return renderFormattedMessage(safeText, { blockLinks: opts?.blockLinks });
}

interface ChatRoomProps {
  currentUser: UserAccount;
  chat: ChatThread;
  messages: ChatMessage[];
  isTyping: boolean;
  peerOnline?: boolean;
  peerLastSeenMs?: number;
  peerActivity?: { type: 'typing' | 'recording'; name: string } | null;
  peerIsPremium?: boolean;
  onBroadcastActivity?: (type: PeerActivityType) => void;
  autoSpeak: boolean;
  preferredLanguage: PreferredLanguage;
  onChangeLanguage: (lang: PreferredLanguage) => void;
  assistantVoice: AssistantVoiceId;
  onChangeVoice: (voice: AssistantVoiceId) => void;
  onToggleAutoSpeak: () => void;
  onBack: () => void;
  onSendMessage: (payload: {
    type: ChatMessage['type'];
    text: string;
    mediaUrl?: string;
    audioDurationSec?: number;
    replyTo?: ChatMessage | null;
    aiMode?: AssistantStudioMode;
    audioOptions?: { style: string; withMusic: boolean; targetDurationSec?: number };
  }) => Promise<void>;
  onStartCall: (callType: CallType) => void;
  onEditMessage: (msg: ChatMessage, newText: string) => Promise<void>;
  onToggleStar: (msg: ChatMessage) => void;
  onReactMessage: (msg: ChatMessage, emoji: string) => void;
  onDeleteMessage: (msg: ChatMessage, forEveryone: boolean) => void;
  onOpenChatInfo: () => void;
  onToggleMute: () => void;
  onSetDisappearing: (mode: DisappearingMode) => void;
  onClearChat: () => void;
  onDeleteChat: () => Promise<void>;
  onLeaveChat: () => Promise<void>;
  onViewImage: (url: string, caption?: string) => void;
  features?: MingleFeatureState;
  onUpdateFeatures?: (updater: (prev: MingleFeatureState) => MingleFeatureState) => void;
  allChats?: ChatThread[];
  onForwardMessage?: (targetChatId: string, msg: ChatMessage) => Promise<void>;
  onScheduleMessage?: (text: string, scheduledForMs: number) => void;
  onOpenPremium?: () => void;
  onReportUser?: (targetLabel: string) => void;
  onSubmitUserReport?: (payload: {
    targetUid: string;
    targetName: string;
    targetType: UserReportTargetType;
    chatId: string;
    category: UserReportCategory;
    reasonLabel: string;
    severity: UserReportSeverity;
    details: string;
    blockAndFlag: boolean;
  }) => Promise<{ reportId: string } | void>;
  isEntitySuspended?: boolean;
  entitySuspendedReason?: string;
  parentalBlockExternalLinks?: boolean;
  parentalSafeWordFilter?: boolean;
}

export const ChatRoom: React.FC<ChatRoomProps> = ({
  currentUser,
  chat,
  messages,
  isTyping,
  peerOnline = false,
  peerLastSeenMs = 0,
  peerActivity = null,
  peerIsPremium = false,
  onBroadcastActivity,
  autoSpeak,
  preferredLanguage,
  onChangeLanguage,
  assistantVoice,
  onChangeVoice,
  onToggleAutoSpeak,
  onBack,
  onSendMessage,
  onStartCall,
  onEditMessage,
  onToggleStar,
  onReactMessage,
  onDeleteMessage,
  onOpenChatInfo,
  onToggleMute,
  onSetDisappearing,
  onClearChat,
  onDeleteChat,
  onLeaveChat,
  onViewImage,
  features,
  onUpdateFeatures,
  allChats = [],
  onForwardMessage,
  onScheduleMessage,
  onOpenPremium,
  onReportUser,
  onSubmitUserReport,
  isEntitySuspended = false,
  entitySuspendedReason = '',
  parentalBlockExternalLinks = false,
  parentalSafeWordFilter = false,
}) => {
  const isAssistantChat = chat.participantIds.includes(MINGLE_ASSISTANT_ID);
  const isDirectChat = chat.type === 'direct' && !isAssistantChat;
  const isGroupOrCommunity = chat.type === 'group' || chat.type === 'community';
  const isChatAdmin =
    chat.ownerId === currentUser.uid || (chat.adminIds || []).includes(currentUser.uid);
  const isLockedByAdminOnly =
    isGroupOrCommunity && chat.whoCanSend === 'admins' && !isChatAdmin;
  const resolvedChatTitle = getResolvedChatTitle(chat, currentUser.uid);

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [reportTarget, setReportTarget] = useState<ReportTargetInfo | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMsgId, setActiveMsgId] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 1.5 | 2>(1);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [recordingSec, setRecordingSec] = useState<number | null>(null);
  const [micWarning, setMicWarning] = useState<string | null>(null);
  const msgPressTimerRef = useRef<number | null>(null);
  const msgPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressMsgClickRef = useRef(false);
  const typingIdleTimerRef = useRef<number | null>(null);

  // AI Studio controls (Image, Audio Naat/Song, Website Builder)
  const [aiMode, setAiMode] = useState<AssistantStudioMode>('chat');
  const [audioStyle, setAudioStyle] = useState<
    'Song' | 'AI Music' | 'Naat' | 'Nasheed' | 'Kashmiri Kalam' | 'Urdu Poetry'
  >('Song');
  const [audioWithMusic, setAudioWithMusic] = useState<boolean>(true);
  const [audioDurationTarget, setAudioDurationTarget] = useState<30 | 120>(30);
  const [expandedLyricsIds, setExpandedLyricsIds] = useState<Record<string, boolean>>({});
  const [expandedCodeIds, setExpandedCodeIds] = useState<Record<string, boolean>>({});
  const [copiedCodeId, setCopiedCodeId] = useState<string | null>(null);
  const [previewSite, setPreviewSite] = useState<{ title: string; html: string } | null>(null);

  // Rich messaging state (Stickers, GIFs, View Once, Polls, Events, Contacts, Translate, Transcribe, Forward, Schedule)
  const [drawerTab, setDrawerTab] = useState<'emojis' | 'stickers' | 'create' | 'gifs'>('emojis');
  const [stickerEmoji, setStickerEmoji] = useState('🔥');
  const [stickerLabel, setStickerLabel] = useState('Awesome!');
  const [stickerBg, setStickerBg] = useState('#1682FB');
  const [sendAsViewOnce, setSendAsViewOnce] = useState(false);
  const [translatedByMsgId, setTranslatedByMsgId] = useState<Record<string, { lang: string; text: string }>>({});
  const [translatingMsgId, setTranslatingMsgId] = useState<string | null>(null);
  const [transcriptByMsgId, setTranscriptByMsgId] = useState<Record<string, string>>({});
  const [transcribingMsgId, setTranscribingMsgId] = useState<string | null>(null);
  const [forwardMsg, setForwardMsg] = useState<ChatMessage | null>(null);
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('Yes\nNo');
  const [pollIsQuiz, setPollIsQuiz] = useState(false);
  const [pollCorrectIdx, setPollCorrectIdx] = useState(0);
  const [pollIsAnonymous, setPollIsAnonymous] = useState(false);
  const [showEventModal, setShowEventModal] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventDateTime, setEventDateTime] = useState('');
  const [eventLocation, setEventLocation] = useState('');
  const [eventDesc, setEventDesc] = useState('');
  const [showContactModal, setShowContactModal] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactNote, setContactNote] = useState('');
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [scheduleText, setScheduleText] = useState('');
  const [scheduleWhen, setScheduleWhen] = useState('');
  const [adDismissed, setAdDismissed] = useState(false);
  const [toastInfo, setToastInfo] = useState<string | null>(null);
  const [undoCountdown, setUndoCountdown] = useState<{ msgId: string; text: string; secsLeft: number } | null>(null);
  const [historyMsg, setHistoryMsg] = useState<ChatMessage | null>(null);
  const [showNotesModal, setShowNotesModal] = useState(false);
  const [draftNote, setDraftNote] = useState('');
  const [draftLabel, setDraftLabel] = useState('');
  const lastSentWaitRef = useRef<number>(0);
  const viewOnceInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!undoCountdown) return;
    const t = window.setInterval(() => {
      setUndoCountdown((prev) => {
        if (!prev || prev.secsLeft <= 1) return null;
        return { ...prev, secsLeft: prev.secsLeft - 1 };
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [undoCountdown !== null]);

  useEffect(() => {
    if (!lastSentWaitRef.current) return;
    const newestMine = [...messages]
      .reverse()
      .find(
        (m) =>
          m.senderId === currentUser.uid &&
          !m.isDeletedForEveryone &&
          m.createdAtMs >= lastSentWaitRef.current - 2000
      );
    if (newestMine && features?.undoSendEnabled !== false) {
      lastSentWaitRef.current = 0;
      setUndoCountdown({
        msgId: newestMine.messageId,
        text: (newestMine.text || newestMine.type).slice(0, 60),
        secsLeft: 5,
      });
    }
  }, [messages, currentUser.uid, features?.undoSendEnabled]);

  const showToast = (msg: string) => {
    setToastInfo(msg);
    window.setTimeout(() => setToastInfo((prev) => (prev === msg ? null : prev)), 2800);
  };

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const audioElemRef = useRef<HTMLAudioElement | null>(null);
  const audioObjectUrlRef = useRef<string | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const composerInputRef = useRef<HTMLTextAreaElement | null>(null);
  const [isKeyboardOpen, setIsKeyboardOpen] = useState(false);

  // Detect mobile virtual keyboard via visualViewport
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const checkKeyboard = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      // If visual viewport is significantly shorter than window.innerHeight, keyboard is showing
      const diff = window.innerHeight - vv.height;
      const open = diff > 100;
      setIsKeyboardOpen(open);

      if (open) {
        window.setTimeout(() => {
          scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      }
    };

    const vv = window.visualViewport;
    if (vv) {
      vv.addEventListener('resize', checkKeyboard);
    }
    window.addEventListener('resize', checkKeyboard);

    return () => {
      if (vv) {
        vv.removeEventListener('resize', checkKeyboard);
      }
      window.removeEventListener('resize', checkKeyboard);
    };
  }, []);

  // Dynamically auto-size textarea based on content
  useEffect(() => {
    if (composerInputRef.current) {
      composerInputRef.current.style.height = 'auto';
      composerInputRef.current.style.height = `${Math.min(
        composerInputRef.current.scrollHeight,
        120
      )}px`;
    }
  }, [text]);

  const handleComposerFocus = () => {
    setShowEmoji(false);
    setShowAttach(false);
    window.setTimeout(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 180);
  };

  const handleToggleEmoji = () => {
    composerInputRef.current?.blur();
    setShowEmoji((v) => !v);
    setShowAttach(false);
    window.setTimeout(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 120);
  };

  const handleToggleAttach = () => {
    composerInputRef.current?.blur();
    setShowAttach((v) => !v);
    setShowEmoji(false);
    window.setTimeout(() => {
      scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 120);
  };

  useEffect(() => {
    return () => {
      stopActiveSpeech();
    };
  }, []);

  useEffect(() => {
    setEditingMsg(null);
    setReplyTo(null);
    setActiveMsgId(null);
    setShowScrollBottom(false);
    try {
      const savedDraft = window.localStorage.getItem(`mw_draft_${chat.chatId}`) || '';
      setText(savedDraft);
    } catch {
      setText('');
    }
  }, [chat.chatId]);

  useEffect(() => {
    if (editingMsg) return;
    try {
      const key = `mw_draft_${chat.chatId}`;
      if (text.trim()) {
        window.localStorage.setItem(key, text);
      } else {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage errors
    }
  }, [chat.chatId, text, editingMsg]);

  const handleExportChatTxt = () => {
    const lines = [
      `MingleWaveChat - ${resolvedChatTitle}`,
      `Exported: ${new Date().toLocaleString()}`,
      '----------------------------------------',
      '',
    ];
    for (const m of visibleMessages) {
      if (m.isDeletedForEveryone) continue;
      const who = m.senderId === currentUser.uid ? 'You' : m.senderName || 'Member';
      const ts = new Date(m.createdAtMs).toLocaleString();
      const body =
        m.type === 'text'
          ? m.text
          : m.text
            ? `[${m.type.toUpperCase()}] ${m.text}`
            : `[${m.type.toUpperCase()}]`;
      lines.push(`[${ts}] ${who}: ${body}`);
    }
    const blob = new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${resolvedChatTitle.replace(/[^a-z0-9_-]/gi, '_').slice(0, 40) || 'chat'}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportChatHtml = (printMode = false) => {
    const safeEsc = (s: string) =>
      String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const rows = visibleMessages
      .filter((m) => !m.isDeletedForEveryone)
      .map((m) => {
        const who = m.senderId === currentUser.uid ? 'You' : m.senderName || 'Member';
        const ts = new Date(m.createdAtMs).toLocaleString();
        const body =
          m.type === 'text'
            ? m.text
            : m.text
              ? `[${m.type.toUpperCase()}] ${m.text}`
              : `[${m.type.toUpperCase()}]`;
        const cls = m.senderId === currentUser.uid ? 'mine' : 'peer';
        return `<div class="msg ${cls}"><div class="meta">${safeEsc(who)} · ${safeEsc(ts)}</div><div>${safeEsc(body)}</div></div>`;
      })
      .join('\n');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${safeEsc(resolvedChatTitle)} - MingleWaveChat Export</title><style>body{font-family:system-ui,sans-serif;max-width:760px;margin:24px auto;padding:0 16px;color:#111}h1{color:#1668C7;font-size:20px;margin-bottom:4px}.sub{color:#666;font-size:12px;margin-bottom:20px}.msg{padding:10px 14px;border-radius:12px;margin:8px 0;max-width:85%}.mine{background:#E3F1FF;margin-left:auto}.peer{background:#EFF3F8}.meta{font-size:10px;color:#555;margin-bottom:4px;font-weight:600}</style></head><body><h1>${safeEsc(resolvedChatTitle)}</h1><div class="sub">Exported from MingleWaveChat · ${safeEsc(new Date().toLocaleString())}</div>${rows}</body></html>`;
    if (printMode) {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      document.body.appendChild(iframe);
      iframe.contentDocument?.open();
      iframe.contentDocument?.write(html);
      iframe.contentDocument?.close();
      window.setTimeout(() => {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
        window.setTimeout(() => document.body.removeChild(iframe), 1000);
      }, 250);
      return;
    }
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${resolvedChatTitle.replace(/[^a-z0-9_-]/gi, '_').slice(0, 40) || 'chat'}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const visibleMessages = useMemo(() => {
    const snoozedSet = new Set(features?.snoozedMessageIds || []);
    const filtered = messages.filter(
      (m) => !m.deletedFor.includes(currentUser.uid) && !snoozedSet.has(m.messageId)
    );
    if (!searchQuery.trim()) return filtered;
    const q = searchQuery.toLowerCase();
    return filtered.filter((m) => m.text.toLowerCase().includes(q));
  }, [messages, currentUser.uid, searchQuery, features?.snoozedMessageIds]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, chat.chatId, isTyping]);

  const clearMsgPressTimer = () => {
    if (msgPressTimerRef.current !== null) {
      window.clearTimeout(msgPressTimerRef.current);
      msgPressTimerRef.current = null;
    }
    msgPressStartRef.current = null;
  };

  const openMsgContextMenu = (msgId: string) => {
    setActiveMsgId(msgId);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(18);
      }
    } catch {
      // Ignore vibration errors
    }
  };

  const startMsgLongPress = (msgId: string, clientX: number, clientY: number) => {
    clearMsgPressTimer();
    suppressMsgClickRef.current = false;
    msgPressStartRef.current = { x: clientX, y: clientY };
    msgPressTimerRef.current = window.setTimeout(() => {
      msgPressTimerRef.current = null;
      msgPressStartRef.current = null;
      suppressMsgClickRef.current = true;
      openMsgContextMenu(msgId);
    }, 450);
  };

  const moveMsgLongPress = (clientX: number, clientY: number) => {
    if (!msgPressStartRef.current) return;
    const dx = Math.abs(clientX - msgPressStartRef.current.x);
    const dy = Math.abs(clientY - msgPressStartRef.current.y);
    if (dx > 10 || dy > 10) {
      clearMsgPressTimer();
    }
  };

  const cyclePlaybackSpeed = () => {
    const next: 1 | 1.5 | 2 = playbackSpeed === 1 ? 1.5 : playbackSpeed === 1.5 ? 2 : 1;
    setPlaybackSpeed(next);
    if (audioElemRef.current) {
      audioElemRef.current.playbackRate = next;
    }
  };

  const formatLastSeen = (ms: number): string => {
    if (!ms) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 60) return 'last seen just now';
    if (diffSec < 3600) return `last seen ${Math.floor(diffSec / 60)}m ago`;
    const d = new Date(ms);
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    const timeStr = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (isToday) return `last seen today at ${timeStr}`;
    const dateStr = d.toLocaleDateString([], { month: 'short', day: 'numeric' });
    return `last seen ${dateStr} at ${timeStr}`;
  };

  const handleCopyMsg = (msg: ChatMessage) => {
    const content =
      msg.text ||
      (msg.type === 'location'
        ? 'Shared location'
        : msg.type === 'document'
          ? 'Shared document'
          : '');
    if (content) {
      navigator.clipboard?.writeText(content).catch(() => undefined);
    }
    setCopiedMsgId(msg.messageId);
    window.setTimeout(() => {
      setCopiedMsgId((cur) => (cur === msg.messageId ? null : cur));
      setActiveMsgId((cur) => (cur === msg.messageId ? null : cur));
    }, 600);
  };

  // Broadcast live typing / recording indicator (debounced, quota-friendly)
  useEffect(() => {
    if (isAssistantChat || !onBroadcastActivity) return;
    if (recordingSec !== null) {
      if (typingIdleTimerRef.current) {
        window.clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
      onBroadcastActivity('recording');
      return;
    }
    if (text.trim().length > 0 && !editingMsg) {
      onBroadcastActivity('typing');
      if (typingIdleTimerRef.current) window.clearTimeout(typingIdleTimerRef.current);
      typingIdleTimerRef.current = window.setTimeout(() => {
        onBroadcastActivity('');
      }, 3000);
    } else {
      if (typingIdleTimerRef.current) {
        window.clearTimeout(typingIdleTimerRef.current);
        typingIdleTimerRef.current = null;
      }
      onBroadcastActivity('');
    }
  }, [text, recordingSec, editingMsg, isAssistantChat, onBroadcastActivity]);

  useEffect(() => {
    return () => {
      clearMsgPressTimer();
      if (typingIdleTimerRef.current) window.clearTimeout(typingIdleTimerRef.current);
      onBroadcastActivity?.('');
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (audioElemRef.current) {
        audioElemRef.current.pause();
      }
      stopActiveSpeech();
    };
  }, [chat.chatId, onBroadcastActivity]);

  const wallpaperObj =
    WALLPAPERS.find((w) => w.id === currentUser.wallpaper) || WALLPAPERS[0];

  const wallpaperStyle = useMemo(() => {
    const isDark = currentUser.theme === 'dark';
    if (wallpaperObj.isPattern) {
      return {
        backgroundColor: isDark ? wallpaperObj.darkBg : wallpaperObj.lightBg,
        backgroundImage: `url(${isDark ? ASSETS.wallpaperDark : ASSETS.wallpaperLight})`,
        backgroundSize: '360px auto',
        backgroundRepeat: 'repeat',
      };
    }
    return {
      backgroundColor: isDark ? wallpaperObj.darkBg : wallpaperObj.lightBg,
    };
  }, [currentUser.theme, wallpaperObj]);

  const fontSizeClass =
    currentUser.fontSize === 'small'
      ? 'text-[13px]'
      : currentUser.fontSize === 'large'
        ? 'text-[16px]'
        : 'text-[14.5px]';

  const handleSendText = async () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    if (editingMsg) {
      const target = editingMsg;
      const oldText = target.text;
      setEditingMsg(null);
      setText('');
      setShowEmoji(false);
      if (composerInputRef.current) composerInputRef.current.style.height = 'auto';
      if (onUpdateFeatures && oldText && oldText !== trimmed) {
        onUpdateFeatures((prev) => ({
          ...prev,
          messageEditHistory: {
            ...prev.messageEditHistory,
            [target.messageId]: [
              ...(prev.messageEditHistory[target.messageId] || []),
              { text: oldText, editedAtMs: Date.now() },
            ].slice(-10),
          },
        }));
      }
      await onEditMessage(target, trimmed);
      return;
    }
    setText('');
    setShowEmoji(false);
    if (composerInputRef.current) composerInputRef.current.style.height = 'auto';
    const r = replyTo;
    setReplyTo(null);
    lastSentWaitRef.current = Date.now();
    await onSendMessage({
      type: 'text',
      text: trimmed,
      replyTo: r,
      ...(isAssistantChat
        ? {
            aiMode,
            audioOptions: {
              style: audioStyle,
              withMusic: audioStyle === 'AI Music' ? true : audioWithMusic,
              targetDurationSec: audioDurationTarget,
            },
          }
        : {}),
    });
  };

  const handlePhotoSelect = async (
    e: React.ChangeEvent<HTMLInputElement>,
    forceViewOnce = false
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setShowAttach(false);
    const useViewOnce = forceViewOnce || sendAsViewOnce;
    setSendAsViewOnce(false);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.72);
      const baseCaption = file.name.replace(/\.[^.]+$/, '') || 'Photo';
      await onSendMessage({
        type: 'image',
        text: useViewOnce ? `${VIEW_ONCE_PREFIX} ${baseCaption}` : baseCaption,
        mediaUrl: dataUrl,
        replyTo,
      });
      setReplyTo(null);
      if (useViewOnce) showToast('View Once photo sent!');
    } catch {
      // Ignore error
    }
  };

  const handleDocSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setShowAttach(false);
    setMicWarning(null);
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel =
      file.size >= 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${sizeKb} KB`;

    if (file.size > MAX_INLINE_FILE_BYTES) {
      setMicWarning(
        `"${file.name}" (${sizeLabel}) exceeds the direct chat upload limit (140 KB). Upload it to Google Drive, GitHub Releases, or MediaFire and share the link in chat — tapping it will download directly.`
      );
      return;
    }

    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });
      if (!dataUrl || dataUrl.length > 199000) {
        setMicWarning(
          `"${file.name}" is too large. Upload it to Google Drive or GitHub Releases and share the link in chat.`
        );
        return;
      }
      await onSendMessage({
        type: 'document',
        text: `${file.name} (${sizeLabel})`,
        mediaUrl: dataUrl,
        replyTo,
      });
      setReplyTo(null);
    } catch {
      setMicWarning('Could not read the file. Please try again or share a link.');
    }
  };

  const handleShareLocation = async () => {
    setShowAttach(false);
    const sendLoc = async (label: string) => {
      await onSendMessage({
        type: 'location',
        text: label,
        replyTo,
      });
      setReplyTo(null);
    };
    if (!navigator.geolocation) {
      await sendLoc('Location unavailable — allow GPS in browser settings');
      return;
    }
    showToast('Fetching live location...');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude.toFixed(5);
        const lng = pos.coords.longitude.toFixed(5);
        await sendLoc(`Live Location · https://maps.google.com/?q=${lat},${lng}`);
      },
      async () => {
        showToast('Location permission denied — allow GPS and retry.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleTranslateMessage = async (msg: ChatMessage, targetLanguage: string) => {
    if (!msg.text?.trim()) return;
    setTranslatingMsgId(msg.messageId);
    setActiveMsgId(null);
    try {
      let translated = '';
      if (!shouldBypassMissingBackend()) {
        const res = await apiFetch('/api/ai/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: stripViewOncePrefix(msg.text), targetLanguage }),
        });
        const raw = await res.text();
        const data = (() => {
          try {
            return JSON.parse(raw) as { translated?: string; error?: string };
          } catch {
            return {};
          }
        })();
        if (res.ok && data.translated) {
          translated = data.translated;
        } else if (isStaticMissingBackendResponse(res, raw)) {
          markStaticBackendMissing();
          if (getStoredGeminiApiKey()) {
            translated = await generateGeminiTranslate(stripViewOncePrefix(msg.text), targetLanguage);
          }
        } else {
          showToast(data.error || 'Translation unavailable right now.');
          return;
        }
      } else if (getStoredGeminiApiKey()) {
        translated = await generateGeminiTranslate(stripViewOncePrefix(msg.text), targetLanguage);
      } else {
        showToast('Gemini AI is not configured yet. Ask the app admin to set the Gemini API key in Admin Panel → System & Ops.');
        return;
      }

      if (!translated) {
        showToast('Translation unavailable right now.');
        return;
      }
      setTranslatedByMsgId((prev) => ({
        ...prev,
        [msg.messageId]: { lang: targetLanguage, text: translated },
      }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Translation failed. Check connection.');
    } finally {
      setTranslatingMsgId(null);
    }
  };

  const handleTranscribeVoice = async (msg: ChatMessage) => {
    if (!msg.mediaUrl || !msg.mediaUrl.startsWith('data:')) {
      showToast('Voice note audio not available for transcription.');
      return;
    }
    setTranscribingMsgId(msg.messageId);
    try {
      const [header, base64Data] = msg.mediaUrl.split(',');
      const mimeType = header.match(/data:([^;]+)/)?.[1] || 'audio/webm';
      let transcript = '';
      if (!shouldBypassMissingBackend()) {
        const res = await apiFetch('/api/ai/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audioBase64: base64Data, mimeType }),
        });
        const raw = await res.text();
        const data = (() => {
          try {
            return JSON.parse(raw) as { transcript?: string; error?: string };
          } catch {
            return {};
          }
        })();
        if (res.ok && data.transcript) {
          transcript = data.transcript;
        } else if (isStaticMissingBackendResponse(res, raw)) {
          markStaticBackendMissing();
          if (getStoredGeminiApiKey()) {
            transcript = await generateGeminiTranscribe(base64Data, mimeType);
          }
        } else {
          showToast(data.error || 'Transcription unavailable right now.');
          return;
        }
      } else if (getStoredGeminiApiKey()) {
        transcript = await generateGeminiTranscribe(base64Data, mimeType);
      } else {
        showToast('Gemini AI is not configured yet. Ask the app admin to set the Gemini API key in Admin Panel → System & Ops.');
        return;
      }

      if (!transcript) {
        showToast('Transcription unavailable right now.');
        return;
      }
      setTranscriptByMsgId((prev) => ({ ...prev, [msg.messageId]: transcript }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Transcription failed. Try again.');
    } finally {
      setTranscribingMsgId(null);
    }
  };

  const handleSendSticker = async (emoji: string, label: string, bg: string) => {
    const dataUrl = generateCustomStickerDataUrl(emoji, label, bg);
    if (!dataUrl) return;
    setShowEmoji(false);
    await onSendMessage({
      type: 'image',
      text: label ? `Sticker: ${label}` : 'Sticker',
      mediaUrl: dataUrl,
      replyTo,
    });
    setReplyTo(null);
  };

  const handleCreateCustomSticker = async () => {
    const dataUrl = generateCustomStickerDataUrl(stickerEmoji, stickerLabel, stickerBg);
    if (!dataUrl) return;
    onUpdateFeatures?.((prev) => ({
      ...prev,
      customStickers: [
        {
          id: `stk_${Date.now()}`,
          label: stickerLabel.trim() || stickerEmoji,
          dataUrl,
          createdAtMs: Date.now(),
        },
        ...prev.customStickers,
      ].slice(0, 24),
    }));
    showToast('Custom sticker saved & sent!');
    setShowEmoji(false);
    await onSendMessage({
      type: 'image',
      text: `Sticker: ${stickerLabel.trim() || stickerEmoji}`,
      mediaUrl: dataUrl,
      replyTo,
    });
    setReplyTo(null);
  };

  const handleSendPoll = async () => {
    const options = pollOptionsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 6);
    if (!pollQuestion.trim() || options.length < 2) {
      showToast('Enter a poll question and at least 2 options.');
      return;
    }
    const safeCorrect = Math.min(Math.max(0, pollCorrectIdx), options.length - 1);
    await onSendMessage({
      type: 'text',
      text: encodePollMessage({
        question: pollQuestion.trim(),
        options,
        isQuiz: pollIsQuiz,
        correctIndex: pollIsQuiz ? safeCorrect : undefined,
        isAnonymous: pollIsAnonymous,
      }),
      replyTo,
    });
    setPollQuestion('');
    setPollOptionsText('Yes\nNo');
    setPollIsQuiz(false);
    setPollIsAnonymous(false);
    setShowPollModal(false);
    setReplyTo(null);
  };

  const handleSendEvent = async () => {
    if (!eventTitle.trim()) {
      showToast('Enter an event title.');
      return;
    }
    await onSendMessage({
      type: 'text',
      text: encodeEventMessage({
        title: eventTitle.trim(),
        dateTime: eventDateTime.trim() || new Date().toLocaleString(),
        location: eventLocation.trim(),
        description: eventDesc.trim(),
      }),
      replyTo,
    });
    setEventTitle('');
    setEventDateTime('');
    setEventLocation('');
    setEventDesc('');
    setShowEventModal(false);
    setReplyTo(null);
  };

  const handleSendContact = async () => {
    if (!contactName.trim() || !contactPhone.trim()) {
      showToast('Enter both name and phone number.');
      return;
    }
    await onSendMessage({
      type: 'text',
      text: encodeContactCard({
        name: contactName.trim(),
        phone: contactPhone.trim(),
        note: contactNote.trim() || undefined,
      }),
      replyTo,
    });
    setContactName('');
    setContactPhone('');
    setContactNote('');
    setShowContactModal(false);
    setReplyTo(null);
  };

  const handleConfirmSchedule = (offsetMs?: number) => {
    const body = (scheduleText || text).trim();
    if (!body) {
      showToast('Enter message text to schedule.');
      return;
    }
    const targetMs = offsetMs
      ? Date.now() + offsetMs
      : scheduleWhen
        ? new Date(scheduleWhen).getTime()
        : Date.now() + 60_000;
    if (!Number.isFinite(targetMs) || targetMs <= Date.now()) {
      showToast('Select a future date and time.');
      return;
    }
    onScheduleMessage?.(body, targetMs);
    setScheduleText('');
    setScheduleWhen('');
    setText('');
    setShowScheduleModal(false);
    showToast(`Message scheduled for ${new Date(targetMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
  };

  const startVoiceRecording = async () => {
    if (recordingSec !== null) return;
    setMicWarning(null);
    recordedChunksRef.current = [];

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setMicWarning('Voice recording is not supported in this browser. Type your question instead.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const chosenMime =
        typeof MediaRecorder.isTypeSupported === 'function'
          ? preferredTypes.find((t) => MediaRecorder.isTypeSupported(t))
          : undefined;
      const recorderOptions: MediaRecorderOptions = {
        audioBitsPerSecond: 16000,
        ...(chosenMime ? { mimeType: chosenMime } : {}),
      };
      let recorder: MediaRecorder;
      try {
        recorder = new MediaRecorder(stream, recorderOptions);
      } catch {
        recorder = new MediaRecorder(stream);
      }
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      // Flush chunks every 1 second so long voice notes never stall or truncate at ~10s
      recorder.start(1000);
      setRecordingSec(0);
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = window.setInterval(() => {
        setRecordingSec((prev) => (prev === null ? 0 : prev + 1));
      }, 1000);
    } catch {
      setMicWarning('Microphone access was blocked. Allow microphone permission or type your question.');
    }
  };

  const finishVoiceRecording = async (cancel: boolean) => {
    if (recordTimerRef.current) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    const duration = Math.max(1, recordingSec || 1);
    setRecordingSec(null);

    const recorder = mediaRecorderRef.current;
    const recordedMime = recorder?.mimeType || recordedChunksRef.current[0]?.type || 'audio/webm';
    mediaRecorderRef.current = null;

    if (recorder && recorder.state !== 'inactive') {
      await new Promise<void>((resolve) => {
        recorder.onstop = () => {
          recorder.stream.getTracks().forEach((t) => t.stop());
          resolve();
        };
        try {
          recorder.requestData();
        } catch {
          // Ignore if state prevents requestData
        }
        recorder.stop();
      });
    }

    if (cancel) return;

    let audioDataUrl = '';
    if (recordedChunksRef.current.length > 0) {
      const blob = new Blob(recordedChunksRef.current, { type: recordedMime });
      if (blob.size > 150) {
        if (blob.size > 585000) {
          setMicWarning(
            'Voice note is too long (max ~4.5 minutes per note). Please send a shorter recording.'
          );
          return;
        }
        audioDataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(blob);
        });
      }
    }

    if (!audioDataUrl || audioDataUrl.length > 795000) {
      setMicWarning('Could not capture audio cleanly. Please try again with a shorter note.');
      return;
    }

    await onSendMessage({
      type: 'audio',
      text: isAssistantChat ? 'Voice question' : 'Voice message',
      mediaUrl: audioDataUrl,
      audioDurationSec: Math.min(600, duration),
      replyTo,
    });
    setReplyTo(null);
  };

  const resolveOrSynthesizeStudioBlob = async (
    msg: ChatMessage
  ): Promise<Blob | null> => {
    const meta = decodeStudioAudioMeta(msg.mediaUrl || '');
    if (!meta) return null;
    let blob = await getStudioAudio(msg.messageId);
    if (blob) return blob;
    try {
      if (meta.isInstrumental || /^ai\s*music$/i.test(meta.style)) {
        const built = await buildStudioAudioBlob({
          vocalBase64: '',
          withMusic: true,
          style: meta.style,
          targetDurationSec: meta.targetDurationSec || meta.durationSec || 120,
          beatStyle: meta.beatStyle,
          keyScale: meta.keyScale,
          tempoBpm: meta.tempoBpm,
        });
        await saveStudioAudio(msg.messageId, built.blob);
        return built.blob;
      }

      if (meta.ttsQuotaFallback && !meta.withMusic) {
        return null;
      }

      let ttsData: {
        audioBase64?: string;
        mimeType?: string;
        quotaExhausted?: boolean;
      } = {};
      if (!shouldBypassMissingBackend()) {
        const ttsRes = await apiFetch('/api/assistant/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: meta.lyrics,
            voiceType: meta.voiceType || assistantVoice,
          }),
        });
        if (!ttsRes.ok && isStaticMissingBackendResponse(ttsRes)) {
          markStaticBackendMissing();
        } else {
          ttsData = (await ttsRes.json().catch(() => ({}))) as typeof ttsData;
        }
      }
      if (ttsData.audioBase64) {
        const built = await buildStudioAudioBlob({
          vocalBase64: ttsData.audioBase64,
          mimeType: ttsData.mimeType || 'audio/wav',
          withMusic: meta.withMusic,
          style: meta.style,
          targetDurationSec: meta.targetDurationSec || meta.durationSec,
          beatStyle: meta.beatStyle,
          keyScale: meta.keyScale,
          tempoBpm: meta.tempoBpm,
        });
        await saveStudioAudio(msg.messageId, built.blob);
        return built.blob;
      }
      if (meta.withMusic) {
        const builtBeatOnly = await buildStudioAudioBlob({
          vocalBase64: '',
          withMusic: true,
          style: meta.style,
          targetDurationSec: meta.targetDurationSec || meta.durationSec || 36,
          beatStyle: meta.beatStyle,
          keyScale: meta.keyScale,
          tempoBpm: meta.tempoBpm,
        });
        await saveStudioAudio(msg.messageId, builtBeatOnly.blob);
        return builtBeatOnly.blob;
      }
    } catch {
      // Fallback handled by caller
    }
    return null;
  };

  const handleDownloadStudioAudio = async (msg: ChatMessage) => {
    const meta = decodeStudioAudioMeta(msg.mediaUrl || '');
    setLoadingAudioId(msg.messageId);
    try {
      const blob = await resolveOrSynthesizeStudioBlob(msg);
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = (meta?.title || 'mingle-studio-audio')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 40);
      a.download = `${safeName || 'mingle-audio'}.wav`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 2500);
    } finally {
      setLoadingAudioId((cur) => (cur === msg.messageId ? null : cur));
    }
  };

  const togglePlayAudio = async (msg: ChatMessage) => {
    if (playingAudioId === msg.messageId) {
      audioElemRef.current?.pause();
      setPlayingAudioId(null);
      return;
    }

    if (audioElemRef.current) {
      audioElemRef.current.pause();
    }
    if (audioObjectUrlRef.current) {
      URL.revokeObjectURL(audioObjectUrlRef.current);
      audioObjectUrlRef.current = null;
    }

    const studioMeta = decodeStudioAudioMeta(msg.mediaUrl || '');
    if (studioMeta) {
      setLoadingAudioId(msg.messageId);
      try {
        const blob = await resolveOrSynthesizeStudioBlob(msg);
        if (blob) {
          const objectUrl = URL.createObjectURL(blob);
          audioObjectUrlRef.current = objectUrl;
          const audio = new Audio(objectUrl);
          audio.playbackRate = playbackSpeed;
          audioElemRef.current = audio;
          setPlayingAudioId(msg.messageId);
          audio.onended = () => setPlayingAudioId(null);
          await audio.play().catch(() => {
            setPlayingAudioId(null);
          });
          return;
        }
      } finally {
        setLoadingAudioId((cur) => (cur === msg.messageId ? null : cur));
      }

      // Fallback speech if offline WAV failed
      setPlayingAudioId(msg.messageId);
      speakAssistantText(
        studioMeta.lyrics,
        () => setPlayingAudioId((cur) => (cur === msg.messageId ? null : cur)),
        preferredLanguage,
        (studioMeta.voiceType as AssistantVoiceId) || assistantVoice
      );
      return;
    }

    setPlayingAudioId(msg.messageId);
    if (msg.mediaUrl && msg.mediaUrl.startsWith('data:audio')) {
      try {
        const audio = new Audio(msg.mediaUrl);
        audio.preload = 'auto';
        audio.playbackRate = playbackSpeed;
        audioElemRef.current = audio;
        audio.onended = () => setPlayingAudioId((cur) => (cur === msg.messageId ? null : cur));
        audio.onerror = () => {
          setPlayingAudioId((cur) => (cur === msg.messageId ? null : cur));
          showToast('Unable to play this audio clip on this device.');
        };
        await audio.play();
      } catch {
        setPlayingAudioId((cur) => (cur === msg.messageId ? null : cur));
        showToast('Audio playback was blocked or failed. Tap play again.');
      }
    } else {
      setPlayingAudioId((cur) => (cur === msg.messageId ? null : cur));
      showToast('Voice note audio is unavailable.');
    }
  };

  const handleToggleSpeakMsg = (msg: ChatMessage) => {
    if (speakingMsgId === msg.messageId) {
      stopActiveSpeech();
      setSpeakingMsgId(null);
      return;
    }
    setSpeakingMsgId(msg.messageId);
    speakAssistantText(
      msg.text,
      () => {
        setSpeakingMsgId((cur) => (cur === msg.messageId ? null : cur));
      },
      preferredLanguage,
      assistantVoice
    );
  };

  const isMuted = chat.mutedBy.includes(currentUser.uid);

  return (
    <div className="flex flex-col h-full min-h-0 w-full relative overflow-hidden">
      {/* Telegram Clean Chat Header */}
      <header className="min-h-[56px] pt-safe px-2 md:px-4 flex items-center justify-between bg-white dark:bg-[#17212B] text-[#0F1419] dark:text-white border-b border-black/[0.06] dark:border-white/[0.06] shrink-0 z-20">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer shrink-0"
            aria-label="Back to chats"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={onOpenChatInfo}
            className="flex items-center gap-3 min-w-0 flex-1 text-left py-1 pr-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <Avatar
              src={chat.avatar}
              name={resolvedChatTitle}
              size="sm"
              isOnline={isAssistantChat || (isDirectChat && peerOnline)}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold truncate leading-tight flex items-center gap-1.5">
                <span className="truncate">{resolvedChatTitle}</span>
                {((isDirectChat && peerIsPremium) ||
                  (isAssistantChat && features?.isPremium && features?.showGoldenCrown)) && (
                  <Crown
                    className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0"
                    aria-label="Premium Crown"
                  />
                )}
              </div>
              <div
                className={`text-xs truncate leading-tight mt-0.5 ${
                  (isTyping && isAssistantChat) || peerActivity || (isDirectChat && peerOnline)
                    ? 'text-[#3390EC] dark:text-[#6AB2F2] font-medium'
                    : 'text-[#707579] dark:text-[#7F91A4]'
                }`}
              >
                {isAssistantChat
                  ? isTyping
                    ? 'thinking & replying...'
                    : 'bot · AI Voice & Q&A'
                  : peerActivity
                    ? isDirectChat
                      ? peerActivity.type === 'recording'
                        ? 'recording voice message...'
                        : 'typing...'
                      : peerActivity.type === 'recording'
                        ? `${peerActivity.name} is recording voice message...`
                        : `${peerActivity.name} is typing...`
                    : chat.type === 'group'
                      ? `${chat.participantIds.length} members · ${chat.participantNames.slice(0, 3).join(', ')}`
                      : chat.type === 'community'
                        ? `Channel · ${chat.participantIds.length} subscribers`
                        : peerOnline
                          ? 'online'
                          : peerLastSeenMs
                            ? formatLastSeen(peerLastSeenMs)
                            : chat.subtitle || 'last seen recently'}
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-0.5 shrink-0 relative text-[#707579] dark:text-[#7F91A4]">
          {isAssistantChat && (
            <button
              type="button"
              onClick={onToggleAutoSpeak}
              className={`min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer ${
                autoSpeak ? 'text-[#3390EC] dark:text-[#6AB2F2]' : ''
              }`}
              title={autoSpeak ? 'Voice auto-speak ON' : 'Voice auto-speak OFF'}
              aria-label="Toggle voice auto-speak"
            >
              {autoSpeak ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          )}
          {(isAssistantChat || isDirectChat || chat.type === 'group') && (
            <>
              <button
                type="button"
                onClick={() => onStartCall('video')}
                className="min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                title={
                  chat.type === 'group'
                    ? `Group video call (${chat.participantIds.length} members)`
                    : `Video call ${resolvedChatTitle}`
                }
                aria-label={`Video call ${resolvedChatTitle}`}
              >
                <Video className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onStartCall('audio')}
                className="min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                title={
                  chat.type === 'group'
                    ? `Group voice call (${chat.participantIds.length} members)`
                    : `Voice call ${resolvedChatTitle}`
                }
                aria-label={`Voice call ${resolvedChatTitle}`}
              >
                <Phone className="w-5 h-5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setShowSearch((v) => !v)}
            className="hidden sm:flex min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            title="Search messages"
            aria-label="Search messages"
          >
            <Search className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setShowMenu((v) => !v)}
            className="min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            title="Chat menu"
            aria-label="Chat menu"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {showMenu && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setShowMenu(false)}
              />
              <div className="absolute right-0 top-12 z-40 w-56 bg-white dark:bg-[#1B2838] text-[#0B1220] dark:text-[#EEF4FC] rounded-xl shadow-lg border border-black/10 dark:border-white/10 py-1.5 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onOpenChatInfo();
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                >
                  <Info className="w-4 h-4 text-[#4D627B] dark:text-[#7C92AD]" />
                  <span>
                    {isAssistantChat
                      ? 'Assistant info'
                      : chat.type === 'group'
                        ? 'Group info'
                        : 'Chat info'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setShowSearch(true);
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                >
                  <Search className="w-4 h-4 text-[#4D627B] dark:text-[#7C92AD]" />
                  <span>Search</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onToggleMute();
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                >
                  <Timer className="w-4 h-4 text-[#4D627B] dark:text-[#7C92AD]" />
                  <span>{isMuted ? 'Unmute notifications' : 'Mute notifications'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onSetDisappearing(chat.disappearingMode === 'off' ? '7d' : 'off');
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                >
                  <Timer className="w-4 h-4 text-[#1682FB]" />
                  <span>
                    {chat.disappearingMode === 'off'
                      ? 'Disappearing msgs: Off'
                      : `Disappearing: ${chat.disappearingMode}`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    setDraftNote(features?.conversationNotes[chat.chatId] || '');
                    setShowNotesModal(true);
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                >
                  <StickyNote className="w-4 h-4 text-amber-500" />
                  <span>Notes & labels</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    handleExportChatTxt();
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                >
                  <Download className="w-4 h-4 text-[#4D627B] dark:text-[#7C92AD]" />
                  <span>Export chat (.txt)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    handleExportChatHtml(false);
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#1682FB]" />
                  <span>Export chat (.html)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    handleExportChatHtml(true);
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                >
                  <Printer className="w-4 h-4 text-[#1682FB]" />
                  <span>Print / Save as PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onClearChat();
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4 text-[#4D627B] dark:text-[#7C92AD]" />
                  <span>Clear chat</span>
                </button>
                {(!isGroupOrCommunity || isChatAdmin) ? (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onDeleteChat();
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center gap-3 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>
                      {chat.type === 'group'
                        ? 'Delete group'
                        : chat.type === 'community'
                          ? 'Delete community'
                          : 'Delete chat'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      onLeaveChat();
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-amber-500/10 text-amber-700 dark:text-amber-300 flex items-center gap-3 cursor-pointer"
                  >
                    <Ban className="w-4 h-4" />
                    <span>{chat.type === 'group' ? 'Exit group' : 'Leave community'}</span>
                  </button>
                )}
                {!isAssistantChat && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowMenu(false);
                      const peerUid =
                        chat.type === 'direct'
                          ? chat.participantIds.find((id) => id !== currentUser.uid) || ''
                          : chat.ownerId || '';
                      setReportTarget({
                        uid: peerUid,
                        name: resolvedChatTitle,
                        avatar: chat.avatar,
                        type:
                          chat.type === 'community'
                            ? 'community'
                            : chat.type === 'group'
                            ? 'group'
                            : 'user',
                        chatId: chat.chatId,
                      });
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center gap-3 cursor-pointer border-t border-black/5 dark:border-white/10"
                  >
                    <Flag className="w-4 h-4" />
                    <span>Report {isGroupOrCommunity ? 'group' : 'user'}</span>
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </header>

      {/* Comfortable Language & Voice Bar (Assistant Only) */}
      {isAssistantChat && (
        <div className="px-3 py-1.5 bg-[#EFF3F8] dark:bg-[#17212B] border-b border-black/5 dark:border-white/5 flex items-center justify-between gap-2 overflow-x-auto shrink-0 z-10">
          <div className="flex items-center gap-1.5 shrink-0">
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'kashmiri', label: 'کٲشُر / Kashmiri' },
                { id: 'urdu', label: 'اردو / Urdu' },
                { id: 'hindi', label: 'हिन्दी / Hindi' },
                { id: 'english', label: 'English' },
              ] as const
            ).map((lang) => (
              <button
                key={lang.id}
                type="button"
                onClick={() => onChangeLanguage(lang.id)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  preferredLanguage === lang.id
                    ? 'bg-[#1682FB] text-white'
                    : 'bg-white dark:bg-[#233245] text-[#4D627B] dark:text-[#9DB2CB] hover:text-[#0B1220] dark:hover:text-white'
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 shrink-0 text-xs text-[#4D627B] dark:text-[#9DB2CB]">
            <Volume2 className="w-3.5 h-3.5 text-[#1682FB] shrink-0" />
            <select
              aria-label="Assistant voice type"
              value={assistantVoice}
              onChange={(e) => onChangeVoice(e.target.value as AssistantVoiceId)}
              className="bg-white dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] text-xs font-medium rounded-full px-2.5 py-1 border border-black/10 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-[#1682FB] cursor-pointer max-w-[175px]"
            >
              {ASSISTANT_VOICES.map((voice) => (
                <option key={voice.id} value={voice.id}>
                  {voice.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {/* Search Bar inside Chat */}
      {showSearch && (
        <div className="px-3 py-2 bg-white dark:bg-[#17212B] border-b border-black/10 dark:border-white/10 flex items-center gap-2 z-10">
          <Search className="w-4 h-4 text-[#657A94] shrink-0" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search in conversation..."
            className="flex-1 text-sm bg-transparent text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setShowSearch(false);
              setSearchQuery('');
            }}
            className="p-1.5 text-[#657A94] hover:text-[#0B1220] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pinned Message Banner */}
      {features?.pinnedMessageByChat[chat.chatId] && (
        <div className="px-3 py-1.5 bg-white/95 dark:bg-[#17212B]/95 border-b border-black/10 dark:border-white/10 flex items-center justify-between gap-2 z-10 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Pin className="w-3.5 h-3.5 text-[#1682FB] shrink-0" />
            <div className="min-w-0 text-xs">
              <span className="font-semibold text-[#1668C7] dark:text-[#2AABEE]">
                Pinned · {features.pinnedMessageByChat[chat.chatId].senderName}:{' '}
              </span>
              <span className="text-[#4D627B] dark:text-[#9DB2CB] truncate">
                {stripFormattingMarkers(features.pinnedMessageByChat[chat.chatId].text)}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateFeatures?.((prev) => {
                const nextPins = { ...prev.pinnedMessageByChat };
                delete nextPins[chat.chatId];
                return { ...prev, pinnedMessageByChat: nextPins };
              })
            }
            className="p-1 text-[#657A94] hover:text-[#0B1220] dark:hover:text-white cursor-pointer shrink-0"
            aria-label="Unpin message"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Non-Premium Subtle Ad-Free Promo Strip (Hidden for any tier with noAds) */}
      {features && !hasPremiumFeature(features, 'noAds') && !adDismissed && !isAssistantChat && (
        <div className="px-3 py-1 bg-amber-500/10 border-b border-amber-500/20 flex items-center justify-between gap-2 text-[11px] text-amber-800 dark:text-amber-300 z-10 shrink-0">
          <button
            type="button"
            onClick={() => onOpenPremium?.()}
            className="flex items-center gap-1.5 font-medium hover:underline cursor-pointer truncate"
          >
            <Crown className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Sponsored · Go Premium (from ₹49) for No Ads & Max Shield</span>
          </button>
          <button
            type="button"
            onClick={() => setAdDismissed(true)}
            className="p-0.5 cursor-pointer shrink-0"
            aria-label="Dismiss banner"
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Inline Toast */}
      {toastInfo && (
        <div className="px-3 py-1.5 bg-[#1668C7] text-white text-xs font-medium text-center z-20 shrink-0">
          {toastInfo}
        </div>
      )}

      {/* Messages Canvas */}
      <div
        ref={messagesScrollRef}
        onScroll={(e) => {
          const el = e.currentTarget;
          const distFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
          setShowScrollBottom(distFromBottom > 180);
        }}
        style={wallpaperStyle}
        className={`flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 md:px-10 py-4 space-y-2.5 relative overscroll-contain transition-all ${
          features?.screenPrivacyBlur ? 'blur-[6px] hover:blur-none focus-within:blur-none' : ''
        }`}
        onClick={() => setActiveMsgId(null)}
      >
        <div className="max-w-md mx-auto my-2 px-4 py-1.5 rounded-full bg-black/30 dark:bg-black/45 backdrop-blur-sm text-white text-[11.5px] text-center shadow-xs flex items-center justify-center gap-2">
          <Lock className="w-3.5 h-3.5 text-white/90 shrink-0" />
          <span>
            <strong className="font-semibold">End-to-end encrypted.</strong>{' '}
            {isAssistantChat
              ? 'Your MingleWaveChat Assistant chats and calls stay private.'
              : chat.type === 'group'
                ? 'Messages and calls are private to members of this group.'
                : chat.type === 'community'
                  ? 'Channel messages are secured for joined subscribers.'
                  : 'Messages and calls are private in this chat.'}
          </span>
        </div>

        {chat.disappearingMode !== 'off' && (
          <div className="max-w-xs mx-auto my-2 px-3.5 py-1 rounded-full bg-black/30 dark:bg-black/45 backdrop-blur-sm text-white text-[11px] text-center flex items-center justify-center gap-1.5">
            <Timer className="w-3.5 h-3.5 shrink-0" />
            <span>Auto-delete timer: {chat.disappearingMode}</span>
          </div>
        )}

        {visibleMessages.map((msg) => {
          const isMine = msg.senderId === currentUser.uid;
          const isAssistant = msg.senderId === MINGLE_ASSISTANT_ID;
          const isStarred = msg.starredBy.includes(currentUser.uid);
          const isPlaying = playingAudioId === msg.messageId;
          const isSpeaking = speakingMsgId === msg.messageId;

          return (
            <div
              key={msg.messageId}
              className={`flex flex-col ${isMine ? 'items-end' : 'items-start'} relative group`}
            >
              <div
                onTouchStart={(e) => {
                  const touch = e.touches[0];
                  if (touch) startMsgLongPress(msg.messageId, touch.clientX, touch.clientY);
                }}
                onTouchMove={(e) => {
                  const touch = e.touches[0];
                  if (touch) moveMsgLongPress(touch.clientX, touch.clientY);
                }}
                onTouchEnd={() => clearMsgPressTimer()}
                onTouchCancel={() => clearMsgPressTimer()}
                onMouseDown={(e) => {
                  if (e.button !== 0) return;
                  startMsgLongPress(msg.messageId, e.clientX, e.clientY);
                }}
                onMouseMove={(e) => moveMsgLongPress(e.clientX, e.clientY)}
                onMouseUp={() => clearMsgPressTimer()}
                onMouseLeave={() => clearMsgPressTimer()}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  clearMsgPressTimer();
                  openMsgContextMenu(msg.messageId);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (suppressMsgClickRef.current) {
                    suppressMsgClickRef.current = false;
                    return;
                  }
                  setActiveMsgId(
                    activeMsgId === msg.messageId ? null : msg.messageId
                  );
                }}
                className={`relative max-w-[85%] sm:max-w-[70%] lg:max-w-[58%] rounded-2xl px-3 py-2 shadow-xs cursor-pointer transition-transform select-none [-webkit-touch-callout:none] ${
                  activeMsgId === msg.messageId ? 'ring-2 ring-[#3390EC]/70' : ''
                } ${
                  isMine
                    ? 'bg-[#EEFFDE] dark:bg-[#2B5278] text-[#0F1419] dark:text-white rounded-br-sm'
                    : 'bg-white dark:bg-[#182533] text-[#0F1419] dark:text-white rounded-bl-sm'
                }`}
              >
                {!isMine && (chat.type === 'group' || chat.type === 'community') && (
                  <div className="text-[11.5px] font-semibold text-[#3390EC] dark:text-[#6AB2F2] mb-0.5 truncate">
                    {msg.senderName}
                  </div>
                )}
                {msg.replyToId && !msg.isDeletedForEveryone && (
                  <div className="mb-1.5 pl-2.5 pr-2 py-1 rounded-r-lg border-l-2 border-[#3390EC] bg-[#3390EC]/10 dark:bg-white/10 text-xs">
                    <div className="font-semibold text-[#3390EC] dark:text-[#6AB2F2] truncate">
                      {msg.replyToSender}
                    </div>
                    <div className="text-[#4D627B] dark:text-white/75 truncate">
                      {stripFormattingMarkers(msg.replyToText || '')}
                    </div>
                  </div>
                )}

                {msg.isDeletedForEveryone ? (
                  <p className="text-[13.5px] italic text-[#657A94] dark:text-[#7C92AD] flex items-center gap-1.5 pr-12">
                    <Ban className="w-3.5 h-3.5" />
                    <span>This message was deleted</span>
                  </p>
                ) : (
                  <>
                    {msg.type === 'image' && msg.mediaUrl && (() => {
                      const isViewOnce = isViewOnceText(msg.text || '');
                      const alreadyOpened = Boolean(
                        features?.openedViewOnceIds.includes(msg.messageId)
                      );
                      if (isViewOnce) {
                        return (
                          <button
                            type="button"
                            disabled={alreadyOpened && !isMine}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (alreadyOpened && !isMine) return;
                              onViewImage(
                                msg.mediaUrl,
                                `View Once · ${stripViewOncePrefix(msg.text || '')}`
                              );
                              if (!isMine) {
                                onUpdateFeatures?.((prev) => ({
                                  ...prev,
                                  openedViewOnceIds: prev.openedViewOnceIds.includes(msg.messageId)
                                    ? prev.openedViewOnceIds
                                    : [...prev.openedViewOnceIds, msg.messageId],
                                }));
                              }
                            }}
                            className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl border text-xs font-semibold mb-1 min-w-[180px] ${
                              alreadyOpened && !isMine
                                ? 'bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 text-[#657A94] cursor-default'
                                : 'bg-[#1682FB]/15 border-[#1682FB]/40 text-[#1668C7] dark:text-[#2AABEE] hover:bg-[#1682FB]/25 cursor-pointer'
                            }`}
                          >
                            <span className="w-7 h-7 rounded-full border-2 border-dashed border-current flex items-center justify-center text-[11px] font-bold shrink-0">
                              1
                            </span>
                            <span>{alreadyOpened && !isMine ? 'Opened' : 'View Once Photo'}</span>
                          </button>
                        );
                      }
                      return (
                        <div className="mb-1.5 -mx-1 -mt-0.5 space-y-1.5">
                          <img
                            src={msg.mediaUrl}
                            alt={msg.text || 'Shared photo'}
                            referrerPolicy="no-referrer"
                            onClick={(e) => {
                              e.stopPropagation();
                              onViewImage(msg.mediaUrl, msg.text);
                            }}
                            className="rounded-xl max-h-80 w-full object-cover bg-black/10"
                          />
                          {isAssistant && msg.mediaUrl.startsWith('data:image/') && (
                            <div className="px-1 flex items-center justify-end gap-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  exportImageDataUrlAsPng(
                                    msg.mediaUrl,
                                    `mingle-ai-${msg.messageId.slice(-6)}.png`
                                  );
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-black/5 dark:bg-white/10 hover:bg-[#1682FB]/15 text-[11px] font-semibold text-[#1668C7] dark:text-[#2AABEE] cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>Download PNG</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {msg.type === 'audio' && (() => {
                      const studioMeta = decodeStudioAudioMeta(msg.mediaUrl || '');
                      if (studioMeta) {
                        const voiceLabel = getAssistantVoiceOption(
                          (studioMeta.voiceType as AssistantVoiceId) || assistantVoice
                        ).label;
                        const lyricsExpanded = Boolean(expandedLyricsIds[msg.messageId]);
                        const isBusyLoading = loadingAudioId === msg.messageId;
                        return (
                          <div className="space-y-2 py-0.5 min-w-[240px] max-w-sm">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-[13px] font-bold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                                  {studioMeta.title}
                                </div>
                                <div className="text-[11px] text-[#1668C7] dark:text-[#2AABEE] font-medium truncate">
                                  {studioMeta.style} ·{' '}
                                  {studioMeta.isInstrumental
                                    ? studioMeta.ttsQuotaFallback
                                      ? 'Beat Instrumental (Voice Quota Limit)'
                                      : 'AI Stereo Instrumental'
                                    : studioMeta.ttsQuotaFallback
                                      ? 'Device Voice Fallback'
                                      : studioMeta.withMusic
                                        ? 'With Background Beat'
                                        : 'Without Music (Vocal Only)'}
                                </div>
                              </div>
                            </div>

                            <div className="flex items-center gap-2.5 p-2 rounded-xl bg-black/5 dark:bg-black/25">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  togglePlayAudio(msg);
                                }}
                                disabled={isBusyLoading}
                                className="w-10 h-10 rounded-full bg-[#1682FB] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-70"
                                aria-label={isPlaying ? 'Pause audio' : 'Play audio'}
                              >
                                {isBusyLoading ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : isPlaying ? (
                                  <Pause className="w-4 h-4 fill-white" />
                                ) : (
                                  <Play className="w-4 h-4 fill-white ml-0.5" />
                                )}
                              </button>
                              <div className="flex-1 min-w-0 space-y-1">
                                <div className="flex items-center gap-0.5 h-5">
                                  {[35, 70, 50, 92, 65, 85, 45, 78, 55, 88, 62, 48, 74, 42, 68, 50].map(
                                    (h, idx) => (
                                      <span
                                        key={idx}
                                        style={{ height: `${h}%` }}
                                        className={`w-1 rounded-full transition-colors ${
                                          isPlaying ? 'bg-[#1682FB]' : 'bg-[#7C92AD]/60'
                                        }`}
                                      />
                                    )
                                  )}
                                </div>
                                <div className="flex items-center justify-between text-[10.5px] text-[#657A94] dark:text-[#7C92AD] tabular-nums">
                                  <span>{formatDuration(studioMeta.durationSec || msg.audioDurationSec || 12)}</span>
                                  <span className="truncate max-w-[130px]">{voiceLabel}</span>
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedLyricsIds((prev) => ({
                                    ...prev,
                                    [msg.messageId]: !prev[msg.messageId],
                                  }));
                                }}
                                className="px-2.5 py-1 rounded-lg bg-black/5 dark:bg-white/10 hover:bg-black/10 text-[11px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer"
                              >
                                {lyricsExpanded ? 'Hide Lyrics' : 'Show Lyrics'}
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDownloadStudioAudio(msg);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#1682FB]/15 hover:bg-[#1682FB]/25 text-[11px] font-semibold text-[#1668C7] dark:text-[#2AABEE] cursor-pointer"
                              >
                                <Download className="w-3 h-3" />
                                <span>Download WAV</span>
                              </button>
                            </div>

                            {lyricsExpanded && studioMeta.lyrics && (
                              <div
                                dir="auto"
                                className="p-2.5 rounded-xl bg-black/[0.04] dark:bg-black/25 text-xs leading-relaxed whitespace-pre-wrap text-[#0B1220] dark:text-[#EEF4FC]"
                              >
                                {studioMeta.lyrics}
                              </div>
                            )}
                          </div>
                        );
                      }

                      const transcript = transcriptByMsgId[msg.messageId];
                      const isTranscribing = transcribingMsgId === msg.messageId;
                      // Deterministic 28-bar Telegram-style waveform sculpted from messageId
                      const seed = Array.from(msg.messageId || 'mw').reduce(
                        (acc, ch, i) => acc + ch.charCodeAt(0) * (i + 3),
                        0
                      );
                      const bars = Array.from({ length: 28 }, (_, i) => {
                        const wave = Math.abs(Math.sin((seed + i * 17) * 0.43));
                        const env = Math.sin(((i + 1) / 29) * Math.PI);
                        return Math.max(18, Math.min(96, Math.round((wave * 0.65 + env * 0.35) * 96)));
                      });
                      return (
                        <div className="space-y-1.5 py-0.5 min-w-[260px] max-w-[330px]">
                          {/* Exact Telegram Dark Midnight-Navy + Electric Blue Voice Pill */}
                          <div className="flex items-center gap-3 px-2.5 py-2 rounded-[22px] bg-[#E8F1FD] dark:bg-[#1A2538] border border-[#1682FB]/15 dark:border-white/[0.06] shadow-xs">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                togglePlayAudio(msg);
                              }}
                              className="w-11 h-11 rounded-full bg-[#1682FB] hover:bg-[#0E6FE0] active:scale-95 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-md shadow-[#1682FB]/25 transition-all"
                              aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
                            >
                              {isPlaying ? (
                                <Pause className="w-5 h-5 fill-white" />
                              ) : (
                                <Play className="w-5 h-5 fill-white ml-0.5" />
                              )}
                            </button>

                            <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
                              <div className="flex items-center gap-[2.5px] h-7">
                                {bars.map((h, idx) => (
                                  <span
                                    key={idx}
                                    style={{ height: `${h}%` }}
                                    className={`w-[2.5px] rounded-full transition-colors ${
                                      isPlaying
                                        ? idx % 3 === 0
                                          ? 'bg-[#60A5FA]'
                                          : 'bg-[#1682FB]'
                                        : 'bg-[#5A759E]/70 dark:bg-[#9FB2CC]/65'
                                    }`}
                                  />
                                ))}
                              </div>
                            </div>

                            <div className="flex flex-col items-end justify-between self-stretch shrink-0 pl-1">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  cyclePlaybackSpeed();
                                }}
                                className="w-7 h-7 rounded-full bg-[#1682FB] text-white text-[9.5px] font-bold flex items-center justify-center shadow-sm cursor-pointer hover:bg-[#0E6FE0]"
                                title="Change playback speed"
                                aria-label="Change playback speed"
                              >
                                {playbackSpeed === 1 ? (
                                  <Volume2 className="w-3.5 h-3.5" />
                                ) : (
                                  <span>{playbackSpeed}x</span>
                                )}
                              </button>
                              <div className="flex items-center gap-1 mt-0.5">
                                <span className="text-[10.5px] font-medium text-[#3B5579] dark:text-[#C5D3E8] tabular-nums whitespace-nowrap">
                                  {formatBubbleTime(msg.createdAtMs)}
                                </span>
                                <Mic className="w-3.5 h-3.5 text-[#1682FB] shrink-0" />
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-between px-2 text-[10.5px] text-[#4D627B] dark:text-[#8FA3BF] tabular-nums">
                            <span>{formatDuration(msg.audioDurationSec || 1)}</span>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTranscribeVoice(msg);
                              }}
                              disabled={isTranscribing}
                              className="px-2 py-0.5 rounded-full bg-[#1682FB]/12 hover:bg-[#1682FB]/20 text-[10px] font-bold text-[#1682FB] dark:text-[#60A5FA] cursor-pointer disabled:opacity-60"
                            >
                              {isTranscribing ? 'Transcribing...' : transcript ? 'Re-text' : 'Transcribe'}
                            </button>
                          </div>

                          {transcript && (
                            <div
                              dir="auto"
                              className="px-3 py-2 rounded-xl bg-black/5 dark:bg-[#111B2E] border border-black/5 dark:border-white/[0.06] text-xs text-[#0B1220] dark:text-[#EEF4FC] leading-snug"
                            >
                              {transcript}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {msg.type === 'document' && (() => {
                      if (msg.mediaUrl?.startsWith('data:text/html')) {
                        let decodedHtml = '';
                        try {
                          decodedHtml = decodeURIComponent(
                            msg.mediaUrl.replace(/^data:text\/html[^,]*,/, '')
                          );
                        } catch {
                          decodedHtml = '';
                        }
                        const [siteTitle, ...descParts] = (msg.text || 'AI Website').split('\n');
                        const siteDesc = descParts.join(' ').trim();
                        const showCode = Boolean(expandedCodeIds[msg.messageId]);
                        const copied = copiedCodeId === msg.messageId;

                        return (
                          <div className="space-y-2.5 min-w-[240px] max-w-md py-0.5">
                            <div className="flex items-start gap-2.5 p-2.5 rounded-xl bg-black/5 dark:bg-black/25">
                              <div className="w-9 h-9 rounded-lg bg-[#1682FB] text-white flex items-center justify-center shrink-0">
                                <Globe className="w-5 h-5" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="text-[13px] font-bold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                                  {siteTitle || 'AI Generated Website'}
                                </div>
                                {siteDesc && (
                                  <div className="text-[11.5px] text-[#4D627B] dark:text-[#9DB2CB] leading-snug mt-0.5">
                                    {siteDesc}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPreviewSite({
                                    title: siteTitle || 'AI Website Preview',
                                    html: decodedHtml,
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#3390EC] hover:brightness-110 text-white text-xs font-semibold cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Live Preview</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  navigator.clipboard?.writeText(decodedHtml);
                                  setCopiedCodeId(msg.messageId);
                                  window.setTimeout(() => setCopiedCodeId(null), 2000);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-white/10 text-[11.5px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer"
                              >
                                {copied ? <Check className="w-3.5 h-3.5 text-[#1682FB]" /> : <Copy className="w-3.5 h-3.5" />}
                                <span>{copied ? 'Copied' : 'Copy Code'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const blob = new Blob([decodedHtml], { type: 'text/html' });
                                  const url = URL.createObjectURL(blob);
                                  const a = document.createElement('a');
                                  a.href = url;
                                  a.download = 'mingle-ai-website.html';
                                  a.click();
                                  window.setTimeout(() => URL.revokeObjectURL(url), 2500);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-white/10 text-[11.5px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>HTML</span>
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setExpandedCodeIds((prev) => ({
                                    ...prev,
                                    [msg.messageId]: !prev[msg.messageId],
                                  }));
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-white/10 text-[11.5px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer"
                              >
                                <Code2 className="w-3.5 h-3.5" />
                                <span>{showCode ? 'Hide Code' : 'View Code'}</span>
                              </button>
                            </div>

                            {showCode && (
                              <pre
                                onClick={(e) => e.stopPropagation()}
                                className="max-h-56 overflow-auto p-2.5 rounded-xl bg-[#0F172A] text-[#E2E8F0] text-[11px] leading-relaxed font-mono select-text"
                              >
                                <code>{decodedHtml}</code>
                              </pre>
                            )}
                          </div>
                        );
                      }

                      const fileName = getDownloadFileName(msg.text, 'file');
                      const isApkFile = fileName.toLowerCase().endsWith('.apk');
                      const safeMediaHref =
                        msg.mediaUrl &&
                        (msg.mediaUrl.startsWith('data:') ||
                          msg.mediaUrl.startsWith('http://') ||
                          msg.mediaUrl.startsWith('https://'))
                          ? msg.mediaUrl
                          : '';
                      const isHttpMedia =
                        safeMediaHref.startsWith('http://') ||
                        safeMediaHref.startsWith('https://');

                      return (
                        <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-black/5 dark:bg-black/25 mb-1 min-w-[210px] max-w-xs">
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                              isApkFile
                                ? 'bg-[#1682FB] text-white'
                                : 'bg-[#1682FB]/15 text-[#1682FB]'
                            }`}
                          >
                            {isApkFile ? (
                              <Package className="w-5 h-5" />
                            ) : (
                              <FileText className="w-5 h-5" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-semibold break-all text-[#0B1220] dark:text-[#EEF4FC]">
                              {msg.text}
                            </div>
                            <div className="text-[10.5px] text-[#657A94] dark:text-[#9DB2CB] mt-0.5">
                              {safeMediaHref
                                ? isApkFile
                                  ? 'Android APK · Ready to download'
                                  : 'Tap to download file'
                                : 'No file data — share link to download'}
                            </div>
                          </div>
                          {safeMediaHref && (
                            <a
                              href={safeMediaHref}
                              download={fileName}
                              target={isHttpMedia ? '_blank' : undefined}
                              rel={isHttpMedia ? 'noopener noreferrer' : undefined}
                              onClick={(e) => e.stopPropagation()}
                              onTouchStart={(e) => e.stopPropagation()}
                              aria-label={`Download ${fileName}`}
                              className="w-9 h-9 rounded-full bg-[#3390EC] hover:brightness-110 text-white flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Download className="w-4 h-4" />
                            </a>
                          )}
                        </div>
                      );
                    })()}

                    {msg.type === 'location' && (
                      <div className="flex items-center gap-2.5 p-2 rounded-xl bg-black/5 dark:bg-black/20 mb-1">
                        <MapPin className="w-6 h-6 text-rose-500 shrink-0" />
                        <span className="text-xs font-medium break-words">
                          {renderMessageTextWithLinks(msg.text, {
                            blockLinks: parentalBlockExternalLinks,
                            safeWordFilter: parentalSafeWordFilter,
                          })}
                        </span>
                      </div>
                    )}

                    {msg.type !== 'audio' &&
                      msg.type !== 'document' &&
                      msg.type !== 'location' &&
                      msg.text &&
                      !(msg.type === 'image' && isViewOnceText(msg.text)) && (() => {
                        const poll = decodePollMessage(msg.text);
                        if (poll) {
                          const votesMap = features?.pollVotesByMessageId[msg.messageId] || {};
                          const myVote = votesMap[currentUser.uid];
                          const totalVotes = Object.keys(votesMap).length;
                          return (
                            <div
                              className="min-w-[230px] max-w-xs space-y-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[#1668C7] dark:text-[#2AABEE]">
                                <BarChart2 className="w-3.5 h-3.5" />
                                <span>
                                  {poll.isQuiz ? 'Quiz Poll' : 'Poll'}
                                  {poll.isAnonymous ? ' · Anonymous' : ''}
                                </span>
                              </div>
                              <div className="text-sm font-bold leading-snug">{poll.question}</div>
                              <div className="space-y-1.5">
                                {poll.options.map((opt, idx) => {
                                  const count = Object.values(votesMap).filter((v) => v === idx).length;
                                  const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                                  const picked = myVote === idx;
                                  const isRight = poll.isQuiz && myVote !== undefined && poll.correctIndex === idx;
                                  return (
                                    <button
                                      key={`${msg.messageId}_opt_${idx}`}
                                      type="button"
                                      onClick={() =>
                                        onUpdateFeatures?.((prev) => ({
                                          ...prev,
                                          pollVotesByMessageId: {
                                            ...prev.pollVotesByMessageId,
                                            [msg.messageId]: {
                                              ...(prev.pollVotesByMessageId[msg.messageId] || {}),
                                              [currentUser.uid]: idx,
                                            },
                                          },
                                        }))
                                      }
                                      className={`relative w-full overflow-hidden rounded-lg px-2.5 py-2 text-left text-xs border transition-colors cursor-pointer ${
                                        isRight
                                          ? 'border-sky-500 bg-sky-500/15'
                                          : picked
                                            ? 'border-[#1682FB] bg-[#1682FB]/15'
                                            : 'border-black/10 dark:border-white/15 bg-black/[0.03] dark:bg-black/20'
                                      }`}
                                    >
                                      <div
                                        style={{ width: `${pct}%` }}
                                        className="absolute inset-y-0 left-0 bg-[#1682FB]/20 transition-all"
                                      />
                                      <div className="relative flex items-center justify-between gap-2">
                                        <span className="font-medium truncate">
                                          {picked ? '✓ ' : ''}
                                          {opt}
                                          {isRight ? ' (Correct)' : ''}
                                        </span>
                                        <span className="text-[10.5px] opacity-75 tabular-nums shrink-0">
                                          {count} ({pct}%)
                                        </span>
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                              <div className="text-[10.5px] opacity-70">
                                {totalVotes} vote{totalVotes === 1 ? '' : 's'}
                              </div>
                            </div>
                          );
                        }

                        const evt = decodeEventMessage(msg.text);
                        if (evt) {
                          const rsvp = features?.eventRsvpByMessageId[msg.messageId];
                          return (
                            <div
                              className="min-w-[230px] max-w-xs space-y-2 p-2.5 rounded-xl bg-black/5 dark:bg-black/25"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wide text-[#1668C7] dark:text-[#2AABEE]">
                                <Calendar className="w-3.5 h-3.5" />
                                <span>Group Event</span>
                              </div>
                              <div className="text-sm font-bold">{evt.title}</div>
                              <div className="text-xs opacity-80 space-y-0.5">
                                {evt.dateTime && <div>🕒 {evt.dateTime}</div>}
                                {evt.location && <div>📍 {evt.location}</div>}
                                {evt.description && <div className="pt-1">{evt.description}</div>}
                              </div>
                              <div className="flex items-center gap-1.5 pt-1">
                                {(['going', 'maybe', 'not_going'] as const).map((status) => (
                                  <button
                                    key={status}
                                    type="button"
                                    onClick={() =>
                                      onUpdateFeatures?.((prev) => ({
                                        ...prev,
                                        eventRsvpByMessageId: {
                                          ...prev.eventRsvpByMessageId,
                                          [msg.messageId]: status,
                                        },
                                      }))
                                    }
                                    className={`flex-1 py-1 rounded-lg text-[10.5px] font-semibold cursor-pointer ${
                                      rsvp === status
                                        ? 'bg-[#1682FB] text-white'
                                        : 'bg-white/80 dark:bg-white/10 text-[#0B1220] dark:text-[#EEF4FC]'
                                    }`}
                                  >
                                    {status === 'going' ? 'Going' : status === 'maybe' ? 'Maybe' : 'No'}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        }

                        const contact = decodeContactCard(msg.text);
                        if (contact) {
                          return (
                            <div
                              className="min-w-[220px] max-w-xs p-2.5 rounded-xl bg-black/5 dark:bg-black/25 space-y-2"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="flex items-center gap-2.5">
                                <div className="w-9 h-9 rounded-full bg-[#1682FB] text-white flex items-center justify-center shrink-0">
                                  <UserPlus className="w-4 h-4" />
                                </div>
                                <div className="min-w-0">
                                  <div className="text-sm font-bold truncate">{contact.name}</div>
                                  <div className="text-xs opacity-80 truncate">{contact.phone}</div>
                                  {contact.note && (
                                    <div className="text-[11px] opacity-70 truncate">{contact.note}</div>
                                  )}
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <a
                                  href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`}
                                  className="flex-1 py-1.5 rounded-lg bg-[#1682FB] text-white text-[11px] font-semibold text-center"
                                >
                                  Call
                                </a>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard?.writeText(contact.phone).catch(() => {});
                                    showToast('Phone number copied!');
                                  }}
                                  className="flex-1 py-1.5 rounded-lg bg-white/80 dark:bg-white/10 text-[11px] font-semibold cursor-pointer"
                                >
                                  Copy
                                </button>
                              </div>
                            </div>
                          );
                        }

                        const apkUrls = parentalBlockExternalLinks ? [] : extractApkUrls(msg.text);
                        const translated = translatedByMsgId[msg.messageId];
                        return (
                          <div className="space-y-2">
                            <p
                              dir="auto"
                              className={`${fontSizeClass} leading-snug whitespace-pre-wrap break-words pr-1`}
                            >
                              {renderMessageTextWithLinks(msg.text, {
                                blockLinks: parentalBlockExternalLinks,
                                safeWordFilter: parentalSafeWordFilter,
                              })}
                            </p>
                            {translatingMsgId === msg.messageId && (
                              <div className="text-[11px] text-[#1668C7] dark:text-[#2AABEE] flex items-center gap-1">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                <span>Translating...</span>
                              </div>
                            )}
                            {translated && (
                              <div
                                dir="auto"
                                className="px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-black/25 text-xs leading-snug"
                              >
                                <div className="text-[10px] font-semibold text-[#1668C7] dark:text-[#2AABEE] mb-0.5">
                                  Translated ({translated.lang})
                                </div>
                                {renderMessageTextWithLinks(translated.text, {
                                  blockLinks: parentalBlockExternalLinks,
                                  safeWordFilter: parentalSafeWordFilter,
                                })}
                              </div>
                            )}
                            {apkUrls.map((apkUrl) => {
                              const apkName = getApkFileNameFromUrl(apkUrl);
                              return (
                                <a
                                  key={apkUrl}
                                  href={apkUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  download={apkName}
                                  onClick={(e) => e.stopPropagation()}
                                  onTouchStart={(e) => e.stopPropagation()}
                                  className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#1682FB]/12 hover:bg-[#1682FB]/20 border border-[#1682FB]/30 transition-colors cursor-pointer"
                                >
                                  <div className="w-9 h-9 rounded-lg bg-[#1682FB] text-white flex items-center justify-center shrink-0">
                                    <Package className="w-5 h-5" />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                                      {apkName}
                                    </div>
                                    <div className="text-[10.5px] text-[#1668C7] dark:text-[#2AABEE] flex items-center gap-1">
                                      <span>Download APK</span>
                                      <ExternalLink className="w-3 h-3" />
                                    </div>
                                  </div>
                                  <Download className="w-4 h-4 text-[#1682FB] shrink-0" />
                                </a>
                              );
                            })}
                          </div>
                        );
                      })()}
                  </>
                )}

                <div className="flex items-center justify-between gap-3 mt-1.5 text-[10.5px] text-[#657A94] dark:text-[#9DB2CB]/80 tabular-nums select-none">
                  {isAssistant && !msg.isDeletedForEveryone && msg.text ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleSpeakMsg(msg);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1668C7] dark:text-[#2AABEE] hover:underline cursor-pointer"
                    >
                      {isSpeaking ? (
                        <>
                          <VolumeX className="w-3.5 h-3.5" />
                          <span>Stop</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Listen</span>
                        </>
                      )}
                    </button>
                  ) : (
                    <span />
                  )}

                  <div
                    className={`flex items-center gap-1 ${
                      isMine
                        ? 'text-[#4FAE4E] dark:text-[#7AB8F5]'
                        : 'text-[#707579] dark:text-[#7F91A4]'
                    }`}
                  >
                    {isStarred && <Star className="w-3 h-3 fill-current" />}
                    {msg.isEdited && !msg.isDeletedForEveryone && (
                      <span className="italic opacity-80">edited</span>
                    )}
                    <span>{formatBubbleTime(msg.createdAtMs)}</span>
                    {isMine && !msg.isDeletedForEveryone && (
                      <span>
                        {msg.status === 'read' ? (
                          <CheckCheck className="w-3.5 h-3.5 text-[#4FAE4E] dark:text-[#6AB2F2]" />
                        ) : msg.status === 'delivered' ? (
                          <CheckCheck className="w-3.5 h-3.5" />
                        ) : (
                          <Check className="w-3.5 h-3.5" />
                        )}
                      </span>
                    )}
                  </div>
                </div>

                {msg.reactionEmoji && !msg.isDeletedForEveryone && (
                  <div
                    className={`absolute -bottom-2.5 ${
                      isMine ? 'right-2' : 'left-2'
                    } bg-white dark:bg-[#17212B] border border-black/10 dark:border-white/10 rounded-full px-1.5 py-0.5 text-xs shadow-xs`}
                  >
                    {msg.reactionEmoji}
                  </div>
                )}
              </div>

              {activeMsgId === msg.messageId && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`mt-2 z-30 bg-white dark:bg-[#1B2838] rounded-2xl shadow-xl border border-black/10 dark:border-white/10 p-2 space-y-1.5 ${
                    isMine ? 'self-end' : 'self-start'
                  }`}
                >
                  {!msg.isDeletedForEveryone && (
                    <div className="flex items-center gap-1 px-1 pb-1.5 border-b border-black/5 dark:border-white/10">
                      {REACTION_EMOJIS.map((em) => (
                        <button
                          key={em}
                          type="button"
                          onClick={() => {
                            onReactMessage(msg, msg.reactionEmoji === em ? '' : em);
                            setActiveMsgId(null);
                          }}
                          className="w-8 h-8 rounded-full hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center justify-center text-base cursor-pointer"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1 text-xs font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                    {!msg.isDeletedForEveryone && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingMsg(null);
                            setReplyTo(msg);
                            setActiveMsgId(null);
                            window.setTimeout(() => composerInputRef.current?.focus(), 0);
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Reply className="w-3.5 h-3.5" />
                          <span>Reply</span>
                        </button>
                        {isMine && msg.type === 'text' && (
                          <button
                            type="button"
                            onClick={() => {
                              setReplyTo(null);
                              setEditingMsg(msg);
                              setText(msg.text);
                              setActiveMsgId(null);
                              window.setTimeout(() => composerInputRef.current?.focus(), 0);
                            }}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            onToggleStar(msg);
                            setActiveMsgId(null);
                          }}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" />
                          <span>{isStarred ? 'Unstar' : 'Star'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyMsg(msg)}
                          className="min-h-[40px] px-3 py-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>{copiedMsgId === msg.messageId ? 'Copied!' : 'Copy'}</span>
                        </button>
                        {onUpdateFeatures && (
                          <button
                            type="button"
                            onClick={() => {
                              const pinned = features?.pinnedMessageByChat[chat.chatId];
                              const isSame = pinned?.messageId === msg.messageId;
                              onUpdateFeatures((prev) => {
                                const nextPins = { ...prev.pinnedMessageByChat };
                                if (isSame) {
                                  delete nextPins[chat.chatId];
                                } else {
                                  nextPins[chat.chatId] = {
                                    messageId: msg.messageId,
                                    text: (msg.text || msg.type).slice(0, 120),
                                    senderName: msg.senderId === currentUser.uid ? 'You' : msg.senderName,
                                  };
                                }
                                return { ...prev, pinnedMessageByChat: nextPins };
                              });
                              setActiveMsgId(null);
                            }}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Pin className="w-3.5 h-3.5" />
                            <span>
                              {features?.pinnedMessageByChat[chat.chatId]?.messageId === msg.messageId
                                ? 'Unpin'
                                : 'Pin'}
                            </span>
                          </button>
                        )}
                        {onForwardMessage && allChats.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setForwardMsg(msg);
                              setActiveMsgId(null);
                            }}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-1.5 cursor-pointer"
                          >
                            <Forward className="w-3.5 h-3.5" />
                            <span>Forward</span>
                          </button>
                        )}
                        {msg.type === 'text' && msg.text && !msg.text.startsWith('[[') && (
                          <div className="flex items-center gap-0.5 rounded-lg bg-[#EFF3F8] dark:bg-[#111B2E] px-1">
                            <Languages className="w-3.5 h-3.5 text-[#1682FB] ml-1" />
                            {(['Hindi', 'Urdu', 'English'] as const).map((lang) => (
                              <button
                                key={lang}
                                type="button"
                                onClick={() => handleTranslateMessage(msg, lang)}
                                className="min-h-[36px] px-2 py-1 text-[11px] font-semibold hover:text-[#1682FB] cursor-pointer"
                              >
                                {lang}
                              </button>
                            ))}
                          </div>
                        )}
                        {onUpdateFeatures && (features?.messageEditHistory[msg.messageId]?.length || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setHistoryMsg(msg);
                              setActiveMsgId(null);
                            }}
                            className="min-h-[40px] px-3 py-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-1.5 cursor-pointer"
                          >
                            <History className="w-3.5 h-3.5 text-amber-500" />
                            <span>History</span>
                          </button>
                        )}
                        {onUpdateFeatures && (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateFeatures((prev) => ({
                                  ...prev,
                                  messageReminders: [
                                    {
                                      id: `rem_${Date.now()}`,
                                      chatId: chat.chatId,
                                      messageId: msg.messageId,
                                      text: (msg.text || msg.type).slice(0, 140),
                                      dueLabel: 'Later today',
                                      kind: (isMine ? 'followup' : 'reminder') as
                                        | 'followup'
                                        | 'reminder',
                                      done: false,
                                      createdAtMs: Date.now(),
                                    },
                                    ...prev.messageReminders,
                                  ].slice(0, 50),
                                }));
                                setActiveMsgId(null);
                                showToast(isMine ? 'Follow-up reminder saved!' : 'Message reminder saved!');
                              }}
                              className="min-h-[40px] px-3 py-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-1.5 cursor-pointer"
                            >
                              <Bell className="w-3.5 h-3.5 text-[#1682FB]" />
                              <span>{isMine ? 'Follow-up' : 'Remind'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                onUpdateFeatures((prev) => ({
                                  ...prev,
                                  snoozedMessageIds: Array.from(
                                    new Set([...prev.snoozedMessageIds, msg.messageId])
                                  ),
                                }));
                                setActiveMsgId(null);
                                showToast('Message snoozed from chat view.');
                              }}
                              className="min-h-[40px] px-3 py-1.5 rounded-lg hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-1.5 cursor-pointer"
                            >
                              <Clock className="w-3.5 h-3.5 text-[#4D627B] dark:text-[#7C92AD]" />
                              <span>Snooze</span>
                            </button>
                          </>
                        )}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteMessage(msg, false);
                        setActiveMsgId(null);
                      }}
                      className="min-h-[40px] px-3 py-1.5 rounded-lg hover:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete for me</span>
                    </button>
                    {isMine && !msg.isDeletedForEveryone && (
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteMessage(msg, true);
                          setActiveMsgId(null);
                        }}
                        className="min-h-[40px] px-3 py-1.5 rounded-lg hover:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete for everyone</span>
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {(isTyping || peerActivity) && (
          <div className="flex items-start">
            <div className="bg-white dark:bg-[#17212B] rounded-2xl rounded-tl-sm px-4 py-2.5 shadow-xs text-xs text-[#1682FB] font-medium flex items-center gap-2">
              <span className="inline-flex gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-[#1682FB] animate-bounce [animation-delay:0ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#1682FB] animate-bounce [animation-delay:150ms]" />
                <span className="w-1.5 h-1.5 rounded-full bg-[#1682FB] animate-bounce [animation-delay:300ms]" />
              </span>
              <span>
                {isTyping
                  ? 'MingleWaveChat Assistant is thinking...'
                  : peerActivity?.type === 'recording'
                    ? isDirectChat
                      ? `${resolvedChatTitle} is recording audio...`
                      : `${peerActivity.name} is recording audio...`
                    : isDirectChat
                      ? `${resolvedChatTitle} is typing...`
                      : `${peerActivity?.name || 'Someone'} is typing...`}
              </span>
            </div>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Floating Scroll-to-Bottom Button */}
      {showScrollBottom && (
        <button
          type="button"
          onClick={() => scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' })}
          className="absolute right-4 bottom-24 z-20 w-10 h-10 rounded-full bg-white dark:bg-[#17212B] border border-black/10 dark:border-white/15 shadow-lg text-[#4D627B] dark:text-[#EEF4FC] flex items-center justify-center hover:bg-[#EFF3F8] dark:hover:bg-[#233245] cursor-pointer transition-transform active:scale-95"
          aria-label="Scroll to latest message"
        >
          <ChevronDown className="w-5 h-5" />
        </button>
      )}

      {/* Hidden File Inputs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => handlePhotoSelect(e, false)}
        className="hidden"
      />
      <input
        ref={viewOnceInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => handlePhotoSelect(e, true)}
        className="hidden"
      />
      <input
        ref={docInputRef}
        type="file"
        accept=".apk,application/vnd.android.package-archive,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.rar,.txt,.json,.csv,*/*"
        onChange={handleDocSelect}
        className="hidden"
      />

      {/* Mic Warning Banner */}
      {micWarning && (
        <div className="px-3 py-2 bg-amber-500/15 border-t border-amber-500/30 flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300 z-20">
          <span>{micWarning}</span>
          <button
            type="button"
            onClick={() => setMicWarning(null)}
            className="p-1 cursor-pointer"
            aria-label="Dismiss warning"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 5-Second Undo Send Banner */}
      {undoCountdown && (
        <div className="px-3 py-2 bg-[#0B1220] text-white border-t border-white/10 flex items-center justify-between gap-2 text-xs z-20">
          <div className="flex items-center gap-2 min-w-0">
            <Undo2 className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">
              Sent “{undoCountdown.text}” · Undo ({undoCountdown.secsLeft}s)
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const target = messages.find((m) => m.messageId === undoCountdown.msgId);
              setUndoCountdown(null);
              if (target) {
                onDeleteMessage(target, true);
                showToast('Message send cancelled!');
              }
            }}
            className="px-3 py-1 rounded-full bg-amber-500 text-white font-bold cursor-pointer shrink-0"
          >
            Undo
          </button>
        </div>
      )}

      {/* Editing Banner */}
      {editingMsg && (
        <div className="px-3 py-2 bg-[#EFF3F8] dark:bg-[#17212B] border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2 z-20">
          <div className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white dark:bg-[#233245] border border-[#1682FB]/40">
            <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB] flex items-center gap-1.5">
              <Pencil className="w-3 h-3" />
              <span>Editing message</span>
            </div>
            <div className="text-xs text-[#4D627B] dark:text-[#9DB2CB] truncate">
              {editingMsg.text}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingMsg(null);
              setText('');
            }}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#657A94] cursor-pointer"
            aria-label="Cancel editing"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Reply Preview Banner */}
      {!editingMsg && replyTo && (
        <div className="px-3 py-2 bg-[#EFF3F8] dark:bg-[#17212B] border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2 z-20">
          <div className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white dark:bg-[#233245] border border-[#1682FB]/30">
            <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB] truncate">
              {replyTo.senderId === currentUser.uid ? 'You' : replyTo.senderName}
            </div>
            <div className="text-xs text-[#4D627B] dark:text-[#9DB2CB] truncate">
              {replyTo.text || replyTo.type}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#657A94] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Pending Scheduled Messages Bar */}
      {(() => {
        const pendingForChat = (features?.scheduledMessages || []).filter(
          (item) => item.chatId === chat.chatId
        );
        if (pendingForChat.length === 0) return null;
        return (
          <div className="px-3 py-1.5 bg-[#1682FB]/10 border-t border-[#1682FB]/25 flex items-center justify-between gap-2 text-xs z-20 shrink-0">
            <div className="flex items-center gap-1.5 min-w-0 text-[#1668C7] dark:text-[#2AABEE]">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate font-medium">
                {pendingForChat.length} scheduled · Next:{' '}
                {new Date(pendingForChat[0].scheduledForMs).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={async () => {
                  const first = pendingForChat[0];
                  onUpdateFeatures?.((prev) => ({
                    ...prev,
                    scheduledMessages: prev.scheduledMessages.filter((m) => m.id !== first.id),
                  }));
                  await onSendMessage({ type: 'text', text: first.text });
                }}
                className="px-2 py-0.5 rounded bg-[#1682FB] text-white text-[10.5px] font-semibold cursor-pointer"
              >
                Send Now
              </button>
              <button
                type="button"
                onClick={() => {
                  const first = pendingForChat[0];
                  onUpdateFeatures?.((prev) => ({
                    ...prev,
                    scheduledMessages: prev.scheduledMessages.filter((m) => m.id !== first.id),
                  }));
                }}
                className="px-2 py-0.5 rounded bg-black/10 dark:bg-white/10 text-[10.5px] font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        );
      })()}

      {/* Emoji / Stickers / Custom Sticker / GIF Drawer */}
      {showEmoji && (
        <div className="bg-[#EFF3F8] dark:bg-[#17212B] border-t border-black/10 dark:border-white/10 z-20 shrink-0">
          <div className="flex items-center gap-1 px-2.5 pt-2 pb-1 border-b border-black/5 dark:border-white/10">
            {(
              [
                { id: 'emojis', label: 'Emojis' },
                { id: 'stickers', label: 'Stickers' },
                { id: 'create', label: '+ Create' },
                { id: 'gifs', label: 'GIFs' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setDrawerTab(tab.id)}
                className={`px-3 py-1 rounded-full text-xs font-semibold cursor-pointer ${
                  drawerTab === tab.id
                    ? 'bg-[#1682FB] text-white'
                    : 'text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/5 dark:hover:bg-white/10'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {drawerTab === 'emojis' && (
            <div className="px-3 py-2.5 grid grid-cols-6 sm:grid-cols-8 gap-1 max-h-48 overflow-y-auto">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setText((prev) => prev + em)}
                  className="h-10 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-xl flex items-center justify-center cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          )}

          {drawerTab === 'stickers' && (
            <div className="px-3 py-2.5 grid grid-cols-4 gap-2 max-h-52 overflow-y-auto">
              {(features?.customStickers || []).map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={async () => {
                    setShowEmoji(false);
                    await onSendMessage({
                      type: 'image',
                      text: `Sticker: ${st.label}`,
                      mediaUrl: st.dataUrl,
                      replyTo,
                    });
                    setReplyTo(null);
                  }}
                  className="p-1.5 rounded-xl bg-white dark:bg-[#233245] hover:scale-105 transition-transform flex flex-col items-center gap-1 cursor-pointer"
                >
                  <img src={st.dataUrl} alt={st.label} className="w-12 h-12 rounded-lg object-contain" />
                  <span className="text-[10px] truncate max-w-full text-[#4D627B] dark:text-[#9DB2CB]">
                    {st.label}
                  </span>
                </button>
              ))}
              {BUILTIN_STICKERS.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => handleSendSticker(st.emoji, st.label, st.bg)}
                  style={{ backgroundColor: st.bg }}
                  className="p-2 rounded-2xl text-white hover:scale-105 transition-transform flex flex-col items-center justify-center gap-0.5 cursor-pointer"
                >
                  <span className="text-2xl">{st.emoji}</span>
                  <span className="text-[10px] font-bold">{st.label}</span>
                </button>
              ))}
            </div>
          )}

          {drawerTab === 'create' && (
            <div className="px-3 py-3 space-y-2.5 max-h-56 overflow-y-auto">
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={stickerEmoji}
                  onChange={(e) => setStickerEmoji(e.target.value.slice(0, 4))}
                  placeholder="Emoji"
                  className="w-16 px-2.5 py-2 rounded-xl bg-white dark:bg-[#233245] text-center text-lg focus:outline-none"
                />
                <input
                  type="text"
                  value={stickerLabel}
                  onChange={(e) => setStickerLabel(e.target.value.slice(0, 16))}
                  placeholder="Sticker text..."
                  className="flex-1 min-w-[120px] px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
                />
                <input
                  type="color"
                  value={stickerBg}
                  onChange={(e) => setStickerBg(e.target.value)}
                  className="w-10 h-10 rounded-lg cursor-pointer border-0 bg-transparent"
                  aria-label="Sticker color"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <div
                  style={{ backgroundColor: stickerBg }}
                  className="px-3.5 py-2 rounded-xl text-white text-xs font-bold flex items-center gap-2"
                >
                  <span className="text-lg">{stickerEmoji || '✨'}</span>
                  <span>{stickerLabel || 'Preview'}</span>
                </div>
                <button
                  type="button"
                  onClick={handleCreateCustomSticker}
                  className="px-4 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-semibold cursor-pointer"
                >
                  Save & Send
                </button>
              </div>
            </div>
          )}

          {drawerTab === 'gifs' && (
            <div className="px-3 py-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-52 overflow-y-auto">
              {BUILTIN_GIFS.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={async () => {
                    setShowEmoji(false);
                    await onSendMessage({
                      type: 'text',
                      text: `${g.emoji} *${g.title}* [GIF]`,
                      replyTo,
                    });
                    setReplyTo(null);
                  }}
                  className={`p-3 rounded-2xl bg-gradient-to-br ${g.bg} text-white text-left hover:scale-[1.02] transition-transform cursor-pointer`}
                >
                  <div className="text-2xl animate-pulse">{g.emoji}</div>
                  <div className="text-xs font-bold mt-1">{g.title}</div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Rich Attachment Sheet */}
      {showAttach && (
        <div className="px-4 py-3 bg-white dark:bg-[#17212B] border-t border-black/10 dark:border-white/10 grid grid-cols-4 gap-2.5 z-20 shrink-0">
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="flex flex-col items-center gap-1 py-1.5 rounded-xl hover:bg-[#EFF3F8] dark:hover:bg-[#233245] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-purple-600 text-white flex items-center justify-center">
              <ImageIcon className="w-5 h-5" />
            </div>
            <span className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">Photo</span>
          </button>
          <button
            type="button"
            onClick={() => viewOnceInputRef.current?.click()}
            className="flex flex-col items-center gap-1 py-1.5 rounded-xl hover:bg-[#EFF3F8] dark:hover:bg-[#233245] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-[#1682FB] text-white flex items-center justify-center font-bold text-sm border-2 border-dashed border-white/70">
              1
            </div>
            <span className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">View Once</span>
          </button>
          <button
            type="button"
            onClick={() => docInputRef.current?.click()}
            className="flex flex-col items-center gap-1 py-1.5 rounded-xl hover:bg-[#EFF3F8] dark:hover:bg-[#233245] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-indigo-600 text-white flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <span className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">Doc / APK</span>
          </button>
          <button
            type="button"
            onClick={handleShareLocation}
            className="flex flex-col items-center gap-1 py-1.5 rounded-xl hover:bg-[#EFF3F8] dark:hover:bg-[#233245] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-[#1682FB] text-white flex items-center justify-center">
              <MapPin className="w-5 h-5" />
            </div>
            <span className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">Live GPS</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAttach(false);
              setShowPollModal(true);
            }}
            className="flex flex-col items-center gap-1 py-1.5 rounded-xl hover:bg-[#EFF3F8] dark:hover:bg-[#233245] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-amber-500 text-white flex items-center justify-center">
              <BarChart2 className="w-5 h-5" />
            </div>
            <span className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">Poll / Quiz</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAttach(false);
              setShowEventModal(true);
            }}
            className="flex flex-col items-center gap-1 py-1.5 rounded-xl hover:bg-[#EFF3F8] dark:hover:bg-[#233245] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-sky-600 text-white flex items-center justify-center">
              <Calendar className="w-5 h-5" />
            </div>
            <span className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">Event</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAttach(false);
              setShowContactModal(true);
            }}
            className="flex flex-col items-center gap-1 py-1.5 rounded-xl hover:bg-[#EFF3F8] dark:hover:bg-[#233245] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-rose-500 text-white flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <span className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">Contact</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowAttach(false);
              setScheduleText(text);
              setShowScheduleModal(true);
            }}
            className="flex flex-col items-center gap-1 py-1.5 rounded-xl hover:bg-[#EFF3F8] dark:hover:bg-[#233245] cursor-pointer"
          >
            <div className="w-10 h-10 rounded-full bg-[#2AABEE] text-white flex items-center justify-center">
              <Clock className="w-5 h-5" />
            </div>
            <span className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">Schedule</span>
          </button>
        </div>
      )}

      {/* AI Studio Mode Controls (Assistant Only) */}
      {isAssistantChat && !editingMsg && recordingSec === null && (
        <div className="px-2.5 py-1.5 bg-[#EFF3F8] dark:bg-[#17212B] border-t border-black/5 dark:border-white/10 space-y-1.5 z-20 shrink-0">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'chat', label: 'Chat', icon: MessageCircle },
                { id: 'image', label: 'Create Image', icon: Sparkles },
                { id: 'audio', label: 'Naat / Song', icon: Music },
                { id: 'website', label: 'Build Website', icon: Code2 },
              ] as const
            ).map((mode) => {
              const Icon = mode.icon;
              const active = aiMode === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    setAiMode(mode.id);
                    composerInputRef.current?.focus();
                  }}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1682FB] text-white'
                      : 'bg-white dark:bg-[#233245] text-[#4D627B] dark:text-[#9DB2CB] hover:text-[#0B1220] dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{mode.label}</span>
                </button>
              );
            })}
          </div>

          {aiMode === 'audio' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs">
              <div className="flex items-center gap-1 overflow-x-auto">
                {(
                  ['Song', 'AI Music', 'Naat', 'Nasheed', 'Kashmiri Kalam', 'Urdu Poetry'] as const
                ).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setAudioStyle(st);
                      if (st === 'Naat' || st === 'Nasheed') {
                        setAudioWithMusic(false);
                      } else if (st === 'Song' || st === 'AI Music') {
                        setAudioWithMusic(true);
                      }
                    }}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                      audioStyle === st
                        ? 'bg-[#1668C7] text-white'
                        : 'bg-white/80 dark:bg-[#233245] text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center gap-0.5 bg-white dark:bg-[#233245] p-0.5 rounded-lg border border-black/10 dark:border-white/10">
                  <button
                    type="button"
                    onClick={() => setAudioDurationTarget(30)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                      audioDurationTarget === 30
                        ? 'bg-[#1668C7] text-white'
                        : 'text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    30s
                  </button>
                  <button
                    type="button"
                    onClick={() => setAudioDurationTarget(120)}
                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                      audioDurationTarget === 120
                        ? 'bg-[#1668C7] text-white'
                        : 'text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    2 Min
                  </button>
                </div>

                {audioStyle !== 'AI Music' && (
                  <div className="flex items-center gap-0.5 bg-white dark:bg-[#233245] p-0.5 rounded-lg border border-black/10 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setAudioWithMusic(true)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                        audioWithMusic
                          ? 'bg-[#1682FB] text-white'
                          : 'text-[#4D627B] dark:text-[#9DB2CB]'
                      }`}
                    >
                      With Beat
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudioWithMusic(false)}
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                        !audioWithMusic
                          ? 'bg-[#1682FB] text-white'
                          : 'text-[#4D627B] dark:text-[#9DB2CB]'
                      }`}
                    >
                      Vocal Only
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Composer Bar */}
      {isEntitySuspended ? (
        <div className="px-4 py-3.5 bg-rose-500/15 border-t border-rose-500/30 text-center text-xs font-semibold text-rose-600 dark:text-rose-300 flex items-center justify-center gap-2 z-20 pb-safe">
          <Ban className="w-4 h-4 shrink-0" />
          <span>
            This {chat.type} has been suspended by an administrator.
            {entitySuspendedReason ? ` Reason: ${entitySuspendedReason}` : ''}
          </span>
        </div>
      ) : isLockedByAdminOnly ? (
        <div className="px-4 py-3.5 bg-white dark:bg-[#17212B] border-t border-black/[0.06] dark:border-white/[0.06] text-center text-xs text-[#707579] dark:text-[#7F91A4] flex items-center justify-center gap-2 z-20 pb-safe">
          <Lock className="w-3.5 h-3.5 text-[#3390EC] shrink-0" />
          <span>
            Only <strong className="text-[#0F1419] dark:text-white">admins</strong> can send messages in this {chat.type}.
          </span>
        </div>
      ) : recordingSec !== null ? (
        <div className="px-3 py-2 bg-white dark:bg-[#17212B] border-t border-black/[0.06] dark:border-white/[0.06] flex items-center justify-between gap-3 z-20">
          <button
            type="button"
            onClick={() => finishVoiceRecording(true)}
            className="min-w-[44px] min-h-[44px] rounded-full text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center justify-center cursor-pointer"
            aria-label="Cancel voice recording"
          >
            <Trash2 className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-sm font-medium text-[#0F1419] dark:text-white tabular-nums">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
            <span>Recording {formatDuration(recordingSec)}</span>
          </div>
          <button
            type="button"
            onClick={() => finishVoiceRecording(false)}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#3390EC] text-white flex items-center justify-center cursor-pointer shadow-sm"
            aria-label="Send voice question"
          >
            <Square className="w-4 h-4 fill-white" />
          </button>
        </div>
      ) : (
        <div
          className={`px-2 sm:px-3 pt-1.5 ${
            isKeyboardOpen ? 'pb-2' : 'pb-safe pb-2'
          } bg-white dark:bg-[#17212B] border-t border-black/[0.06] dark:border-white/[0.06] flex flex-col gap-1.5 z-20 shrink-0 transition-[padding] duration-150`}
        >
          {text.length > 0 && (
            <div className="flex flex-col gap-1 px-1">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  {(
                    [
                      { label: 'B', title: 'Bold', marker: '*', cls: 'font-bold' },
                      { label: 'I', title: 'Italic', marker: '_', cls: 'italic' },
                      { label: 'U', title: 'Underline', marker: '__', cls: 'underline' },
                      { label: 'S', title: 'Strikethrough', marker: '~', cls: 'line-through' },
                      { label: '</>', title: 'Code', marker: '`', cls: 'font-mono text-[10px]' },
                    ] as const
                  ).map((btn) => (
                    <button
                      key={btn.title}
                      type="button"
                      title={btn.title}
                      aria-label={btn.title}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        const el = composerInputRef.current;
                        const m = btn.marker;
                        if (!el) {
                          setText((prev) => `${prev}${m}text${m}`);
                          return;
                        }
                        const start = el.selectionStart ?? text.length;
                        const end = el.selectionEnd ?? text.length;
                        const selected = text.slice(start, end) || 'text';
                        const next = `${text.slice(0, start)}${m}${selected}${m}${text.slice(end)}`;
                        setText(next);
                        window.requestAnimationFrame(() => {
                          el.focus();
                          const innerStart = start + m.length;
                          el.setSelectionRange(innerStart, innerStart + selected.length);
                        });
                      }}
                      className={`min-w-[28px] h-7 px-2 rounded-lg bg-white dark:bg-[#233245] border border-black/10 dark:border-white/10 text-xs text-[#0B1220] dark:text-[#EEF4FC] hover:bg-[#1682FB]/15 hover:text-[#1668C7] dark:hover:text-[#2AABEE] cursor-pointer ${btn.cls}`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
                {hasFormattingSyntax(text) && (
                  <span className="text-[10px] font-medium text-[#1668C7] dark:text-[#2AABEE] truncate">
                    Preview below (symbols hide on send)
                  </span>
                )}
              </div>
              {hasFormattingSyntax(text) && (
                <div
                  dir="auto"
                  className="px-3 py-1.5 rounded-xl bg-[#E3F1FF]/70 dark:bg-[#2B5278]/50 text-xs text-[#0B1220] dark:text-[#EEF4FC] truncate border border-[#1682FB]/25"
                >
                  {renderFormattedMessage(text)}
                </div>
              )}
            </div>
          )}
          <div className="flex items-end gap-2">
          <div className="flex-1 flex items-center bg-[#F4F4F5] dark:bg-[#242F3D] rounded-3xl px-2 py-1 min-w-0">
            <button
              type="button"
              onClick={handleToggleEmoji}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#707579] dark:text-[#7F91A4] hover:text-[#0F1419] dark:hover:text-white cursor-pointer shrink-0"
              aria-label="Emoji picker"
            >
              <Smile className="w-5 h-5" />
            </button>
            <textarea
              ref={composerInputRef}
              dir="auto"
              rows={1}
              value={text}
              onFocus={handleComposerFocus}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && editingMsg) {
                  e.preventDefault();
                  setEditingMsg(null);
                  setText('');
                  return;
                }
                if (e.key === 'Enter' && !e.shiftKey && currentUser.enterToSend) {
                  e.preventDefault();
                  handleSendText();
                }
              }}
              placeholder={
                editingMsg
                  ? 'Edit message (Esc to cancel)...'
                  : isAssistantChat
                    ? aiMode === 'image'
                      ? 'Describe the image to generate...'
                      : aiMode === 'audio'
                        ? audioStyle === 'AI Music'
                          ? `Mood/genre for AI Music (${audioDurationTarget === 120 ? '2 Min' : '30s'})...`
                          : audioStyle === 'Song'
                            ? `Topic & vibe (e.g. Rap type, Romantic, Sad · ${audioDurationTarget === 120 ? '2 Min' : '30s'})...`
                            : `Topic for ${audioStyle} (${audioDurationTarget === 120 ? '2 Min' : '30s'}${audioWithMusic ? ', With Beat' : ', Vocal Only'})...`
                        : aiMode === 'website'
                          ? 'Describe the website you want coded...'
                          : 'Ask in Kashmiri, Urdu, Hindi, or English...'
                    : 'Message'
              }
              className="flex-1 min-w-0 max-h-28 px-2 py-2 bg-transparent text-base sm:text-sm text-[#0F1419] dark:text-white placeholder:text-[#707579] dark:placeholder:text-[#7F91A4] focus:outline-none resize-none leading-5"
            />
            <button
              type="button"
              onClick={handleToggleAttach}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#707579] dark:text-[#7F91A4] hover:text-[#0F1419] dark:hover:text-white cursor-pointer shrink-0"
              aria-label="Attach media"
            >
              <Paperclip className="w-5 h-5" />
            </button>
            {!text.trim() && (
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#707579] dark:text-[#7F91A4] hover:text-[#0F1419] dark:hover:text-white cursor-pointer shrink-0"
                aria-label="Send photo"
              >
                <Camera className="w-5 h-5" />
              </button>
            )}
          </div>

          {text.trim() ? (
            <button
              type="button"
              onClick={handleSendText}
              className="w-11 h-11 rounded-full bg-[#3390EC] hover:brightness-110 active:scale-95 text-white flex items-center justify-center shrink-0 shadow-sm transition-transform cursor-pointer"
              aria-label={editingMsg ? 'Save edited message' : 'Send message'}
            >
              {editingMsg ? (
                <Check className="w-5 h-5" />
              ) : (
                <Send className="w-5 h-5 ml-0.5" />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={startVoiceRecording}
              className="w-11 h-11 rounded-full bg-[#3390EC] hover:brightness-110 active:scale-95 text-white flex items-center justify-center shrink-0 shadow-sm transition-transform cursor-pointer"
              aria-label="Ask with voice"
            >
              <Mic className="w-5 h-5" />
            </button>
          )}
          </div>
        </div>
      )}

      {/* Live Website Preview Modal */}
      {previewSite && (
        <div className="fixed inset-0 z-50 bg-black/80 flex flex-col p-3 sm:p-6">
          <div className="bg-white dark:bg-[#0B1220] rounded-2xl overflow-hidden flex flex-col flex-1 max-w-5xl w-full mx-auto border border-white/10 shadow-2xl">
            <div className="px-4 py-3 bg-[#EFF3F8] dark:bg-[#17212B] border-b border-black/10 dark:border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Globe className="w-4 h-4 text-[#1682FB] shrink-0" />
                <span className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                  {previewSite.title}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const blob = new Blob([previewSite.html], { type: 'text/html' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'mingle-ai-website.html';
                    a.click();
                    window.setTimeout(() => URL.revokeObjectURL(url), 2500);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1682FB] text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download HTML</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewSite(null)}
                  className="p-2 rounded-lg text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Close preview"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <iframe
              title={previewSite.title}
              sandbox="allow-scripts allow-forms allow-popups allow-modals"
              srcDoc={previewSite.html}
              className="flex-1 w-full bg-white border-0"
            />
          </div>
        </div>
      )}

      {/* Poll / Quiz Creator Modal */}
      {showPollModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-2xl p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC]">Create Poll / Quiz</h3>
              <button type="button" onClick={() => setShowPollModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4 text-[#657A94]" />
              </button>
            </div>
            <input
              type="text"
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Ask a question..."
              className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
            />
            <textarea
              rows={4}
              value={pollOptionsText}
              onChange={(e) => setPollOptionsText(e.target.value)}
              placeholder="One option per line..."
              className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none resize-none"
            />
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#4D627B] dark:text-[#9DB2CB]">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={pollIsQuiz} onChange={(e) => setPollIsQuiz(e.target.checked)} />
                <span>Quiz mode</span>
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pollIsAnonymous}
                  onChange={(e) => setPollIsAnonymous(e.target.checked)}
                />
                <span>Anonymous</span>
              </label>
              {pollIsQuiz && (
                <label className="inline-flex items-center gap-1.5">
                  <span>Correct #</span>
                  <input
                    type="number"
                    min={1}
                    max={6}
                    value={pollCorrectIdx + 1}
                    onChange={(e) => setPollCorrectIdx(Math.max(0, Number(e.target.value) - 1))}
                    className="w-12 px-1.5 py-0.5 rounded bg-[#EFF3F8] dark:bg-[#233245]"
                  />
                </label>
              )}
            </div>
            <button
              type="button"
              onClick={handleSendPoll}
              className="w-full py-2.5 rounded-xl bg-[#1682FB] text-white text-sm font-semibold cursor-pointer"
            >
              Send Poll
            </button>
          </div>
        </div>
      )}

      {/* Event Creator Modal */}
      {showEventModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-2xl p-4 space-y-2.5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC]">Create Group Event</h3>
              <button type="button" onClick={() => setShowEventModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4 text-[#657A94]" />
              </button>
            </div>
            <input
              type="text"
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="Event title"
              className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
            />
            <input
              type="datetime-local"
              value={eventDateTime}
              onChange={(e) => setEventDateTime(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
            />
            <input
              type="text"
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
              placeholder="Location / Call link"
              className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
            />
            <textarea
              rows={2}
              value={eventDesc}
              onChange={(e) => setEventDesc(e.target.value)}
              placeholder="Short description..."
              className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none resize-none"
            />
            <button
              type="button"
              onClick={handleSendEvent}
              className="w-full py-2.5 rounded-xl bg-[#1682FB] text-white text-sm font-semibold cursor-pointer"
            >
              Send Event
            </button>
          </div>
        </div>
      )}

      {/* Share Contact Modal */}
      {showContactModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#17212B] rounded-2xl p-4 space-y-2.5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC]">Share Contact</h3>
              <button type="button" onClick={() => setShowContactModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4 text-[#657A94]" />
              </button>
            </div>
            <input
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="Full name"
              className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
            />
            <input
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="Phone number"
              className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
            />
            <input
              type="text"
              value={contactNote}
              onChange={(e) => setContactNote(e.target.value)}
              placeholder="Note (optional)"
              className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleSendContact}
              className="w-full py-2.5 rounded-xl bg-[#1682FB] text-white text-sm font-semibold cursor-pointer"
            >
              Send Contact Card
            </button>
          </div>
        </div>
      )}

      {/* Schedule Message Modal */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#17212B] rounded-2xl p-4 space-y-2.5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC]">Schedule Message</h3>
              <button type="button" onClick={() => setShowScheduleModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4 text-[#657A94]" />
              </button>
            </div>
            <textarea
              rows={3}
              value={scheduleText}
              onChange={(e) => setScheduleText(e.target.value)}
              placeholder="Message to send later..."
              className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none resize-none"
            />
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => handleConfirmSchedule(60_000)}
                className="py-1.5 rounded-lg bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] text-xs font-semibold cursor-pointer"
              >
                +1 Min
              </button>
              <button
                type="button"
                onClick={() => handleConfirmSchedule(10 * 60_000)}
                className="py-1.5 rounded-lg bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] text-xs font-semibold cursor-pointer"
              >
                +10 Min
              </button>
              <button
                type="button"
                onClick={() => handleConfirmSchedule(60 * 60_000)}
                className="py-1.5 rounded-lg bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] text-xs font-semibold cursor-pointer"
              >
                +1 Hour
              </button>
            </div>
            <input
              type="datetime-local"
              value={scheduleWhen}
              onChange={(e) => setScheduleWhen(e.target.value)}
              className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => handleConfirmSchedule()}
              className="w-full py-2.5 rounded-xl bg-[#1682FB] text-white text-sm font-semibold cursor-pointer"
            >
              Schedule Send
            </button>
          </div>
        </div>
      )}

      {/* Forward Message Modal */}
      {forwardMsg && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#17212B] rounded-2xl p-4 space-y-2.5 shadow-2xl max-h-[75vh] flex flex-col">
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC]">Forward to...</h3>
              <button type="button" onClick={() => setForwardMsg(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4 text-[#657A94]" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1">
              {allChats
                .filter((c) => c.chatId !== chat.chatId)
                .map((target) => (
                  <button
                    key={target.chatId}
                    type="button"
                    onClick={async () => {
                      const targetId = target.chatId;
                      const m = forwardMsg;
                      setForwardMsg(null);
                      await onForwardMessage?.(targetId, m);
                      showToast(`Forwarded to ${getResolvedChatTitle(target, currentUser.uid)}`);
                    }}
                    className="w-full px-3 py-2.5 rounded-xl hover:bg-[#EFF3F8] dark:hover:bg-[#233245] flex items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <span className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC] truncate">
                      {getResolvedChatTitle(target, currentUser.uid)}
                    </span>
                    <Forward className="w-4 h-4 text-[#1682FB] shrink-0" />
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Edit History Modal */}
      {historyMsg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="w-full max-w-sm bg-white dark:bg-[#1B2838] rounded-2xl p-4 space-y-3 shadow-2xl border border-black/10 dark:border-white/10">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-1.5">
                <History className="w-4 h-4 text-amber-500" />
                <span>Edit History</span>
              </h3>
              <button type="button" onClick={() => setHistoryMsg(null)} className="p-1 cursor-pointer">
                <X className="w-4 h-4 text-[#657A94]" />
              </button>
            </div>
            <div className="space-y-2 max-h-60 overflow-y-auto">
              <div className="p-2.5 rounded-xl bg-[#1682FB]/10 border border-[#1682FB]/25 text-xs">
                <div className="text-[10px] font-bold text-[#1682FB] mb-1">Current version</div>
                <div className="text-[#0B1220] dark:text-[#EEF4FC] whitespace-pre-wrap">{historyMsg.text}</div>
              </div>
              {(features?.messageEditHistory[historyMsg.messageId] || [])
                .slice()
                .reverse()
                .map((ver, idx) => (
                  <div key={idx} className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#111B2E] text-xs">
                    <div className="text-[10px] text-[#657A94] mb-1">
                      Previous · {new Date(ver.editedAtMs).toLocaleString()}
                    </div>
                    <div className="text-[#0B1220] dark:text-[#EEF4FC] whitespace-pre-wrap">{ver.text}</div>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Conversation Notes & Labels Modal */}
      {showNotesModal && onUpdateFeatures && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60">
          <div className="w-full max-w-sm bg-white dark:bg-[#1B2838] rounded-2xl p-4 space-y-3 shadow-2xl border border-black/10 dark:border-white/10">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-1.5">
                <StickyNote className="w-4 h-4 text-amber-500" />
                <span>Conversation Notes & Labels</span>
              </h3>
              <button type="button" onClick={() => setShowNotesModal(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4 text-[#657A94]" />
              </button>
            </div>
            <div className="space-y-2">
              <label className="text-[11px] font-bold uppercase text-[#657A94]">Labels</label>
              <div className="flex flex-wrap gap-1.5">
                {(features?.conversationLabels[chat.chatId] || []).map((lbl) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() =>
                      onUpdateFeatures((prev) => ({
                        ...prev,
                        conversationLabels: {
                          ...prev.conversationLabels,
                          [chat.chatId]: (prev.conversationLabels[chat.chatId] || []).filter(
                            (x) => x !== lbl
                          ),
                        },
                      }))
                    }
                    className="px-2.5 py-1 rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] text-xs font-semibold cursor-pointer"
                  >
                    {lbl} ×
                  </button>
                ))}
              </div>
              <div className="flex gap-1.5">
                <input
                  value={draftLabel}
                  onChange={(e) => setDraftLabel(e.target.value)}
                  placeholder="Add label (VIP, Work...)"
                  className="flex-1 px-3 py-1.5 rounded-xl bg-[#EFF3F8] dark:bg-[#111B2E] text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!draftLabel.trim()) return;
                    onUpdateFeatures((prev) => ({
                      ...prev,
                      conversationLabels: {
                        ...prev.conversationLabels,
                        [chat.chatId]: Array.from(
                          new Set([
                            ...(prev.conversationLabels[chat.chatId] || []),
                            draftLabel.trim(),
                          ])
                        ),
                      },
                    }));
                    setDraftLabel('');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <label className="text-[11px] font-bold uppercase text-[#657A94]">Private Note</label>
              <textarea
                rows={4}
                value={draftNote}
                onChange={(e) => setDraftNote(e.target.value)}
                placeholder="Write a private reminder or note about this conversation..."
                className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#111B2E] text-xs resize-none"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                onUpdateFeatures((prev) => ({
                  ...prev,
                  conversationNotes: {
                    ...prev.conversationNotes,
                    [chat.chatId]: draftNote,
                  },
                }));
                setShowNotesModal(false);
                showToast('Conversation note saved!');
              }}
              className="w-full py-2 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
            >
              Save Note
            </button>
          </div>
        </div>
      )}

      {reportTarget && (
        <ReportUserModal
          target={reportTarget}
          onSubmit={async (payload) => {
            if (onSubmitUserReport) {
              const res = await onSubmitUserReport(payload);
              showToast(`${payload.targetName} reported to Admin.`);
              return res;
            }
            onReportUser?.(payload.targetName);
            showToast(`${payload.targetName} reported & flagged.`);
          }}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
};
