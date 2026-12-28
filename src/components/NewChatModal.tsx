import React, { useState } from 'react';
import {
  Camera,
  Check,
  Loader2,
  Mail,
  MessageSquarePlus,
  Phone,
  Search,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  extractIndianTenDigits,
  isValidIndianTenDigits,
  isValidUsername,
  normalizeUsername,
  sanitizeEmailLookupKey,
  sanitizePhoneLookupKey,
  sanitizeUsernameLookupKey,
} from '../lib/firebase';
import { compressImageToDataUrl } from '../lib/seedData';
import type { UserAccount, UserLookupProfile } from '../types/whatsapp';

interface NewChatModalProps {
  currentUser: UserAccount;
  initialMode?: 'direct' | 'group';
  onClose: () => void;
  onLookupUser: (lookupKey: string) => Promise<UserLookupProfile | null>;
  onStartDirectChat: (target: UserLookupProfile) => Promise<void>;
  onCreateGroup: (payload: {
    title: string;
    subtitle: string;
    avatar: string;
    members: UserLookupProfile[];
  }) => Promise<void>;
}

export const NewChatModal: React.FC<NewChatModalProps> = ({
  currentUser,
  initialMode = 'direct',
  onClose,
  onLookupUser,
  onStartDirectChat,
  onCreateGroup,
}) => {
  const [mode, setMode] = useState<'direct' | 'group'>(initialMode);
  const [searchBy, setSearchBy] = useState<'phone' | 'email' | 'username'>('phone');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [foundUser, setFoundUser] = useState<UserLookupProfile | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Group fields
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [groupAvatar, setGroupAvatar] = useState('');
  const [selectedMembers, setSelectedMembers] = useState<UserLookupProfile[]>([]);

  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSearchError('');
    setFoundUser(null);

    let key = '';
    if (searchBy === 'phone') {
      if (!isValidIndianTenDigits(phoneDigits)) {
        setSearchError('Enter an exact 10-digit +91 mobile number.');
        return;
      }
      key = sanitizePhoneLookupKey(phoneDigits);
    } else if (searchBy === 'username') {
      const clean = normalizeUsername(usernameInput);
      if (!isValidUsername(clean)) {
        setSearchError('Enter a valid @username (3-24 chars: a-z, 0-9, _).');
        return;
      }
      key = sanitizeUsernameLookupKey(clean);
    } else {
      const email = emailInput.trim().toLowerCase();
      if (!email || !email.includes('@')) {
        setSearchError('Enter a valid registered email address.');
        return;
      }
      key = sanitizeEmailLookupKey(email);
    }

    setSearching(true);
    setHasSearched(true);
    try {
      const profile = await onLookupUser(key);
      if (!profile) {
        setSearchError(
          searchBy === 'phone'
            ? `No MingleWaveChat user found with +91 ${phoneDigits}.`
            : searchBy === 'username'
            ? `No MingleWaveChat user found with @${normalizeUsername(usernameInput)}.`
            : `No MingleWaveChat user found with ${emailInput.trim()}.`
        );
      } else {
        setFoundUser(profile);
      }
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Unable to search user right now.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleGroupAvatar = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSearchError('');
    try {
      const compressed = await compressImageToDataUrl(file, 320, 0.72, 45000);
      setGroupAvatar(compressed);
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Unable to process group image.'
      );
    }
  };

  const handleAddMember = (profile: UserLookupProfile) => {
    if (profile.uid === currentUser.uid) {
      setSearchError('You are automatically added as the group admin.');
      return;
    }
    if (selectedMembers.some((m) => m.uid === profile.uid)) {
      setSearchError(`${profile.displayName} is already added.`);
      return;
    }
    if (selectedMembers.length >= 24) {
      setSearchError('Maximum 24 other members allowed per group.');
      return;
    }
    setSelectedMembers((prev) => [...prev, profile]);
    setFoundUser(null);
    setPhoneDigits('');
    setEmailInput('');
    setUsernameInput('');
    setHasSearched(false);
    setSearchError('');
  };

  const handleStartDirect = async () => {
    if (!foundUser || submitting) return;
    if (foundUser.uid === currentUser.uid) {
      setSearchError('You cannot start a chat with your own account.');
      return;
    }
    setSubmitting(true);
    try {
      await onStartDirectChat(foundUser);
      onClose();
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Could not start chat.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateGroupSubmit = async () => {
    if (!groupName.trim() || submitting) return;
    setSubmitting(true);
    setSearchError('');
    try {
      await onCreateGroup({
        title: groupName.trim().slice(0, 100),
        subtitle: groupDesc.trim().slice(0, 140),
        avatar: groupAvatar,
        members: selectedMembers,
      });
      onClose();
    } catch (err) {
      setSearchError(
        err instanceof Error ? err.message : 'Could not create group.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div
        style={{ maxHeight: 'calc(var(--visual-viewport-height, 100dvh) - 24px)' }}
        className="w-full max-w-md bg-white dark:bg-[#17212B] rounded-t-3xl sm:rounded-2xl min-h-0 flex flex-col shadow-xl border border-black/10 dark:border-white/10 overflow-hidden"
      >
        {/* Header */}
        <div className="px-4 py-3 flex items-center justify-between border-b border-black/10 dark:border-white/10 shrink-0">
          <h2 className="text-base font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
            {mode === 'direct' ? 'New Chat' : 'New Group'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[#657A94] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-4 pt-3 pb-2 grid grid-cols-2 gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMode('direct');
              setSearchError('');
            }}
            className={`min-h-[42px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mode === 'direct'
                ? 'bg-[#1682FB] text-white'
                : 'bg-[#EFF3F8] dark:bg-[#233245] text-[#4D627B] dark:text-[#9DB2CB]'
            }`}
          >
            <MessageSquarePlus className="w-4 h-4" />
            <span>New Chat</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('group');
              setSearchError('');
            }}
            className={`min-h-[42px] py-2 px-3 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mode === 'group'
                ? 'bg-[#1682FB] text-white'
                : 'bg-[#EFF3F8] dark:bg-[#233245] text-[#4D627B] dark:text-[#9DB2CB]'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>New Group</span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 pb-5 pt-2 space-y-4 overscroll-contain">
          {mode === 'group' && (
            <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#111B2E] space-y-3">
              <div className="flex items-center gap-3">
                <label className="relative cursor-pointer shrink-0">
                  <Avatar src={groupAvatar} name={groupName || 'Group'} size="lg" />
                  <span className="absolute bottom-0 right-0 w-7 h-7 rounded-full bg-[#1682FB] text-white flex items-center justify-center shadow">
                    <Camera className="w-3.5 h-3.5" />
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleGroupAvatar}
                    className="hidden"
                  />
                </label>
                <div className="flex-1 min-w-0 space-y-2">
                  <input
                    type="text"
                    maxLength={100}
                    value={groupName}
                    onChange={(e) => setGroupName(e.target.value)}
                    placeholder="Group name (required)"
                    className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                  />
                  <input
                    type="text"
                    maxLength={140}
                    value={groupDesc}
                    onChange={(e) => setGroupDesc(e.target.value)}
                    placeholder="Group description (optional)"
                    className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-[#233245] text-xs text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                  />
                </div>
              </div>

              {selectedMembers.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold text-[#1668C7] dark:text-[#1682FB]">
                    Selected Members ({selectedMembers.length})
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedMembers.map((member) => (
                      <span
                        key={member.uid}
                        className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-full bg-white dark:bg-[#233245] text-xs font-medium text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/10"
                      >
                        <Avatar src={member.photoURL} name={member.displayName} size="sm" />
                        <span className="max-w-[120px] truncate">{member.displayName}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedMembers((prev) =>
                              prev.filter((m) => m.uid !== member.uid)
                            )
                          }
                          className="text-[#657A94] hover:text-red-500 cursor-pointer"
                          aria-label={`Remove ${member.displayName}`}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* User Search Section */}
          <form onSubmit={handleSearch} className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1668C7] dark:text-[#1682FB]">
                {mode === 'direct'
                  ? 'Find user by Phone, @Username or Email'
                  : 'Add members by Phone, @Username or Email'}
              </span>
              <div className="flex items-center gap-1 bg-[#EFF3F8] dark:bg-[#233245] p-0.5 rounded-full">
                <button
                  type="button"
                  onClick={() => {
                    setSearchBy('phone');
                    setSearchError('');
                    setFoundUser(null);
                    setHasSearched(false);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                    searchBy === 'phone'
                      ? 'bg-[#1682FB] text-white'
                      : 'text-[#4D627B] dark:text-[#9DB2CB]'
                  }`}
                >
                  <Phone className="w-3 h-3" />
                  <span>+91</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchBy('username');
                    setSearchError('');
                    setFoundUser(null);
                    setHasSearched(false);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-0.5 cursor-pointer ${
                    searchBy === 'username'
                      ? 'bg-[#1682FB] text-white'
                      : 'text-[#4D627B] dark:text-[#9DB2CB]'
                  }`}
                >
                  <span>@</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSearchBy('email');
                    setSearchError('');
                    setFoundUser(null);
                    setHasSearched(false);
                  }}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                    searchBy === 'email'
                      ? 'bg-[#1682FB] text-white'
                      : 'text-[#4D627B] dark:text-[#9DB2CB]'
                  }`}
                >
                  <Mail className="w-3 h-3" />
                  <span>Email</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {searchBy === 'phone' ? (
                <div className="flex-1 flex items-center gap-2 bg-[#EFF3F8] dark:bg-[#233245] rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#1682FB]">
                  <span className="text-sm font-semibold text-[#1668C7] dark:text-[#1682FB] shrink-0">
                    +91
                  </span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phoneDigits}
                    onChange={(e) => {
                      setSearchError('');
                      setPhoneDigits(extractIndianTenDigits(e.target.value));
                    }}
                    placeholder="10-digit mobile number"
                    className="w-full bg-transparent text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none tabular-nums"
                  />
                </div>
              ) : searchBy === 'username' ? (
                <div className="flex-1 flex items-center gap-1 bg-[#EFF3F8] dark:bg-[#233245] rounded-xl px-3 py-2.5 focus-within:ring-2 focus-within:ring-[#1682FB]">
                  <span className="text-sm font-semibold text-[#1668C7] dark:text-[#1682FB] shrink-0">
                    @
                  </span>
                  <input
                    type="text"
                    maxLength={24}
                    value={usernameInput}
                    onChange={(e) => {
                      setSearchError('');
                      setUsernameInput(normalizeUsername(e.target.value));
                    }}
                    placeholder="rahul_123"
                    className="w-full bg-transparent text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none"
                  />
                </div>
              ) : (
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => {
                    setSearchError('');
                    setEmailInput(e.target.value);
                  }}
                  placeholder="Enter user's Gmail / Email"
                  className="flex-1 px-3 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-sm text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                />
              )}

              <button
                type="submit"
                disabled={searching}
                className="min-w-[44px] min-h-[44px] px-4 rounded-xl bg-[#3390EC] hover:brightness-110 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
              >
                {searching ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                <span>Find</span>
              </button>
            </div>
          </form>

          {searchError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-xs text-red-600 dark:text-red-400">
              {searchError}
            </div>
          )}

          {foundUser && (
            <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#111B2E] border border-[#1682FB]/30 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <Avatar src={foundUser.photoURL} name={foundUser.displayName} size="md" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                    {foundUser.displayName}
                  </div>
                  <div className="text-xs text-[#657A94] dark:text-[#7C92AD] truncate">
                    {foundUser.about || 'Available'}
                  </div>
                </div>
              </div>

              {mode === 'direct' ? (
                <button
                  type="button"
                  disabled={submitting || foundUser.uid === currentUser.uid}
                  onClick={handleStartDirect}
                  className="px-4 py-2 rounded-full bg-[#3390EC] hover:brightness-110 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  {foundUser.uid === currentUser.uid
                    ? 'You'
                    : submitting
                      ? 'Opening...'
                      : 'Message'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleAddMember(foundUser)}
                  className="px-3.5 py-2 rounded-full bg-[#3390EC] hover:brightness-110 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              )}
            </div>
          )}

          {!foundUser && !searchError && !hasSearched && (
            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#111B2E] text-xs text-[#657A94] dark:text-[#7C92AD] text-center leading-relaxed">
              Enter a registered user&apos;s exact 10-digit +91 mobile number or email address to start a chat or add them to a group.
            </div>
          )}
        </div>

        {mode === 'group' && (
          <div className="px-4 py-3 border-t border-black/10 dark:border-white/10 bg-white dark:bg-[#17212B] shrink-0">
            <button
              type="button"
              disabled={!groupName.trim() || submitting}
              onClick={handleCreateGroupSubmit}
              className="w-full min-h-[46px] py-2.5 rounded-full bg-[#3390EC] hover:brightness-110 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              <span>{submitting ? 'Creating Group...' : 'Create Group'}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
