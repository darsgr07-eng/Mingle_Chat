import React, { useState } from 'react';
import {
  Loader2,
  Phone,
  Search,
  Trash2,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  extractIndianTenDigits,
  isValidIndianTenDigits,
  sanitizeEmailLookupKey,
  sanitizePhoneLookupKey,
} from '../lib/firebase';
import { getResolvedChatTitle, MINGLE_ASSISTANT_ID } from '../lib/seedData';
import type { CallType, ChatThread, UserLookupProfile } from '../types/whatsapp';

interface ChatInfoModalProps {
  currentUid: string;
  chat: ChatThread;
  onClose: () => void;
  onStartCall: (type: CallType) => void;
  onClearChat: () => void;
  onLookupUser?: (lookupKey: string) => Promise<UserLookupProfile | null>;
  onAddGroupMember?: (chat: ChatThread, member: UserLookupProfile) => Promise<void>;
}

export const ChatInfoModal: React.FC<ChatInfoModalProps> = ({
  currentUid,
  chat,
  onClose,
  onStartCall,
  onClearChat,
  onLookupUser,
  onAddGroupMember,
}) => {
  const isAssistant = chat.participantIds.includes(MINGLE_ASSISTANT_ID);
  const resolvedTitle = getResolvedChatTitle(chat, currentUid);
  const isOwner = chat.ownerId === currentUid;

  const [memberQuery, setMemberQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [addError, setAddError] = useState('');
  const [addSuccess, setAddSuccess] = useState('');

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
      setAddSuccess(`${user.displayName} added to group!`);
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to add member.');
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-md bg-white dark:bg-[#202C33] rounded-t-3xl sm:rounded-2xl max-h-[85vh] overflow-y-auto shadow-xl border border-black/10 dark:border-white/10">
        <div className="px-4 py-3 flex items-center justify-between border-b border-black/10 dark:border-white/10">
          <h2 className="text-base font-semibold text-[#111B21] dark:text-[#E9EDEF]">
            {isAssistant
              ? 'Assistant info'
              : chat.type === 'group'
                ? 'Group info'
                : chat.type === 'community'
                  ? 'Community Announcements'
                  : 'Contact info'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[#667781] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 text-center space-y-3">
          <Avatar src={chat.avatar} name={resolvedTitle} size="xl" isOnline={isAssistant} />
          <div>
            <h3 className="text-xl font-bold text-[#111B21] dark:text-[#E9EDEF]">
              {resolvedTitle}
            </h3>
            <p className="text-sm text-[#667781] dark:text-[#8696A0]">
              {isAssistant
                ? 'AI Voice & Q&A Assistant'
                : chat.type === 'group'
                  ? `Group · ${chat.participantIds.length} members`
                  : chat.type === 'community'
                    ? `Community · ${chat.participantIds.length} members`
                    : chat.subtitle || 'MingleWaveChat user'}
            </p>
          </div>

          {(isAssistant || chat.type === 'direct') && (
            <div className="flex justify-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartCall('audio');
                }}
                className="px-5 py-2.5 rounded-2xl bg-[#F0F2F5] dark:bg-[#2A3942] text-[#008069] dark:text-[#00A884] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer"
              >
                <Phone className="w-5 h-5" />
                <span>Voice Call</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onStartCall('video');
                }}
                className="px-5 py-2.5 rounded-2xl bg-[#F0F2F5] dark:bg-[#2A3942] text-[#008069] dark:text-[#00A884] text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer"
              >
                <Video className="w-5 h-5" />
                <span>Video Call</span>
              </button>
            </div>
          )}
        </div>

        <div className="px-5 pb-6 space-y-3">
          <div className="p-3.5 rounded-2xl bg-[#F0F2F5] dark:bg-[#2A3942]">
            <div className="text-xs font-semibold text-[#008069] dark:text-[#00A884]">
              About
            </div>
            <p className="text-sm text-[#111B21] dark:text-[#E9EDEF] mt-1">
              {isAssistant
                ? 'Answers every question across text, photos, voice notes, and live voice or video calls in any language.'
                : chat.subtitle || 'Connected on MingleWaveChat.'}
            </p>
          </div>

          {(chat.type === 'group' || chat.type === 'community') && (
            <div className="p-3.5 rounded-2xl bg-[#F0F2F5] dark:bg-[#2A3942] space-y-2.5">
              <div className="flex items-center justify-between text-xs font-semibold text-[#008069] dark:text-[#00A884]">
                <span className="flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5" />
                  Members ({chat.participantIds.length})
                </span>
              </div>

              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {chat.participantIds.map((pid, idx) => (
                  <div
                    key={pid}
                    className="flex items-center justify-between text-xs text-[#111B21] dark:text-[#E9EDEF] py-1"
                  >
                    <span className="font-medium truncate">
                      {pid === currentUid ? 'You' : chat.participantNames[idx] || 'Member'}
                    </span>
                    {pid === chat.ownerId && (
                      <span className="px-2 py-0.5 rounded-full bg-[#00A884]/15 text-[#008069] dark:text-[#00A884] text-[10px] font-semibold">
                        Admin
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {chat.type === 'group' && isOwner && onLookupUser && onAddGroupMember && (
                <form onSubmit={handleAddMemberByQuery} className="pt-2 border-t border-black/10 dark:border-white/10 space-y-2">
                  <div className="text-[11px] font-medium text-[#54656F] dark:text-[#AEBAC1] flex items-center gap-1">
                    <UserPlus className="w-3.5 h-3.5 text-[#00A884]" />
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
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#202C33] text-xs text-[#111B21] dark:text-[#E9EDEF] focus:outline-none focus:ring-1 focus:ring-[#00A884]"
                    />
                    <button
                      type="submit"
                      disabled={searching || !memberQuery.trim()}
                      className="px-3 py-2 rounded-xl bg-[#00A884] hover:bg-[#008F72] disabled:opacity-50 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                      <span>Add</span>
                    </button>
                  </div>
                  {addError && <p className="text-[11px] text-red-500">{addError}</p>}
                  {addSuccess && <p className="text-[11px] text-[#00A884]">{addSuccess}</p>}
                </form>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              onClearChat();
              onClose();
            }}
            className="w-full px-4 py-3 rounded-2xl bg-red-500/10 text-red-600 dark:text-red-400 text-sm font-medium flex items-center gap-3 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear conversation</span>
          </button>
        </div>
      </div>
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

