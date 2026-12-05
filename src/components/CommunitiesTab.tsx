import React, { useMemo, useState } from 'react';
import {
  Camera,
  ChevronRight,
  Loader2,
  Megaphone,
  Plus,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import { compressImageToDataUrl, formatShortTime } from '../lib/seedData';
import type { ChatThread, Community, UserAccount } from '../types/whatsapp';

interface CommunitiesTabProps {
  currentUser: UserAccount;
  communities: Community[];
  chats: ChatThread[];
  onCreateCommunity: (payload: {
    name: string;
    description: string;
    avatar: string;
  }) => Promise<Community>;
  onJoinCommunity: (community: Community) => Promise<void>;
  onAddGroupToCommunity: (
    community: Community,
    payload: { title: string; subtitle: string }
  ) => Promise<void>;
  onOpenChat: (chatId: string) => void;
}

export const CommunitiesTab: React.FC<CommunitiesTabProps> = ({
  currentUser,
  communities,
  chats,
  onCreateCommunity,
  onJoinCommunity,
  onAddGroupToCommunity,
  onOpenChat,
}) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [avatarInput, setAvatarInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [addGroupCommunity, setAddGroupCommunity] = useState<Community | null>(null);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupSubtitle, setGroupSubtitle] = useState('');
  const [addingGroup, setAddingGroup] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const chatById = useMemo(() => {
    const map = new Map<string, ChatThread>();
    chats.forEach((c) => map.set(c.chatId, c));
    return map;
  }, [chats]);

  const sortedCommunities = useMemo(
    () => [...communities].sort((a, b) => b.createdAtMs - a.createdAtMs),
    [communities]
  );

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    try {
      const compressed = await compressImageToDataUrl(file, 320, 0.72, 45000);
      setAvatarInput(compressed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to process image. Please choose another photo.'
      );
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameInput.trim() || creating) return;
    setErrorMsg('');
    setCreating(true);
    try {
      await onCreateCommunity({
        name: nameInput.trim().slice(0, 80),
        description: descInput.trim().slice(0, 300),
        avatar: avatarInput,
      });
      setNameInput('');
      setDescInput('');
      setAvatarInput('');
      setShowCreateModal(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to create community.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleAddGroupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addGroupCommunity || !groupTitle.trim() || addingGroup) return;
    setAddingGroup(true);
    setErrorMsg('');
    try {
      await onAddGroupToCommunity(addGroupCommunity, {
        title: groupTitle.trim().slice(0, 100),
        subtitle: groupSubtitle.trim().slice(0, 140),
      });
      setGroupTitle('');
      setGroupSubtitle('');
      setAddGroupCommunity(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to add group.'
      );
    } finally {
      setAddingGroup(false);
    }
  };

  const handleJoin = async (community: Community) => {
    setErrorMsg('');
    setJoiningId(community.communityId);
    try {
      await onJoinCommunity(community);
      return true;
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to join community right now.'
      );
      return false;
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#F0F2F5] dark:bg-[#0B141A]">
      {/* Header */}
      <header className="h-14 px-4 flex items-center justify-between bg-[#008069] md:bg-white dark:bg-[#202C33] md:dark:bg-[#111B21] text-white md:text-[#111B21] md:dark:text-[#E9EDEF] border-b border-black/5 dark:border-white/10 shrink-0">
        <h1 className="text-xl font-bold tracking-tight">Communities</h1>
        <button
          type="button"
          onClick={() => {
            setErrorMsg('');
            setShowCreateModal(true);
          }}
          className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          title="New community"
          aria-label="New community"
        >
          <Plus className="w-5 h-5" />
        </button>
      </header>

      <div className="flex-1 overflow-y-auto pb-24 md:pb-6 space-y-2.5">
        {errorMsg && !showCreateModal && !addGroupCommunity && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
            {errorMsg}
          </div>
        )}
        {/* WhatsApp-style "New community" Card */}
        <div className="bg-white dark:bg-[#111B21] border-b border-black/5 dark:border-white/5">
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setShowCreateModal(true);
            }}
            className="w-full px-4 py-3.5 flex items-center gap-3.5 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33] text-left cursor-pointer"
          >
            <div className="relative w-11 h-11 rounded-xl bg-[#D9DFE3] dark:bg-[#2A3942] text-[#54656F] dark:text-[#AEBAC1] flex items-center justify-center shrink-0">
              <Users className="w-6 h-6" />
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#00A884] text-white border-2 border-white dark:border-[#111B21] flex items-center justify-center">
                <Plus className="w-3 h-3" />
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                New community
              </div>
              <div className="text-xs text-[#667781] dark:text-[#8696A0]">
                Bring together topic-based groups & announcements
              </div>
            </div>
          </button>
        </div>

        {/* Empty State */}
        {sortedCommunities.length === 0 ? (
          <div className="bg-white dark:bg-[#111B21] px-6 py-14 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-[#00A884]/15 text-[#00A884] flex items-center justify-center mx-auto">
              <Users className="w-8 h-8" />
            </div>
            <h2 className="text-base font-semibold text-[#111B21] dark:text-[#E9EDEF]">
              Stay connected with a community
            </h2>
            <p className="text-xs text-[#667781] dark:text-[#8696A0] max-w-xs mx-auto leading-relaxed">
              Communities bring members together in topic-based groups, and make it easy to get admin announcements.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="px-5 py-2.5 rounded-full bg-[#00A884] hover:bg-[#008F72] text-white text-xs font-semibold cursor-pointer"
            >
              Start your community
            </button>
          </div>
        ) : (
          sortedCommunities.map((community) => {
            const isMember = community.memberIds.includes(currentUser.uid);
            const isAdmin = community.ownerId === currentUser.uid;
            const announcementChat = chatById.get(community.announcementChatId);
            const linkedGroups = community.groupChatIds
              .map((gid) => chatById.get(gid))
              .filter((g): g is ChatThread => Boolean(g));

            return (
              <div
                key={community.communityId}
                className="bg-white dark:bg-[#111B21] border-y border-black/5 dark:border-white/5"
              >
                {/* Community Header */}
                <div className="px-4 py-3 flex items-center justify-between gap-3 border-b border-black/[0.04] dark:border-white/[0.04]">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Avatar
                      src={community.avatar}
                      name={community.name}
                      size="md"
                      isCommunity
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-[15px] font-bold text-[#111B21] dark:text-[#E9EDEF] truncate">
                          {community.name}
                        </h3>
                        {isAdmin && (
                          <span className="px-2 py-0.5 rounded-full bg-[#00A884]/15 text-[#008069] dark:text-[#00A884] text-[10px] font-semibold shrink-0">
                            Admin
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                        {community.memberIds.length} member
                        {community.memberIds.length === 1 ? '' : 's'} ·{' '}
                        {community.description || 'Community space'}
                      </p>
                    </div>
                  </div>

                  {!isMember && (
                    <button
                      type="button"
                      disabled={joiningId === community.communityId}
                      onClick={() => handleJoin(community)}
                      className="px-3.5 py-1.5 rounded-full bg-[#00A884] hover:bg-[#008F72] disabled:opacity-50 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      {joiningId === community.communityId ? 'Joining...' : 'Join'}
                    </button>
                  )}
                </div>

                {/* Announcements Thread Row */}
                <button
                  type="button"
                  onClick={async () => {
                    if (!isMember) {
                      const ok = await handleJoin(community);
                      if (!ok) return;
                    }
                    onOpenChat(community.announcementChatId);
                  }}
                  className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33] text-left cursor-pointer border-b border-black/[0.04] dark:border-white/[0.04]"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#D9FDD3] dark:bg-[#005C4B] text-[#008069] dark:text-[#25D366] flex items-center justify-center shrink-0">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                        Announcements
                      </span>
                      <span className="text-[11px] text-[#667781] dark:text-[#8696A0] tabular-nums">
                        {formatShortTime(
                          announcementChat?.lastMessageAtMs || community.createdAtMs
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate mt-0.5">
                      {announcementChat?.lastMessageText ||
                        'Welcome to community announcements'}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#8696A0] shrink-0" />
                </button>

                {/* Linked Groups */}
                {linkedGroups.map((grp) => (
                  <button
                    key={grp.chatId}
                    type="button"
                    onClick={() => onOpenChat(grp.chatId)}
                    className="w-full px-4 py-2.5 flex items-center gap-3.5 hover:bg-[#F5F6F6] dark:hover:bg-[#202C33] text-left cursor-pointer border-b border-black/[0.04] dark:border-white/[0.04]"
                  >
                    <Avatar src={grp.avatar} name={grp.title} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[#111B21] dark:text-[#E9EDEF] truncate">
                          {grp.title}
                        </span>
                        <span className="text-[11px] text-[#667781] dark:text-[#8696A0] tabular-nums">
                          {formatShortTime(grp.lastMessageAtMs)}
                        </span>
                      </div>
                      <p className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                        {grp.lastMessageText || `${grp.participantIds.length} members`}
                      </p>
                    </div>
                  </button>
                ))}

                {!isMember && community.groupChatIds.length > 0 && linkedGroups.length === 0 && (
                  <div className="px-4 py-2.5 text-xs text-[#667781] dark:text-[#8696A0]">
                    {community.groupChatIds.length} community group
                    {community.groupChatIds.length === 1 ? '' : 's'} · Join community to participate
                  </div>
                )}

                {/* Admin: Add Group inside Community */}
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => {
                      setErrorMsg('');
                      setAddGroupCommunity(community);
                    }}
                    className="w-full px-4 py-2.5 flex items-center gap-2 text-xs font-semibold text-[#008069] dark:text-[#00A884] hover:bg-[#F5F6F6] dark:hover:bg-[#202C33] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add group to community</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Create Community Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <form
            onSubmit={handleCreateSubmit}
            className="w-full max-w-md bg-white dark:bg-[#202C33] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-xl border border-black/10 dark:border-white/10 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                New Community
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#667781] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-500">
                {errorMsg}
              </div>
            )}

            <div className="flex justify-center">
              <label className="relative cursor-pointer">
                <Avatar
                  src={avatarInput}
                  name={nameInput || 'Community'}
                  size="xl"
                  isCommunity
                />
                <span className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#00A884] text-white flex items-center justify-center shadow">
                  <Camera className="w-4 h-4" />
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#008069] dark:text-[#00A884] mb-1">
                  Community name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="e.g. Neighborhood Updates, Tech Club"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#2A3942] text-sm text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#008069] dark:text-[#00A884] mb-1">
                  Community description
                </label>
                <textarea
                  rows={3}
                  maxLength={300}
                  value={descInput}
                  onChange={(e) => setDescInput(e.target.value)}
                  placeholder="What is this community for?"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#2A3942] text-sm text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884] resize-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!nameInput.trim() || creating}
              className="w-full min-h-[46px] py-2.5 rounded-full bg-[#00A884] hover:bg-[#008F72] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {creating && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{creating ? 'Creating Community...' : 'Create Community'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Add Group to Community Modal */}
      {addGroupCommunity && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <form
            onSubmit={handleAddGroupSubmit}
            className="w-full max-w-md bg-white dark:bg-[#202C33] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-xl border border-black/10 dark:border-white/10 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                Add Group to {addGroupCommunity.name}
              </h2>
              <button
                type="button"
                onClick={() => setAddGroupCommunity(null)}
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#667781] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-500">
                {errorMsg}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#008069] dark:text-[#00A884] mb-1">
                  Group Subject
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  placeholder="e.g. General Discussion"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#2A3942] text-sm text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#008069] dark:text-[#00A884] mb-1">
                  Group Description (optional)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={groupSubtitle}
                  onChange={(e) => setGroupSubtitle(e.target.value)}
                  placeholder="Topic or guidelines"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#F0F2F5] dark:bg-[#2A3942] text-sm text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-2 focus:ring-[#00A884]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={!groupTitle.trim() || addingGroup}
              className="w-full min-h-[46px] py-2.5 rounded-full bg-[#00A884] hover:bg-[#008F72] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {addingGroup && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{addingGroup ? 'Adding Group...' : 'Create & Link Group'}</span>
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
