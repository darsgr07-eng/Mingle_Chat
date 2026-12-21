import React, { useState } from 'react';
import {
  Check,
  Crown,
  Download,
  Eye,
  EyeOff,
  Ghost,
  Plus,
  Shield,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  downloadJsonFile,
  type MingleFeatureState,
} from '../lib/features';

interface PremiumModalProps {
  features: MingleFeatureState;
  onUpdateFeatures: (updater: (prev: MingleFeatureState) => MingleFeatureState) => void;
  contactsCount: number;
  callsCount: number;
  onClose: () => void;
}

const PREMIUM_PERKS = [
  { icon: Ghost, title: 'Ghost Call (Anonymous Calling)', desc: 'Hide your caller ID when placing voice or video calls' },
  { icon: Eye, title: 'Who Viewed Your Profile', desc: 'See recent viewers from Profile, Chat, Status & Channels' },
  { icon: EyeOff, title: 'Incognito Mode', desc: 'Browse chats, online status & stories invisibly' },
  { icon: Crown, title: 'Premium Badge', desc: 'Verified crown badge displayed beside your name' },
  { icon: Sparkles, title: 'No Advertisements', desc: '100% ad-free calling, chatting & updates experience' },
  { icon: ShieldAlert, title: 'Advanced Spam Blocking', desc: 'Truecaller-style auto-block for spam & scam numbers' },
  { icon: Download, title: 'Contact, Call & Blocklist Backup', desc: 'Export encrypted JSON protection backups anytime' },
  { icon: Users, title: 'Family Protection & Remote Spam Sync', desc: 'Protect family numbers with shared spam block rules' },
  { icon: Shield, title: 'AI Call Assistant & Summaries', desc: 'AI answers/talks in calls + call recording summaries' },
];

export const PremiumModal: React.FC<PremiumModalProps> = ({
  features,
  onUpdateFeatures,
  contactsCount,
  callsCount,
  onClose,
}) => {
  const [familyName, setFamilyName] = useState('');
  const [familyPhone, setFamilyPhone] = useState('');
  const [notice, setNotice] = useState('');

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(''), 2500);
  };

  const handleTogglePremium = () => {
    onUpdateFeatures((prev) => ({
      ...prev,
      isPremium: !prev.isPremium,
      premiumActivatedAtMs: !prev.isPremium ? Date.now() : 0,
      autoBlockSpam: !prev.isPremium ? true : prev.autoBlockSpam,
    }));
    flash(
      !features.isPremium
        ? 'MingleWaveChat Premium activated! All protection tools unlocked.'
        : 'Switched back to Free plan.'
    );
  };

  const handleAddFamilyMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!familyName.trim() || !familyPhone.trim()) return;
    onUpdateFeatures((prev) => ({
      ...prev,
      familyProtectionEnabled: true,
      familyMembers: [
        {
          id: `fam_${Date.now()}`,
          name: familyName.trim().slice(0, 60),
          phone: familyPhone.trim().slice(0, 20),
          spamProtectionEnabled: true,
          addedAtMs: Date.now(),
        },
        ...prev.familyMembers,
      ],
    }));
    setFamilyName('');
    setFamilyPhone('');
    flash('Family member added to remote spam protection.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#111B21] rounded-t-3xl sm:rounded-3xl max-h-[92dvh] flex flex-col overflow-hidden border border-amber-400/30 shadow-2xl">
        <header className="px-5 py-4 bg-gradient-to-r from-[#0F2A24] via-[#008069] to-amber-600 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
              <Crown className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base font-bold leading-tight">
                MingleWaveChat Premium
              </h2>
              <p className="text-[11px] text-white/85">
                {features.isPremium
                  ? 'Active · Max Protection Unlocked'
                  : 'Truecaller + Telegram + WhatsApp Pro Shield'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
            aria-label="Close Premium"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {notice && (
            <div className="p-3 rounded-xl bg-[#00A884]/15 border border-[#00A884]/30 text-xs font-medium text-[#008069] dark:text-[#25D366]">
              {notice}
            </div>
          )}

          {/* Activate / Manage Banner */}
          <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 via-[#00A884]/10 to-transparent border border-amber-400/30 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-bold text-[#111B21] dark:text-[#E9EDEF]">
                  {features.isPremium ? 'Premium Plan Active' : 'Unlock All Premium Features'}
                </div>
                <p className="text-[11.5px] text-[#54656F] dark:text-[#AEBAC1]">
                  In-app preview mode — free to test all 13 max-protection features without payment.
                </p>
              </div>
              {features.isPremium && (
                <span className="px-2.5 py-1 rounded-full bg-amber-400 text-[#111B21] text-[10px] font-bold flex items-center gap-1 shrink-0">
                  <Crown className="w-3 h-3" />
                  <span>PRO</span>
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleTogglePremium}
              className={`w-full py-2.5 rounded-full text-sm font-bold cursor-pointer transition-colors ${
                features.isPremium
                  ? 'bg-[#F0F2F5] dark:bg-[#2A3942] text-[#111B21] dark:text-[#E9EDEF]'
                  : 'bg-gradient-to-r from-[#00A884] to-amber-500 text-white shadow-md'
              }`}
            >
              {features.isPremium ? 'Switch to Free Plan' : 'Activate Premium Preview (Free)'}
            </button>
          </div>

          {/* Feature Checklist */}
          <div className="space-y-2">
            <div className="text-xs font-bold uppercase tracking-wide text-[#008069] dark:text-[#00A884]">
              Included with Premium
            </div>
            <div className="grid grid-cols-1 gap-2">
              {PREMIUM_PERKS.map((perk) => {
                const Icon = perk.icon;
                return (
                  <div
                    key={perk.title}
                    className="p-3 rounded-xl bg-[#F0F2F5] dark:bg-[#202C33] flex items-start gap-3"
                  >
                    <div className="w-8 h-8 rounded-lg bg-amber-500/15 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                        {perk.title}
                      </div>
                      <div className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                        {perk.desc}
                      </div>
                    </div>
                    {features.isPremium && (
                      <Check className="w-4 h-4 text-[#00A884] shrink-0 mt-1" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quick Controls when Premium Active */}
          {features.isPremium && (
            <>
              <div className="p-4 rounded-2xl bg-[#F0F2F5] dark:bg-[#202C33] space-y-3">
                <div className="text-xs font-bold text-[#008069] dark:text-[#00A884]">
                  Premium Toggles
                </div>
                {(
                  [
                    { key: 'ghostCallEnabled', label: 'Ghost Call (Anonymous Caller ID)' },
                    { key: 'incognitoMode', label: 'Incognito Mode (Hide Online & Read)' },
                    { key: 'autoBlockSpam', label: 'Advanced Spam Auto-Block' },
                    { key: 'remoteFamilySpamSync', label: 'Remote Family Spam Management' },
                  ] as const
                ).map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center justify-between text-xs font-medium text-[#111B21] dark:text-[#E9EDEF] cursor-pointer"
                  >
                    <span>{item.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(features[item.key])}
                      onChange={(e) =>
                        onUpdateFeatures((prev) => ({
                          ...prev,
                          [item.key]: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-[#00A884]"
                    />
                  </label>
                ))}
              </div>

              {/* Backups */}
              <div className="p-4 rounded-2xl bg-[#F0F2F5] dark:bg-[#202C33] space-y-2.5">
                <div className="text-xs font-bold text-[#008069] dark:text-[#00A884]">
                  One-Tap Protection Backups
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadJsonFile('mingle-contacts-backup.json', {
                        exportedAt: new Date().toISOString(),
                        contactsCount,
                        familyMembers: features.familyMembers,
                      });
                      flash('Contact backup downloaded.');
                    }}
                    className="p-2.5 rounded-xl bg-white dark:bg-[#2A3942] text-[11px] font-semibold text-[#111B21] dark:text-[#E9EDEF] cursor-pointer"
                  >
                    Contacts ({contactsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadJsonFile('mingle-call-history-backup.json', {
                        exportedAt: new Date().toISOString(),
                        callsCount,
                        recordings: features.callRecordings.length,
                        scheduledCalls: features.scheduledCalls,
                      });
                      flash('Call history backup downloaded.');
                    }}
                    className="p-2.5 rounded-xl bg-white dark:bg-[#2A3942] text-[11px] font-semibold text-[#111B21] dark:text-[#E9EDEF] cursor-pointer"
                  >
                    Calls ({callsCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadJsonFile('mingle-blocklist-backup.json', {
                        exportedAt: new Date().toISOString(),
                        blockedNumbers: features.blockedNumbers,
                        spamReportedUids: features.spamReportedUids,
                      });
                      flash('Blocklist backup downloaded.');
                    }}
                    className="p-2.5 rounded-xl bg-white dark:bg-[#2A3942] text-[11px] font-semibold text-[#111B21] dark:text-[#E9EDEF] cursor-pointer"
                  >
                    Blocklist ({features.blockedNumbers.length})
                  </button>
                </div>
              </div>

              {/* Family Protection */}
              <div className="p-4 rounded-2xl bg-[#F0F2F5] dark:bg-[#202C33] space-y-3">
                <div className="text-xs font-bold text-[#008069] dark:text-[#00A884]">
                  Family Protection & Remote Spam Control
                </div>
                <form onSubmit={handleAddFamilyMember} className="flex gap-2">
                  <input
                    type="text"
                    value={familyName}
                    onChange={(e) => setFamilyName(e.target.value)}
                    placeholder="Name"
                    className="w-1/3 px-3 py-2 rounded-xl bg-white dark:bg-[#2A3942] text-xs focus:outline-none"
                  />
                  <input
                    type="tel"
                    value={familyPhone}
                    onChange={(e) => setFamilyPhone(e.target.value)}
                    placeholder="+91 Phone"
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#2A3942] text-xs focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-3 rounded-xl bg-[#00A884] text-white cursor-pointer"
                    aria-label="Add family member"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </form>
                {features.familyMembers.length === 0 ? (
                  <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                    Add family members to sync your spam block list remotely.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {features.familyMembers.map((fm) => (
                      <div
                        key={fm.id}
                        className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-[#2A3942] text-xs"
                      >
                        <div>
                          <div className="font-semibold text-[#111B21] dark:text-[#E9EDEF]">
                            {fm.name}
                          </div>
                          <div className="text-[10.5px] text-[#667781] dark:text-[#8696A0]">
                            {fm.phone} · Spam Shield {fm.spamProtectionEnabled ? 'ON' : 'OFF'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateFeatures((prev) => ({
                              ...prev,
                              familyMembers: prev.familyMembers.filter((m) => m.id !== fm.id),
                            }))
                          }
                          className="p-1.5 text-red-500 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Who Viewed Your Profile */}
              <div className="p-4 rounded-2xl bg-[#F0F2F5] dark:bg-[#202C33] space-y-2">
                <div className="text-xs font-bold text-[#008069] dark:text-[#00A884]">
                  Who Viewed Your Profile
                </div>
                {features.profileViewers.length === 0 ? (
                  <p className="text-[11px] text-[#667781] dark:text-[#8696A0]">
                    No profile views recorded on this device yet. Real visits from chats, status & channels will appear here.
                  </p>
                ) : (
                  features.profileViewers.slice(0, 8).map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between text-xs p-2 rounded-lg bg-white dark:bg-[#2A3942]"
                    >
                      <span className="font-medium text-[#111B21] dark:text-[#E9EDEF]">
                        {v.name}
                      </span>
                      <span className="text-[10.5px] text-[#667781] dark:text-[#8696A0]">
                        {v.source}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
