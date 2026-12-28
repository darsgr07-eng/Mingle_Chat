import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Copy,
  Crown,
  EyeOff,
  Flag,
  Loader2,
  Lock,
  LogOut,
  Phone,
  Search,
  Settings,
  Shield,
  ShieldCheck,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Video,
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
  extractIndianTenDigits,
  isValidIndianTenDigits,
  sanitizeEmailLookupKey,
  sanitizePhoneLookupKey,
} from '../lib/firebase';
import {
  compressImageToDataUrl,
  getResolvedChatTitle,
  MINGLE_ASSISTANT_ID,
} from '../lib/seedData';
import {
  DEFAULT_GROUP_EXTRAS,
  type MingleFeatureState,
} from '../lib/features';
import type {
  CallType,
  ChatThread,
  SendPermission,
  UserLookupProfile,
} from '../types/whatsapp';

export function isUserChatAdmin(chat: ChatThread, uid: string): boolean {
  return chat.ownerId === uid || (chat.adminIds || []).includes(uid);
}

interface ChatInfoModalProps {
  currentUid: string;
  chat: ChatThread;
  peerProfilesByUid?: Record<string, UserLookupProfile>;
  onClose: () => void;
  onStartCall: (type: CallType) => void;
  onClearChat: () => void;
  onDeleteChat: (chat: ChatThread) => Promise<void>;
  onLeaveChat: (chat: ChatThread) => Promise<void>;
  onUpdateChatSettings?: (
    chat: ChatThread,
    updates: Partial<Pick<ChatThread, 'title' | 'subtitle' | 'whoCanSend' | 'avatar'>>
  ) => Promise<void>;
  onToggleChatAdmin?: (
    chat: ChatThread,
    targetUid: string,
    makeAdmin: boolean
  ) => Promise<void>;
  onBatchToggleChatAdmins?: (
    chat: ChatThread,
    targetUids: string[],
    makeAdmin: boolean
  ) => Promise<void>;
  onTransferChatOwner?: (chat: ChatThread, newOwnerUid: string) => Promise<void>;
  onRemoveGroupMember?: (chat: ChatThread, targetUid: string) => Promise<void>;
  onBatchRemoveGroupMembers?: (chat: ChatThread, targetUids: string[]) => Promise<void>;
  onLookupUser?: (lookupKey: string) => Promise<UserLookupProfile | null>;
  onAddGroupMember?: (chat: ChatThread, member: UserLookupProfile) => Promise<void>;
  features?: MingleFeatureState;
  onUpdateFeatures?: (updater: (prev: MingleFeatureState) => MingleFeatureState) => void;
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
  onRecordProfileView?: (
    targetUid: string,
    source: 'Profile' | 'Chat' | 'Status' | 'Channel'
  ) => void;
  onOpenPremium?: () => void;
  incognitoMode?: boolean;
  canUseIncognito?: boolean;
  onToggleIncognito?: () => void;
}

export const ChatInfoModal: React.FC<ChatInfoModalProps> = ({
  currentUid,
  chat,
  peerProfilesByUid = {},
  onClose,
  onStartCall,
  onClearChat,
  onDeleteChat,
  onLeaveChat,
  onUpdateChatSettings,
  onToggleChatAdmin,
  onBatchToggleChatAdmins,
  onTransferChatOwner,
  onRemoveGroupMember,
  onBatchRemoveGroupMembers,
  onLookupUser,
  onAddGroupMember,
  features,
  onUpdateFeatures,
  onReportUser,
  onSubmitUserReport,
  onRecordProfileView,
  onOpenPremium,
  incognitoMode = false,
  canUseIncognito = false,
  onToggleIncognito,
}) => {
  const [reportTarget, setReportTarget] = useState<ReportTargetInfo | null>(null);
  const [reportNotice, setReportNotice] = useState('');
  const recordedPeerRef = useRef('');
  const isAssistant = chat.participantIds.includes(MINGLE_ASSISTANT_ID);
  const resolvedTitle = getResolvedChatTitle(chat, currentUid);
  const isGroupOrCommunity = chat.type === 'group' || chat.type === 'community';
  const isOwner = chat.ownerId === currentUid;
  const isAdmin = isUserChatAdmin(chat, currentUid);
  const canDelete = !isGroupOrCommunity || isAdmin;

  const [editTitle, setEditTitle] = useState(chat.title);
  const [editSubtitle, setEditSubtitle] = useState(chat.subtitle || '');
  const [editAvatar, setEditAvatar] = useState(chat.avatar || '');
  const [editWhoCanSend, setEditWhoCanSend] = useState<SendPermission>(
    chat.whoCanSend || (chat.type === 'community' ? 'admins' : 'everyone')
  );
  const [savingSettings, setSavingSettings] = useState(false);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState('');
  const [settingsError, setSettingsError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  const [memberQuery, setMemberQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [addError, setAddError] = useState('');
  const [addSuccess, setAddSuccess] = useState('');
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [memberActionBusy, setMemberActionBusy] = useState(false);
  const [memberActionNotice, setMemberActionNotice] = useState('');
  const [memberActionTone, setMemberActionTone] = useState<'info' | 'error'>('info');
  const memberPressTimerRef = useRef<number | null>(null);
  const memberPressStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressMemberClickRef = useRef(false);
  const [newTopicText, setNewTopicText] = useState('');

  const peerUid =
    !isAssistant && chat.type === 'direct'
      ? chat.participantIds.find((id) => id !== currentUid) || ''
      : '';
  const peerPhone = peerUid ? (peerProfilesByUid[peerUid]?.phone || '').trim() : '';

  const peerProfile = peerUid ? peerProfilesByUid[peerUid] : undefined;
  const peerIsPremium = Boolean(
    peerProfile?.isPremium && peerProfile.showGoldenCrown !== false
  );

  useEffect(() => {
    if (!peerUid || !onRecordProfileView || recordedPeerRef.current === peerUid) return;
    recordedPeerRef.current = peerUid;
    onRecordProfileView(peerUid, 'Chat');
  }, [peerUid, onRecordProfileView]);

  const clearMemberPressTimer = () => {
    if (memberPressTimerRef.current !== null) {
      window.clearTimeout(memberPressTimerRef.current);
      memberPressTimerRef.current = null;
    }
    memberPressStartRef.current = null;
  };

  useEffect(() => {
    return () => clearMemberPressTimer();
  }, []);

  useEffect(() => {
    setSelectedMemberIds((prev) =>
      prev.filter((id) => chat.participantIds.includes(id) && id !== currentUid)
    );
  }, [chat.participantIds, currentUid]);

  const toggleMemberSelected = (uid: string) => {
    if (!isAdmin || uid === currentUid) return;
    setMemberActionNotice('');
    setSelectedMemberIds((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const startMemberLongPress = (uid: string, x: number, y: number) => {
    if (!isAdmin || uid === currentUid) return;
    clearMemberPressTimer();
    suppressMemberClickRef.current = false;
    memberPressStartRef.current = { x, y };
    memberPressTimerRef.current = window.setTimeout(() => {
      memberPressTimerRef.current = null;
      memberPressStartRef.current = null;
      suppressMemberClickRef.current = true;
      toggleMemberSelected(uid);
      try {
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
          navigator.vibrate(20);
        }
      } catch {
        // Ignore vibration failure
      }
    }, 450);
  };

  const moveMemberLongPress = (x: number, y: number) => {
    if (!memberPressStartRef.current) return;
    if (
      Math.abs(x - memberPressStartRef.current.x) > 10 ||
      Math.abs(y - memberPressStartRef.current.y) > 10
    ) {
      clearMemberPressTimer();
    }
  };

  const selectableMemberIds = chat.participantIds.filter((id) => id !== currentUid);
  const allSelectedAreAdmins =
    selectedMemberIds.length > 0 &&
    selectedMemberIds.every((id) => isUserChatAdmin(chat, id));
  const removableSelectedIds = selectedMemberIds.filter(
    (id) => id !== chat.ownerId && id !== currentUid
  );

  const handleBatchAdminAction = async () => {
    if (!isAdmin || selectedMemberIds.length === 0 || memberActionBusy) return;
    const makeAdmin = !allSelectedAreAdmins;
    const eligible = makeAdmin
      ? selectedMemberIds
      : selectedMemberIds.filter((id) => id !== chat.ownerId);
    if (eligible.length === 0) {
      setMemberActionNotice('Owner cannot be dismissed as admin.');
      return;
    }
    setMemberActionBusy(true);
    setMemberActionNotice('');
    try {
      if (onBatchToggleChatAdmins) {
        await onBatchToggleChatAdmins(chat, eligible, makeAdmin);
      } else if (onToggleChatAdmin) {
        await onToggleChatAdmin(chat, eligible[0], makeAdmin);
      }
      setSelectedMemberIds([]);
      setMemberActionTone('info');
      setMemberActionNotice(
        makeAdmin
          ? `Promoted ${eligible.length} member${eligible.length === 1 ? '' : 's'} to admin.`
          : `Updated admin role for ${eligible.length} member${eligible.length === 1 ? '' : 's'}.`
      );
    } catch (err) {
      setMemberActionTone('error');
      setMemberActionNotice(
        err instanceof Error ? err.message : 'Unable to update admin roles.'
      );
    } finally {
      setMemberActionBusy(false);
    }
  };

  const handleBatchRemoveAction = async () => {
    if (!isAdmin || removableSelectedIds.length === 0 || memberActionBusy) return;
    setMemberActionBusy(true);
    setMemberActionNotice('');
    try {
      if (onBatchRemoveGroupMembers) {
        await onBatchRemoveGroupMembers(chat, removableSelectedIds);
      } else if (onRemoveGroupMember) {
        await onRemoveGroupMember(chat, removableSelectedIds[0]);
      }
      setSelectedMemberIds([]);
      setMemberActionTone('info');
      setMemberActionNotice(
        `Removed ${removableSelectedIds.length} member${removableSelectedIds.length === 1 ? '' : 's'}.`
      );
    } catch (err) {
      setMemberActionTone('error');
      setMemberActionNotice(
        err instanceof Error ? err.message : 'Unable to remove selected members.'
      );
    } finally {
      setMemberActionBusy(false);
    }
  };

  const handleCopyPhone = async (num: string) => {
    try {
      await navigator.clipboard.writeText(num);
      setCopiedPhone(true);
      window.setTimeout(() => setCopiedPhone(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  useEffect(() => {
    setEditTitle(chat.title);
    setEditSubtitle(chat.subtitle || '');
    setEditAvatar(chat.avatar || '');
    setEditWhoCanSend(chat.whoCanSend || (chat.type === 'community' ? 'admins' : 'everyone'));
  }, [chat.chatId, chat.title, chat.subtitle, chat.avatar, chat.whoCanSend, chat.type]);

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !onUpdateChatSettings) return;
    setSavingAvatar(true);
    setSettingsError('');
    setSettingsNotice('');
    try {
      const compressed = await compressImageToDataUrl(file, 320, 0.72, 45000);
      setEditAvatar(compressed);
      await onUpdateChatSettings(chat, { avatar: compressed });
      setSettingsNotice('Profile photo updated.');
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Unable to update profile photo.'
      );
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    if (!onUpdateChatSettings || savingAvatar) return;
    setSavingAvatar(true);
    setSettingsError('');
    setSettingsNotice('');
    try {
      setEditAvatar('');
      await onUpdateChatSettings(chat, { avatar: '' });
      setSettingsNotice('Profile photo removed.');
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Unable to remove profile photo.'
      );
    } finally {
      setSavingAvatar(false);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateChatSettings || !editTitle.trim() || savingSettings) return;
    setSavingSettings(true);
    setSettingsError('');
    setSettingsNotice('');
    try {
      await onUpdateChatSettings(chat, {
        title: editTitle.trim().slice(0, 100),
        subtitle: editSubtitle.trim().slice(0, 140),
        avatar: editAvatar,
        whoCanSend: editWhoCanSend,
      });
      setSettingsNotice('Settings updated.');
    } catch (err) {
      setSettingsError(
        err instanceof Error ? err.message : 'Only admins can update settings.'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddMemberByQuery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onLookupUser || !onAddGroupMember || !memberQuery.trim()) return;
    setAddError('');
    setAddSuccess('');

    const q = memberQuery.trim();
    let key = '';
    if (q.includes('@')) {
      key = sanitizeEmailLookupKey(q);
    } else {
      const digits = extractIndianTenDigits(q);
      if (!isValidIndianTenDigits(digits)) {
        setAddError('Enter a valid 10-digit +91 mobile number or email.');
        return;
      }
      key = sanitizePhoneLookupKey(digits);
    }

    setSearching(true);
    try {
      const user = await onLookupUser(key);
      if (!user) {
        setAddError('No MingleWaveChat user found for this phone/email.');
        return;
      }
      if (chat.participantIds.includes(user.uid)) {
        setAddError(`${user.displayName} is already in this group.`);
        return;
      }
      await onAddGroupMember(chat, user);
      setMemberQuery('');
      setAddSuccess(`${user.displayName} added!`);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to add member.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-t-3xl sm:rounded-2xl max-h-[90dvh] overflow-y-auto shadow-xl border border-black/10 dark:border-white/10 pb-safe">
        <div className="px-4 py-3 flex items-center justify-between border-b border-black/10 dark:border-white/10 sticky top-0 bg-white dark:bg-[#17212B] z-10">
          <h2 className="text-base font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
            {isAssistant
              ? 'Assistant info'
              : chat.type === 'group'
                ? 'Group info & settings'
                : chat.type === 'community'
                  ? 'Community settings'
                  : 'Contact info'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[#657A94] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 text-center space-y-3">
          {isGroupOrCommunity && isAdmin && onUpdateChatSettings ? (
            <div className="flex flex-col items-center gap-2">
              <label className="relative cursor-pointer inline-block">
                <Avatar
                  src={editAvatar}
                  name={resolvedTitle}
                  size="xl"
                  isCommunity={chat.type === 'community'}
                />
                <span className="absolute bottom-0 right-0 w-9 h-9 rounded-full bg-[#1682FB] text-white flex items-center justify-center shadow-md border-2 border-white dark:border-[#17212B]">
                  {savingAvatar ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Camera className="w-4 h-4" />
                  )}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleAvatarChange}
                  disabled={savingAvatar}
                  className="hidden"
                />
              </label>
              <div className="flex items-center gap-3 text-xs">
                <label className="font-semibold text-[#1668C7] dark:text-[#1682FB] cursor-pointer">
                  {editAvatar ? 'Change photo' : 'Add photo'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    disabled={savingAvatar}
                    className="hidden"
                  />
                </label>
                {editAvatar && (
                  <button
                    type="button"
                    onClick={handleRemoveAvatar}
                    disabled={savingAvatar}
                    className="font-semibold text-red-500 cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          ) : (
            <Avatar
              src={chat.avatar}
              name={resolvedTitle}
              size="xl"
              isOnline={isAssistant}
              isCommunity={chat.type === 'community'}
            />
          )}
          <div>
            <h3 className="text-xl font-bold text-[#0B1220] dark:text-[#EEF4FC] flex items-center justify-center gap-1.5">
              <span>{resolvedTitle}</span>
              {peerIsPremium && (
                <Crown
                  className="w-4.5 h-4.5 text-amber-500 fill-amber-400 shrink-0"
                  aria-label="Premium Member"
                />
              )}
            </h3>
            <p className="text-sm text-[#657A94] dark:text-[#7C92AD]">
              {isAssistant
                ? 'AI Voice & Q&A Assistant'
                : chat.type === 'group'
                  ? `Group · ${chat.participantIds.length} members`
                  : chat.type === 'community'
                    ? `Community · ${chat.participantIds.length} members`
                    : chat.subtitle || 'MingleWaveChat user'}
            </p>
          </div>

          {(isAssistant || chat.type === 'direct' || chat.type === 'group') && (
            <div className="flex justify-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartCall('audio');
                }}
                className="px-5 py-2.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] text-[#1668C7] dark:text-[#1682FB] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer"
              >
                <Phone className="w-5 h-5" />
                <span>{chat.type === 'group' ? 'Group Voice' : 'Voice Call'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartCall('video');
                }}
                className="px-5 py-2.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] text-[#1668C7] dark:text-[#1682FB] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer"
              >
                <Video className="w-5 h-5" />
                <span>{chat.type === 'group' ? 'Group Video' : 'Video Call'}</span>
              </button>
            </div>
          )}
        </div>

        <div className="px-5 pb-6 space-y-3">
          {/* Group / Community Settings (Admin Only Edit) */}
          {isGroupOrCommunity && (
            <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] space-y-3">
              <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB] flex items-center gap-1.5">
                <Settings className="w-3.5 h-3.5" />
                <span>{chat.type === 'group' ? 'Group Settings' : 'Community Settings'}</span>
              </div>

              {settingsError && (
                <div className="p-2 rounded-lg bg-red-500/10 text-[11px] text-red-500">
                  {settingsError}
                </div>
              )}
              {settingsNotice && (
                <div className="p-2 rounded-lg bg-[#1682FB]/15 text-[11px] text-[#1668C7] dark:text-[#2AABEE]">
                  {settingsNotice}
                </div>
              )}

              {isAdmin && onUpdateChatSettings ? (
                <form onSubmit={handleSaveSettings} className="space-y-2.5">
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    placeholder="Group name"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#17212B] text-xs text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-1 focus:ring-[#1682FB]"
                  />
                  <input
                    type="text"
                    maxLength={140}
                    value={editSubtitle}
                    onChange={(e) => setEditSubtitle(e.target.value)}
                    placeholder="Description"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#17212B] text-xs text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-1 focus:ring-[#1682FB]"
                  />
                  <div>
                    <div className="text-[11px] font-medium text-[#4D627B] dark:text-[#9DB2CB] mb-1">
                      Who can send messages
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setEditWhoCanSend('everyone')}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                          editWhoCanSend === 'everyone'
                            ? 'border-[#1682FB] bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE]'
                            : 'border-black/10 dark:border-white/10 bg-white dark:bg-[#17212B] text-[#4D627B] dark:text-[#9DB2CB]'
                        }`}
                      >
                        All members
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditWhoCanSend('admins')}
                        className={`py-2 px-2.5 rounded-xl border text-xs font-semibold cursor-pointer ${
                          editWhoCanSend === 'admins'
                            ? 'border-[#1682FB] bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE]'
                            : 'border-black/10 dark:border-white/10 bg-white dark:bg-[#17212B] text-[#4D627B] dark:text-[#9DB2CB]'
                        }`}
                      >
                        Only admins
                      </button>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="w-full py-2 rounded-xl bg-[#3390EC] hover:brightness-110 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
                  >
                    {savingSettings ? 'Saving...' : 'Save Settings'}
                  </button>
                </form>
              ) : (
                <div className="text-xs text-[#4D627B] dark:text-[#9DB2CB] space-y-1">
                  <p>
                    Messages:{' '}
                    <span className="font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                      {editWhoCanSend === 'admins' ? 'Only admins' : 'All members'}
                    </span>
                  </p>
                  <p className="text-[11px] flex items-center gap-1">
                    <Lock className="w-3 h-3" />
                    Only admins can change settings or delete this {chat.type}.
                  </p>
                </div>
              )}
              <div className="pt-2 border-t border-black/5 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    const inviteText = `${window.location.origin}${window.location.pathname}?chatId=${encodeURIComponent(chat.chatId)}`;
                    navigator.clipboard?.writeText(inviteText).catch(() => undefined);
                    setSettingsNotice(`${chat.type === 'group' ? 'Group' : 'Community'} invite link copied!`);
                    window.setTimeout(() => setSettingsNotice(''), 2000);
                  }}
                  className="w-full min-h-[40px] py-2 px-3 rounded-xl bg-white dark:bg-[#17212B] border border-black/10 dark:border-white/10 text-xs font-semibold text-[#1668C7] dark:text-[#2AABEE] flex items-center justify-center gap-1.5 cursor-pointer hover:border-[#1682FB]"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy {chat.type === 'group' ? 'Group' : 'Community'} Invite Link</span>
                </button>
              </div>
            </div>
          )}

          {!isGroupOrCommunity && (
            <div className="space-y-2.5">
              {!isAssistant && (
                <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB] flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5" />
                      <span>Phone number</span>
                    </div>
                    <p className="text-sm font-medium text-[#0B1220] dark:text-[#EEF4FC] mt-1 tabular-nums">
                      {peerPhone || 'Not added'}
                    </p>
                  </div>
                  {peerPhone && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <a
                        href={`tel:${peerPhone.replace(/[^\d+]/g, '')}`}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-[#3390EC] hover:brightness-110 text-white flex items-center justify-center cursor-pointer"
                        aria-label={`Dial ${peerPhone}`}
                        title={`Call ${peerPhone}`}
                      >
                        <Phone className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyPhone(peerPhone)}
                        className="min-w-[44px] min-h-[44px] rounded-xl bg-white dark:bg-[#17212B] border border-black/10 dark:border-white/10 text-[#1668C7] dark:text-[#1682FB] flex items-center justify-center cursor-pointer"
                        aria-label="Copy phone number"
                        title="Copy phone number"
                      >
                        {copiedPhone ? (
                          <Check className="w-4 h-4" />
                        ) : (
                          <Copy className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245]">
                <div className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB]">About</div>
                <p className="text-sm text-[#0B1220] dark:text-[#EEF4FC] mt-1">
                  {isAssistant
                    ? 'Answers every question across text, photos, voice notes, and live voice or video calls in any language.'
                    : chat.subtitle || 'Connected on MingleWaveChat.'}
                </p>
              </div>
            </div>
          )}

          {isGroupOrCommunity && (
            <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#1668C7] dark:text-[#1682FB]">
                <span className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  {selectedMemberIds.length > 0
                    ? `${selectedMemberIds.length} selected`
                    : `Members (${chat.participantIds.length})`}
                </span>
                {isAdmin && selectableMemberIds.length > 0 && (
                  <span className="text-[10.5px] font-medium text-[#657A94] dark:text-[#7C92AD]">
                    {selectedMemberIds.length > 0 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedMemberIds(
                            selectedMemberIds.length === selectableMemberIds.length
                              ? []
                              : selectableMemberIds
                          )
                        }
                        className="text-[#1668C7] dark:text-[#1682FB] font-semibold cursor-pointer"
                      >
                        {selectedMemberIds.length === selectableMemberIds.length
                          ? 'Clear'
                          : 'Select all'}
                      </button>
                    ) : (
                      'Long-press to select'
                    )}
                  </span>
                )}
              </div>

              {memberActionNotice && (
                <p
                  className={`text-[11px] font-medium rounded-lg px-2.5 py-1.5 ${
                    memberActionTone === 'error'
                      ? 'text-rose-600 dark:text-rose-400 bg-rose-500/10 border border-rose-500/20'
                      : 'text-[#1668C7] dark:text-[#1682FB] bg-[#1682FB]/10'
                  }`}
                >
                  {memberActionNotice}
                </p>
              )}

              {isAdmin && selectedMemberIds.length > 0 && (
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    disabled={memberActionBusy}
                    onClick={() => setSelectedMemberIds([])}
                    className="min-h-[42px] px-2 rounded-xl bg-white dark:bg-[#17212B] border border-black/10 dark:border-white/10 text-[11px] font-semibold text-[#4D627B] dark:text-[#EEF4FC] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={memberActionBusy || (!onBatchToggleChatAdmins && !onToggleChatAdmin)}
                    onClick={handleBatchAdminAction}
                    className="min-h-[42px] px-2 rounded-xl bg-[#3390EC] hover:brightness-110 disabled:opacity-50 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    {allSelectedAreAdmins ? 'Dismiss' : 'Make Admin'}
                  </button>
                  <button
                    type="button"
                    disabled={
                      memberActionBusy ||
                      removableSelectedIds.length === 0 ||
                      (!onBatchRemoveGroupMembers && !onRemoveGroupMember)
                    }
                    onClick={handleBatchRemoveAction}
                    className="min-h-[42px] px-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-45 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    Remove ({removableSelectedIds.length})
                  </button>
                </div>
              )}

              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {chat.participantIds.map((pid, idx) => {
                  const memberIsOwner = pid === chat.ownerId;
                  const memberIsAdmin = isUserChatAdmin(chat, pid);
                  const memberIsSelected = selectedMemberIds.includes(pid);
                  const canSelectMember = isAdmin && pid !== currentUid;
                  const memberPhone =
                    pid === currentUid ? '' : (peerProfilesByUid[pid]?.phone || '').trim();
                  return (
                    <div
                      key={pid}
                      onTouchStart={(e) => {
                        const t = e.touches[0];
                        if (t) startMemberLongPress(pid, t.clientX, t.clientY);
                      }}
                      onTouchMove={(e) => {
                        const t = e.touches[0];
                        if (t) moveMemberLongPress(t.clientX, t.clientY);
                      }}
                      onTouchEnd={clearMemberPressTimer}
                      onTouchCancel={clearMemberPressTimer}
                      onMouseDown={(e) => {
                        if (e.button !== 0) return;
                        startMemberLongPress(pid, e.clientX, e.clientY);
                      }}
                      onMouseMove={(e) => moveMemberLongPress(e.clientX, e.clientY)}
                      onMouseUp={clearMemberPressTimer}
                      onMouseLeave={clearMemberPressTimer}
                      onContextMenu={(e) => {
                        if (!canSelectMember) return;
                        e.preventDefault();
                        clearMemberPressTimer();
                        toggleMemberSelected(pid);
                      }}
                      onClick={() => {
                        if (suppressMemberClickRef.current) {
                          suppressMemberClickRef.current = false;
                          return;
                        }
                        if (canSelectMember && selectedMemberIds.length > 0) {
                          toggleMemberSelected(pid);
                        }
                      }}
                      className={`flex items-center justify-between gap-2 text-xs text-[#0B1220] dark:text-[#EEF4FC] px-2 py-2 rounded-xl select-none touch-manipulation [-webkit-touch-callout:none] transition-colors ${
                        memberIsSelected
                          ? 'bg-[#E3F1FF] dark:bg-[#1682FB]/30 ring-1 ring-[#1682FB]/50'
                          : canSelectMember && selectedMemberIds.length > 0
                            ? 'bg-white/60 dark:bg-[#17212B]/60 cursor-pointer'
                            : ''
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        {canSelectMember && selectedMemberIds.length > 0 && (
                          <span
                            className={`w-5 h-5 rounded-full flex items-center justify-center shrink-0 border ${
                              memberIsSelected
                                ? 'bg-[#1682FB] border-[#1682FB] text-white'
                                : 'border-[#7C92AD]/60 bg-transparent'
                            }`}
                          >
                            {memberIsSelected && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="font-medium truncate">
                              {pid === currentUid ? 'You' : chat.participantNames[idx] || 'Member'}
                            </span>
                            {memberIsAdmin && (
                              <span className="px-1.5 py-0.5 rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#1682FB] text-[10px] font-semibold shrink-0">
                                {memberIsOwner ? 'Owner' : 'Admin'}
                              </span>
                            )}
                          </div>
                          {memberPhone && (
                            <p className="text-[11px] text-[#657A94] dark:text-[#7C92AD] tabular-nums truncate">
                              {memberPhone}
                            </p>
                          )}
                        </div>
                      </div>

                      {isAdmin && pid !== currentUid && selectedMemberIds.length === 0 && (
                        <div className="flex items-center gap-1 shrink-0">
                          {onToggleChatAdmin && (
                            <button
                              type="button"
                              disabled={memberActionBusy}
                              onClick={async () => {
                                setMemberActionBusy(true);
                                setMemberActionNotice('');
                                try {
                                  await onToggleChatAdmin(chat, pid, !memberIsAdmin);
                                  setMemberActionTone('info');
                                  setMemberActionNotice(
                                    !memberIsAdmin
                                      ? `${chat.participantNames[idx] || 'Member'} is now an Admin.`
                                      : `${chat.participantNames[idx] || 'Member'} removed from Admins.`
                                  );
                                } catch (err) {
                                  setMemberActionTone('error');
                                  setMemberActionNotice(
                                    err instanceof Error
                                      ? err.message
                                      : 'Could not update admin role. Check permissions.'
                                  );
                                } finally {
                                  setMemberActionBusy(false);
                                }
                              }}
                              className="min-h-[34px] px-2 py-1 rounded-lg bg-white dark:bg-[#17212B] border border-black/10 dark:border-white/10 text-[10px] font-semibold text-[#1668C7] dark:text-[#1682FB] flex items-center gap-0.5 cursor-pointer disabled:opacity-50"
                              title={memberIsAdmin ? 'Remove admin' : 'Make admin'}
                            >
                              <Shield className="w-3 h-3" />
                              {memberIsAdmin ? 'Dismiss' : 'Admin'}
                            </button>
                          )}
                          {isOwner && onTransferChatOwner && (
                            <button
                              type="button"
                              onClick={() => onTransferChatOwner(chat, pid)}
                              className="min-w-[34px] min-h-[34px] p-1 rounded-lg bg-white dark:bg-[#17212B] border border-black/10 dark:border-white/10 text-amber-600 dark:text-amber-400 flex items-center justify-center cursor-pointer"
                              title="Transfer owner role"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onRemoveGroupMember && !memberIsOwner && (
                            <button
                              type="button"
                              onClick={() => onRemoveGroupMember(chat, pid)}
                              className="min-w-[34px] min-h-[34px] p-1 rounded-lg bg-white dark:bg-[#17212B] border border-black/10 dark:border-white/10 text-red-500 flex items-center justify-center cursor-pointer"
                              title="Remove member"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {isAdmin && onLookupUser && onAddGroupMember && (
                <form
                  onSubmit={handleAddMemberByQuery}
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
                      onChange={(e) => {
                        setAddError('');
                        setAddSuccess('');
                        setMemberQuery(e.target.value);
                      }}
                      placeholder="10-digit +91 number or email"
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#17212B] text-xs text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-1 focus:ring-[#1682FB]"
                    />
                    <button
                      type="submit"
                      disabled={searching || !memberQuery.trim()}
                      className="px-3 py-2 rounded-xl bg-[#3390EC] hover:brightness-110 disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      {searching ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Search className="w-3.5 h-3.5" />
                      )}
                      <span>Add</span>
                    </button>
                  </div>
                  {addError && <p className="text-[11px] text-red-500">{addError}</p>}
                  {addSuccess && <p className="text-[11px] text-[#1682FB]">{addSuccess}</p>}
                </form>
              )}
            </div>
          )}

          {isGroupOrCommunity && features && onUpdateFeatures && (() => {
            const gx = features.groupExtrasByChat[chat.chatId] || DEFAULT_GROUP_EXTRAS;
            const patchGroup = (partial: Partial<typeof gx>) => {
              onUpdateFeatures((prev) => ({
                ...prev,
                groupExtrasByChat: {
                  ...prev.groupExtrasByChat,
                  [chat.chatId]: {
                    ...(prev.groupExtrasByChat[chat.chatId] || DEFAULT_GROUP_EXTRAS),
                    ...partial,
                  },
                },
              }));
            };
            return (
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[#1668C7] dark:text-[#1682FB] flex items-center gap-1.5">
                    <Settings className="w-3.5 h-3.5" />
                    <span>Supergroup Controls</span>
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] font-semibold">
                    Up to 200,000 members
                  </span>
                </div>

                {/* Topics */}
                <div className="space-y-1.5">
                  <div className="font-medium text-[#4D627B] dark:text-[#9DB2CB]">Topics</div>
                  <div className="flex flex-wrap gap-1.5">
                    {gx.topics.map((topic) => (
                      <span
                        key={topic}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white dark:bg-[#17212B] font-medium text-[#0B1220] dark:text-[#EEF4FC]"
                      >
                        #{topic}
                        {isAdmin && gx.topics.length > 1 && (
                          <button
                            type="button"
                            onClick={() => patchGroup({ topics: gx.topics.filter((t) => t !== topic) })}
                            className="text-red-500 cursor-pointer"
                            aria-label={`Remove ${topic}`}
                          >
                            ×
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                  {isAdmin && (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newTopicText}
                        onChange={(e) => setNewTopicText(e.target.value)}
                        placeholder="Add topic..."
                        className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#17212B] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const t = newTopicText.trim();
                          if (!t || gx.topics.includes(t)) return;
                          patchGroup({ topics: [...gx.topics, t] });
                          setNewTopicText('');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#1682FB] text-white font-semibold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>

                {/* Welcome Message */}
                <div className="space-y-1">
                  <div className="font-medium text-[#4D627B] dark:text-[#9DB2CB]">Welcome message</div>
                  <input
                    type="text"
                    disabled={!isAdmin}
                    value={gx.welcomeMessage}
                    onChange={(e) => patchGroup({ welcomeMessage: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#17212B] text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none disabled:opacity-70"
                  />
                </div>

                {/* Toggles */}
                {isAdmin && (
                  <div className="space-y-2 pt-1">
                    {(
                      [
                        { key: 'isPublic', label: 'Public group (discoverable)' },
                        { key: 'requireApproval', label: 'Member approval requests' },
                        { key: 'antiSpamEnabled', label: 'Anti-spam moderation tools' },
                        { key: 'hideMemberList', label: 'Hide member list from non-admins' },
                      ] as const
                    ).map((item) => (
                      <label key={item.key} className="flex items-center justify-between gap-2 cursor-pointer">
                        <span className="text-[#0B1220] dark:text-[#EEF4FC]">{item.label}</span>
                        <input
                          type="checkbox"
                          checked={gx[item.key]}
                          onChange={(e) => patchGroup({ [item.key]: e.target.checked })}
                        />
                      </label>
                    ))}
                  </div>
                )}

                {/* Admin Permissions */}
                {isAdmin && (
                  <div className="pt-2 border-t border-black/10 dark:border-white/10 space-y-1.5">
                    <div className="font-medium text-[#4D627B] dark:text-[#9DB2CB]">Admin permissions</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(
                        [
                          { key: 'canPin', label: 'Pin messages' },
                          { key: 'canModerate', label: 'Moderate' },
                          { key: 'canInvite', label: 'Invite links' },
                          { key: 'canManageTopics', label: 'Manage topics' },
                        ] as const
                      ).map((perm) => (
                        <label key={perm.key} className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={gx.adminPermissions[perm.key]}
                            onChange={(e) =>
                              patchGroup({
                                adminPermissions: {
                                  ...gx.adminPermissions,
                                  [perm.key]: e.target.checked,
                                },
                              })
                            }
                          />
                          <span>{perm.label}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })()}

          {onToggleIncognito && (
            <button
              type="button"
              onClick={() => {
                if (!canUseIncognito) {
                  onOpenPremium?.();
                  return;
                }
                onToggleIncognito();
              }}
              className={`w-full px-4 py-3 rounded-2xl border text-sm font-medium flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                incognitoMode && canUseIncognito
                  ? 'bg-indigo-500/15 border-indigo-500/40 text-indigo-700 dark:text-indigo-200'
                  : 'bg-[#EFF3F8] dark:bg-[#233245] border-transparent text-[#0B1220] dark:text-[#EEF4FC]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0 text-left">
                <EyeOff className={`w-4 h-4 shrink-0 ${incognitoMode && canUseIncognito ? 'text-indigo-500' : 'text-[#657A94]'}`} />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span>Incognito Mode</span>
                    {!canUseIncognito && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-400/25 text-amber-700 dark:text-amber-300 text-[9.5px] font-bold uppercase">
                        <Crown className="w-2.5 h-2.5" />
                        PRO
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] font-normal text-[#657A94] dark:text-[#8DA2C0] leading-snug">
                    {incognitoMode && canUseIncognito
                      ? 'Stealth active — hides online, typing, read ticks, status & profile views'
                      : 'Hide online, typing, read receipts, status views & profile visits'}
                  </div>
                </div>
              </div>
              <span
                className={`w-11 h-6 rounded-full p-0.5 transition-colors shrink-0 flex items-center ${
                  !canUseIncognito
                    ? 'bg-amber-500/25 justify-center'
                    : incognitoMode
                      ? 'bg-indigo-600'
                      : 'bg-[#7C92AD]/40'
                }`}
              >
                {!canUseIncognito ? (
                  <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />
                ) : (
                  <span
                    className={`w-5 h-5 rounded-full bg-white transition-transform ${
                      incognitoMode ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                )}
              </span>
            </button>
          )}

          {reportNotice && (
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              {reportNotice}
            </div>
          )}

          {!isAssistant && (onSubmitUserReport || onReportUser) && (
            <button
              type="button"
              onClick={() => {
                setReportNotice('');
                const peerUid =
                  chat.type === 'direct'
                    ? chat.participantIds.find((id) => id !== currentUid) || ''
                    : chat.ownerId || '';
                setReportTarget({
                  uid: peerUid,
                  name: resolvedTitle,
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
              className="w-full px-4 py-3 rounded-2xl bg-amber-500/10 text-amber-700 dark:text-amber-300 text-sm font-medium flex items-center gap-3 cursor-pointer"
            >
              <Flag className="w-4 h-4" />
              <span>Report {isGroupOrCommunity ? 'group' : 'user'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              onClearChat();
              onClose();
            }}
            className="w-full px-4 py-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#233245] text-[#0B1220] dark:text-[#EEF4FC] text-sm font-medium flex items-center gap-3 cursor-pointer"
          >
            <Trash2 className="w-4 h-4 text-[#657A94]" />
            <span>Clear conversation</span>
          </button>

          {isGroupOrCommunity && !isOwner && (
            <button
              type="button"
              onClick={async () => {
                await onLeaveChat(chat);
                onClose();
              }}
              className="w-full px-4 py-3 rounded-2xl bg-amber-500/10 text-amber-700 dark:text-amber-300 text-sm font-medium flex items-center gap-3 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>{chat.type === 'group' ? 'Exit group' : 'Leave community'}</span>
            </button>
          )}

          {canDelete && (
            confirmDelete ? (
              <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 space-y-2">
                <p className="text-xs text-red-600 dark:text-red-400 font-medium">
                  Delete this {chat.type === 'direct' ? 'chat' : chat.type} permanently?
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await onDeleteChat(chat);
                      onClose();
                    }}
                    className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Yes, Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="flex-1 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="w-full px-4 py-3 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 text-sm font-medium flex items-center gap-3 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>
                  {chat.type === 'group'
                    ? 'Delete group'
                    : chat.type === 'community'
                      ? 'Delete community chat'
                      : 'Delete chat'}
                </span>
              </button>
            )
          )}
        </div>
      </div>

      {reportTarget && (
        <ReportUserModal
          target={reportTarget}
          onSubmit={async (payload) => {
            if (onSubmitUserReport) {
              const res = await onSubmitUserReport(payload);
              setReportNotice(
                `Report sent to admin review queue for ${payload.targetName}.`
              );
              return res;
            }
            onReportUser?.(payload.targetName);
            setReportNotice(`Report submitted for ${payload.targetName}.`);
          }}
          onClose={() => setReportTarget(null)}
        />
      )}
    </div>
  );
};

export const ImageLightbox: React.FC<{
  url: string;
  caption?: string;
  onClose: () => void;
}> = ({ url, caption, onClose }) => (
  <div
    onClick={onClose}
    className="fixed inset-0 z-50 bg-black/90 flex flex-col items-center justify-center p-4"
  >
    <button
      type="button"
      onClick={onClose}
      className="absolute top-4 right-4 w-11 h-11 rounded-full bg-white/10 text-white flex items-center justify-center cursor-pointer"
      aria-label="Close preview"
    >
      <X className="w-6 h-6" />
    </button>
    <img
      src={url}
      alt={caption || 'Preview'}
      referrerPolicy="no-referrer"
      onClick={(e) => e.stopPropagation()}
      className="max-h-[82vh] max-w-full rounded-xl object-contain"
    />
    {caption && <p className="text-sm text-white/85 mt-3">{caption}</p>}
  </div>
);
