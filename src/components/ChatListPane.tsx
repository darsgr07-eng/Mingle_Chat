import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  BellOff,
  Camera,
  Check,
  CheckCheck,
  Laptop,
  MoreVertical,
  Pin,
  Search,
  Settings,
  Star,
  Timer,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { formatShortTime } from '../lib/seedData';
import type { ChatThread } from '../types/whatsapp';

type ChatFilter = 'all' | 'unread' | 'favorites';

interface ChatListPaneProps {
  currentUid: string;
  chats: ChatThread[];
  activeChatId: string | null;
  typingChatIds: Record<string, boolean>;
  statusAuthorSet: Set<string>;
  onSelectChat: (chatId: string) => void;
  onOpenSettings: () => void;
  onOpenStarred: () => void;
  onOpenLinkedDevices: () => void;
  onQuickCameraStatus: () => void;
  onTogglePin: (chat: ChatThread) => void;
  onToggleArchive: (chat: ChatThread) => void;
  onToggleMute: (chat: ChatThread) => void;
}

export const ChatListPane: React.FC<ChatListPaneProps> = ({
  currentUid,
  chats,
  activeChatId,
  typingChatIds,
  statusAuthorSet,
  onSelectChat,
  onOpenSettings,
  onOpenStarred,
  onOpenLinkedDevices,
  onQuickCameraStatus,
  onTogglePin,
  onToggleArchive,
  onToggleMute,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<ChatFilter>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [contextChatId, setContextChatId] = useState<string | null>(null);

  const archivedChats = useMemo(
    () => chats.filter((c) => c.archivedBy.includes(currentUid)),
    [chats, currentUid]
  );

  const visibleChats = useMemo(() => {
    const base = showArchived
      ? archivedChats
      : chats.filter((c) => !c.archivedBy.includes(currentUid));

    const filtered = base.filter((chat) => {
      if (filter === 'unread' && chat.unreadCount === 0) return false;
      if (filter === 'favorites' && !chat.pinnedBy.includes(currentUid)) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          chat.title.toLowerCase().includes(q) ||
          chat.lastMessageText.toLowerCase().includes(q)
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
  }, [archivedChats, chats, currentUid, filter, search, showArchived]);

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#111B21] relative select-none">
      {/* Top App Bar */}
      <header className="h-14 px-4 flex items-center justify-between bg-[#008069] md:bg-white dark:bg-[#202C33] md:dark:bg-[#111B21] text-white md:text-[#111B21] md:dark:text-[#E9EDEF] border-b border-black/5 dark:border-white/10 shrink-0">
        {showArchived ? (
          <div className="flex items-center gap-3">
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
          <h1 className="text-xl font-bold tracking-tight text-white md:text-[#008069] md:dark:text-[#E9EDEF]">
            MingleWaveChat
          </h1>
        )}

        <div className="flex items-center gap-1 relative">
          <button
            type="button"
            onClick={onQuickCameraStatus}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            title="Add status update"
            aria-label="Add status update"
          >
            <Camera className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            title="More options"
            aria-label="More options"
          >
            <MoreVertical className="w-5 h-5" />
          </button>

          {menuOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setMenuOpen(false)}
              />
              <div className="absolute right-0 top-12 z-40 w-52 bg-white dark:bg-[#233138] text-[#111B21] dark:text-[#E9EDEF] rounded-xl shadow-lg border border-black/10 dark:border-white/10 py-1.5 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenStarred();
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-3 cursor-pointer"
                >
                  <Star className="w-4 h-4 text-[#54656F] dark:text-[#8696A0]" />
                  <span>Starred messages</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenLinkedDevices();
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-3 cursor-pointer"
                >
                  <Laptop className="w-4 h-4 text-[#54656F] dark:text-[#8696A0]" />
                  <span>Linked devices</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="w-full px-4 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-3 cursor-pointer"
                >
                  <Settings className="w-4 h-4 text-[#54656F] dark:text-[#8696A0]" />
                  <span>Settings</span>
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {/* Search & Filter Controls */}
      <div className="px-3 pt-2.5 pb-2 space-y-2 border-b border-black/5 dark:border-white/5 shrink-0">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-[#54656F] dark:text-[#8696A0] absolute left-3.5 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search MingleWaveChat Assistant"
            className="w-full pl-10 pr-9 py-2 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-sm text-[#111B21] dark:text-[#E9EDEF] placeholder:text-[#667781] dark:placeholder:text-[#8696A0] focus:outline-none focus:ring-1 focus:ring-[#00A884]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2.5 p-1 text-[#667781] hover:text-[#111B21] dark:hover:text-white cursor-pointer"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {!showArchived && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'unread', label: 'Unread' },
                { id: 'favorites', label: 'Pinned' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  filter === tab.id
                    ? 'bg-[#D9FDD3] text-[#008069] dark:bg-[#00A884]/20 dark:text-[#00A884]'
                    : 'bg-[#F0F2F5] text-[#54656F] dark:bg-[#202C33] dark:text-[#8696A0] hover:bg-[#E4E7EA] dark:hover:bg-[#2A3942]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Scrollable Assistant Thread */}
      <div className="flex-1 overflow-y-auto pb-20 md:pb-4">
        {!showArchived && archivedChats.length > 0 && (
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className="w-full px-4 py-3 flex items-center justify-between hover:bg-[#F5F6F6] dark:hover:bg-[#202C33] border-b border-black/5 dark:border-white/5 cursor-pointer"
          >
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full flex items-center justify-center text-[#00A884]">
                <Archive className="w-5 h-5" />
              </div>
              <span className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                Archived
              </span>
            </div>
            <span className="text-xs font-medium text-[#00A884] tabular-nums">
              {archivedChats.length}
            </span>
          </button>
        )}

        {visibleChats.length === 0 ? (
          <div className="py-16 px-6 text-center">
            <p className="text-sm font-medium text-[#54656F] dark:text-[#AEBAC1]">
              {showArchived ? 'No archived chats' : 'No matching messages'}
            </p>
          </div>
        ) : (
          visibleChats.map((chat) => {
            const isSelected = activeChatId === chat.chatId;
            const isPinned = chat.pinnedBy.includes(currentUid);
            const isMuted = chat.mutedBy.includes(currentUid);
            const isTyping = typingChatIds[chat.chatId];
            const otherUid = chat.participantIds.find((id) => id !== currentUid);
            const hasStatus = otherUid ? statusAuthorSet.has(otherUid) : false;
            const isLastMine = chat.lastMessageSenderId === currentUid;

            return (
              <div key={chat.chatId} className="relative group">
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectChat(chat.chatId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectChat(chat.chatId);
                    }
                  }}
                  className={`w-full px-3.5 py-3 flex items-center gap-3.5 transition-colors cursor-pointer border-b border-black/[0.04] dark:border-white/[0.04] ${
                    isSelected
                      ? 'bg-[#F0F2F5] dark:bg-[#2A3942]'
                      : 'hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]'
                  }`}
                >
                  <Avatar
                    src={chat.avatar}
                    name={chat.title}
                    size="md"
                    isOnline
                    statusRing={hasStatus ? 'unseen' : 'none'}
                  />

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                          {chat.title}
                        </span>
                        {chat.disappearingMode !== 'off' && (
                          <Timer className="w-3.5 h-3.5 text-[#00A884] shrink-0" />
                        )}
                      </div>
                      <span
                        className={`text-[11px] tabular-nums shrink-0 ${
                          chat.unreadCount > 0
                            ? 'text-[#00A884] font-semibold'
                            : 'text-[#667781] dark:text-[#8696A0]'
                        }`}
                      >
                        {formatShortTime(chat.lastMessageAtMs)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <div className="flex items-center gap-1 min-w-0 flex-1">
                        {isTyping ? (
                          <span className="text-[13px] font-medium text-[#00A884] truncate">
                            thinking & typing...
                          </span>
                        ) : (
                          <>
                            {isLastMine && (
                              <span className="shrink-0">
                                {chat.lastMessageStatus === 'read' ? (
                                  <CheckCheck className="w-4 h-4 text-[#53BDEB]" />
                                ) : chat.lastMessageStatus === 'delivered' ? (
                                  <CheckCheck className="w-4 h-4 text-[#667781] dark:text-[#8696A0]" />
                                ) : (
                                  <Check className="w-4 h-4 text-[#667781] dark:text-[#8696A0]" />
                                )}
                              </span>
                            )}
                            <span className="text-[13px] text-[#667781] dark:text-[#8696A0] truncate">
                              {chat.lastMessageText || 'Ask me anything'}
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {isMuted && (
                          <BellOff className="w-3.5 h-3.5 text-[#8696A0]" />
                        )}
                        {isPinned && (
                          <Pin className="w-3.5 h-3.5 text-[#8696A0] rotate-45" />
                        )}
                        {chat.unreadCount > 0 && (
                          <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[#25D366] text-white text-[11px] font-semibold flex items-center justify-center tabular-nums">
                            {chat.unreadCount}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setContextChatId(
                              contextChatId === chat.chatId ? null : chat.chatId
                            );
                          }}
                          className="p-1 rounded-full text-[#8696A0] hover:bg-black/10 dark:hover:bg-white/10 opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity cursor-pointer"
                          aria-label="Chat options"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>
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
                    <div className="absolute right-4 top-12 z-40 w-44 bg-white dark:bg-[#233138] rounded-xl shadow-lg border border-black/10 dark:border-white/10 py-1 text-xs font-medium text-[#111B21] dark:text-[#E9EDEF]">
                      <button
                        type="button"
                        onClick={() => {
                          setContextChatId(null);
                          onTogglePin(chat);
                        }}
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-2.5 cursor-pointer"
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
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-2.5 cursor-pointer"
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
                        className="w-full px-3.5 py-2.5 text-left hover:bg-[#F0F2F5] dark:hover:bg-[#182229] flex items-center gap-2.5 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        <span>{showArchived ? 'Unarchive chat' : 'Archive chat'}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
