import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Clock,
  FileText,
  Globe,
  Hash,
  Image as ImageIcon,
  Link2,
  MessageCircle,
  Mic,
  Phone,
  Search,
  Star,
  Users,
  Video,
  X,
} from 'lucide-react';
import type { MingleSuiteState } from '../lib/suiteStore';
import type { Channel, ChatMessage, ChatThread, Community, ContactEntry } from '../types/whatsapp';

interface GlobalDiscoveryModalProps {
  currentUid: string;
  chats: ChatThread[];
  messagesByChat: Record<string, ChatMessage[]>;
  contacts: ContactEntry[];
  channels: Channel[];
  communities: Community[];
  suite: MingleSuiteState;
  onUpdateSuite: (updater: (prev: MingleSuiteState) => MingleSuiteState) => void;
  onOpenChat: (chatId: string) => void;
  onClose: () => void;
}

type SearchFilter =
  | 'all'
  | 'messages'
  | 'contacts'
  | 'phones'
  | 'groups'
  | 'channels'
  | 'photos'
  | 'videos'
  | 'docs'
  | 'links'
  | 'voice'
  | 'hashtags'
  | 'unread'
  | 'starred';

const SUGGESTIONS = ['http', '#', 'hello', 'urgent', 'meeting', 'invoice', 'voice'];

export const GlobalDiscoveryModal: React.FC<GlobalDiscoveryModalProps> = ({
  currentUid,
  chats,
  messagesByChat,
  contacts,
  channels,
  communities,
  suite,
  onUpdateSuite,
  onOpenChat,
  onClose,
}) => {
  const [queryText, setQueryText] = useState('');
  const [filter, setFilter] = useState<SearchFilter>('all');
  const [senderFilter, setSenderFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [view, setView] = useState<'search' | 'discover'>('search');

  const q = queryText.trim().toLowerCase();
  const sFilter = senderFilter.trim().toLowerCase();
  const minDateMs = dateFilter ? new Date(dateFilter).getTime() : 0;

  const commitRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean) return;
    onUpdateSuite((prev) => ({
      ...prev,
      recentSearches: [clean, ...prev.recentSearches.filter((x) => x !== clean)].slice(0, 10),
    }));
  };

  const results = useMemo(() => {
    const allMessages: { chatId: string; chatTitle: string; msg: ChatMessage }[] = [];
    for (const chat of chats) {
      const msgs = messagesByChat[chat.chatId] || [];
      for (const msg of msgs) {
        if (sFilter && !(msg.senderName || '').toLowerCase().includes(sFilter)) continue;
        if (minDateMs && (msg.createdAtMs || 0) < minDateMs) continue;
        const text = (msg.text || '').toLowerCase();
        const isLink = /https?:\/\/|www\./i.test(text);
        const isHash = text.includes('#');

        if (filter === 'photos' && msg.type !== 'image') continue;
        if (filter === 'videos' && !/video|\.mp4|\.webm/i.test(`${msg.mediaUrl || ''} ${text}`)) continue;
        if (filter === 'docs' && msg.type !== 'document') continue;
        if (filter === 'voice' && msg.type !== 'audio') continue;
        if (filter === 'links' && !isLink) continue;
        if (filter === 'hashtags' && !isHash) continue;
        if (filter === 'starred' && !(msg.starredBy || []).includes(currentUid)) continue;
        if (filter === 'unread' && !chat.unreadCount) continue;

        if (q && !text.includes(q) && !(msg.senderName || '').toLowerCase().includes(q)) {
          continue;
        }
        if (filter === 'contacts' || filter === 'phones' || filter === 'groups' || filter === 'channels') {
          continue;
        }
        allMessages.push({ chatId: chat.chatId, chatTitle: chat.title, msg });
      }
    }
    allMessages.sort((a, b) => (b.msg.createdAtMs || 0) - (a.msg.createdAtMs || 0));

    const matchedContacts =
      filter === 'all' || filter === 'contacts' || filter === 'phones'
        ? contacts.filter((c) => {
            if (filter === 'phones') return q ? (c.phone || '').includes(q) : Boolean(c.phone);
            return !q || (c.name || '').toLowerCase().includes(q) || (c.about || '').toLowerCase().includes(q) || (c.phone || '').includes(q);
          })
        : [];

    const matchedGroups =
      filter === 'all' || filter === 'groups' || filter === 'unread'
        ? chats.filter((c) => {
            if (c.type !== 'group' && c.type !== 'community') return false;
            if (filter === 'unread' && !c.unreadCount) return false;
            return !q || c.title.toLowerCase().includes(q);
          })
        : [];

    const matchedChannels =
      filter === 'all' || filter === 'channels'
        ? channels.filter((ch) => !q || ch.name.toLowerCase().includes(q) || (ch.description || '').toLowerCase().includes(q))
        : [];

    return {
      messages: allMessages.slice(0, 40),
      contacts: matchedContacts.slice(0, 20),
      groups: matchedGroups.slice(0, 20),
      channels: matchedChannels.slice(0, 20),
    };
  }, [currentUid, chats, messagesByChat, contacts, channels, q, filter, sFilter, minDateMs]);

  const trendingChannels = useMemo(
    () => [...channels].sort((a, b) => (b.followerCount || 0) - (a.followerCount || 0)).slice(0, 8),
    [channels]
  );

  const popularCommunities = useMemo(
    () => [...communities].sort((a, b) => (b.memberIds?.length || 0) - (a.memberIds?.length || 0)).slice(0, 8),
    [communities]
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-2xl bg-white dark:bg-[#111B21] rounded-t-3xl sm:rounded-3xl max-h-[92dvh] flex flex-col overflow-hidden border border-white/10 shadow-2xl">
        <header className="px-5 py-4 bg-[#008069] dark:bg-[#202C33] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Search className="w-5 h-5" />
            <div>
              <h2 className="text-base font-bold leading-tight">Global Search & Discovery</h2>
              <p className="text-[11px] text-white/80">
                Messages, Contacts, Media, Links, Hashtags, Trending & Public Profiles
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="p-3 bg-[#F0F2F5] dark:bg-[#182229] space-y-2.5 shrink-0">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setView('search')}
              className={`flex-1 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                view === 'search' ? 'bg-[#00A884] text-white' : 'bg-white dark:bg-[#202C33] text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              Global Search
            </button>
            <button
              type="button"
              onClick={() => setView('discover')}
              className={`flex-1 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                view === 'discover' ? 'bg-[#00A884] text-white' : 'bg-white dark:bg-[#202C33] text-[#54656F] dark:text-[#AEBAC1]'
              }`}
            >
              Discover & Trending
            </button>
          </div>

          {view === 'search' && (
            <>
              <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-white dark:bg-[#2A3942]">
                <Search className="w-4 h-4 text-[#667781]" />
                <input
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && commitRecentSearch(queryText)}
                  placeholder="Search keyword, #hashtag, phone, sender, file..."
                  className="flex-1 bg-transparent text-xs text-[#111B21] dark:text-[#E9EDEF] focus:outline-none"
                />
                {queryText && (
                  <button type="button" onClick={() => setQueryText('')} className="text-xs text-[#667781] cursor-pointer">
                    Clear
                  </button>
                )}
              </div>

              <div className="flex gap-2">
                <input
                  value={senderFilter}
                  onChange={(e) => setSenderFilter(e.target.value)}
                  placeholder="Filter by sender"
                  className="flex-1 px-3 py-1.5 rounded-xl bg-white dark:bg-[#2A3942] text-[11px]"
                />
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="px-3 py-1.5 rounded-xl bg-white dark:bg-[#2A3942] text-[11px]"
                />
              </div>

              <div className="flex gap-1.5 overflow-x-auto pb-1">
                {(
                  [
                    { id: 'all', label: 'All', icon: Search },
                    { id: 'messages', label: 'Messages', icon: MessageCircle },
                    { id: 'contacts', label: 'Contacts', icon: Users },
                    { id: 'phones', label: 'Phones', icon: Phone },
                    { id: 'groups', label: 'Groups', icon: Users },
                    { id: 'channels', label: 'Channels', icon: Globe },
                    { id: 'photos', label: 'Photos', icon: ImageIcon },
                    { id: 'videos', label: 'Videos', icon: Video },
                    { id: 'docs', label: 'Docs', icon: FileText },
                    { id: 'links', label: 'Links', icon: Link2 },
                    { id: 'voice', label: 'Voice', icon: Mic },
                    { id: 'hashtags', label: '#Tags', icon: Hash },
                    { id: 'unread', label: 'Unread', icon: Clock },
                    { id: 'starred', label: 'Starred', icon: Star },
                  ] as const
                ).map((f) => {
                  const Icon = f.icon;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      className={`px-2.5 py-1 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer ${
                        filter === f.id
                          ? 'bg-[#00A884] text-white'
                          : 'bg-white dark:bg-[#202C33] text-[#54656F] dark:text-[#AEBAC1]'
                      }`}
                    >
                      <Icon className="w-3 h-3" />
                      <span>{f.label}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {view === 'search' ? (
            <>
              {!q && suite.recentSearches.length > 0 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[#667781]">
                    <span>Recent Searches</span>
                    <button
                      type="button"
                      onClick={() => onUpdateSuite((prev) => ({ ...prev, recentSearches: [] }))}
                      className="text-red-500 text-[10px] cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {suite.recentSearches.map((rs) => (
                      <button
                        key={rs}
                        type="button"
                        onClick={() => setQueryText(rs)}
                        className="px-2.5 py-1 rounded-full bg-[#F0F2F5] dark:bg-[#202C33] text-[11px] cursor-pointer"
                      >
                        {rs}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!q && (
                <div className="flex flex-wrap gap-1.5 items-center">
                  <span className="text-[10.5px] font-bold text-[#667781] mr-1">Suggestions:</span>
                  {SUGGESTIONS.map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setQueryText(s)}
                      className="px-2 py-0.5 rounded-full bg-[#00A884]/15 text-[#008069] dark:text-[#25D366] text-[10.5px] font-semibold cursor-pointer"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {results.contacts.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-[#008069] dark:text-[#00A884]">
                    Contacts ({results.contacts.length})
                  </div>
                  {results.contacts.map((c) => (
                    <div key={c.contactId} className="p-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold">{c.name}</div>
                        <div className="text-[10.5px] text-[#667781]">{c.phone || c.about}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {results.groups.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-[#008069] dark:text-[#00A884]">
                    Groups ({results.groups.length})
                  </div>
                  {results.groups.map((g) => (
                    <button
                      key={g.chatId}
                      type="button"
                      onClick={() => {
                        commitRecentSearch(queryText);
                        onOpenChat(g.chatId);
                        onClose();
                      }}
                      className="w-full p-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-left flex items-center justify-between text-xs cursor-pointer"
                    >
                      <span className="font-bold">{g.title}</span>
                      <span className="text-[10px] text-[#667781]">{g.participantIds?.length || 0} members</span>
                    </button>
                  ))}
                </div>
              )}

              {results.channels.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase text-[#008069] dark:text-[#00A884]">
                    Channels ({results.channels.length})
                  </div>
                  {results.channels.map((ch) => (
                    <div key={ch.channelId} className="p-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] text-xs">
                      <div className="font-bold">{ch.name}</div>
                      <div className="text-[10.5px] text-[#667781]">{ch.description || 'Broadcast Channel'}</div>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold uppercase text-[#008069] dark:text-[#00A884]">
                  Messages ({results.messages.length})
                </div>
                {results.messages.length === 0 ? (
                  <div className="p-6 text-center text-xs text-[#667781]">No matching messages found.</div>
                ) : (
                  results.messages.map(({ chatId, chatTitle, msg }) => (
                    <button
                      key={msg.messageId}
                      type="button"
                      onClick={() => {
                        commitRecentSearch(queryText);
                        onOpenChat(chatId);
                        onClose();
                      }}
                      className="w-full p-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] hover:bg-[#00A884]/10 text-left text-xs space-y-0.5 cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#008069] dark:text-[#25D366]">{chatTitle}</span>
                        <span className="text-[10px] text-[#667781]">
                          {msg.senderName} · {msg.createdAtMs ? new Date(msg.createdAtMs).toLocaleDateString() : ''}
                        </span>
                      </div>
                      <div className="text-[#111B21] dark:text-[#E9EDEF] truncate">
                        {msg.text || `[${msg.type}]`}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="space-y-5">
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-[#008069] dark:text-[#00A884]">
                  Trending Channels
                </div>
                {trendingChannels.length === 0 ? (
                  <div className="text-xs text-[#667781]">No channels yet — create one in Updates!</div>
                ) : (
                  trendingChannels.map((ch) => (
                    <div key={ch.channelId} className="p-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold flex items-center gap-1">
                          <span>{ch.name}</span>
                          <BadgeCheck className="w-3.5 h-3.5 text-sky-500" />
                        </div>
                        <div className="text-[10.5px] text-[#667781]">{ch.description || 'Trending broadcast channel'}</div>
                      </div>
                      <span className="text-[10.5px] font-bold text-[#00A884]">{ch.followerCount || 0} followers</span>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-[#008069] dark:text-[#00A884]">
                  Popular Communities
                </div>
                {popularCommunities.length === 0 ? (
                  <div className="text-xs text-[#667781]">No communities found yet.</div>
                ) : (
                  popularCommunities.map((cm) => (
                    <div key={cm.communityId} className="p-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between text-xs">
                      <div>
                        <div className="font-bold">{cm.name}</div>
                        <div className="text-[10.5px] text-[#667781]">{cm.description || 'Community hub'}</div>
                      </div>
                      <span className="text-[10.5px] font-bold text-[#00A884]">{cm.memberIds?.length || 0} members</span>
                    </div>
                  ))
                )}
              </div>

              <div className="space-y-2">
                <div className="text-xs font-bold uppercase text-[#008069] dark:text-[#00A884]">
                  Discover Public & Verified Profiles
                </div>
                {contacts.slice(0, 8).map((c) => (
                  <div key={c.contactId} className="p-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold flex items-center gap-1">
                        <span>{c.name}</span>
                        <BadgeCheck className="w-3.5 h-3.5 text-sky-500" />
                      </div>
                      <div className="text-[10.5px] text-[#667781]">{c.phone || c.about}</div>
                    </div>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[#00A884]/15 text-[#008069] dark:text-[#25D366] font-bold">
                      Verified
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
