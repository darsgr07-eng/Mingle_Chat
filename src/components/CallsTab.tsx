import React, { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Ban,
  CalendarClock,
  Check,
  Copy,
  Crown,
  Delete,
  Download,
  FileText,
  Ghost,
  Link2,
  Loader2,
  Mic,
  Phone,
  Plus,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import {
  apiFetch,
  isStaticMissingBackendResponse,
  markStaticBackendMissing,
  shouldBypassMissingBackend,
} from '../lib/api';
import {
  generateGeminiSummarizeCall,
  generateGeminiTranscribe,
  getStoredGeminiApiKey,
} from '../lib/geminiClient';
import {
  assessPhoneSpamRisk,
  getPlanSpecById,
  hasPremiumFeature,
  type CallRecordingItem,
  type MingleFeatureState,
} from '../lib/features';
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
  features: MingleFeatureState;
  onUpdateFeatures: (updater: (prev: MingleFeatureState) => MingleFeatureState) => void;
  onStartCall: (
    type: CallType,
    target?: { uid: string; name: string; avatar?: string },
    opts?: { ghost?: boolean }
  ) => void;
  onTriggerAiCallMe: () => void;
  onOpenPremium: () => void;
  onClearCalls: () => void;
}

export const CallsTab: React.FC<CallsTabProps> = ({
  currentUid,
  calls,
  contacts,
  features,
  onUpdateFeatures,
  onStartCall,
  onTriggerAiCallMe,
  onOpenPremium,
  onClearCalls,
}) => {
  const [subView, setSubView] = useState<'recent' | 'dialer' | 'spam' | 'recordings' | 'schedule'>('recent');
  const [copiedLink, setCopiedLink] = useState(false);

  // Smart Dialer state
  const [dialDigits, setDialDigits] = useState('');

  // Spam / Block List state
  const [blockPhone, setBlockPhone] = useState('');
  const [blockLabel, setBlockLabel] = useState('');
  const [blockReason, setBlockReason] = useState<'spam' | 'scam' | 'telemarketer' | 'manual'>('spam');

  // Schedule Call state
  const [schedTitle, setSchedTitle] = useState('');
  const [schedPeer, setSchedPeer] = useState('');
  const [schedTime, setSchedTime] = useState('');
  const [schedType, setSchedType] = useState<CallType>('video');

  // Recordings transcription / summary state
  const [busyRecId, setBusyRecId] = useState<string | null>(null);
  const [recNotice, setRecNotice] = useState('');

  const sortedCalls = useMemo(
    () => [...calls].sort((a, b) => b.createdAtMs - a.createdAtMs),
    [calls]
  );

  const dialRisk = useMemo(
    () => assessPhoneSpamRisk(dialDigits, features.blockedNumbers),
    [dialDigits, features.blockedNumbers]
  );

  const matchedContacts = useMemo(() => {
    const q = dialDigits.trim().toLowerCase();
    if (!q) return [];
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.subtitle || '').toLowerCase().includes(q)
    );
  }, [contacts, dialDigits]);

  const handleCopyCallLink = (customUrl?: string) => {
    const link =
      customUrl ||
      `${window.location.origin}${window.location.pathname}?mingle-call=${Math.random().toString(36).slice(2, 10)}`;
    navigator.clipboard?.writeText(link);
    if (!customUrl) {
      onUpdateFeatures((prev) => ({
        ...prev,
        callLinks: [
          {
            id: `cl_${Date.now()}`,
            label: `Call Room ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`,
            url: link,
            createdAtMs: Date.now(),
          },
          ...prev.callLinks.slice(0, 9),
        ],
      }));
    }
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2500);
  };

  const handleAddBlockedNumber = (e: React.FormEvent) => {
    e.preventDefault();
    if (!blockPhone.trim()) return;
    const digits = blockPhone.trim();
    onUpdateFeatures((prev) => ({
      ...prev,
      blockedNumbers: [
        {
          id: `blk_${Date.now()}`,
          phone: digits,
          label: blockLabel.trim() || 'Blocked Caller',
          reason: blockReason,
          addedAtMs: Date.now(),
        },
        ...prev.blockedNumbers,
      ],
    }));
    setBlockPhone('');
    setBlockLabel('');
  };

  const handleScheduleCall = (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedTitle.trim() || !schedTime) return;
    const targetMs = new Date(schedTime).getTime();
    if (!Number.isFinite(targetMs)) return;
    const link = `${window.location.origin}${window.location.pathname}?mingle-call=${Math.random().toString(36).slice(2, 10)}`;
    onUpdateFeatures((prev) => ({
      ...prev,
      scheduledCalls: [
        {
          id: `sc_${Date.now()}`,
          title: schedTitle.trim().slice(0, 80),
          peerName: schedPeer.trim() || 'Group / Contacts',
          callType: schedType,
          scheduledForMs: targetMs,
          link,
          createdAtMs: Date.now(),
        },
        ...prev.scheduledCalls,
      ],
    }));
    setSchedTitle('');
    setSchedPeer('');
    setSchedTime('');
  };

  const handleTranscribeSavedRec = async (rec: CallRecordingItem) => {
    if (!rec.audioDataUrl) {
      setRecNotice('This recording audio exceeds browser cache limit — please download the audio.');
      return;
    }
    setBusyRecId(rec.id);
    setRecNotice('');
    try {
      let transcript = '';
      if (!shouldBypassMissingBackend()) {
        const res = await apiFetch('/api/ai/transcribe', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ audioDataUrl: rec.audioDataUrl }),
        });
        const raw = await res.text();
        const data = (() => {
          try {
            return JSON.parse(raw) as { transcript?: string; error?: string };
          } catch {
            return {};
          }
        })();
        if (res.ok && data.transcript) {
          transcript = data.transcript;
        } else if (isStaticMissingBackendResponse(res, raw)) {
          markStaticBackendMissing();
          if (getStoredGeminiApiKey()) {
            transcript = await generateGeminiTranscribe(rec.audioDataUrl);
          }
        } else {
          setRecNotice(data.error || 'Transcription failed.');
          return;
        }
      } else if (getStoredGeminiApiKey()) {
        transcript = await generateGeminiTranscribe(rec.audioDataUrl);
      } else {
        setRecNotice('Gemini AI is not configured yet. Ask the app admin to set the Gemini API key in Admin Panel → System & Ops.');
        return;
      }

      if (!transcript) {
        setRecNotice('Transcription failed.');
        return;
      }
      onUpdateFeatures((prev) => ({
        ...prev,
        callRecordings: prev.callRecordings.map((r) =>
          r.id === rec.id ? { ...r, transcript } : r
        ),
      }));
    } catch (err) {
      setRecNotice(err instanceof Error ? err.message : 'Network error while transcribing.');
    } finally {
      setBusyRecId(null);
    }
  };

  const handleSummarizeSavedRec = async (rec: CallRecordingItem) => {
    if (!hasPremiumFeature(features, 'aiCallSummaries')) {
      onOpenPremium();
      return;
    }
    if (!rec.transcript) {
      setRecNotice('Please tap "Transcribe" first to convert the recording into text.');
      return;
    }
    setBusyRecId(rec.id);
    setRecNotice('');
    try {
      let summary = '';
      if (!shouldBypassMissingBackend()) {
        const res = await apiFetch('/api/ai/summarize-call', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            transcript: rec.transcript,
            peerName: rec.peerName,
            durationSec: rec.durationSec,
          }),
        });
        const raw = await res.text();
        const data = (() => {
          try {
            return JSON.parse(raw) as { summary?: string; error?: string };
          } catch {
            return {};
          }
        })();
        if (res.ok && data.summary) {
          summary = data.summary;
        } else if (isStaticMissingBackendResponse(res, raw)) {
          markStaticBackendMissing();
          if (getStoredGeminiApiKey()) {
            summary = await generateGeminiSummarizeCall({
              transcript: rec.transcript,
              peerName: rec.peerName,
              durationSec: rec.durationSec,
            });
          }
        } else {
          setRecNotice(data.error || 'AI summary failed.');
          return;
        }
      } else if (getStoredGeminiApiKey()) {
        summary = await generateGeminiSummarizeCall({
          transcript: rec.transcript,
          peerName: rec.peerName,
          durationSec: rec.durationSec,
        });
      } else {
        setRecNotice('Gemini AI is not configured yet. Ask the app admin to set the Gemini API key in Admin Panel → System & Ops.');
        return;
      }

      if (!summary) {
        setRecNotice('AI summary failed.');
        return;
      }
      onUpdateFeatures((prev) => ({
        ...prev,
        callRecordings: prev.callRecordings.map((r) =>
          r.id === rec.id ? { ...r, summary } : r
        ),
      }));
    } catch (err) {
      setRecNotice(err instanceof Error ? err.message : 'Network error while summarizing.');
    } finally {
      setBusyRecId(null);
    }
  };

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#0B1220]">
      <header className="min-h-[56px] pt-safe px-4 flex items-center justify-between bg-[#1668C7] md:bg-white dark:bg-[#17212B] md:dark:bg-[#0B1220] text-white md:text-[#0B1220] md:dark:text-[#EEF4FC] border-b border-black/5 dark:border-white/10 shrink-0">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-bold tracking-tight">Calls</h1>
          {features.isPremium && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 text-amber-300 md:text-amber-600 md:dark:text-amber-300 text-[10px] font-bold">
              <Crown className="w-3 h-3" />
              <span>{getPlanSpecById(features.premiumPlanId)?.badge || 'PRO'}</span>
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onOpenPremium}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
            title="Premium Protection & Ghost Call"
            aria-label="Premium Protection"
          >
            <Crown className="w-5 h-5 text-amber-300 md:text-amber-500" />
          </button>
          {sortedCalls.length > 0 && subView === 'recent' && (
            <button
              type="button"
              onClick={onClearCalls}
              className="min-w-[40px] min-h-[40px] -mr-2 flex items-center justify-center rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              title="Clear call log"
              aria-label="Clear call log"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          )}
        </div>
      </header>

      {/* Sub-navigation Chips */}
      <div className="px-3 py-2 flex items-center gap-1.5 overflow-x-auto border-b border-black/5 dark:border-white/10 shrink-0">
        {(
          [
            { id: 'recent', label: 'Recent' },
            { id: 'dialer', label: 'Dialer' },
            { id: 'spam', label: `Spam (${features.blockedNumbers.length})` },
            { id: 'recordings', label: `Rec (${features.callRecordings.length})` },
            { id: 'schedule', label: 'Schedule' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubView(tab.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 cursor-pointer transition-colors ${
              subView === tab.id
                ? 'bg-[#1682FB] text-white'
                : 'bg-[#EFF3F8] dark:bg-[#17212B] text-[#4D627B] dark:text-[#9DB2CB]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto pb-24 md:pb-6">
        {subView === 'recent' && (
          <>
            {/* AI Call Me & Assistant Card */}
            <div className="px-4 py-3.5 bg-[#EFF3F8]/75 dark:bg-[#17212B]/65 border-b border-black/5 dark:border-white/5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar name={MINGLE_ASSISTANT_NAME} size="md" isOnline />
                  <div className="min-w-0">
                    <div className="text-[14.5px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                      {MINGLE_ASSISTANT_NAME}
                    </div>
                    <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                      AI will call you & talk live
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onStartCall('audio')}
                    className="w-9 h-9 rounded-full bg-[#1682FB] hover:bg-[#008F72] text-white flex items-center justify-center cursor-pointer"
                    aria-label="Voice call AI Assistant"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartCall('video')}
                    className="w-9 h-9 rounded-full bg-[#1668C7] hover:bg-[#006B58] text-white flex items-center justify-center cursor-pointer"
                    aria-label="Video call AI Assistant"
                  >
                    <Video className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={onTriggerAiCallMe}
                className="w-full py-2 rounded-xl bg-[#1682FB]/15 hover:bg-[#1682FB]/25 text-[#1668C7] dark:text-[#2AABEE] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Have AI Call Me Now (Ring & Talk)</span>
              </button>
            </div>

            {/* Ghost Call Bar */}
            <div className="px-4 py-2.5 flex items-center justify-between border-b border-black/5 dark:border-white/5 bg-amber-500/5">
              <div className="flex items-center gap-2.5 text-xs">
                <Ghost className="w-4 h-4 text-amber-500" />
                <span className="font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                  Ghost Call (Anonymous)
                </span>
                {!hasPremiumFeature(features, 'ghostCall') && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400/20 text-amber-600 dark:text-amber-300 text-[9.5px] font-bold">
                    Privacy Pro+
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!hasPremiumFeature(features, 'ghostCall')) {
                    onOpenPremium();
                    return;
                  }
                  onUpdateFeatures((prev) => ({
                    ...prev,
                    ghostCallEnabled: !prev.ghostCallEnabled,
                  }));
                }}
                className={`px-3 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                  hasPremiumFeature(features, 'ghostCall') && features.ghostCallEnabled
                    ? 'bg-amber-500 text-white'
                    : 'bg-[#EFF3F8] dark:bg-[#233245] text-[#4D627B] dark:text-[#9DB2CB]'
                }`}
              >
                {hasPremiumFeature(features, 'ghostCall')
                  ? features.ghostCallEnabled
                    ? 'ON'
                    : 'OFF'
                  : 'Unlock'}
              </button>
            </div>

            {/* Create Call Link */}
            <button
              type="button"
              onClick={() => handleCopyCallLink()}
              className="w-full px-4 py-3 flex items-center justify-between hover:bg-[#EDF2F8] dark:hover:bg-[#17212B] border-b border-black/5 dark:border-white/5 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#1682FB] flex items-center justify-center shrink-0">
                  <Link2 className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                    Create Call Link
                  </div>
                  <div className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                    {copiedLink ? 'Call link copied!' : 'Share a link to join voice or video call'}
                  </div>
                </div>
              </div>
              {copiedLink ? (
                <Check className="w-5 h-5 text-[#1682FB]" />
              ) : (
                <Copy className="w-4 h-4 text-[#7C92AD]" />
              )}
            </button>

            {/* Contacts */}
            {contacts.length > 0 && (
              <div>
                <div className="px-4 pt-3 pb-1 text-xs font-semibold text-[#657A94] dark:text-[#7C92AD]">
                  Contacts · Voice & Video Calls
                </div>
                {contacts.map((contact) => (
                  <div
                    key={contact.uid}
                    className="px-4 py-2.5 flex items-center justify-between hover:bg-[#EDF2F8] dark:hover:bg-[#17212B] border-b border-black/5 dark:border-white/5"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={contact.avatar} name={contact.name} size="md" />
                      <div className="min-w-0">
                        <div className="text-[14.5px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                          {contact.name}
                        </div>
                        <div className="text-xs text-[#657A94] dark:text-[#7C92AD] truncate">
                          {contact.subtitle || 'MingleWaveChat user'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onStartCall(
                            'audio',
                            { uid: contact.uid, name: contact.name, avatar: contact.avatar },
                            { ghost: hasPremiumFeature(features, 'ghostCall') && features.ghostCallEnabled }
                          )
                        }
                        className="w-10 h-10 flex items-center justify-center rounded-full text-[#1668C7] dark:text-[#1682FB] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        aria-label={`Voice call ${contact.name}`}
                      >
                        <Phone className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onStartCall(
                            'video',
                            { uid: contact.uid, name: contact.name, avatar: contact.avatar },
                            { ghost: hasPremiumFeature(features, 'ghostCall') && features.ghostCallEnabled }
                          )
                        }
                        className="w-10 h-10 flex items-center justify-center rounded-full text-[#1668C7] dark:text-[#1682FB] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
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
            <div className="px-4 pt-3 pb-1 text-xs font-semibold text-[#657A94] dark:text-[#7C92AD]">
              Recent calls
            </div>

            {sortedCalls.length === 0 ? (
              <div className="py-10 px-6 text-center">
                <p className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                  No call history yet. Try Smart Dialer or call AI Assistant above!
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
                const isAnonIncoming = Boolean(!isOutgoing && call.isAnonymous);
                const subLabel = isAnonIncoming
                  ? `${call.callerLabel || peerName} · Number Hidden`
                  : !isOutgoing && call.hideNumber
                    ? 'Number Hidden'
                    : !isOutgoing && call.callerPhone
                      ? call.callerPhone
                      : '';

                return (
                  <div
                    key={call.callId}
                    className="px-4 py-3 flex items-center justify-between hover:bg-[#EDF2F8] dark:hover:bg-[#17212B]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Avatar src={peerAvatar} name={peerName} size="md" />
                      <div className="min-w-0">
                        <div
                          className={`text-[14.5px] font-semibold truncate flex items-center gap-1.5 ${
                            isMissed
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-[#0B1220] dark:text-[#EEF4FC]'
                          }`}
                        >
                          <span className="truncate">{peerName}</span>
                          {isAnonIncoming && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[9.5px] font-bold uppercase shrink-0">
                              Anon
                            </span>
                          )}
                        </div>
                        {subLabel && (
                          <div className="text-[11px] text-[#4D627B] dark:text-[#8FA3BF] truncate">
                            {subLabel}
                          </div>
                        )}
                        <div className="flex items-center gap-1.5 text-xs text-[#657A94] dark:text-[#7C92AD] tabular-nums mt-0.5">
                          {isOutgoing ? (
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#2AABEE]" />
                          ) : (
                            <ArrowDownLeft
                              className={`w-3.5 h-3.5 ${
                                isMissed ? 'text-red-500' : 'text-[#2AABEE]'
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

                    {isAnonIncoming ? (
                      <span
                        className="w-10 h-10 flex items-center justify-center rounded-full text-amber-500/70"
                        title="Anonymous caller — callback disabled to protect privacy"
                      >
                        <Ghost className="w-4 h-4" />
                      </span>
                    ) : (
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
                        className="w-10 h-10 flex items-center justify-center rounded-full text-[#1668C7] dark:text-[#1682FB] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        aria-label={`Call ${peerName}`}
                      >
                        {call.callType === 'video' ? (
                          <Video className="w-5 h-5" />
                        ) : (
                          <Phone className="w-5 h-5" />
                        )}
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </>
        )}

        {/* Smart Dialer (Truecaller-style, Free) */}
        {subView === 'dialer' && (
          <div className="p-4 space-y-4">
            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] text-center space-y-2">
              <div className="text-2xl font-bold tracking-wider text-[#0B1220] dark:text-[#EEF4FC] tabular-nums min-h-[36px]">
                {dialDigits || '+91 ...'}
              </div>
              {dialDigits && (
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold ${
                    dialRisk.risk === 'blocked'
                      ? 'bg-red-500/20 text-red-600 dark:text-red-400'
                      : dialRisk.risk === 'suspicious'
                        ? 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        : 'bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE]'
                  }`}
                >
                  {dialRisk.risk === 'blocked' || dialRisk.risk === 'suspicious' ? (
                    <ShieldAlert className="w-3.5 h-3.5" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>
                    {dialRisk.label} ({dialRisk.score}% risk)
                  </span>
                </div>
              )}
            </div>

            {matchedContacts.length > 0 && (
              <div className="space-y-1">
                {matchedContacts.slice(0, 3).map((c) => (
                  <button
                    key={c.uid}
                    type="button"
                    onClick={() =>
                      onStartCall('audio', { uid: c.uid, name: c.name, avatar: c.avatar })
                    }
                    className="w-full p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between cursor-pointer"
                  >
                    <span className="text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                      {c.name}
                    </span>
                    <Phone className="w-4 h-4 text-[#1682FB]" />
                  </button>
                ))}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2.5 max-w-[260px] mx-auto">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', '+', '0', '#'].map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setDialDigits((d) => (d + k).slice(0, 15))}
                  className="h-14 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] hover:bg-[#E4E7EA] dark:hover:bg-[#233245] text-xl font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer active:scale-95 transition-transform"
                >
                  {k}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-center gap-4 pt-1">
              <button
                type="button"
                onClick={() => {
                  if (!dialDigits.trim()) return;
                  onUpdateFeatures((prev) => ({
                    ...prev,
                    blockedNumbers: [
                      {
                        id: `blk_${Date.now()}`,
                        phone: dialDigits.trim(),
                        label: 'Reported Spam',
                        reason: 'spam',
                        addedAtMs: Date.now(),
                      },
                      ...prev.blockedNumbers,
                    ],
                  }));
                  setSubView('spam');
                }}
                disabled={!dialDigits.trim()}
                className="w-12 h-12 rounded-full bg-red-500/15 text-red-600 dark:text-red-400 disabled:opacity-40 flex items-center justify-center cursor-pointer"
                title="Block / Report Spam"
              >
                <Ban className="w-5 h-5" />
              </button>
              <a
                href={dialDigits ? `tel:${dialDigits}` : undefined}
                onClick={(e) => {
                  if (!dialDigits) e.preventDefault();
                }}
                className="w-14 h-14 rounded-full bg-[#1682FB] hover:bg-[#008F72] text-white flex items-center justify-center shadow-lg"
                aria-label="Dial number"
              >
                <Phone className="w-6 h-6" />
              </a>
              <button
                type="button"
                onClick={() => setDialDigits((d) => d.slice(0, -1))}
                className="w-12 h-12 rounded-full bg-[#EFF3F8] dark:bg-[#17212B] text-[#0B1220] dark:text-[#EEF4FC] flex items-center justify-center cursor-pointer"
                aria-label="Backspace"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>
          </div>
        )}

        {/* Spam Protection & Block List */}
        {subView === 'spam' && (
          <div className="p-4 space-y-4">
            <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                  <Shield className="w-4 h-4 text-[#1682FB]" />
                  <span>Truecaller-Style Spam Shield</span>
                </div>
                <input
                  type="checkbox"
                  checked={features.autoBlockSpam}
                  onChange={(e) =>
                    onUpdateFeatures((prev) => ({
                      ...prev,
                      autoBlockSpam: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#1682FB]"
                />
              </div>
              <label className="flex items-center justify-between text-xs text-[#4D627B] dark:text-[#9DB2CB] cursor-pointer">
                <span>Silence unknown callers</span>
                <input
                  type="checkbox"
                  checked={features.silenceUnknownCallers}
                  onChange={(e) =>
                    onUpdateFeatures((prev) => ({
                      ...prev,
                      silenceUnknownCallers: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#1682FB]"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-[#4D627B] dark:text-[#9DB2CB] cursor-pointer">
                <span>Loud announce caller name</span>
                <input
                  type="checkbox"
                  checked={features.announceCallerName}
                  onChange={(e) =>
                    onUpdateFeatures((prev) => ({
                      ...prev,
                      announceCallerName: e.target.checked,
                    }))
                  }
                  className="w-4 h-4 accent-[#1682FB]"
                />
              </label>
            </div>

            <form onSubmit={handleAddBlockedNumber} className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
              <div className="text-xs font-bold text-[#1668C7] dark:text-[#1682FB]">
                Block & Report Number
              </div>
              <input
                type="tel"
                value={blockPhone}
                onChange={(e) => setBlockPhone(e.target.value)}
                placeholder="+91 Phone number"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={blockLabel}
                  onChange={(e) => setBlockLabel(e.target.value)}
                  placeholder="Caller label (e.g. Loan Scam)"
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs focus:outline-none"
                />
                <select
                  value={blockReason}
                  onChange={(e) => setBlockReason(e.target.value as typeof blockReason)}
                  className="px-2 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                >
                  <option value="spam">Spam</option>
                  <option value="scam">Scam</option>
                  <option value="telemarketer">Promo</option>
                  <option value="manual">Manual</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-full bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                Add to Block List
              </button>
            </form>

            <div className="space-y-2">
              {features.blockedNumbers.length === 0 ? (
                <p className="text-xs text-center text-[#657A94] dark:text-[#7C92AD] py-4">
                  No blocked numbers yet.
                </p>
              ) : (
                features.blockedNumbers.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                        {item.phone} · <span className="text-red-500">{item.reason.toUpperCase()}</span>
                      </div>
                      <div className="text-[11px] text-[#657A94] dark:text-[#7C92AD]">
                        {item.label}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateFeatures((prev) => ({
                          ...prev,
                          blockedNumbers: prev.blockedNumbers.filter((b) => b.id !== item.id),
                        }))
                      }
                      className="p-1.5 text-[#657A94] hover:text-red-500 cursor-pointer"
                      aria-label="Unblock"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Call Recordings, Transcription & AI Summaries */}
        {subView === 'recordings' && (
          <div className="p-4 space-y-3">
            {recNotice && (
              <div className="p-2.5 rounded-xl bg-amber-500/15 text-xs text-amber-700 dark:text-amber-300">
                {recNotice}
              </div>
            )}
            {features.callRecordings.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <Mic className="w-8 h-8 mx-auto text-[#1682FB]/70" />
                <p className="text-xs text-[#657A94] dark:text-[#7C92AD]">
                  No call recordings yet. During any call, tap the <strong>Rec</strong> button to record, transcribe, and summarize!
                </p>
              </div>
            ) : (
              features.callRecordings.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-sm font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                        {rec.peerName}
                      </div>
                      <div className="text-[11px] text-[#657A94] dark:text-[#7C92AD] tabular-nums">
                        {rec.callType} · {formatDuration(rec.durationSec)} · {formatShortTime(rec.createdAtMs)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateFeatures((prev) => ({
                          ...prev,
                          callRecordings: prev.callRecordings.filter((r) => r.id !== rec.id),
                        }))
                      }
                      className="p-1.5 text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  {rec.audioDataUrl && (
                    <audio controls src={rec.audioDataUrl} className="w-full h-8" />
                  )}
                  <div className="flex flex-wrap gap-1.5">
                    {rec.audioDataUrl && (
                      <a
                        href={rec.audioDataUrl}
                        download={`mingle-rec-${rec.id}.webm`}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-[11px] font-semibold inline-flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={busyRecId === rec.id}
                      onClick={() => void handleTranscribeSavedRec(rec)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#1682FB] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {busyRecId === rec.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                      <span>Transcribe</span>
                    </button>
                    <button
                      type="button"
                      disabled={busyRecId === rec.id}
                      onClick={() => void handleSummarizeSavedRec(rec)}
                      className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 text-amber-700 dark:text-amber-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Crown className="w-3.5 h-3.5" />
                      <span>AI Summary</span>
                    </button>
                  </div>
                  {rec.transcript && (
                    <p className="text-[11.5px] p-2 rounded-lg bg-white/80 dark:bg-black/25 text-[#0B1220] dark:text-[#EEF4FC]">
                      <strong>Transcript:</strong> {rec.transcript}
                    </p>
                  )}
                  {rec.summary && (
                    <p className="text-[11.5px] p-2 rounded-lg bg-amber-500/10 border border-amber-400/25 text-[#0B1220] dark:text-amber-100 whitespace-pre-wrap">
                      <strong>AI Summary:</strong> {rec.summary}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* Schedule Calls & Saved Call Links */}
        {subView === 'schedule' && (
          <div className="p-4 space-y-4">
            <form onSubmit={handleScheduleCall} className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
              <div className="text-xs font-bold text-[#1668C7] dark:text-[#1682FB] flex items-center gap-1.5">
                <CalendarClock className="w-4 h-4" />
                <span>Schedule a Call</span>
              </div>
              <input
                type="text"
                required
                value={schedTitle}
                onChange={(e) => setSchedTitle(e.target.value)}
                placeholder="Call title (e.g. Family Sync)"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs focus:outline-none"
              />
              <input
                type="text"
                value={schedPeer}
                onChange={(e) => setSchedPeer(e.target.value)}
                placeholder="With whom? (optional)"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs focus:outline-none"
              />
              <div className="flex gap-2">
                <input
                  type="datetime-local"
                  required
                  value={schedTime}
                  onChange={(e) => setSchedTime(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs focus:outline-none"
                />
                <select
                  value={schedType}
                  onChange={(e) => setSchedType(e.target.value as CallType)}
                  className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                >
                  <option value="video">Video</option>
                  <option value="audio">Voice</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-full bg-[#1682FB] text-white text-xs font-semibold flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Schedule & Generate Link</span>
              </button>
            </form>

            {features.scheduledCalls.map((sc) => (
              <div
                key={sc.id}
                className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                    {sc.title} ({sc.callType})
                  </div>
                  <div className="text-[11px] text-[#657A94] dark:text-[#7C92AD]">
                    {new Date(sc.scheduledForMs).toLocaleString()} · {sc.peerName}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleCopyCallLink(sc.link)}
                    className="p-2 rounded-lg bg-white dark:bg-[#233245] text-[#1682FB] cursor-pointer"
                    aria-label="Copy invite link"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateFeatures((prev) => ({
                        ...prev,
                        scheduledCalls: prev.scheduledCalls.filter((x) => x.id !== sc.id),
                      }))
                    }
                    className="p-2 text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}

            {features.callLinks.length > 0 && (
              <div className="space-y-2 pt-2">
                <div className="text-xs font-bold text-[#657A94] dark:text-[#7C92AD]">
                  Saved Call Links
                </div>
                {features.callLinks.map((cl) => (
                  <div
                    key={cl.id}
                    className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="truncate text-[#0B1220] dark:text-[#EEF4FC]">{cl.label}</span>
                    <button
                      type="button"
                      onClick={() => handleCopyCallLink(cl.url)}
                      className="px-2.5 py-1 rounded-lg bg-[#1682FB] text-white text-[10.5px] font-semibold cursor-pointer"
                    >
                      Copy
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
