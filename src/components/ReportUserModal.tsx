import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  Loader2,
  ShieldAlert,
  X,
} from 'lucide-react';
import {
  REPORT_REASON_OPTIONS,
  type UserReportCategory,
  type UserReportSeverity,
  type UserReportTargetType,
} from '../lib/reportsFirestore';
import { Avatar } from './Avatar';

export interface ReportTargetInfo {
  uid: string;
  name: string;
  avatar?: string;
  type: UserReportTargetType;
  chatId: string;
}

interface ReportUserModalProps {
  target: ReportTargetInfo;
  onSubmit: (payload: {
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
  onClose: () => void;
}

export const ReportUserModal: React.FC<ReportUserModalProps> = ({
  target,
  onSubmit,
  onClose,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<UserReportCategory>('spam');
  const [details, setDetails] = useState('');
  const [blockAndFlag, setBlockAndFlag] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submittedRef, setSubmittedRef] = useState<string | null>(null);

  const selectedOption =
    REPORT_REASON_OPTIONS.find((opt) => opt.id === selectedCategory) ||
    REPORT_REASON_OPTIONS[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');

    const trimmedDetails = details.trim();
    if (selectedCategory === 'other' && trimmedDetails.length < 5) {
      setErrorMsg('Please briefly describe what happened (at least 5 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const result = await onSubmit({
        targetUid: target.uid,
        targetName: target.name,
        targetType: target.type,
        chatId: target.chatId,
        category: selectedOption.id,
        reasonLabel: selectedOption.label,
        severity: selectedOption.defaultSeverity,
        details: trimmedDetails.slice(0, 1500),
        blockAndFlag,
      });
      setSubmittedRef(result?.reportId || 'SUBMITTED');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not submit report. Please check your connection and try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const targetNoun =
    target.type === 'group'
      ? 'group'
      : target.type === 'community'
      ? 'community'
      : 'user';

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[92dvh] rounded-t-[26px] sm:rounded-[26px] bg-white dark:bg-[#111B2E] border border-black/10 dark:border-white/10 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-black/5 dark:border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-rose-500/15 text-rose-500 flex items-center justify-center shrink-0">
              <Flag className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#0B1220] dark:text-white truncate">
                Report {targetNoun}
              </h3>
              <p className="text-xs text-[#657A94] dark:text-[#8DA2C0] truncate">
                Sent directly to Admin Safety Team
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-[#657A94] dark:text-[#8DA2C0] flex items-center justify-center cursor-pointer"
            aria-label="Close report modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {submittedRef ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-1">
              <h4 className="text-lg font-bold text-[#0B1220] dark:text-white">
                Report Sent to Admin
              </h4>
              <p className="text-xs text-[#657A94] dark:text-[#8DA2C0] leading-relaxed">
                Your report about <strong className="text-[#0B1220] dark:text-white">{target.name}</strong>{' '}
                has been delivered to the admin panel for review.
              </p>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-[11px] font-mono text-[#4D627B] dark:text-[#9DB2CB]">
              Ref ID: {submittedRef} · {selectedOption.label}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-[#1682FB] hover:bg-[#0B6FE0] text-white text-sm font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-4">
            {/* Target summary */}
            <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#0B1220] flex items-center gap-3">
              <Avatar src={target.avatar} name={target.name} size="md" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#0B1220] dark:text-white truncate">
                  {target.name}
                </div>
                <div className="text-[11px] text-[#657A94] dark:text-[#8DA2C0] truncate">
                  Select what happened so our admin can take action quickly.
                </div>
              </div>
            </div>

            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-rose-600 dark:text-rose-400 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Reason options */}
            <div className="space-y-2">
              <label className="block text-xs font-bold uppercase tracking-wide text-[#657A94] dark:text-[#8DA2C0]">
                What did this {targetNoun} do?
              </label>
              <div className="space-y-1.5">
                {REPORT_REASON_OPTIONS.map((opt) => {
                  const active = selectedCategory === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(opt.id);
                        setErrorMsg('');
                      }}
                      className={`w-full text-left p-3 rounded-2xl border transition-all cursor-pointer flex items-start gap-3 ${
                        active
                          ? 'bg-[#1682FB]/10 border-[#1682FB] ring-1 ring-[#1682FB]/30'
                          : 'bg-[#F8FAFC] dark:bg-[#0B1220] border-black/5 dark:border-white/[0.06] hover:border-[#1682FB]/40'
                      }`}
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center ${
                          active
                            ? 'border-[#1682FB] bg-[#1682FB]'
                            : 'border-[#8DA2C0]/60'
                        }`}
                      >
                        {active && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0B1220] dark:text-white">
                            {opt.label}
                          </span>
                          <span
                            className={`text-[9.5px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                              opt.defaultSeverity === 'high'
                                ? 'bg-rose-500/15 text-rose-500'
                                : opt.defaultSeverity === 'medium'
                                ? 'bg-amber-500/15 text-amber-500'
                                : 'bg-sky-500/15 text-sky-500'
                            }`}
                          >
                            {opt.defaultSeverity}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#657A94] dark:text-[#8DA2C0] mt-0.5 leading-snug">
                          {opt.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Description textarea */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold text-[#0B1220] dark:text-white">
                  Explain what happened{' '}
                  {selectedCategory === 'other' ? (
                    <span className="text-rose-500">*</span>
                  ) : (
                    <span className="font-normal text-[#657A94] dark:text-[#8DA2C0]">
                      (Recommended)
                    </span>
                  )}
                </label>
                <span className="text-[10.5px] tabular-nums text-[#657A94] dark:text-[#8DA2C0]">
                  {details.length}/1500
                </span>
              </div>
              <textarea
                rows={3}
                maxLength={1500}
                value={details}
                onChange={(e) => {
                  setDetails(e.target.value);
                  setErrorMsg('');
                }}
                placeholder="Write details about what this person said, sent, or did..."
                className="w-full px-3.5 py-2.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#0B1220] border border-black/10 dark:border-white/10 text-sm text-[#0B1220] dark:text-white placeholder:text-[#8DA2C0] focus:outline-none focus:border-[#1682FB] resize-none"
              />
            </div>

            {/* Flag/auto-block option */}
            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#0B1220] cursor-pointer">
              <input
                type="checkbox"
                checked={blockAndFlag}
                onChange={(e) => setBlockAndFlag(e.target.checked)}
                className="mt-0.5 accent-[#1682FB] cursor-pointer"
              />
              <div className="text-xs text-[#4D627B] dark:text-[#C5D3E8] leading-snug">
                <span className="font-semibold text-[#0B1220] dark:text-white block">
                  Also flag & auto-block calls on this device
                </span>
                Declines future incoming calls from this {targetNoun} automatically when Spam Protection is enabled.
              </div>
            </label>

            <div className="flex items-center gap-2 text-[11px] text-[#657A94] dark:text-[#8DA2C0]">
              <ShieldAlert className="w-3.5 h-3.5 text-[#1682FB] shrink-0" />
              <span>Your identity is kept confidential and only visible to the admin.</span>
            </div>

            {/* Action buttons */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#0B1220] text-[#0B1220] dark:text-white text-sm font-semibold hover:brightness-95 dark:hover:brightness-125 cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 hover:bg-rose-600 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 shadow-sm"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending...</span>
                  </>
                ) : (
                  <>
                    <Flag className="w-4 h-4" />
                    <span>Submit Report</span>
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
