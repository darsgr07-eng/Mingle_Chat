import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Copy,
  Link2,
  Phone,
  Trash2,
  Video,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  formatDuration,
  formatShortTime,
  MINGLE_ASSISTANT_ID,
  MINGLE_ASSISTANT_NAME,
} from '../lib/seedData';
import type { CallLog, CallType } from '../types/whatsapp';

interface CallContactOption {
  uid: string;
  name: string;
  avatar: string;
  subtitle?: string;
}

interface CallsTabProps {
  currentUid: string;
  calls: CallLog[];
  contacts: CallContactOption[];
  onStartCall: (
    type: CallType,
    target?: { uid: string; name: string; avatar?: string }
  ) => void;
  onClearCalls: () => void;
}

export const CallsTab: React.FC<CallsTabProps> = ({
  currentUid,
  calls,
  contacts,
  onStartCall,
  onClearCalls,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);

  const sortedCalls = useMemo(
    () => [...calls].sort((a, b) => b.createdAtMs - a.createdAtMs),
    [calls]
  );

  const handleCopyCallLink = () => {
    const link = `${window.location.origin}${window.location.pathname}?mingle-call=${Math.random().toString(36).slice(2, 10)}`;
    navigator.clipboard?.writeText(link);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2500);
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#111B21]">
      <header className="min-h-[56px] pt-safe px-4 flex items-center justify-between bg-[#008069] md:bg-white dark:bg-[#202C33] md:dark:bg-[#111B21] text-white md:text-[#111B21] md:dark:text-[#E9EDEF] border-b border-black/5 dark:border-white/10 shrink-0">
        <h1 className="text-xl font-bold tracking-tight">Calls</h1>
        {sortedCalls.length > 0 && (
          <button
            type="button"
            onClick={onClearCalls}
            className="min-w-[44px] min-h-[44px] -mr-2 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            title="Clear call log"
            aria-label="Clear call log"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        )}
      </header>

      <div className="flex-1 overflow-y-auto pb-24 md:pb-6">
        {/* Call Mingle Assistant Card */}
        <div className="px-4 py-4 flex items-center justify-between bg-[#F0F2F5]/70 dark:bg-[#202C33]/60 border-b border-black/5 dark:border-white/5">
          <div className="flex items-center gap-3.5 min-w-0">
            <Avatar name={MINGLE_ASSISTANT_NAME} size="md" isOnline />
            <div className="min-w-0">
              <div className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                {MINGLE_ASSISTANT_NAME}
              </div>
              <div className="text-xs text-[#667781] dark:text-[#8696A0]">
                Ask any question & hear answers aloud
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onStartCall('audio')}
              className="w-10 h-10 rounded-full bg-[#00A884] hover:bg-[#008F72] text-white flex items-center justify-center cursor-pointer"
              aria-label="Voice call MingleWaveChat Assistant"
            >
              <Phone className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onStartCall('video')}
              className="w-10 h-10 rounded-full bg-[#008069] hover:bg-[#006B58] text-white flex items-center justify-center cursor-pointer"
              aria-label="Video call MingleWaveChat Assistant"
            >
              <Video className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Create Call Link */}
        <button
          type="button"
          onClick={handleCopyCallLink}
          className="w-full px-4 py-3.5 flex items-center justify-between hover:bg-[#F5F6F6] dark:hover:bg-[#202C33] border-b border-black/5 dark:border-white/5 text-left cursor-pointer"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-full bg-[#00A884]/15 text-[#008069] dark:text-[#00A884] flex items-center justify-center shrink-0">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                Share MingleWaveChat session link
              </div>
              <div className="text-xs text-[#667781] dark:text-[#8696A0]">
                {copiedLink
                  ? 'Link copied to clipboard'
                  : 'Copy link to open MingleWaveChat'}
              </div>
            </div>
          </div>
          {copiedLink ? (
            <Check className="w-5 h-5 text-[#00A884]" />
          ) : (
            <Copy className="w-4 h-4 text-[#8696A0]" />
          )}
        </button>

        {/* Direct Contacts for Quick Calling */}
        {contacts.length > 0 && (
          <div>
            <div className="px-4 pt-3 pb-1 text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
              Contacts · Voice & Video Calls
            </div>
            {contacts.map((contact) => (
              <div
                key={contact.uid}
                className="px-4 py-3 flex items-center justify-between hover:bg-[#F5F6F6] dark:hover:bg-[#202C33] border-b border-black/5 dark:border-white/5"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Avatar src={contact.avatar} name={contact.name} size="md" />
                  <div className="min-w-0">
                    <div className="text-[15px] font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                      {contact.name}
                    </div>
                    <div className="text-xs text-[#667781] dark:text-[#8696A0] truncate">
                      {contact.subtitle || 'MingleWaveChat user'}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      onStartCall('audio', {
                        uid: contact.uid,
                        name: contact.name,
                        avatar: contact.avatar,
                      })
                    }
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[#008069] dark:text-[#00A884] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    aria-label={`Voice call ${contact.name}`}
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onStartCall('video', {
                        uid: contact.uid,
                        name: contact.name,
                        avatar: contact.avatar,
                      })
                    }
                    className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full text-[#008069] dark:text-[#00A884] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    aria-label={`Video call ${contact.name}`}
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Recent Calls */}
        <div className="px-4 pt-3 pb-1 text-xs font-semibold text-[#667781] dark:text-[#8696A0]">
          Recent calls
        </div>

        {sortedCalls.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <p className="text-sm text-[#667781] dark:text-[#8696A0]">
              No call history yet. Tap a phone or video button above to start a voice or video call.
            </p>
          </div>
        ) : (
          sortedCalls.map((call) => {
            const isOutgoing = call.callerId === currentUid;
            const peerUid = isOutgoing ? call.calleeId : call.callerId;
            const peerName = isOutgoing
              ? call.calleeName
              : call.callerId === MINGLE_ASSISTANT_ID
                ? MINGLE_ASSISTANT_NAME
                : call.callerName;
            const peerAvatar = isOutgoing ? call.calleeAvatar : call.callerAvatar;
            const isMissed = call.status === 'missed' || call.status === 'declined';

            return (
              <div
                key={call.callId}
                className="px-4 py-3 flex items-center justify-between hover:bg-[#F5F6F6] dark:hover:bg-[#202C33]"
              >
                <div className="flex items-center gap-3.5 min-w-0">
                  <Avatar src={peerAvatar} name={peerName} size="md" />
                  <div className="min-w-0">
                    <div
                      className={`text-[15px] font-semibold truncate ${
                        isMissed
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-[#111B21] dark:text-[#E9EDEF]'
                      }`}
                    >
                      {peerName}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[#667781] dark:text-[#8696A0] tabular-nums mt-0.5">
                      {isOutgoing ? (
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#25D366]" />
                      ) : (
                        <ArrowDownLeft
                          className={`w-3.5 h-3.5 ${
                            isMissed ? 'text-red-500' : 'text-[#25D366]'
                          }`}
                        />
                      )}
                      <span>{formatShortTime(call.createdAtMs)}</span>
                      {call.durationSec > 0 && (
                        <>
                          <span>·</span>
                          <span>{formatDuration(call.durationSec)}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onStartCall(
                      call.callType,
                      peerUid === MINGLE_ASSISTANT_ID
                        ? undefined
                        : { uid: peerUid, name: peerName, avatar: peerAvatar }
                    )
                  }
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full text-[#008069] dark:text-[#00A884] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  aria-label={`Call ${peerName}`}
                >
                  {call.callType === 'video' ? (
                    <Video className="w-5 h-5" />
                  ) : (
                    <Phone className="w-5 h-5" />
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
