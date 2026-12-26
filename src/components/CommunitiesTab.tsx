import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Ban,
  Camera,
  ChevronRight,
  Globe,
  Loader2,
  Lock,
  LogOut,
  Megaphone,
  Plus,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  extractIndianTenDigits,
  isValidIndianTenDigits,
  sanitizeEmailLookupKey,
  sanitizePhoneLookupKey,
} from '../lib/firebase';
import { compressImageToDataUrl, formatShortTime } from '../lib/seedData';
import {
  makeEntityModDocId,
  type EntityModerationDoc,
} from '../lib/adminFirestore';
import type {
  ChatThread,
  Community,
  CommunityVisibility,
  SendPermission,
  UserAccount,
  UserLookupProfile,
} from '../types/whatsapp';

interface CommunitiesTabProps {
  currentUser: UserAccount;
  communities: Community[];
  chats: ChatThread[];
  peerProfilesByUid?: Record<string, UserLookupProfile>;
  onCreateCommunity: (payload: {
    name: string;
    description: string;
    avatar: string;
    visibility: CommunityVisibility;
    whoCanSend: SendPermission;
  }) => Promise<Community>;
  onJoinCommunity: (community: Community) => Promise<void>;
  onLeaveCommunity: (community: Community) => Promise<void>;
  onUpdateCommunitySettings: (
    community: Community,
    updates: Partial<
      Pick<Community, 'name' | 'description' | 'avatar' | 'visibility' | 'whoCanSend'>
    >
  ) => Promise<void>;
  onAddCommunityMember: (community: Community, member: UserLookupProfile) => Promise<void>;
  onToggleCommunityAdmin: (
    community: Community,
    targetUid: string,
    makeAdmin: boolean
  ) => Promise<void>;
  onTransferCommunityOwner: (community: Community, newOwnerUid: string) => Promise<void>;
  onDeleteCommunity: (community: Community) => Promise<void>;
  onLookupUser: (lookupKey: string) => Promise<UserLookupProfile | null>;
  onAddGroupToCommunity: (
    community: Community,
    payload: { title: string; subtitle: string; whoCanSend: SendPermission }
  ) => Promise<void>;
  onOpenChat: (chatId: string) => void;
  entityModMap?: Record<string, EntityModerationDoc>;
}

export function isUserCommunityAdmin(community: Community, uid: string): boolean {
  return community.ownerId === uid || (community.adminIds || []).includes(uid);
}

export const CommunitiesTab: React.FC<CommunitiesTabProps> = ({
  currentUser,
  communities,
  chats,
  peerProfilesByUid = {},
  onCreateCommunity,
  onJoinCommunity,
  onLeaveCommunity,
  onUpdateCommunitySettings,
  onAddCommunityMember,
  onToggleCommunityAdmin,
  onTransferCommunityOwner,
  onDeleteCommunity,
  onLookupUser,
  onAddGroupToCommunity,
  onOpenChat,
  entityModMap = {},
}) => {
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [descInput, setDescInput] = useState('');
  const [avatarInput, setAvatarInput] = useState('');
  const [visibilityInput, setVisibilityInput] = useState<CommunityVisibility>('public');
  const [whoCanSendInput, setWhoCanSendInput] = useState<SendPermission>('admins');
  const [creating, setCreating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [addGroupCommunity, setAddGroupCommunity] = useState<Community | null>(null);
  const [groupTitle, setGroupTitle] = useState('');
  const [groupSubtitle, setGroupSubtitle] = useState('');
  const [groupWhoCanSend, setGroupWhoCanSend] = useState<SendPermission>('everyone');
  const [addingGroup, setAddingGroup] = useState(false);
  const [joiningId, setJoiningId] = useState<string | null>(null);

  // Settings modal state
  const [settingsCommunityId, setSettingsCommunityId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editVisibility, setEditVisibility] = useState<CommunityVisibility>('public');
  const [editWhoCanSend, setEditWhoCanSend] = useState<SendPermission>('admins');
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [memberQuery, setMemberQuery] = useState('');
  const [memberSearching, setMemberSearching] = useState(false);

  const chatById = useMemo(() => {
    const map = new Map<string, ChatThread>();
    chats.forEach((c) => map.set(c.chatId, c));
    return map;
  }, [chats]);

  const sortedCommunities = useMemo(
    () => [...communities].sort((a, b) => b.createdAtMs - a.createdAtMs),
    [communities]
  );

  const settingsCommunity = useMemo(
    () => communities.find((c) => c.communityId === settingsCommunityId) || null,
    [communities, settingsCommunityId]
  );

  const openSettings = (community: Community) => {
    setSettingsError('');
    setSettingsNotice('');
    setConfirmDeleteId(null);
    setMemberQuery('');
    setEditName(community.name);
    setEditDesc(community.description || '');
    setEditAvatar(community.avatar || '');
    setEditVisibility(community.visibility || 'public');
    setEditWhoCanSend(community.whoCanSend || 'admins');
    setSettingsCommunityId(community.communityId);
  };

  const resolveMemberName = (community: Community, uid: string): string => {
    if (uid === currentUser.uid) return 'You';
    if (uid === community.ownerId && community.ownerName) return community.ownerName;
    const peer = peerProfilesByUid[uid];
    if (peer?.displayName) return peer.displayName;
    const ann = chatById.get(community.announcementChatId);
    if (ann) {
      const idx = ann.participantIds.indexOf(uid);
      if (idx !== -1 && ann.participantNames[idx]) return ann.participantNames[idx];
    }
    return `Member (${uid.slice(0, 5)})`;
  };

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
        visibility: visibilityInput,
        whoCanSend: whoCanSendInput,
      });
      setNameInput('');
      setDescInput('');
      setAvatarInput('');
      setVisibilityInput('public');
      setWhoCanSendInput('admins');
      setShowCreateModal(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create community.');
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
        whoCanSend: groupWhoCanSend,
      });
      setGroupTitle('');
      setGroupSubtitle('');
      setGroupWhoCanSend('everyone');
      setAddGroupCommunity(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to add group.');
    } finally {
      setAddingGroup(false);
    }
  };

  const handleJoin = async (community: Community) => {
    setErrorMsg('');
    if (entityModMap[makeEntityModDocId('community', community.communityId)]?.suspended) {
      setErrorMsg('This community has been suspended by an administrator.');
      return false;
    }
    setJoiningId(community.communityId);
    try {
      await onJoinCommunity(community);
      return true;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to join community right now.');
      return false;
    } finally {
      setJoiningId(null);
    }
  };

  const handleSettingsAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !settingsCommunity) return;
    setSettingsError('');
    setSettingsNotice('');
    try {
      const compressed = await compressImageToDataUrl(file, 320, 0.72, 45000);
      setEditAvatar(compressed);
      await onUpdateCommunitySettings(settingsCommunity, { avatar: compressed });
      setSettingsNotice('Community profile photo updated.');
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Unable to update photo. Please choose another image.'
      );
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsCommunity || !editName.trim() || savingSettings) return;
    setSavingSettings(true);
    setSettingsError('');
    setSettingsNotice('');
    try {
      await onUpdateCommunitySettings(settingsCommunity, {
        name: editName.trim().slice(0, 80),
        description: editDesc.trim().slice(0, 300),
        avatar: editAvatar,
        visibility: editVisibility,
        whoCanSend: editWhoCanSend,
      });
      setSettingsNotice('Community settings saved.');
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Only admins can change settings.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsCommunity || !memberQuery.trim()) return;
    setSettingsError('');
    setSettingsNotice('');
    const q = memberQuery.trim();
    let key = '';
    if (q.includes('@')) {
      key = sanitizeEmailLookupKey(q);
    } else {
      const digits = extractIndianTenDigits(q);
      if (!isValidIndianTenDigits(digits)) {
        setSettingsError('Enter a valid 10-digit +91 mobile number or email.');
        return;
      }
      key = sanitizePhoneLookupKey(digits);
    }

    setMemberSearching(true);
    try {
      const user = await onLookupUser(key);
      if (!user) {
        setSettingsError('No MingleWaveChat user found for this phone/email.');
        return;
      }
      if (settingsCommunity.memberIds.includes(user.uid)) {
        setSettingsError(`${user.displayName} is already a member.`);
        return;
      }
      await onAddCommunityMember(settingsCommunity, user);
      setMemberQuery('');
      setSettingsNotice(`${user.displayName} added to community.`);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Failed to add member.');
    } finally {
      setMemberSearching(false);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#EFF3F8] dark:bg-[#0E1621]">
      {/* Header */}
      <header className="min-h-[56px] pt-safe px-4 flex items-center justify-between bg-[#1668C7] md:bg-white dark:bg-[#17212B] md:dark:bg-[#0B1220] text-white md:text-[#0B1220] md:dark:text-[#EEF4FC] border-b border-black/5 dark:border-white/10 shrink-0">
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
        {errorMsg && !showCreateModal && !addGroupCommunity && !settingsCommunity && (
          <div className="mx-4 mt-3 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
            {errorMsg}
          </div>
        )}

        {/* WhatsApp-style "New community" Card */}
        <div className="bg-white dark:bg-[#0B1220] border-b border-black/5 dark:border-white/5">
          <button
            type="button"
            onClick={() => {
              setErrorMsg('');
              setShowCreateModal(true);
            }}
            className="w-full px-4 py-3.5 flex items-center gap-3.5 hover:bg-[#EDF2F8] dark:hover:bg-[#17212B] text-left cursor-pointer"
          >
            <div className="relative w-11 h-11 rounded-xl bg-[#D9DFE3] dark:bg-[#233245] text-[#4D627B] dark:text-[#9DB2CB] flex items-center justify-center shrink-0">
              <Users className="w-6 h-6" />
              <span className="absolute -bottom-1 -right-1 w-5 h-5 rounded-full bg-[#1682FB] text-white border-2 border-white dark:border-[#0B1220] flex items-center justify-center">
                <Plus className="w-3 h-3" />
              </span>
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-[15px] font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                New community
              </div>
              <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                Public or private · Admin controls & topic groups
              </div>
            </div>
          </button>
        </div>

        {/* Empty State */}
        {sortedCommunities.length === 0 ? (
          <div className="bg-white dark:bg-[#0B1220] px-6 py-14 text-center space-y-3">
            <div className="w-16 h-16 rounded-2xl bg-[#1682FB]/15 text-[#1682FB] flex items-center justify-center mx-auto">
              <Users className="w-8 h-8" />
            </div>
            <h2 className="text-base font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
              Stay connected with a community
            </h2>
            <p className="text-xs text-[#657A94] dark:text-[#7C92AD] max-w-xs mx-auto leading-relaxed">
              Create public or private communities, manage admins, control who can message, and organize topic groups.
            </p>
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="px-5 py-2.5 rounded-full bg-[#1682FB] hover:bg-[#008F72] text-white text-xs font-semibold cursor-pointer"
            >
              Start your community
            </button>
          </div>
        ) : (
          sortedCommunities.map((community) => {
            const isMember = community.memberIds.includes(currentUser.uid);
            const isAdmin = isUserCommunityAdmin(community, currentUser.uid);
            const isPrivate = community.visibility === 'private';
            const announcementChat = chatById.get(community.announcementChatId);
            const linkedGroups = community.groupChatIds
              .map((gid) => chatById.get(gid))
              .filter((g): g is ChatThread => Boolean(g));

            const commMod = entityModMap[makeEntityModDocId('community', community.communityId)];
            const commSuspended = Boolean(commMod?.suspended);

            return (
              <div
                key={community.communityId}
                className={`bg-white dark:bg-[#0B1220] border-y border-black/5 dark:border-white/5 ${
                  commSuspended ? 'opacity-75' : ''
                }`}
              >
                {commSuspended && (
                  <div className="px-4 py-2 bg-rose-500/15 border-b border-rose-500/30 flex items-center gap-2 text-[11px] font-semibold text-rose-600 dark:text-rose-300">
                    <Ban className="w-3.5 h-3.5 shrink-0" />
                    <span>
                      Suspended by administrator.
                      {commMod?.reason ? ` Reason: ${commMod.reason}` : ''}
                    </span>
                  </div>
                )}
                {/* Community Header */}
                <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-black/[0.04] dark:border-white/[0.04]">
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <Avatar
                      src={community.avatar}
                      name={community.name}
                      size="md"
                      isCommunity
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-[15px] font-bold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                          {community.name}
                        </h3>
                        {commMod?.verified && (
                          <BadgeCheck className="w-4 h-4 text-[#1682FB] shrink-0" />
                        )}
                        {commSuspended && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-500 text-[10px] font-bold uppercase shrink-0">
                            Suspended
                          </span>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                            isPrivate
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-sky-500/15 text-sky-700 dark:text-sky-300'
                          }`}
                        >
                          {isPrivate ? <Lock className="w-2.5 h-2.5" /> : <Globe className="w-2.5 h-2.5" />}
                          {isPrivate ? 'Private' : 'Public'}
                        </span>
                        {isAdmin && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#1682FB] text-[10px] font-semibold shrink-0">
                            Admin
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#657A94] dark:text-[#7C92AD] truncate">
                        {community.memberIds.length} member
                        {community.memberIds.length === 1 ? '' : 's'} ·{' '}
                        {community.whoCanSend === 'everyone' ? 'All can message' : 'Admins only'} ·{' '}
                        {community.description || 'Community space'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {isMember && (
                      <button
                        type="button"
                        onClick={() => openSettings(community)}
                        className="p-2 rounded-full text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        title={isAdmin ? 'Community settings' : 'Community info'}
                        aria-label="Community settings"
                      >
                        <Settings className="w-4 h-4" />
                      </button>
                    )}
                    {!isMember && !isPrivate && (
                      <button
                        type="button"
                        disabled={commSuspended || joiningId === community.communityId}
                        onClick={() => handleJoin(community)}
                        className="px-3.5 py-1.5 rounded-full bg-[#1682FB] hover:bg-[#008F72] disabled:opacity-50 text-white text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        {commSuspended
                          ? 'Suspended'
                          : joiningId === community.communityId
                          ? 'Joining...'
                          : 'Join'}
                      </button>
                    )}
                  </div>
                </div>

                {/* Announcements Thread Row */}
                <button
                  type="button"
                  onClick={async () => {
                    if (!isMember) {
                      if (isPrivate) return;
                      const ok = await handleJoin(community);
                      if (!ok) return;
                    }
                    onOpenChat(community.announcementChatId);
                  }}
                  className="w-full px-4 py-3 flex items-center gap-3.5 hover:bg-[#EDF2F8] dark:hover:bg-[#17212B] text-left cursor-pointer border-b border-black/[0.04] dark:border-white/[0.04]"
                >
                  <div className="w-10 h-10 rounded-xl bg-[#E3F1FF] dark:bg-[#2B5278] text-[#1668C7] dark:text-[#2AABEE] flex items-center justify-center shrink-0">
                    <Megaphone className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                        Announcements
                      </span>
                      <span className="text-[11px] text-[#657A94] dark:text-[#7C92AD] tabular-nums">
                        {formatShortTime(
                          announcementChat?.lastMessageAtMs || community.createdAtMs
                        )}
                      </span>
                    </div>
                    <p className="text-xs text-[#657A94] dark:text-[#7C92AD] truncate mt-0.5">
                      {announcementChat?.lastMessageText ||
                        'Welcome to community announcements'}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#7C92AD] shrink-0" />
                </button>

                {/* Linked Groups */}
                {linkedGroups.map((grp) => (
                  <button
                    key={grp.chatId}
                    type="button"
                    onClick={() => onOpenChat(grp.chatId)}
                    className="w-full px-4 py-2.5 flex items-center gap-3.5 hover:bg-[#EDF2F8] dark:hover:bg-[#17212B] text-left cursor-pointer border-b border-black/[0.04] dark:border-white/[0.04]"
                  >
                    <Avatar src={grp.avatar} name={grp.title} size="sm" />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC] truncate">
                          {grp.title}
                        </span>
                        <span className="text-[11px] text-[#657A94] dark:text-[#7C92AD] tabular-nums">
                          {formatShortTime(grp.lastMessageAtMs)}
                        </span>
                      </div>
                      <p className="text-xs text-[#657A94] dark:text-[#7C92AD] truncate">
                        {grp.lastMessageText || `${grp.participantIds.length} members`}
                      </p>
                    </div>
                  </button>
                ))}

                {/* Admin actions row */}
                {isAdmin && (
                  <div className="px-4 py-2 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg('');
                        setAddGroupCommunity(community);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1668C7] dark:text-[#1682FB] py-1 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Add group</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openSettings(community)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#4D627B] dark:text-[#9DB2CB] hover:text-[#0B1220] dark:hover:text-white py-1 cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Settings & Admins</span>
                    </button>
                  </div>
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
            className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-xl border border-black/10 dark:border-white/10 max-h-[88vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                New Community
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#657A94] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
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
                <Avatar src={avatarInput} name={nameInput || 'Community'} size="xl" isCommunity />
                <span className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#1682FB] text-white flex items-center justify-center shadow">
                  <Camera className="w-4 h-4" />
                </span>
                <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
              </label>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  Community name
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="e.g. Neighborhood Updates, Tech Club"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  Community description
                </label>
                <textarea
                  rows={2}
                  maxLength={300}
                  value={descInput}
                  onChange={(e) => setDescInput(e.target.value)}
                  placeholder="What is this community for?"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB] resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1.5">
                  Community privacy
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibilityInput('public')}
                    className={`p-2.5 rounded-xl border text-left text-xs cursor-pointer ${
                      visibilityInput === 'public'
                        ? 'border-[#1682FB] bg-[#1682FB]/10 text-[#1668C7] dark:text-[#1682FB]'
                        : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    <div className="font-semibold flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5" /> Public
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5">Anyone can view & join</div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibilityInput('private')}
                    className={`p-2.5 rounded-xl border text-left text-xs cursor-pointer ${
                      visibilityInput === 'private'
                        ? 'border-[#1682FB] bg-[#1682FB]/10 text-[#1668C7] dark:text-[#1682FB]'
                        : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    <div className="font-semibold flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" /> Private
                    </div>
                    <div className="text-[11px] opacity-80 mt-0.5">Admin adds members</div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1.5">
                  Who can send messages
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setWhoCanSendInput('admins')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                      whoCanSendInput === 'admins'
                        ? 'border-[#1682FB] bg-[#1682FB]/10 text-[#1668C7] dark:text-[#1682FB]'
                        : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    Only admins
                  </button>
                  <button
                    type="button"
                    onClick={() => setWhoCanSendInput('everyone')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                      whoCanSendInput === 'everyone'
                        ? 'border-[#1682FB] bg-[#1682FB]/10 text-[#1668C7] dark:text-[#1682FB]'
                        : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    All members
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={!nameInput.trim() || creating}
              className="w-full min-h-[46px] py-2.5 rounded-full bg-[#1682FB] hover:bg-[#008F72] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {creating && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>{creating ? 'Creating Community...' : 'Create Community'}</span>
            </button>
          </form>
        </div>
      )}

      {/* Community Settings & Admin Management Modal */}
      {settingsCommunity && (() => {
        const isAdmin = isUserCommunityAdmin(settingsCommunity, currentUser.uid);
        const isOwner = settingsCommunity.ownerId === currentUser.uid;
        return (
          <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
            <div className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-t-3xl sm:rounded-2xl max-h-[90dvh] overflow-y-auto shadow-xl border border-black/10 dark:border-white/10 pb-safe">
              <div className="px-4 py-3 flex items-center justify-between border-b border-black/10 dark:border-white/10 sticky top-0 bg-white dark:bg-[#17212B] z-10">
                <h2 className="text-base font-semibold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-2">
                  <Settings className="w-4 h-4 text-[#1682FB]" />
                  <span>{isAdmin ? 'Community Settings' : 'Community Info'}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setSettingsCommunityId(null)}
                  className="min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center text-[#657A94] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="p-4 space-y-4">
                {settingsError && (
                  <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-500">
                    {settingsError}
                  </div>
                )}
                {settingsNotice && (
                  <div className="p-2.5 rounded-xl bg-[#1682FB]/15 border border-[#1682FB]/30 text-xs text-[#1668C7] dark:text-[#2AABEE]">
                    {settingsNotice}
                  </div>
                )}

                {isAdmin ? (
                  <form onSubmit={handleSaveSettings} className="space-y-3">
                    <div className="flex flex-col items-center gap-2 pb-1">
                      <label className="relative cursor-pointer group">
                        <Avatar
                          src={editAvatar}
                          name={editName || settingsCommunity.name}
                          size="xl"
                          isCommunity
                        />
                        <span className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-[#1682FB] text-white flex items-center justify-center shadow-md border-2 border-white dark:border-[#17212B]">
                          <Camera className="w-4 h-4" />
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleSettingsAvatarUpload}
                          className="hidden"
                        />
                      </label>
                      <div className="flex items-center gap-3 text-xs">
                        <label className="font-semibold text-[#1668C7] dark:text-[#1682FB] cursor-pointer">
                          Change photo
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleSettingsAvatarUpload}
                            className="hidden"
                          />
                        </label>
                        {editAvatar && (
                          <button
                            type="button"
                            onClick={async () => {
                              setSettingsError('');
                              setSettingsNotice('');
                              try {
                                setEditAvatar('');
                                await onUpdateCommunitySettings(settingsCommunity, { avatar: '' });
                                setSettingsNotice('Community photo removed.');
                              } catch (err) {
                                setSettingsError(
                                  err instanceof Error ? err.message : 'Failed to remove photo.'
                                );
                              }
                            }}
                            className="font-semibold text-red-500 cursor-pointer"
                          >
                            Remove photo
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                        Community name
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={80}
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                        Description
                      </label>
                      <textarea
                        rows={2}
                        maxLength={300}
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB] resize-none"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                        Visibility
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setEditVisibility('public')}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                            editVisibility === 'public'
                              ? 'border-[#1682FB] bg-[#1682FB]/10 text-[#1668C7] dark:text-[#1682FB]'
                              : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                          }`}
                        >
                          <Globe className="w-3.5 h-3.5" /> Public
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditVisibility('private')}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                            editVisibility === 'private'
                              ? 'border-[#1682FB] bg-[#1682FB]/10 text-[#1668C7] dark:text-[#1682FB]'
                              : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                          }`}
                        >
                          <Lock className="w-3.5 h-3.5" /> Private
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                        Who can send messages
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setEditWhoCanSend('admins')}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                            editWhoCanSend === 'admins'
                              ? 'border-[#1682FB] bg-[#1682FB]/10 text-[#1668C7] dark:text-[#1682FB]'
                              : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                          }`}
                        >
                          Only admins
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditWhoCanSend('everyone')}
                          className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                            editWhoCanSend === 'everyone'
                              ? 'border-[#1682FB] bg-[#1682FB]/10 text-[#1668C7] dark:text-[#1682FB]'
                              : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                          }`}
                        >
                          All members
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={savingSettings}
                      className="w-full py-2.5 rounded-full bg-[#1682FB] hover:bg-[#008F72] disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                    >
                      {savingSettings ? 'Saving...' : 'Save Settings'}
                    </button>
                  </form>
                ) : (
                  <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] text-xs space-y-1.5 text-[#4D627B] dark:text-[#9DB2CB]">
                    <div className="font-semibold text-[#0B1220] dark:text-[#EEF4FC] text-sm">
                      {settingsCommunity.name}
                    </div>
                    <p>{settingsCommunity.description || 'No description.'}</p>
                    <p className="text-[11px] flex items-center gap-1 pt-1">
                      <Lock className="w-3 h-3" />
                      Only community admins can edit settings or delete this community.
                    </p>
                  </div>
                )}

                {/* Members & Admin controls */}
                <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] space-y-2.5">
                  <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB] flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    <span>Members ({settingsCommunity.memberIds.length})</span>
                  </div>

                  <div className="space-y-2 max-h-44 overflow-y-auto">
                    {settingsCommunity.memberIds.map((uid) => {
                      const memberIsOwner = uid === settingsCommunity.ownerId;
                      const memberIsAdmin = isUserCommunityAdmin(settingsCommunity, uid);
                      return (
                        <div
                          key={uid}
                          className="flex items-center justify-between gap-2 text-xs text-[#0B1220] dark:text-[#EEF4FC]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-medium truncate">
                              {resolveMemberName(settingsCommunity, uid)}
                            </span>
                            {memberIsAdmin && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#1682FB] text-[10px] font-semibold shrink-0">
                                {memberIsOwner ? 'Owner' : 'Admin'}
                              </span>
                            )}
                          </div>
                          {isAdmin && uid !== currentUser.uid && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={async () => {
                                  setSettingsError('');
                                  try {
                                    await onToggleCommunityAdmin(
                                      settingsCommunity,
                                      uid,
                                      !memberIsAdmin
                                    );
                                    setSettingsNotice(
                                      !memberIsAdmin ? 'Member promoted to admin.' : 'Admin removed.'
                                    );
                                  } catch (err) {
                                    setSettingsError(
                                      err instanceof Error ? err.message : 'Action failed.'
                                    );
                                  }
                                }}
                                className="px-2 py-1 rounded-lg bg-white dark:bg-[#17212B] border border-black/10 dark:border-white/10 text-[10px] font-semibold text-[#1668C7] dark:text-[#1682FB] flex items-center gap-1 cursor-pointer"
                              >
                                <Shield className="w-3 h-3" />
                                {memberIsAdmin ? 'Dismiss' : 'Make admin'}
                              </button>
                              {isOwner && (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    setSettingsError('');
                                    try {
                                      await onTransferCommunityOwner(settingsCommunity, uid);
                                      setSettingsNotice('Primary admin transferred.');
                                    } catch (err) {
                                      setSettingsError(
                                        err instanceof Error ? err.message : 'Transfer failed.'
                                      );
                                    }
                                  }}
                                  className="px-2 py-1 rounded-lg bg-white dark:bg-[#17212B] border border-black/10 dark:border-white/10 text-[10px] font-semibold text-amber-600 dark:text-amber-400 flex items-center gap-1 cursor-pointer"
                                  title="Make primary owner/admin"
                                >
                                  <ShieldCheck className="w-3 h-3" />
                                  Owner
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {isAdmin && (
                    <form
                      onSubmit={handleAddMember}
                      className="pt-2 border-t border-black/10 dark:border-white/10 space-y-2"
                    >
                      <div className="text-[11px] font-medium text-[#4D627B] dark:text-[#9DB2CB] flex items-center gap-1">
                        <UserPlus className="w-3.5 h-3.5 text-[#1682FB]" />
                        <span>Add member by +91 phone or email</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={memberQuery}
                          onChange={(e) => setMemberQuery(e.target.value)}
                          placeholder="10-digit +91 number or email"
                          className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#17212B] text-xs text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-1 focus:ring-[#1682FB]"
                        />
                        <button
                          type="submit"
                          disabled={memberSearching || !memberQuery.trim()}
                          className="px-3 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                        >
                          {memberSearching ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Search className="w-3.5 h-3.5" />
                          )}
                          <span>Add</span>
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Leave / Delete Community */}
                {!isOwner && (
                  <button
                    type="button"
                    onClick={async () => {
                      await onLeaveCommunity(settingsCommunity);
                      setSettingsCommunityId(null);
                    }}
                    className="w-full px-4 py-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] text-red-600 dark:text-red-400 text-sm font-medium flex items-center gap-3 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Leave community</span>
                  </button>
                )}

                {isAdmin && (
                  confirmDeleteId === settingsCommunity.communityId ? (
                    <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 space-y-2">
                      <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                        Delete “{settingsCommunity.name}” permanently for everyone?
                      </p>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await onDeleteCommunity(settingsCommunity);
                              setConfirmDeleteId(null);
                              setSettingsCommunityId(null);
                            } catch (err) {
                              setSettingsError(
                                err instanceof Error ? err.message : 'Only admins can delete community.'
                              );
                            }
                          }}
                          className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          Yes, Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="flex-1 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(settingsCommunity.communityId)}
                      className="w-full px-4 py-3 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 text-sm font-medium flex items-center gap-3 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Delete community</span>
                    </button>
                  )
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Add Group to Community Modal */}
      {addGroupCommunity && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
          <form
            onSubmit={handleAddGroupSubmit}
            className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-t-3xl sm:rounded-2xl p-5 space-y-4 shadow-xl border border-black/10 dark:border-white/10 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                Add Group to {addGroupCommunity.name}
              </h2>
              <button
                type="button"
                onClick={() => setAddGroupCommunity(null)}
                className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-[#657A94] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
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
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  Group Subject
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={groupTitle}
                  onChange={(e) => setGroupTitle(e.target.value)}
                  placeholder="e.g. General Discussion"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  Group Description (optional)
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={groupSubtitle}
                  onChange={(e) => setGroupSubtitle(e.target.value)}
                  placeholder="Topic or guidelines"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1668C7] dark:text-[#1682FB] mb-1">
                  Who can send messages
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setGroupWhoCanSend('everyone')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                      groupWhoCanSend === 'everyone'
                        ? 'border-[#1682FB] bg-[#1682FB]/10 text-[#1668C7] dark:text-[#1682FB]'
                        : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    All members
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupWhoCanSend('admins')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold cursor-pointer ${
                      groupWhoCanSend === 'admins'
                        ? 'border-[#1682FB] bg-[#1682FB]/10 text-[#1668C7] dark:text-[#1682FB]'
                        : 'border-black/10 dark:border-white/10 text-[#4D627B] dark:text-[#9DB2CB]'
                    }`}
                  >
                    Only admins
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={!groupTitle.trim() || addingGroup}
              className="w-full min-h-[46px] py-2.5 rounded-full bg-[#1682FB] hover:bg-[#008F72] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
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
