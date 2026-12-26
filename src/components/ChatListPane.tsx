import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDownToLine,
  ArrowLeft,
  BellOff,
  Camera,
  Check,
  CheckCheck,
  Crown,
  EyeOff,
  Laptop,
  Lock,
  LogOut,
  Megaphone,
  MessageSquarePlus,
  MoreVertical,
  Pin,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Timer,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  formatShortTime,
  getResolvedChatTitle,
  MINGLE_ASSISTANT_ID,
} from '../lib/seedData';
import { stripFormattingMarkers } from '../lib/textFormat';
import {
  makeEntityModDocId,
  type EntityModerationDoc,
} from '../lib/adminFirestore';
import type { ChatThread, UserLookupProfile } from '../types/whatsapp';

type ChatFilter = 'all' | 'unread' | 'favorites' | 'groups';

interface ChatListPaneProps {
  currentUid: string;
  chats: ChatThread[];
  activeChatId: string | null;
  typingChatIds: Record<string, boolean>;
  onlineUidSet?: Set<string>;
  activityByChatId?: Record<string, { type: 'typing' | 'recording'; name: string }>;
  statusAuthorSet: Set<string>;
  onSelectChat: (chatId: string) => void;
  onOpenNewChat: () => void;
  onOpenNewGroup: () => void;
  onOpenSettings: () => void;
  onOpenStarred: () => void;
  onOpenLinkedDevices: () => void;
  onOpenPermissions?: () => void;
  onOpenPremium?: () => void;
  onOpenAiToolkit?: () => void;
  onOpenGlobalDiscovery?: () => void;
  onOpenSuperSuite?: () => void;
  onOpenPowerHub?: () => void;
  isAdmin?: boolean;
  onOpenAdminPanel?: () => void;
  isPremium?: boolean;
  showGoldenCrown?: boolean;
  peerProfilesByUid?: Record<string, UserLookupProfile>;
  incognitoMode?: boolean;
  canUseIncognito?: boolean;
  onToggleIncognito?: () => void;
  onQuickCameraStatus: () => void;
  onTogglePin: (chat: ChatThread) => void;
  onToggleArchive: (chat: ChatThread) => void;
  onToggleMute: (chat: ChatThread) => void;
  onToggleLock: (chat: ChatThread) => void;
  onDeleteChat: (chat: ChatThread) => Promise<void>;
  onLeaveChat: (chat: ChatThread) => Promise<void>;
  entityModMap?: Record<string, EntityModerationDoc>;
}

const LONG_PRESS_MS = 450;
const MOVE_CANCEL_PX = 10;

export const ChatListPane: React.FC<ChatListPaneProps> = ({
  currentUid,
  chats,
  activeChatId,
  typingChatIds,
  onlineUidSet,
  activityByChatId,
  statusAuthorSet,
  onSelectChat,
  onOpenNewChat,
  onOpenNewGroup,
  onOpenSettings,
  onOpenStarred,
  onOpenLinkedDevices,
  onOpenPermissions,
  onOpenPremium,
  onOpenAiToolkit,
  onOpenGlobalDiscovery,
  onOpenSuperSuite,
  onOpenPowerHub,
  isAdmin = false,
  onOpenAdminPanel,
  isPremium = false,
  showGoldenCrown = true,
  peerProfilesByUid,
  incognitoMode = false,
  canUseIncognito = false,
  onToggleIncognito,
  onQuickCameraStatus,
  onTogglePin,
  onToggleArchive,
  onToggleMute,
  onToggleLock,
  onDeleteChat,
  onLeaveChat,
  entityModMap = {},
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [showLocked, setShowLocked] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [contextChatId, setContextChatId] = useState<string | null>(null);

  // Long-press multi-selection state
  const [selectedChatIds, setSelectedChatIds] = useState<string[]>([]);
  const [confirmDeleteSelected, setConfirmDeleteSelected] = useState(false);
  const [selectionNotice, setSelectionNotice] = useState('');
  const [deletingSelected, setDeletingSelected] = useState(false);

  // Locked chats PIN modal state
  const pinStorageKey = `mw_chat_lock_pin_${currentUid}`;
  const [pinModalMode, setPinModalMode] = useState<'none' | 'create' | 'unlock'>('none');
  const [pendingLockChats, setPendingLockChats] = useState<ChatThread[]>([]);
  const [pinInput, setPinInput] = useState('');
  const [pinConfirm, setPinConfirm] = useState('');
  const [pinError, setPinError] = useState('');
  const [confirmResetPin, setConfirmResetPin] = useState(false);

  const pressTimerRef = useRef<number | null>(null);
  const pressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextClickRef = useRef(false);

  const clearPressTimer = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    pressStartRef.current = null;
  };

  useEffect(() => {
    return () => clearPressTimer();
  }, []);

  const readSavedPin = (): string => {
    try {
      return window.localStorage.getItem(pinStorageKey) || '';
    } catch {
      return '';
    }
  };

  const writeSavedPin = (pin: string) => {
    try {
      if (pin) {
        window.localStorage.setItem(pinStorageKey, pin);
      } else {
        window.localStorage.removeItem(pinStorageKey);
      }
    } catch {
      // Ignore storage errors
    }
  };

  const lockedChats = useMemo(
    () => chats.filter((c) => (c.lockedBy || []).includes(currentUid)),
    [chats, currentUid]
  );

  const archivedChats = useMemo(
    () =>
      chats.filter(
        (c) =>
          c.archivedBy.includes(currentUid) &&
          !(c.lockedBy || []).includes(currentUid)
      ),
    [chats, currentUid]
  );

  const visibleChats = useMemo(() => {
    const base = showLocked
      ? lockedChats
      : showArchived
        ? archivedChats
        : chats.filter(
            (c) =>
              !c.archivedBy.includes(currentUid) &&
              !(c.lockedBy || []).includes(currentUid)
          );

    const filtered = base.filter((chat) => {
      if (!showArchived && !showLocked) {
        if (filter === 'unread' && chat.unreadCount === 0) return false;
        if (filter === 'favorites' && !chat.pinnedBy.includes(currentUid)) return false;
        if (filter === 'groups' && chat.type === 'direct') return false;
      }
      if (search.trim()) {
        const q = search.toLowerCase();
        const displayTitle = getResolvedChatTitle(chat, currentUid).toLowerCase();
        return (
          displayTitle.includes(q) ||
          chat.lastMessageText.toLowerCase().includes(q) ||
          chat.participantNames.some((n) => n.toLowerCase().includes(q))
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      const aPin = a.pinnedBy.includes(currentUid) ? 1 : 0;
      const bPin = b.pinnedBy.includes(currentUid) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;
      return b.lastMessageAtMs - a.lastMessageAtMs;
    });
  }, [archivedChats, chats, currentUid, filter, lockedChats, search, showArchived, showLocked]);

  const selectedChats = useMemo(
    () => chats.filter((c) => selectedChatIds.includes(c.chatId)),
    [chats, selectedChatIds]
  );
  const hasSelection = selectedChats.length > 0;

  useEffect(() => {
    const existingIds = new Set(chats.map((c) => c.chatId));
    setSelectedChatIds((prev) => {
      const next = prev.filter((id) => existingIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [chats]);

  useEffect(() => {
    if (selectedChatIds.length === 0) {
      setConfirmDeleteSelected(false);
    }
  }, [selectedChatIds.length]);

  const canDeleteChat = (chat: ChatThread): boolean =>
    chat.type === 'direct' ||
    chat.ownerId === currentUid ||
    (chat.adminIds || []).includes(currentUid);

  const deletableSelectedChats = selectedChats.filter(canDeleteChat);

  const clearSelection = () => {
    setSelectedChatIds([]);
    setConfirmDeleteSelected(false);
    setSelectionNotice('');
  };

  const toggleChatSelection = (chatId: string) => {
    setContextChatId(null);
    setConfirmDeleteSelected(false);
    setSelectionNotice('');
    setSelectedChatIds((prev) =>
      prev.includes(chatId) ? prev.filter((id) => id !== chatId) : [...prev, chatId]
    );
  };

  const enterSelection = (chatId: string) => {
    setContextChatId(null);
    setConfirmDeleteSelected(false);
    setSelectionNotice('');
    setSelectedChatIds((prev) => (prev.includes(chatId) ? prev : [...prev, chatId]));
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(20);
      }
    } catch {
      // Ignore vibration errors
    }
  };

  const handleToggleSelectAllVisible = () => {
    const visibleIds = visibleChats.map((c) => c.chatId);
    if (visibleIds.length === 0) return;
    const allSelected = visibleIds.every((id) => selectedChatIds.includes(id));
    setConfirmDeleteSelected(false);
    setSelectionNotice('');
    setSelectedChatIds(allSelected ? [] : visibleIds);
  };

  const startLongPress = (chatId: string, clientX: number, clientY: number) => {
    clearPressTimer();
    suppressNextClickRef.current = false;
    pressStartRef.current = { x: clientX, y: clientY };
    pressTimerRef.current = window.setTimeout(() => {
      pressTimerRef.current = null;
      pressStartRef.current = null;
      suppressNextClickRef.current = true;
      enterSelection(chatId);
    }, LONG_PRESS_MS);
  };

  const moveLongPress = (clientX: number, clientY: number) => {
    if (!pressStartRef.current) return;
    const dx = Math.abs(clientX - pressStartRef.current.x);
    const dy = Math.abs(clientY - pressStartRef.current.y);
    if (dx > MOVE_CANCEL_PX || dy > MOVE_CANCEL_PX) {
      clearPressTimer();
    }
  };

  const allSelectedAreArchived =
    selectedChats.length > 0 &&
    selectedChats.every((c) => c.archivedBy.includes(currentUid));
  const allSelectedAreLocked =
    selectedChats.length > 0 &&
    selectedChats.every((c) => (c.lockedBy || []).includes(currentUid));

  const handleBatchArchiveAction = () => {
    if (selectedChats.length === 0) return;
    const targetState = !allSelectedAreArchived;
    selectedChats.forEach((chat) => {
      const currentlyArchived = chat.archivedBy.includes(currentUid);
      if (currentlyArchived !== targetState) {
        onToggleArchive(chat);
      }
    });
    clearSelection();
  };

  const handleLockAction = (targets: ChatThread[]) => {
    if (targets.length === 0) return;
    const allLocked = targets.every((c) => (c.lockedBy || []).includes(currentUid));
    if (allLocked) {
      targets.forEach((c) => onToggleLock(c));
      clearSelection();
      return;
    }
    const toLock = targets.filter((c) => !(c.lockedBy || []).includes(currentUid));
    const existingPin = readSavedPin();
    if (!existingPin) {
      setPendingLockChats(toLock);
      setPinInput('');
      setPinConfirm('');
      setPinError('');
      setConfirmResetPin(false);
      setPinModalMode('create');
      return;
    }
    toLock.forEach((c) => onToggleLock(c));
    clearSelection();
  };

  const handleOpenLockedFolder = () => {
    const existingPin = readSavedPin();
    if (!existingPin) {
      setShowArchived(false);
      setShowLocked(true);
      return;
    }
    setPinInput('');
    setPinError('');
    setConfirmResetPin(false);
    setPinModalMode('unlock');
  };

  const handleCreatePinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(pinInput)) {
      setPinError('Enter a 4-digit numeric PIN.');
      return;
    }
    if (pinInput !== pinConfirm) {
      setPinError('PINs do not match.');
      return;
    }
    writeSavedPin(pinInput);
    if (pendingLockChats.length > 0) {
      pendingLockChats.forEach((c) => onToggleLock(c));
      setPendingLockChats([]);
    }
    setPinModalMode('none');
    setPinInput('');
    setPinConfirm('');
    setPinError('');
    clearSelection();
  };

  const handleUnlockPinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const saved = readSavedPin();
    if (pinInput !== saved) {
      setPinError('Incorrect PIN. Please try again.');
      return;
    }
    setPinModalMode('none');
    setPinInput('');
    setPinError('');
    setShowArchived(false);
    setShowLocked(true);
  };

  const handleConfirmDelete = async () => {
    if (selectedChats.length === 0 || deletingSelected) return;
    if (deletableSelectedChats.length === 0) {
      setSelectionNotice('Only admins can delete selected groups or communities.');
      setConfirmDeleteSelected(false);
      return;
    }
    const skippedCount = selectedChats.length - deletableSelectedChats.length;
    setDeletingSelected(true);
    setSelectionNotice('');
    try {
      for (const chat of deletableSelectedChats) {
        await onDeleteChat(chat);
      }
      if (skippedCount > 0) {
        setSelectedChatIds(
          selectedChats.filter((c) => !canDeleteChat(c)).map((c) => c.chatId)
        );
        setConfirmDeleteSelected(false);
        setSelectionNotice(
          `Skipped ${skippedCount} group/community chat${skippedCount === 1 ? '' : 's'} (admin only).`
        );
      } else {
        clearSelection();
      }
    } catch (err) {
      setSelectionNotice(
        err instanceof Error ? err.message : 'Unable to delete selected chats.'
      );
      setConfirmDeleteSelected(false);
    } finally {
      setDeletingSelected(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0B1220] relative select-none overflow-x-hidden">
      {/* Top App Bar (switches cleanly to Selection Header on Long-Press) */}
      <header className="min-h-[56px] pt-safe px-3.5 flex items-center justify-between bg-[#1668C7] md:bg-white dark:bg-[#17212B] md:dark:bg-[#0B1220] text-white md:text-[#0B1220] md:dark:text-[#EEF4FC] border-b border-black/5 dark:border-white/10 shrink-0 gap-2">
        {hasSelection ? (
          <div className="w-full flex items-center justify-between gap-2 py-1.5">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={clearSelection}
                className="min-w-[44px] min-h-[44px] -ml-1.5 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Cancel selection"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <p className="text-sm font-bold truncate">
                  {selectedChats.length} selected
                </p>
                <p className="text-[11px] opacity-80 truncate">
                  {selectedChats.length === 1
                    ? getResolvedChatTitle(selectedChats[0], currentUid)
                    : 'Tap more chats to select'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleSelectAllVisible}
                className="min-h-[36px] px-3 py-1.5 rounded-full bg-black/15 md:bg-[#EFF3F8] md:dark:bg-[#233245] text-xs font-semibold cursor-pointer"
              >
                {visibleChats.length > 0 &&
                visibleChats.every((c) => selectedChatIds.includes(c.chatId))
                  ? 'Clear all'
                  : 'Select all'}
              </button>
            </div>
          </div>
        ) : showLocked ? (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowLocked(false)}
              className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Back to chats"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-white md:text-[#1682FB]" />
              <h1 className="text-lg font-semibold">Locked chats</h1>
            </div>
          </div>
        ) : showArchived ? (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setShowArchived(false)}
              className="min-w-[44px] min-h-[44px] -ml-2 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Back to chats"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-semibold">Archived</h1>
          </div>
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-xl bg-gradient-to-tr from-[#1668C7] via-[#1682FB] to-[#2AABEE] text-white hidden md:flex items-center justify-center shadow-sm shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
            </span>
            <h1 className="text-[17px] lg:text-[18px] font-bold tracking-tight text-white md:text-[#0E1621] md:dark:text-[#F2F5F7] whitespace-nowrap">
              MingleWaveChat
            </h1>
            {isPremium && showGoldenCrown && (
              <span
                className="inline-flex items-center justify-center shrink-0"
                title="Premium Member — Golden Crown"
              >
                <Crown className="w-4 h-4 text-amber-300 md:text-amber-500 fill-amber-400" />
              </span>
            )}
          </div>
        )}

        {!hasSelection && (
          <div className="flex items-center gap-0.5 relative shrink-0">
            {onOpenPremium && (
              <button
                type="button"
                onClick={onOpenPremium}
                className={`relative w-9 h-9 md:w-9 md:h-9 flex items-center justify-center rounded-full transition-colors cursor-pointer ${
                  isPremium
                    ? 'bg-amber-400/20 text-amber-200 md:text-amber-600 md:dark:text-amber-300 ring-1 ring-amber-400/40'
                    : 'hover:bg-black/10 dark:hover:bg-white/10 text-amber-300 md:text-amber-500'
                }`}
                title={isPremium ? 'MingleWaveChat Premium (Active)' : 'Upgrade to MingleWaveChat Premium'}
                aria-label="Open MingleWaveChat Premium"
              >
                <Crown className={`w-[18px] h-[18px] ${isPremium ? 'fill-amber-400' : ''}`} />
                {isPremium && (
                  <span className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-amber-400 border-2 border-[#1668C7] md:border-white md:dark:border-[#0B1220]" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenNewChat}
              className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              title="New chat (search by phone or email)"
              aria-label="New chat"
            >
              <MessageSquarePlus className="w-[19px] h-[19px]" />
            </button>
            <button
              type="button"
              onClick={onQuickCameraStatus}
              className="w-9 h-9 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              title="Add status update"
              aria-label="Add status update"
            >
              <Camera className="w-[19px] h-[19px]" />
            </button>
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              className="w-9 h-9 -mr-1 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              title="More options"
              aria-label="More options"
            >
              <MoreVertical className="w-[19px] h-[19px]" />
            </button>

            {menuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute right-0 top-12 z-40 w-52 bg-white dark:bg-[#1B2838] text-[#0B1220] dark:text-[#EEF4FC] rounded-xl shadow-lg border border-black/10 dark:border-white/10 py-1.5 text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenNewChat();
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                  >
                    <MessageSquarePlus className="w-4 h-4 text-[#1682FB]" />
                    <span>New chat</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenNewGroup();
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-[#1682FB]" />
                    <span>New group</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenStarred();
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                  >
                    <Star className="w-4 h-4 text-[#4D627B] dark:text-[#7C92AD]" />
                    <span>Starred messages</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenLinkedDevices();
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                  >
                    <Laptop className="w-4 h-4 text-[#4D627B] dark:text-[#7C92AD]" />
                    <span>Linked devices</span>
                  </button>
                  {onOpenPremium && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenPremium();
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer text-amber-600 dark:text-amber-300 font-semibold"
                    >
                      <Crown className="w-4 h-4" />
                      <span>{isPremium ? 'Premium (Active)' : 'MingleWaveChat Premium'}</span>
                    </button>
                  )}
                  {onToggleIncognito && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleIncognito();
                      }}
                      className={`w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center justify-between gap-2 cursor-pointer ${
                        incognitoMode && canUseIncognito
                          ? 'text-indigo-600 dark:text-indigo-300 font-semibold'
                          : ''
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <EyeOff className="w-4 h-4 shrink-0" />
                        <span className="truncate">Incognito Mode</span>
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-bold uppercase shrink-0 ${
                          !canUseIncognito
                            ? 'bg-amber-400/20 text-amber-600 dark:text-amber-300'
                            : incognitoMode
                              ? 'bg-indigo-500 text-white'
                              : 'bg-black/10 dark:bg-white/10 text-[#657A94]'
                        }`}
                      >
                        {!canUseIncognito ? 'PRO' : incognitoMode ? 'ON' : 'OFF'}
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenPermissions?.();
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer text-[#1682FB]"
                  >
                    <ShieldCheck className="w-4 h-4 text-[#1682FB]" />
                    <span>Permissions & APK</span>
                  </button>
                  {onOpenGlobalDiscovery && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenGlobalDiscovery();
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                    >
                      <Search className="w-4 h-4 text-[#1682FB]" />
                      <span>Global Search & Discover</span>
                    </button>
                  )}
                  {onOpenAiToolkit && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAiToolkit();
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4 text-[#1682FB]" />
                      <span>AI Smart Toolkit</span>
                    </button>
                  )}
                  {onOpenPowerHub && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenPowerHub();
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer text-amber-600 dark:text-amber-300 font-semibold"
                    >
                      <Crown className="w-4 h-4 fill-amber-400/30" />
                      <span>Pro Power Hub</span>
                    </button>
                  )}
                  {onOpenSuperSuite && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenSuperSuite();
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                    >
                      <Star className="w-4 h-4 text-amber-500" />
                      <span>Business, Pay & Suite</span>
                    </button>
                  )}
                  {isAdmin && onOpenAdminPanel && (
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onOpenAdminPanel();
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer text-[#1682FB] font-semibold"
                    >
                      <ShieldCheck className="w-4 h-4 text-[#1682FB]" />
                      <span>Super Admin Panel</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      onOpenSettings();
                    }}
                    className="w-full px-4 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-3 cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#4D627B] dark:text-[#7C92AD]" />
                    <span>Settings</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </header>

      {/* Long-Press Multi-Select Action Bar (Cancel, Delete, Archive, Lock chat) */}
      {hasSelection && (
        <div className="bg-[#EFF3F8] dark:bg-[#111B2E] border-b border-black/10 dark:border-white/10 px-2.5 py-2 space-y-2 shrink-0">
          {selectionNotice && (
            <div className="px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs font-medium">
              {selectionNotice}
            </div>
          )}

          {confirmDeleteSelected ? (
            <div className="p-2.5 rounded-2xl bg-red-500/10 border border-red-500/25 space-y-2">
              <p className="text-xs font-semibold text-red-600 dark:text-red-400">
                {selectedChats.length === 1
                  ? `Delete “${getResolvedChatTitle(selectedChats[0], currentUid)}” permanently?`
                  : `Delete ${deletableSelectedChats.length} selected chat${deletableSelectedChats.length === 1 ? '' : 's'} permanently?`}
              </p>
              {selectedChats.length > deletableSelectedChats.length && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  {selectedChats.length - deletableSelectedChats.length} non-admin group/community chat(s) will be skipped.
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={deletingSelected}
                  onClick={handleConfirmDelete}
                  className="min-h-[44px] rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                >
                  {deletingSelected ? 'Deleting...' : 'Yes, Delete'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteSelected(false)}
                  className="min-h-[44px] rounded-xl bg-white dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={clearSelection}
                className="min-h-[54px] px-1 rounded-xl bg-white dark:bg-[#17212B] border border-black/5 dark:border-white/10 text-[#4D627B] dark:text-[#EEF4FC] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold active:scale-95 transition-transform cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span className="truncate">Cancel</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (deletableSelectedChats.length === 0) {
                    setSelectionNotice(
                      'Only admins can delete selected groups or communities.'
                    );
                    return;
                  }
                  setSelectionNotice('');
                  setConfirmDeleteSelected(true);
                }}
                className={`min-h-[54px] px-1 rounded-xl bg-white dark:bg-[#17212B] border border-black/5 dark:border-white/10 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold active:scale-95 transition-transform cursor-pointer ${
                  deletableSelectedChats.length > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-[#7C92AD] opacity-70'
                }`}
              >
                <Trash2 className="w-4 h-4" />
                <span className="truncate">
                  {selectedChats.length > 1
                    ? `Delete (${deletableSelectedChats.length})`
                    : 'Delete'}
                </span>
              </button>

              <button
                type="button"
                onClick={handleBatchArchiveAction}
                className="min-h-[54px] px-1 rounded-xl bg-white dark:bg-[#17212B] border border-black/5 dark:border-white/10 text-[#1668C7] dark:text-[#1682FB] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold active:scale-95 transition-transform cursor-pointer"
              >
                <Archive className="w-4 h-4" />
                <span className="truncate">
                  {allSelectedAreArchived ? 'Unarchive' : 'Archive'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleLockAction(selectedChats)}
                className="min-h-[54px] px-1 rounded-xl bg-white dark:bg-[#17212B] border border-black/5 dark:border-white/10 text-[#1668C7] dark:text-[#2AABEE] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold active:scale-95 transition-transform cursor-pointer"
              >
                {allSelectedAreLocked ? (
                  <Unlock className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                <span className="truncate">
                  {allSelectedAreLocked ? 'Unlock' : 'Lock chat'}
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Search & Filter Controls */}
      {!hasSelection && (
        <div className="px-3 pt-2.5 pb-2 space-y-2 border-b border-black/5 dark:border-white/5 shrink-0">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-[#4D627B] dark:text-[#7C92AD] absolute left-3.5 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search chats, groups, or messages"
              className="w-full pl-10 pr-9 py-2.5 rounded-full bg-[#EFF3F8] dark:bg-[#17212B] text-sm text-[#0B1220] dark:text-[#EEF4FC] placeholder:text-[#657A94] dark:placeholder:text-[#7C92AD] focus:outline-none focus:ring-1 focus:ring-[#1682FB]"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 p-1 text-[#657A94] hover:text-[#0B1220] dark:hover:text-white cursor-pointer"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {!showArchived && !showLocked && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'unread', label: 'Unread' },
                  { id: 'favorites', label: 'Pinned' },
                  { id: 'groups', label: 'Groups' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    filter === tab.id
                      ? 'bg-[#E3F1FF] text-[#1668C7] dark:bg-[#1682FB]/20 dark:text-[#1682FB]'
                      : 'bg-[#EFF3F8] text-[#4D627B] dark:bg-[#17212B] dark:text-[#7C92AD] hover:bg-[#E4E7EA] dark:hover:bg-[#233245]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Scrollable Chat List */}
      <div className="flex-1 overflow-y-auto pb-24 md:pb-4 overscroll-contain">
        {/* Active Incognito Stealth Status Pill */}
        {!showArchived && !showLocked && !hasSelection && incognitoMode && canUseIncognito && (
          <div className="px-3 pt-2 pb-0.5">
            <button
              type="button"
              onClick={onToggleIncognito}
              className="w-full px-3 py-2 rounded-xl bg-indigo-500/12 border border-indigo-500/35 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-indigo-500/18 transition-colors"
            >
              <span className="flex items-center gap-2 min-w-0">
                <EyeOff className="w-4 h-4 text-indigo-500 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-indigo-700 dark:text-indigo-200 truncate">
                    Incognito Mode is ON
                  </span>
                  <span className="block text-[10.5px] text-indigo-600/80 dark:text-indigo-300/80 truncate">
                    Online, read ticks, status & profile views are hidden
                  </span>
                </span>
              </span>
              <span className="px-2 py-0.5 rounded-full bg-indigo-500 text-white text-[10px] font-bold shrink-0">
                Turn Off
              </span>
            </button>
          </div>
        )}

        {/* Quick Mobile Permissions & APK Banner */}
        {!showArchived && !showLocked && !hasSelection && (
          <div className="px-3 pt-2 pb-1.5">
            <button
              type="button"
              onClick={onOpenPermissions}
              className="w-full px-3 py-2 rounded-xl bg-gradient-to-r from-[#1682FB]/15 to-[#1682FB]/5 dark:from-[#1682FB]/25 dark:to-transparent border border-[#1682FB]/30 hover:border-[#1682FB]/50 flex items-center justify-between text-left cursor-pointer transition-all group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-7 h-7 rounded-lg bg-[#1682FB] text-white flex items-center justify-center shrink-0 shadow-xs">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-1.5">
                    <span>Mobile Permissions & APK</span>
                    <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-[#1682FB]/20 text-[#1668C7] dark:text-[#1682FB] font-semibold">
                      Setup
                    </span>
                  </div>
                  <div className="text-[11px] text-[#4D627B] dark:text-[#7C92AD] truncate">
                    Mic, Camera, Notifications & 1-tap APK
                  </div>
                </div>
              </div>
              <ArrowDownToLine className="w-4 h-4 text-[#1682FB] shrink-0 group-hover:translate-y-0.5 transition-transform" />
            </button>
          </div>
        )}

        {/* Locked Chats Folder */}
        {!showArchived && !showLocked && lockedChats.length > 0 && (
          <button
            type="button"
            onClick={handleOpenLockedFolder}
            className="w-full px-4 py-3 flex items-center justify-between hover:bg-[#EDF2F8] dark:hover:bg-[#17212B] border-b border-black/5 dark:border-white/5 cursor-pointer"
          >
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full flex items-center justify-center text-[#1682FB]">
                <Lock className="w-5 h-5" />
              </div>
              <span className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                Locked chats
              </span>
            </div>
            <span className="text-xs font-medium text-[#1682FB] tabular-nums">
              {lockedChats.length}
            </span>
          </button>
        )}

        {/* Archived Chats Folder */}
        {!showArchived && !showLocked && archivedChats.length > 0 && (
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className="w-full px-4 py-3 flex items-center justify-between hover:bg-[#EDF2F8] dark:hover:bg-[#17212B] border-b border-black/5 dark:border-white/5 cursor-pointer"
          >
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full flex items-center justify-center text-[#1682FB]">
                <Archive className="w-5 h-5" />
              </div>
              <span className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                Archived
              </span>
            </div>
            <span className="text-xs font-medium text-[#1682FB] tabular-nums">
              {archivedChats.length}
            </span>
          </button>
        )}

        {visibleChats.length === 0 ? (
          <div className="py-16 px-6 text-center space-y-1">
            <p className="text-sm font-medium text-[#4D627B] dark:text-[#9DB2CB]">
              {showLocked
                ? 'No locked chats'
                : showArchived
                  ? 'No archived chats'
                  : 'No matching messages'}
            </p>
            {!showLocked && !showArchived && (
              <p className="text-xs text-[#7C92AD]">
                Long-press any chat to Delete, Archive, or Lock it.
              </p>
            )}
          </div>
        ) : (
          visibleChats.map((chat) => {
            const isSelected = activeChatId === chat.chatId;
            const isLongSelected = selectedChatIds.includes(chat.chatId);
            const isPinned = chat.pinnedBy.includes(currentUid);
            const isMuted = chat.mutedBy.includes(currentUid);
            const isLocked = (chat.lockedBy || []).includes(currentUid);
            const isTyping = typingChatIds[chat.chatId];
            const activity = activityByChatId?.[chat.chatId];
            const isAssistant = chat.participantIds.includes(MINGLE_ASSISTANT_ID);
            const displayTitle = getResolvedChatTitle(chat, currentUid);
            const otherUid = chat.participantIds.find((id) => id !== currentUid);
            const isPeerOnline = Boolean(
              chat.type === 'direct' && otherUid && onlineUidSet?.has(otherUid)
            );
            const hasStatus = otherUid ? statusAuthorSet.has(otherUid) : false;
            const isLastMine = chat.lastMessageSenderId === currentUid;

            return (
              <div key={chat.chatId} className="relative group">
                <div
                  role="button"
                  tabIndex={0}
                  onTouchStart={(e) => {
                    const touch = e.touches[0];
                    if (touch) startLongPress(chat.chatId, touch.clientX, touch.clientY);
                  }}
                  onTouchMove={(e) => {
                    const touch = e.touches[0];
                    if (touch) moveLongPress(touch.clientX, touch.clientY);
                  }}
                  onTouchEnd={() => clearPressTimer()}
                  onTouchCancel={() => clearPressTimer()}
                  onMouseDown={(e) => {
                    if (e.button !== 0) return;
                    startLongPress(chat.chatId, e.clientX, e.clientY);
                  }}
                  onMouseMove={(e) => moveLongPress(e.clientX, e.clientY)}
                  onMouseUp={() => clearPressTimer()}
                  onMouseLeave={() => clearPressTimer()}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    clearPressTimer();
                    enterSelection(chat.chatId);
                  }}
                  onClick={() => {
                    if (suppressNextClickRef.current) {
                      suppressNextClickRef.current = false;
                      return;
                    }
                    if (hasSelection) {
                      toggleChatSelection(chat.chatId);
                      return;
                    }
                    onSelectChat(chat.chatId);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectChat(chat.chatId);
                    }
                  }}
                  className={`w-full px-3.5 py-3 flex items-center gap-3.5 transition-colors cursor-pointer border-b border-black/[0.04] dark:border-white/[0.04] select-none touch-manipulation [-webkit-touch-callout:none] ${
                    isLongSelected
                      ? 'bg-[#E3F1FF]/80 dark:bg-[#1682FB]/25 ring-1 ring-inset ring-[#1682FB]/40'
                      : isSelected
                        ? 'bg-[#EFF3F8] dark:bg-[#233245]'
                        : 'hover:bg-[#EDF2F8] dark:hover:bg-[#17212B]'
                  }`}
                >
                  <div className="relative shrink-0">
                    <Avatar
                      src={chat.avatar}
                      name={displayTitle}
                      size="md"
                      isOnline={(isAssistant || isPeerOnline) && !isLongSelected}
                      isCommunity={chat.type === 'community'}
                      statusRing={hasStatus && !isLongSelected ? 'unseen' : 'none'}
                    />
                    {isLongSelected && (
                      <span className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full bg-[#1682FB] text-white flex items-center justify-center border-2 border-white dark:border-[#0B1220] shadow-xs">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[15px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                          {displayTitle}
                        </span>
                        {((isAssistant && isPremium && showGoldenCrown) ||
                          (chat.type === 'direct' &&
                            !isAssistant &&
                            otherUid &&
                            Boolean(
                              peerProfilesByUid?.[otherUid]?.isPremium &&
                                peerProfilesByUid?.[otherUid]?.showGoldenCrown !== false
                            ))) && (
                          <Crown
                            className="w-3.5 h-3.5 text-amber-500 fill-amber-400 shrink-0"
                            aria-label="Premium Crown"
                          />
                        )}
                        {chat.type === 'group' && (
                          <Users className="w-3.5 h-3.5 text-[#1682FB] shrink-0" />
                        )}
                        {chat.type === 'community' && (
                          <Megaphone className="w-3.5 h-3.5 text-[#1682FB] shrink-0" />
                        )}
                        {(chat.type === 'group' || chat.type === 'community') &&
                          entityModMap[makeEntityModDocId('group', chat.chatId)]?.suspended && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[9px] font-bold uppercase shrink-0">
                              Suspended
                            </span>
                          )}
                        {isLocked && (
                          <Lock className="w-3 h-3 text-[#1682FB] shrink-0" />
                        )}
                        {chat.disappearingMode !== 'off' && (
                          <Timer className="w-3.5 h-3.5 text-[#1682FB] shrink-0" />
                        )}
                      </div>
                      <span
                        className={`text-[11px] tabular-nums shrink-0 ${
                          chat.unreadCount > 0
                            ? 'text-[#1682FB] font-semibold'
                            : 'text-[#657A94] dark:text-[#7C92AD]'
                        }`}
                      >
                        {formatShortTime(chat.lastMessageAtMs)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex items-center gap-1 min-w-0 flex-1">
                        {isTyping ? (
                          <span className="text-[13px] font-medium text-[#1682FB] truncate">
                            thinking & typing...
                          </span>
                        ) : activity ? (
                          <span className="text-[13px] font-medium text-[#1682FB] truncate">
                            {chat.type === 'direct'
                              ? activity.type === 'recording'
                                ? 'recording audio...'
                                : 'typing...'
                              : activity.type === 'recording'
                                ? `${activity.name} is recording audio...`
                                : `${activity.name} is typing...`}
                          </span>
                        ) : (
                          <>
                            {isLastMine && (
                              <span className="shrink-0">
                                {chat.lastMessageStatus === 'read' ? (
                                  <CheckCheck className="w-4 h-4 text-[#53BDEB]" />
                                ) : chat.lastMessageStatus === 'delivered' ? (
                                  <CheckCheck className="w-4 h-4 text-[#657A94] dark:text-[#7C92AD]" />
                                ) : (
                                  <Check className="w-4 h-4 text-[#657A94] dark:text-[#7C92AD]" />
                                )}
                              </span>
                            )}
                            <span className="text-[13px] text-[#657A94] dark:text-[#7C92AD] truncate">
                              {stripFormattingMarkers(chat.lastMessageText) || 'Ask me anything'}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isMuted && (
                          <BellOff className="w-3.5 h-3.5 text-[#7C92AD]" />
                        )}
                        {isPinned && (
                          <Pin className="w-3.5 h-3.5 text-[#7C92AD] rotate-45" />
                        )}
                        {chat.unreadCount > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#2AABEE] text-white text-[11px] font-semibold flex items-center justify-center tabular-nums">
                            {chat.unreadCount}
                          </span>
                        )}
                        {!hasSelection && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setContextChatId(
                                contextChatId === chat.chatId ? null : chat.chatId
                              );
                            }}
                            className="p-1.5 rounded-full text-[#7C92AD] hover:bg-black/10 dark:hover:bg-white/10 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity cursor-pointer"
                            aria-label="Chat options"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {contextChatId === chat.chatId && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setContextChatId(null)}
                    />
                    <div className="absolute right-4 top-12 z-40 w-48 bg-white dark:bg-[#1B2838] rounded-xl shadow-lg border border-black/10 dark:border-white/10 py-1 text-xs font-medium text-[#0B1220] dark:text-[#EEF4FC]">
                      <button
                        type="button"
                        onClick={() => {
                          setContextChatId(null);
                          onTogglePin(chat);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Pin className="w-3.5 h-3.5" />
                        <span>{isPinned ? 'Unpin chat' : 'Pin chat'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setContextChatId(null);
                          onToggleMute(chat);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-2.5 cursor-pointer"
                      >
                        <BellOff className="w-3.5 h-3.5" />
                        <span>{isMuted ? 'Unmute notifications' : 'Mute notifications'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setContextChatId(null);
                          onToggleArchive(chat);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>{showArchived ? 'Unarchive chat' : 'Archive chat'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setContextChatId(null);
                          handleLockAction([chat]);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#EFF3F8] dark:hover:bg-[#111B2E] flex items-center gap-2.5 cursor-pointer"
                      >
                        {isLocked ? (
                          <Unlock className="w-3.5 h-3.5 text-[#1682FB]" />
                        ) : (
                          <Lock className="w-3.5 h-3.5 text-[#1682FB]" />
                        )}
                        <span>{isLocked ? 'Unlock chat' : 'Lock chat'}</span>
                      </button>
                      {canDeleteChat(chat) ? (
                        <button
                          type="button"
                          onClick={() => {
                            setContextChatId(null);
                            enterSelection(chat.chatId);
                            setConfirmDeleteSelected(true);
                          }}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-red-500/10 text-red-600 dark:text-red-400 flex items-center gap-2.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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
                            setContextChatId(null);
                            onLeaveChat(chat);
                          }}
                          className="w-full px-3.5 py-2.5 text-left hover:bg-amber-500/10 text-amber-700 dark:text-amber-300 flex items-center gap-2.5 cursor-pointer"
                        >
                          <LogOut className="w-3.5 h-3.5" />
                          <span>{chat.type === 'group' ? 'Exit group' : 'Leave'}</span>
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Mobile New Chat FAB */}
      {!hasSelection && (
        <button
          type="button"
          onClick={onOpenNewChat}
          className="md:hidden fixed bottom-20 right-4 z-20 w-14 h-14 rounded-2xl bg-[#1682FB] hover:bg-[#008F72] text-white shadow-lg flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
          aria-label="Start new chat"
        >
          <MessageSquarePlus className="w-6 h-6" />
        </button>
      )}

      {/* Chat Lock PIN Modal (Create or Unlock) */}
      {pinModalMode !== 'none' && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <div className="w-full max-w-sm bg-white dark:bg-[#17212B] rounded-t-3xl sm:rounded-2xl shadow-xl border border-black/10 dark:border-white/10 p-5 pb-safe space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-[#1668C7] dark:text-[#1682FB]">
                <Lock className="w-5 h-5" />
                <h2 className="text-base font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                  {pinModalMode === 'create'
                    ? 'Set Chat Lock PIN'
                    : 'Enter Chat Lock PIN'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPinModalMode('none');
                  setPendingLockChats([]);
                  setPinError('');
                  setConfirmResetPin(false);
                }}
                className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#657A94] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                aria-label="Close PIN dialog"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-[#657A94] dark:text-[#7C92AD]">
              {pinModalMode === 'create'
                ? 'Create a 4-digit PIN to hide and unlock your locked chats on this device.'
                : 'Enter your 4-digit PIN to open Locked chats.'}
            </p>

            {pinError && (
              <div className="p-2.5 rounded-xl bg-red-500/10 text-xs text-red-500 font-medium">
                {pinError}
              </div>
            )}

            <form
              onSubmit={
                pinModalMode === 'create'
                  ? handleCreatePinSubmit
                  : handleUnlockPinSubmit
              }
              className="space-y-3"
            >
              <input
                type="password"
                inputMode="numeric"
                maxLength={4}
                autoFocus
                value={pinInput}
                onChange={(e) => {
                  setPinError('');
                  setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                }}
                placeholder="4-digit PIN"
                className="w-full px-4 py-3 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-center text-xl tracking-[0.6em] font-bold text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
              />

              {pinModalMode === 'create' && (
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={pinConfirm}
                  onChange={(e) => {
                    setPinError('');
                    setPinConfirm(e.target.value.replace(/\D/g, '').slice(0, 4));
                  }}
                  placeholder="Confirm PIN"
                  className="w-full px-4 py-3 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-center text-xl tracking-[0.6em] font-bold text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />
              )}

              <button
                type="submit"
                className="w-full min-h-[46px] rounded-full bg-[#1682FB] hover:bg-[#008F72] text-white text-sm font-semibold cursor-pointer"
              >
                {pinModalMode === 'create' ? 'Save PIN & Lock Chat' : 'Unlock'}
              </button>
            </form>

            {pinModalMode === 'unlock' && (
              confirmResetPin ? (
                <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2 text-xs">
                  <p className="text-amber-800 dark:text-amber-300 font-medium">
                    Reset PIN on this device and open Locked chats?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        writeSavedPin('');
                        setConfirmResetPin(false);
                        setPinModalMode('none');
                        setShowArchived(false);
                        setShowLocked(true);
                      }}
                      className="flex-1 py-2 rounded-lg bg-amber-600 text-white font-semibold cursor-pointer"
                    >
                      Yes, Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmResetPin(false)}
                      className="flex-1 py-2 rounded-lg bg-[#EFF3F8] dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmResetPin(true)}
                  className="w-full text-center text-xs font-medium text-[#657A94] dark:text-[#7C92AD] hover:text-[#1682FB] cursor-pointer"
                >
                  Forgot PIN? Reset
                </button>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};
