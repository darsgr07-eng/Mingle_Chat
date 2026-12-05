import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Camera,
  Check,
  CheckCheck,
  Copy,
  FileText,
  Image as ImageIcon,
  Info,
  Lock,
  MapPin,
  Mic,
  MoreVertical,
  Paperclip,
  Pause,
  Pencil,
  Phone,
  Play,
  Reply,
  Search,
  Send,
  Smile,
  Square,
  Star,
  Timer,
  Trash2,
  Video,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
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
  speakAssistantText,
  stopActiveSpeech,
  type AssistantVoiceId,
  type PreferredLanguage,
} from '../lib/sound';
import type {
  CallType,
  ChatMessage,
  ChatThread,
  DisappearingMode,
  UserAccount,
} from '../types/whatsapp';

interface ChatRoomProps {
  currentUser: UserAccount;
  chat: ChatThread;
  messages: ChatMessage[];
  isTyping: boolean;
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
  onViewImage: (url: string, caption?: string) => void;
}

export const ChatRoom: React.FC<ChatRoomProps> = ({
  currentUser,
  chat,
  messages,
  isTyping,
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
  onViewImage,
}) => {
  const isAssistantChat = chat.participantIds.includes(MINGLE_ASSISTANT_ID);
  const isDirectChat = chat.type === 'direct' && !isAssistantChat;
  const resolvedChatTitle = getResolvedChatTitle(chat, currentUser.uid);

  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [showEmoji, setShowEmoji] = useState(false);
  const [showAttach, setShowAttach] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeMsgId, setActiveMsgId] = useState<string | null>(null);
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [recordingSec, setRecordingSec] = useState<number | null>(null);
  const [micWarning, setMicWarning] = useState<string | null>(null);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);
  const audioElemRef = useRef<HTMLAudioElement | null>(null);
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
  }, [chat.chatId]);

  const visibleMessages = useMemo(() => {
    const filtered = messages.filter(
      (m) => !m.deletedFor.includes(currentUser.uid)
    );
    if (!searchQuery.trim()) return filtered;
    const q = searchQuery.toLowerCase();
    return filtered.filter((m) => m.text.toLowerCase().includes(q));
  }, [messages, currentUser.uid, searchQuery]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [visibleMessages.length, chat.chatId, isTyping]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (audioElemRef.current) {
        audioElemRef.current.pause();
      }
      stopActiveSpeech();
    };
  }, []);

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
      setEditingMsg(null);
      setText('');
      setShowEmoji(false);
      if (composerInputRef.current) composerInputRef.current.style.height = 'auto';
      await onEditMessage(target, trimmed);
      return;
    }
    setText('');
    setShowEmoji(false);
    if (composerInputRef.current) composerInputRef.current.style.height = 'auto';
    const r = replyTo;
    setReplyTo(null);
    await onSendMessage({
      type: 'text',
      text: trimmed,
      replyTo: r,
    });
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setShowAttach(false);
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.72);
      await onSendMessage({
        type: 'image',
        text: file.name.replace(/\.[^.]+$/, '') || 'Explain this photo',
        mediaUrl: dataUrl,
        replyTo,
      });
      setReplyTo(null);
    } catch {
      // Ignore error
    }
  };

  const handleDocSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setShowAttach(false);
    const sizeKb = Math.max(1, Math.round(file.size / 1024));
    await onSendMessage({
      type: 'document',
      text: `${file.name} (${sizeKb} KB)`,
      replyTo,
    });
    setReplyTo(null);
  };

  const handleShareLocation = async () => {
    setShowAttach(false);
    await onSendMessage({
      type: 'location',
      text: 'Live Location · Bengaluru, India (12.9716° N, 77.5946° E)',
      replyTo,
    });
    setReplyTo(null);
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
      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.start();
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
        recorder.stop();
      });
    }

    if (cancel) return;

    let audioDataUrl = '';
    if (recordedChunksRef.current.length > 0) {
      const blob = new Blob(recordedChunksRef.current, { type: recordedMime });
      if (blob.size > 200 && blob.size < 2500000) {
        audioDataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => resolve('');
          reader.readAsDataURL(blob);
        });
      }
    }

    if (!audioDataUrl) {
      setMicWarning('Could not capture audio. Please speak clearly or type your question.');
      return;
    }

    await onSendMessage({
      type: 'audio',
      text: 'Voice question',
      mediaUrl: audioDataUrl,
      audioDurationSec: duration,
      replyTo,
    });
    setReplyTo(null);
  };

  const togglePlayAudio = (msg: ChatMessage) => {
    if (playingAudioId === msg.messageId) {
      audioElemRef.current?.pause();
      setPlayingAudioId(null);
      return;
    }

    if (audioElemRef.current) {
      audioElemRef.current.pause();
    }

    setPlayingAudioId(msg.messageId);
    if (msg.mediaUrl && msg.mediaUrl.startsWith('data:audio')) {
      const audio = new Audio(msg.mediaUrl);
      audioElemRef.current = audio;
      audio.onended = () => setPlayingAudioId(null);
      audio.play().catch(() => {
        window.setTimeout(() => setPlayingAudioId(null), (msg.audioDurationSec || 4) * 1000);
      });
    } else {
      window.setTimeout(
        () => setPlayingAudioId((cur) => (cur === msg.messageId ? null : cur)),
        Math.min(8, msg.audioDurationSec || 4) * 1000
      );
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
      {/* Top Chat Header */}
      <header className="h-14 px-2 md:px-4 flex items-center justify-between bg-[#008069] md:bg-[#F0F2F5] dark:bg-[#202C33] text-white md:text-[#111B21] md:dark:text-[#E9EDEF] border-b border-black/10 dark:border-white/10 shrink-0 z-20">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="md:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/10 cursor-pointer shrink-0"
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
              isOnline={isAssistantChat}
            />
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold truncate leading-tight">
                {resolvedChatTitle}
              </div>
              <div
                className={`text-xs truncate leading-tight mt-0.5 ${
                  isTyping && isAssistantChat
                    ? 'text-[#D9FDD3] md:text-[#00A884] font-medium'
                    : 'text-white/80 md:text-[#667781] md:dark:text-[#8696A0]'
                }`}
              >
                {isAssistantChat
                  ? isTyping
                    ? 'thinking & replying...'
                    : 'online · AI Voice & Q&A'
                  : chat.type === 'group'
                    ? `${chat.participantIds.length} members · ${chat.participantNames.slice(0, 3).join(', ')}`
                    : chat.type === 'community'
                      ? `Community Announcements · ${chat.participantIds.length} members`
                      : chat.subtitle || 'MingleWaveChat user'}
              </div>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-0.5 shrink-0 relative">
          {isAssistantChat && (
            <button
              type="button"
              onClick={onToggleAutoSpeak}
              className={`min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer ${
                autoSpeak ? 'text-[#D9FDD3] md:text-[#00A884]' : ''
              }`}
              title={autoSpeak ? 'Voice auto-speak ON' : 'Voice auto-speak OFF'}
              aria-label="Toggle voice auto-speak"
            >
              {autoSpeak ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
            </button>
          )}
          {(isAssistantChat || isDirectChat) && (
            <>
              <button
                type="button"
                onClick={() => onStartCall('video')}
                className="min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                title={`Video call ${resolvedChatTitle}`}
                aria-label={`Video call ${resolvedChatTitle}`}
              >
                <Video className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => onStartCall('audio')}
                className="min-w-[40px] sm:min-w-[44px] min-h-[40px] sm:min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                title={`Voice call ${resolvedChatTitle}`}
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
              <div className="absolute right-0 top-12 z-40 w-56 bg-white dark:bg-[#233138] text-[#111B21] dark:text-[#E9EDEF] rounded-xl shadow-lg border border-black/10 dark:border-white/10 py-1.5 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onOpenChatInfo();
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-3 cursor-pointer"
                >
                  <Info className="w-4 h-4 text-[#54656F] dark:text-[#8696A0]" />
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
                  className="w-full px-4 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-3 cursor-pointer"
                >
                  <Search className="w-4 h-4 text-[#54656F] dark:text-[#8696A0]" />
                  <span>Search</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onToggleMute();
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-3 cursor-pointer"
                >
                  <Timer className="w-4 h-4 text-[#54656F] dark:text-[#8696A0]" />
                  <span>{isMuted ? 'Unmute notifications' : 'Mute notifications'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowMenu(false);
                    onSetDisappearing(chat.disappearingMode === 'off' ? '7d' : 'off');
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-3 cursor-pointer"
                >
                  <Timer className="w-4 h-4 text-[#00A884]" />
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
                    onClearChat();
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center gap-3 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Clear chat</span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Comfortable Language & Voice Bar (Assistant Only) */}
      {isAssistantChat && (
        <div className="px-3 py-1.5 bg-[#F0F2F5] dark:bg-[#202C33] border-b border-black/5 dark:border-white/5 flex items-center justify-between gap-2 overflow-x-auto shrink-0 z-10">
          <div className="flex items-center gap-1.5 shrink-0">
            {(
              [
                { id: 'auto', label: 'Auto' },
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
                    ? 'bg-[#00A884] text-white'
                    : 'bg-white dark:bg-[#2A3942] text-[#54656F] dark:text-[#AEBAC1] hover:text-[#111B21] dark:hover:text-white'
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-1.5 shrink-0 text-xs text-[#54656F] dark:text-[#AEBAC1]">
            <Volume2 className="w-3.5 h-3.5 text-[#00A884] shrink-0" />
            <select
              aria-label="Assistant voice type"
              value={assistantVoice}
              onChange={(e) => onChangeVoice(e.target.value as AssistantVoiceId)}
              className="bg-white dark:bg-[#2A3942] text-[#111B21] dark:text-[#E9EDEF] text-xs font-medium rounded-full px-2.5 py-1 border border-black/10 dark:border-white/10 focus:outline-none focus:ring-1 focus:ring-[#00A884] cursor-pointer"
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
        <div className="px-3 py-2 bg-white dark:bg-[#202C33] border-b border-black/10 dark:border-white/10 flex items-center gap-2 z-10">
          <Search className="w-4 h-4 text-[#667781] shrink-0" />
          <input
            type="text"
            autoFocus
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search in conversation..."
            className="flex-1 text-sm bg-transparent text-[#111B21] dark:text-[#E9EDEF] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              setShowSearch(false);
              setSearchQuery('');
            }}
            className="p-1.5 text-[#667781] hover:text-[#111B21] dark:hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Messages Canvas */}
      <div
        style={wallpaperStyle}
        className="flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 md:px-10 py-4 space-y-2.5 relative overscroll-contain"
        onClick={() => setActiveMsgId(null)}
      >
        <div className="max-w-md mx-auto my-2 px-3.5 py-2 rounded-xl bg-[#FFEECD]/95 dark:bg-[#182229]/95 text-[#54656F] dark:text-[#FFD279] text-[11.5px] text-center shadow-xs flex items-center justify-center gap-1.5">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isAssistantChat
              ? 'Private MingleWaveChat Assistant chat. Ask any question by text, photo, voice note, or call.'
              : chat.type === 'group'
                ? 'Group messages are shared privately with group members.'
                : chat.type === 'community'
                  ? 'Community announcements thread for joined members.'
                  : 'Messages are synced privately between chat participants.'}
          </span>
        </div>

        {chat.disappearingMode !== 'off' && (
          <div className="max-w-sm mx-auto my-2 px-3 py-1.5 rounded-xl bg-white/90 dark:bg-[#182229]/95 text-[#54656F] dark:text-[#8696A0] text-[11.5px] text-center flex items-center justify-center gap-1.5">
            <Timer className="w-3.5 h-3.5 text-[#00A884] shrink-0" />
            <span>Disappearing messages turned on ({chat.disappearingMode}).</span>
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
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveMsgId(
                    activeMsgId === msg.messageId ? null : msg.messageId
                  );
                }}
                className={`relative max-w-[85%] sm:max-w-[70%] lg:max-w-[58%] rounded-2xl px-3 py-2 shadow-xs cursor-pointer transition-transform ${
                  isMine
                    ? 'bg-[#D9FDD3] dark:bg-[#005C4B] text-[#111B21] dark:text-[#E9EDEF] rounded-tr-sm'
                    : 'bg-white dark:bg-[#202C33] text-[#111B21] dark:text-[#E9EDEF] rounded-tl-sm'
                }`}
              >
                {!isMine && (chat.type === 'group' || chat.type === 'community') && (
                  <div className="text-[11px] font-semibold text-[#008069] dark:text-[#25D366] mb-0.5 truncate">
                    {msg.senderName}
                  </div>
                )}
                {msg.replyToId && !msg.isDeletedForEveryone && (
                  <div className="mb-1.5 px-2.5 py-1.5 rounded-lg bg-black/5 dark:bg-black/25 border border-[#00A884]/30 text-xs">
                    <div className="font-semibold text-[#008069] dark:text-[#25D366] truncate">
                      {msg.replyToSender}
                    </div>
                    <div className="text-[#54656F] dark:text-[#AEBAC1] truncate">
                      {msg.replyToText}
                    </div>
                  </div>
                )}

                {msg.isDeletedForEveryone ? (
                  <p className="text-[13.5px] italic text-[#667781] dark:text-[#8696A0] flex items-center gap-1.5 pr-12">
                    <Ban className="w-3.5 h-3.5" />
                    <span>This message was deleted</span>
                  </p>
                ) : (
                  <>
                    {msg.type === 'image' && msg.mediaUrl && (
                      <div className="mb-1.5 -mx-1 -mt-0.5">
                        <img
                          src={msg.mediaUrl}
                          alt={msg.text || 'Shared photo'}
                          referrerPolicy="no-referrer"
                          onClick={(e) => {
                            e.stopPropagation();
                            onViewImage(msg.mediaUrl, msg.text);
                          }}
                          className="rounded-xl max-h-72 w-full object-cover bg-black/10"
                        />
                      </div>
                    )}

                    {msg.type === 'audio' && (
                      <div className="flex items-center gap-2.5 py-1 pr-2 min-w-[210px]">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            togglePlayAudio(msg);
                          }}
                          className="w-9 h-9 rounded-full bg-[#00A884] text-white flex items-center justify-center shrink-0 cursor-pointer"
                          aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
                        >
                          {isPlaying ? (
                            <Pause className="w-4 h-4 fill-white" />
                          ) : (
                            <Play className="w-4 h-4 fill-white ml-0.5" />
                          )}
                        </button>
                        <div className="flex-1 space-y-1">
                          <div className="flex items-center gap-0.5 h-5">
                            {[35, 70, 45, 90, 60, 80, 40, 75, 50, 85, 65, 45, 70, 40].map(
                              (h, idx) => (
                                <span
                                  key={idx}
                                  style={{ height: `${h}%` }}
                                  className={`w-1 rounded-full transition-colors ${
                                    isPlaying ? 'bg-[#00A884]' : 'bg-[#8696A0]/60'
                                  }`}
                                />
                              )
                            )}
                          </div>
                          <div className="text-[11px] text-[#667781] dark:text-[#8696A0] tabular-nums">
                            {formatDuration(msg.audioDurationSec || 1)}
                          </div>
                        </div>
                      </div>
                    )}

                    {msg.type === 'document' && (
                      <div className="flex items-center gap-2.5 p-2 rounded-xl bg-black/5 dark:bg-black/20 mb-1">
                        <FileText className="w-6 h-6 text-[#00A884] shrink-0" />
                        <span className="text-xs font-medium break-all">
                          {msg.text}
                        </span>
                      </div>
                    )}

                    {msg.type === 'location' && (
                      <div className="flex items-center gap-2.5 p-2 rounded-xl bg-black/5 dark:bg-black/20 mb-1">
                        <MapPin className="w-6 h-6 text-rose-500 shrink-0" />
                        <span className="text-xs font-medium">{msg.text}</span>
                      </div>
                    )}

                    {msg.type !== 'audio' &&
                      msg.type !== 'document' &&
                      msg.type !== 'location' &&
                      msg.text && (
                        <p
                          dir="auto"
                          className={`${fontSizeClass} leading-snug whitespace-pre-wrap break-words pr-1`}
                        >
                          {msg.text}
                        </p>
                      )}
                  </>
                )}

                <div className="flex items-center justify-between gap-3 mt-1.5 text-[10.5px] text-[#667781] dark:text-[#AEBAC1]/80 tabular-nums select-none">
                  {isAssistant && !msg.isDeletedForEveryone && msg.text ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleToggleSpeakMsg(msg);
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#008069] dark:text-[#25D366] hover:underline cursor-pointer"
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

                  <div className="flex items-center gap-1">
                    {isStarred && <Star className="w-3 h-3 fill-current" />}
                    {msg.isEdited && !msg.isDeletedForEveryone && (
                      <span className="italic opacity-80">Edited</span>
                    )}
                    <span>{formatBubbleTime(msg.createdAtMs)}</span>
                    {isMine && !msg.isDeletedForEveryone && (
                      <span>
                        {msg.status === 'read' ? (
                          <CheckCheck className="w-3.5 h-3.5 text-[#53BDEB]" />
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
                    } bg-white dark:bg-[#202C33] border border-black/10 dark:border-white/10 rounded-full px-1.5 py-0.5 text-xs shadow-xs`}
                  >
                    {msg.reactionEmoji}
                  </div>
                )}
              </div>

              {activeMsgId === msg.messageId && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className={`mt-2 z-30 bg-white dark:bg-[#233138] rounded-2xl shadow-xl border border-black/10 dark:border-white/10 p-2 space-y-1.5 ${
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
                          className="w-8 h-8 rounded-full hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center justify-center text-base cursor-pointer"
                        >
                          {em}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-1 text-xs font-medium text-[#111B21] dark:text-[#E9EDEF]">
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
                          className="px-2.5 py-1.5 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-1.5 cursor-pointer"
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
                            className="px-2.5 py-1.5 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-1.5 cursor-pointer"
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
                          className="px-2.5 py-1.5 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" />
                          <span>{isStarred ? 'Unstar' : 'Star'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(msg.text || '');
                            setActiveMsgId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-1.5 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy</span>
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteMessage(msg, false);
                        setActiveMsgId(null);
                      }}
                      className="px-2.5 py-1.5 rounded-lg hover:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center gap-1.5 cursor-pointer"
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
                        className="px-2.5 py-1.5 rounded-lg hover:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center gap-1.5 cursor-pointer"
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

        {isTyping && (
          <div className="flex items-start">
            <div className="bg-white dark:bg-[#202C33] rounded-2xl rounded-tl-sm px-4 py-2.5 shadow-xs text-xs text-[#00A884] font-medium">
              MingleWaveChat Assistant is thinking...
            </div>
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Hidden File Inputs */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/*"
        onChange={handlePhotoSelect}
        className="hidden"
      />
      <input
        ref={docInputRef}
        type="file"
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

      {/* Editing Banner */}
      {editingMsg && (
        <div className="px-3 py-2 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2 z-20">
          <div className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white dark:bg-[#2A3942] border border-[#00A884]/40">
            <div className="text-xs font-semibold text-[#008069] dark:text-[#00A884] flex items-center gap-1.5">
              <Pencil className="w-3 h-3" />
              <span>Editing message</span>
            </div>
            <div className="text-xs text-[#54656F] dark:text-[#AEBAC1] truncate">
              {editingMsg.text}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingMsg(null);
              setText('');
            }}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#667781] cursor-pointer"
            aria-label="Cancel editing"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Reply Preview Banner */}
      {!editingMsg && replyTo && (
        <div className="px-3 py-2 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-2 z-20">
          <div className="flex-1 min-w-0 px-3 py-1.5 rounded-xl bg-white dark:bg-[#2A3942] border border-[#00A884]/30">
            <div className="text-xs font-semibold text-[#008069] dark:text-[#00A884] truncate">
              {replyTo.senderId === currentUser.uid ? 'You' : replyTo.senderName}
            </div>
            <div className="text-xs text-[#54656F] dark:text-[#AEBAC1] truncate">
              {replyTo.text || replyTo.type}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setReplyTo(null)}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#667781] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Emoji Drawer */}
      {showEmoji && (
        <div className="px-3 py-2.5 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-black/10 dark:border-white/10 grid grid-cols-6 sm:grid-cols-8 gap-1 z-20">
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

      {/* Attachment Sheet */}
      {showAttach && (
        <div className="px-4 py-3 bg-white dark:bg-[#202C33] border-t border-black/10 dark:border-white/10 grid grid-cols-4 gap-3 z-20">
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-[#F0F2F5] dark:hover:bg-[#2A3942] cursor-pointer"
          >
            <div className="w-11 h-11 rounded-full bg-purple-600 text-white flex items-center justify-center">
              <ImageIcon className="w-5 h-5" />
            </div>
            <span className="text-xs text-[#54656F] dark:text-[#AEBAC1]">Photo Q&A</span>
          </button>
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-[#F0F2F5] dark:hover:bg-[#2A3942] cursor-pointer"
          >
            <div className="w-11 h-11 rounded-full bg-rose-500 text-white flex items-center justify-center">
              <Camera className="w-5 h-5" />
            </div>
            <span className="text-xs text-[#54656F] dark:text-[#AEBAC1]">Camera</span>
          </button>
          <button
            type="button"
            onClick={() => docInputRef.current?.click()}
            className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-[#F0F2F5] dark:hover:bg-[#2A3942] cursor-pointer"
          >
            <div className="w-11 h-11 rounded-full bg-indigo-600 text-white flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <span className="text-xs text-[#54656F] dark:text-[#AEBAC1]">Document</span>
          </button>
          <button
            type="button"
            onClick={handleShareLocation}
            className="flex flex-col items-center gap-1.5 py-2 rounded-xl hover:bg-[#F0F2F5] dark:hover:bg-[#2A3942] cursor-pointer"
          >
            <div className="w-11 h-11 rounded-full bg-emerald-600 text-white flex items-center justify-center">
              <MapPin className="w-5 h-5" />
            </div>
            <span className="text-xs text-[#54656F] dark:text-[#AEBAC1]">Location</span>
          </button>
        </div>
      )}

      {/* Composer Bar */}
      {recordingSec !== null ? (
        <div className="px-3 py-2 bg-[#F0F2F5] dark:bg-[#202C33] border-t border-black/10 dark:border-white/10 flex items-center justify-between gap-3 z-20">
          <button
            type="button"
            onClick={() => finishVoiceRecording(true)}
            className="min-w-[44px] min-h-[44px] rounded-full text-red-600 dark:text-red-400 hover:bg-red-500/10 flex items-center justify-center cursor-pointer"
            aria-label="Cancel voice recording"
          >
            <Trash2 className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-2 text-sm font-medium text-[#111B21] dark:text-[#E9EDEF] tabular-nums">
            <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
            <span>Ask by voice {formatDuration(recordingSec)}</span>
          </div>
          <button
            type="button"
            onClick={() => finishVoiceRecording(false)}
            className="min-w-[44px] min-h-[44px] rounded-full bg-[#00A884] text-white flex items-center justify-center cursor-pointer shadow-sm"
            aria-label="Send voice question"
          >
            <Square className="w-4 h-4 fill-white" />
          </button>
        </div>
      ) : (
        <div
          className={`px-2 sm:px-3 pt-2 ${
            isKeyboardOpen ? 'pb-2' : 'pb-safe pb-2'
          } bg-[#F0F2F5] dark:bg-[#202C33] flex items-end gap-2 z-20 shrink-0 transition-[padding] duration-150`}
        >
          <div className="flex-1 flex items-center bg-white dark:bg-[#2A3942] rounded-3xl px-2 py-1 shadow-xs min-w-0">
            <button
              type="button"
              onClick={handleToggleEmoji}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#54656F] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-white cursor-pointer shrink-0"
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
                    ? 'Ask in Urdu, Hindi, or English...'
                    : 'Message'
              }
              className="flex-1 min-w-0 max-h-28 px-2 py-2 bg-transparent text-base sm:text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none resize-none leading-5"
            />
            <button
              type="button"
              onClick={handleToggleAttach}
              className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#54656F] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-white cursor-pointer shrink-0"
              aria-label="Attach media"
            >
              <Paperclip className="w-5 h-5" />
            </button>
            {!text.trim() && (
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center text-[#54656F] dark:text-[#8696A0] hover:text-[#111B21] dark:hover:text-white cursor-pointer shrink-0"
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
              className="w-12 h-12 rounded-full bg-[#00A884] hover:bg-[#008F72] active:scale-95 text-white flex items-center justify-center shrink-0 shadow-sm transition-transform cursor-pointer"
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
              className="w-12 h-12 rounded-full bg-[#00A884] hover:bg-[#008F72] active:scale-95 text-white flex items-center justify-center shrink-0 shadow-sm transition-transform cursor-pointer"
              aria-label="Ask with voice"
            >
              <Mic className="w-5 h-5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
};
