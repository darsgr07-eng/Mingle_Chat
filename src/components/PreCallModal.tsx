import React, { useState } from 'react';
import {
  Crown,
  EyeOff,
  Ghost,
  Lock,
  Phone,
  ShieldCheck,
  UserRound,
  Video,
  X,
} from 'lucide-react';
import { Avatar } from './Avatar';
import type { CallType } from '../types/whatsapp';

interface PreCallModalProps {
  callType: CallType;
  targetName: string;
  targetAvatar?: string;
  defaultDisplayName: string;
  canUseGhostCall: boolean;
  canHideNumber: boolean;
  initialGhost: boolean;
  initialAlias: string;
  initialHideNumber: boolean;
  onConfirm: (opts: {
    callType: CallType;
    ghost: boolean;
    callerNameOverride: string;
    hideNumber: boolean;
    saveDefaults: boolean;
  }) => void;
  onOpenPremium: () => void;
  onClose: () => void;
}

const ALIAS_PRESETS = [
  'Anonymous Caller',
  'Private User',
  'Unknown Number',
  'Hidden Identity',
];

export const PreCallModal: React.FC<PreCallModalProps> = ({
  callType: initialCallType,
  targetName,
  targetAvatar,
  defaultDisplayName,
  canUseGhostCall,
  canHideNumber,
  initialGhost,
  initialAlias,
  initialHideNumber,
  onConfirm,
  onOpenPremium,
  onClose,
}) => {
  const [selectedType, setSelectedType] = useState<CallType>(initialCallType);
  const [isGhost, setIsGhost] = useState<boolean>(canUseGhostCall && initialGhost);
  const [customName, setCustomName] = useState<string>(
    initialAlias || 'Anonymous Caller'
  );
  const [hideNumber, setHideNumber] = useState<boolean>(
    canHideNumber && initialHideNumber
  );
  const [saveDefaults, setSaveDefaults] = useState<boolean>(true);

  const handleLaunch = () => {
    const trimmed = customName.trim().slice(0, 60);
    onConfirm({
      callType: selectedType,
      ghost: isGhost && canUseGhostCall,
      callerNameOverride:
        isGhost && canUseGhostCall
          ? trimmed || 'Anonymous Caller'
          : trimmed || defaultDisplayName || 'User',
      hideNumber: hideNumber && canHideNumber,
      saveDefaults,
    });
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0B1220] text-[#0B1220] dark:text-[#EEF4FC] border border-black/10 dark:border-white/10 shadow-2xl overflow-hidden">
        {/* Header */}
        <div
          className={`px-5 py-4 flex items-center justify-between border-b border-black/10 dark:border-white/10 ${
            isGhost
              ? 'bg-gradient-to-r from-[#1A1625] via-[#241C33] to-[#1A1625] text-white'
              : 'bg-gradient-to-r from-[#1668C7] to-[#1682FB] text-white'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <Avatar src={targetAvatar} name={targetName} size="sm" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm font-bold truncate">Call Options</h2>
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-amber-400/25 text-amber-200 text-[9.5px] font-bold uppercase">
                  <Crown className="w-2.5 h-2.5" />
                  <span>PRO</span>
                </span>
              </div>
              <p className="text-xs text-white/80 truncate">{targetName}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Close call options"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Audio vs Video Switch */}
          <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
            <button
              type="button"
              onClick={() => setSelectedType('audio')}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                selectedType === 'audio'
                  ? 'bg-white dark:bg-[#233245] text-[#1668C7] dark:text-[#2AABEE] shadow-xs'
                  : 'text-[#4D627B] dark:text-[#7C92AD]'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Voice Call</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedType('video')}
              className={`py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                selectedType === 'video'
                  ? 'bg-white dark:bg-[#233245] text-[#1668C7] dark:text-[#2AABEE] shadow-xs'
                  : 'text-[#4D627B] dark:text-[#7C92AD]'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Video Call</span>
            </button>
          </div>

          {/* Call Mode: Normal vs Ghost / Anonymous */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#657A94] dark:text-[#7C92AD]">
              Choose Call Mode
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setIsGhost(false)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  !isGhost
                    ? 'border-[#1682FB] bg-[#1682FB]/10 ring-1 ring-[#1682FB]/30'
                    : 'border-black/10 dark:border-white/10 bg-[#F4F7FB] dark:bg-[#111B2E] hover:border-[#1682FB]/40'
                }`}
              >
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <ShieldCheck className="w-4 h-4 text-[#1682FB]" />
                  <span>Normal Call</span>
                </div>
                <p className="text-[11px] text-[#657A94] dark:text-[#7C92AD] mt-1">
                  Standard caller identity & avatar
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!canUseGhostCall) {
                    onOpenPremium();
                    return;
                  }
                  setIsGhost(true);
                  if (!customName.trim()) setCustomName('Anonymous Caller');
                }}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  isGhost
                    ? 'border-amber-500 bg-amber-500/12 ring-1 ring-amber-500/35'
                    : 'border-black/10 dark:border-white/10 bg-[#F4F7FB] dark:bg-[#111B2E] hover:border-amber-500/40'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 font-bold text-xs">
                    <Ghost className="w-4 h-4 text-amber-500" />
                    <span>Ghost Call</span>
                  </div>
                  {!canUseGhostCall && <Lock className="w-3.5 h-3.5 text-amber-500" />}
                </div>
                <p className="text-[11px] text-[#657A94] dark:text-[#7C92AD] mt-1">
                  {canUseGhostCall
                    ? 'Anonymous mask & custom alias'
                    : 'Unlock with Privacy Pro+'}
                </p>
              </button>
            </div>
          </div>

          {/* Caller Display Name */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold uppercase tracking-wide text-[#657A94] dark:text-[#7C92AD] flex items-center gap-1.5">
              <UserRound className="w-3.5 h-3.5 text-[#1682FB]" />
              <span>Caller Name Shown to Recipient</span>
            </label>
            <input
              type="text"
              value={customName}
              maxLength={60}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder={isGhost ? 'Anonymous Caller' : defaultDisplayName || 'Your Name'}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] text-sm border border-transparent focus:border-[#1682FB] focus:outline-none"
            />
            {isGhost && (
              <div className="flex flex-wrap gap-1.5">
                {ALIAS_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCustomName(preset)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                      customName === preset
                        ? 'bg-amber-500 text-white'
                        : 'bg-[#EFF3F8] dark:bg-[#17212B] text-[#4D627B] dark:text-[#9DB2CB] hover:bg-amber-500/15'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Hide Phone Number Switch */}
          <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <EyeOff className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
              <div>
                <div className="text-xs font-bold flex items-center gap-1.5">
                  <span>Hide Phone Number & Photo</span>
                  {!canHideNumber && (
                    <span className="px-1.5 py-0.5 rounded-full bg-amber-400/20 text-amber-600 dark:text-amber-300 text-[9px] font-bold uppercase">
                      PRO
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#657A94] dark:text-[#7C92AD]">
                  Keep your mobile number and profile photo hidden during this call
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!canHideNumber) {
                  onOpenPremium();
                  return;
                }
                setHideNumber((v) => !v);
              }}
              className={`w-11 h-6 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
                hideNumber && canHideNumber
                  ? 'bg-amber-500 justify-end'
                  : 'bg-[#CBD5E1] dark:bg-[#2B3750] justify-start'
              }`}
              aria-label="Toggle hide phone number for call"
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-xs block" />
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#4D627B] dark:text-[#9DB2CB] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={saveDefaults}
              onChange={(e) => setSaveDefaults(e.target.checked)}
              className="rounded accent-[#1682FB] w-4 h-4"
            />
            <span>Remember these call preferences as my default</span>
          </label>

          {/* Actions */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="py-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] text-sm font-semibold cursor-pointer hover:opacity-90"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleLaunch}
              className={`py-2.5 rounded-xl text-sm font-bold text-white flex items-center justify-center gap-2 cursor-pointer shadow-sm active:scale-[0.99] transition-all ${
                isGhost
                  ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-105'
                  : 'bg-[#1682FB] hover:bg-[#1668C7]'
              }`}
            >
              {isGhost ? (
                <Ghost className="w-4 h-4" />
              ) : selectedType === 'video' ? (
                <Video className="w-4 h-4" />
              ) : (
                <Phone className="w-4 h-4" />
              )}
              <span>
                {isGhost
                  ? `Ghost ${selectedType === 'video' ? 'Video' : 'Call'}`
                  : `Start ${selectedType === 'video' ? 'Video' : 'Call'}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
