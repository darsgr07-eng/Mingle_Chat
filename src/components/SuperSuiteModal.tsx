import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  CreditCard,
  Download,
  Gamepad2,
  HardDrive,
  Lock,
  Palette,
  Plus,
  Rocket,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Trash2,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import { downloadJsonFile } from '../lib/features';
import {
  ACCENT_PRESETS,
  FONT_STYLE_OPTIONS,
  formatBytes,
  type MingleSuiteState,
  type ProductItem,
} from '../lib/suiteStore';
import type { ChatMessage, ChatThread, UserAccount } from '../types/whatsapp';

export type SuiteTab =
  | 'profile'
  | 'notifications'
  | 'storage'
  | 'appearance'
  | 'advanced'
  | 'business'
  | 'payments'
  | 'nextlevel';

interface SuperSuiteModalProps {
  initialTab?: SuiteTab;
  account: UserAccount | null;
  chats: ChatThread[];
  messagesByChat: Record<string, ChatMessage[]>;
  suite: MingleSuiteState;
  onUpdateSuite: (updater: (prev: MingleSuiteState) => MingleSuiteState) => void;
  onThemeChange?: (mode: 'light' | 'dark') => void;
  isMinorAccount?: boolean;
  onClose: () => void;
}

const SUITE_TABS: { id: SuiteTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'profile', label: 'Profile+', icon: UserCheck },
  { id: 'notifications', label: 'Notifs', icon: Bell },
  { id: 'storage', label: 'Storage', icon: HardDrive },
  { id: 'appearance', label: 'Theme', icon: Palette },
  { id: 'advanced', label: 'Advanced', icon: Settings },
  { id: 'business', label: 'Business', icon: ShoppingBag },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'nextlevel', label: 'Next-Lvl', icon: Rocket },
];

export const SuperSuiteModal: React.FC<SuperSuiteModalProps> = ({
  initialTab = 'business',
  account,
  chats,
  messagesByChat,
  suite,
  onUpdateSuite,
  onThemeChange,
  isMinorAccount = false,
  onClose,
}) => {
  const [tab, setTab] = useState<SuiteTab>(initialTab);
  const [toast, setToast] = useState('');

  // Inputs for small forms
  const [extraUsername, setExtraUsername] = useState('');
  const [newCatName, setNewCatName] = useState('');
  const [prodTitle, setProdTitle] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodCategory, setProdCategory] = useState('General');
  const [couponInput, setCouponInput] = useState('');
  const [crmName, setCrmName] = useState('');
  const [crmPhone, setCrmPhone] = useState('');
  const [apptName, setApptName] = useState('');
  const [apptService, setApptService] = useState('');
  const [apptTime, setApptTime] = useState('');
  const [payParty, setPayParty] = useState('');
  const [payAmt, setPayAmt] = useState('');
  const [payNote, setPayNote] = useState('');
  const [splitTitle, setSplitTitle] = useState('');
  const [splitTotal, setSplitTotal] = useState('');
  const [splitMembers, setSplitMembers] = useState('Me, Friend');
  const [roomTitle, setRoomTitle] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [sosName, setSosName] = useState('');
  const [sosPhone, setSosPhone] = useState('');
  const [giftTo, setGiftTo] = useState('');
  const [pingStatus, setPingStatus] = useState('');

  // Parental Controls PIN Gate
  const [parentalUnlocked, setParentalUnlocked] = useState(
    () => !(suite.nextLevel.parentalControlsEnabled && Boolean(suite.nextLevel.parentalPin))
  );
  const [parentPinUnlockInput, setParentPinUnlockInput] = useState('');
  const [newParentPinInput, setNewParentPinInput] = useState('');
  const [parentPinError, setParentPinError] = useState('');

  // Mini Chat Game: Tic-Tac-Toe
  const [board, setBoard] = useState<(string | null)[]>(Array(9).fill(null));
  const [xTurn, setXTurn] = useState(true);

  const paymentsBlockedByParent = Boolean(
    suite.nextLevel.parentalControlsEnabled && suite.nextLevel.parentalBlockPayments
  );

  const flash = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2600);
  };

  // Real storage calculation from in-memory messages
  const storageStats = useMemo(() => {
    let chatBytes = 0;
    let mediaBytes = 0;
    let docBytes = 0;
    const perChat: { chatId: string; title: string; bytes: number; count: number }[] = [];
    const seenTexts = new Map<string, number>();
    let duplicates = 0;
    let largeCount = 0;

    for (const ch of chats) {
      const msgs = messagesByChat[ch.chatId] || [];
      let b = 0;
      for (const m of msgs) {
        const size = (m.text?.length || 0) * 2 + (m.mediaUrl?.length || 0);
        b += size;
        if (m.type === 'image' || m.type === 'audio') mediaBytes += size;
        else if (m.type === 'document') docBytes += size;
        else chatBytes += size;
        if (size > 100_000) largeCount++;
        if (m.mediaUrl) {
          const prev = seenTexts.get(m.mediaUrl) || 0;
          if (prev > 0) duplicates++;
          seenTexts.set(m.mediaUrl, prev + 1);
        }
      }
      perChat.push({ chatId: ch.chatId, title: ch.title, bytes: b, count: msgs.length });
    }
    perChat.sort((a, b) => b.bytes - a.bytes);
    return {
      total: chatBytes + mediaBytes + docBytes,
      chatBytes,
      mediaBytes,
      docBytes,
      perChat: perChat.slice(0, 8),
      duplicates,
      largeCount,
    };
  }, [chats, messagesByChat]);

  const winner = useMemo(() => {
    const lines = [
      [0, 1, 2], [3, 4, 5], [6, 7, 8],
      [0, 3, 6], [1, 4, 7], [2, 5, 8],
      [0, 4, 8], [2, 4, 6],
    ];
    for (const [a, b, c] of lines) {
      if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
    }
    return board.every(Boolean) ? 'Draw' : null;
  }, [board]);

  const cartTotal = useMemo(() => {
    let sum = 0;
    for (const item of suite.business.cart) {
      const p = suite.business.catalog.find((x) => x.id === item.productId);
      if (p) sum += p.priceInr * item.qty;
    }
    return sum;
  }, [suite.business.cart, suite.business.catalog]);

  const exportAccountData = () => {
    downloadJsonFile(`minglewavechat-account-export-${Date.now()}.json`, {
      exportedAt: new Date().toISOString(),
      account: account
        ? {
            uid: account.uid,
            displayName: account.displayName,
            username: account.username,
            email: account.email,
            phone: account.phone,
            about: account.about,
          }
        : null,
      suite,
      chatsCount: chats.length,
    });
    flash('Account data JSON downloaded!');
  };

  const placeOrder = () => {
    if (paymentsBlockedByParent) {
      flash('Checkout blocked by Parental Controls! Ask your Parent to unlock Payments.');
      return;
    }
    if (suite.business.cart.length === 0) return;
    const coupon = suite.business.coupons.find(
      (c) => c.active && c.code.toUpperCase() === couponInput.trim().toUpperCase()
    );
    const discount = coupon ? Math.round((cartTotal * coupon.percentOff) / 100) : 0;
    const finalTotal = Math.max(0, cartTotal - discount);
    const items = suite.business.cart
      .map((ci) => {
        const p = suite.business.catalog.find((x) => x.id === ci.productId);
        return p ? { title: p.title, qty: ci.qty, priceInr: p.priceInr } : null;
      })
      .filter(Boolean) as { title: string; qty: number; priceInr: number }[];
    const order = {
      id: `ord_${Date.now()}`,
      invoiceNo: `INV-${String(Date.now()).slice(-6)}`,
      items,
      totalInr: finalTotal,
      discountInr: discount,
      couponCode: coupon?.code,
      status: 'placed' as const,
      createdAtMs: Date.now(),
    };
    onUpdateSuite((prev) => ({
      ...prev,
      business: {
        ...prev.business,
        cart: [],
        orders: [order, ...prev.business.orders],
        loyaltyPoints: prev.business.loyaltyPoints + Math.max(5, Math.floor(finalTotal / 20)),
      },
    }));
    setCouponInput('');
    flash(`Order ${order.invoiceNo} placed! +Loyalty points added.`);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-3xl bg-white dark:bg-[#0B1220] rounded-t-3xl sm:rounded-3xl max-h-[92dvh] flex flex-col overflow-hidden border border-white/10 shadow-2xl">
        <header className="px-5 py-4 bg-gradient-to-r from-[#0F2A24] via-[#1668C7] to-[#2B5278] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="text-base font-bold leading-tight">MingleWaveChat Super Suite</h2>
              <p className="text-[11px] text-white/80">
                Profile+ · Notifs · Storage · Theme · Advanced · Business · Payments · Next-Level
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex gap-1 overflow-x-auto p-2 bg-[#EFF3F8] dark:bg-[#17212B] shrink-0">
          {SUITE_TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  active ? 'bg-[#1682FB] text-white' : 'text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/5 dark:hover:bg-white/5'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {toast && (
            <div className="p-2.5 rounded-xl bg-[#1682FB]/15 border border-[#1682FB]/35 text-xs font-semibold text-[#1668C7] dark:text-[#2AABEE]">
              {toast}
            </div>
          )}

          {/* PROFILE+ */}
          {tab === 'profile' && (
            <div className="space-y-4">
              <div className={`p-4 rounded-2xl bg-gradient-to-r ${suite.profile.coverColor} text-white flex items-center justify-between`}>
                <div>
                  <div className="text-sm font-bold flex items-center gap-1.5">
                    <span>{account?.displayName || 'User'}</span>
                    {suite.profile.verificationStatus === 'verified' && <BadgeCheck className="w-4 h-4 text-sky-300" />}
                  </div>
                  <div className="text-[11px] opacity-90">{suite.profile.bio || 'Add your bio below'}</div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/20 text-[10px] font-bold uppercase">
                  {suite.profile.profileTheme}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  value={suite.profile.bio}
                  onChange={(e) => onUpdateSuite((p) => ({ ...p, profile: { ...p.profile, bio: e.target.value } }))}
                  placeholder="Extended Bio"
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                />
                <input
                  value={suite.profile.website}
                  onChange={(e) => onUpdateSuite((p) => ({ ...p, profile: { ...p.profile, website: e.target.value } }))}
                  placeholder="Personal Website (https://...)"
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                />
                <input
                  type="date"
                  value={suite.profile.dob}
                  onChange={(e) => onUpdateSuite((p) => ({ ...p, profile: { ...p.profile, dob: e.target.value } }))}
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                />
                <select
                  value={suite.profile.gender}
                  onChange={(e) => onUpdateSuite((p) => ({ ...p, profile: { ...p.profile, gender: e.target.value } }))}
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                >
                  <option value="">Gender (Optional)</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
                <input
                  value={suite.profile.region}
                  onChange={(e) => onUpdateSuite((p) => ({ ...p, profile: { ...p.profile, region: e.target.value } }))}
                  placeholder="Region (e.g. India)"
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                />
                <select
                  value={suite.profile.profilePrivacy}
                  onChange={(e) =>
                    onUpdateSuite((p) => ({
                      ...p,
                      profile: { ...p.profile, profilePrivacy: e.target.value as 'public' | 'contacts' | 'private' },
                    }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                >
                  <option value="public">Profile Privacy: Public</option>
                  <option value="contacts">Profile Privacy: Contacts</option>
                  <option value="private">Profile Privacy: Private</option>
                </select>
              </div>

              {/* Cover color presets */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: 'Emerald', cls: 'from-emerald-600 via-teal-600 to-cyan-700' },
                  { label: 'Midnight', cls: 'from-slate-800 via-indigo-900 to-slate-900' },
                  { label: 'Sunset', cls: 'from-orange-500 via-rose-500 to-purple-600' },
                  { label: 'Royal', cls: 'from-blue-700 via-indigo-600 to-violet-700' },
                ].map((cv) => (
                  <button
                    key={cv.label}
                    type="button"
                    onClick={() => onUpdateSuite((p) => ({ ...p, profile: { ...p.profile, coverColor: cv.cls } }))}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold text-white bg-gradient-to-r ${cv.cls} cursor-pointer`}
                  >
                    {cv.label} Cover
                  </button>
                ))}
              </div>

              {/* Multiple Usernames */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold">Multiple Usernames</div>
                <div className="flex gap-2">
                  <input
                    value={extraUsername}
                    onChange={(e) => setExtraUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                    placeholder="Add alias username"
                    className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!extraUsername.trim()) return;
                      onUpdateSuite((p) => ({
                        ...p,
                        profile: {
                          ...p.profile,
                          extraUsernames: Array.from(new Set([...p.profile.extraUsernames, extraUsername.trim()])),
                        },
                      }));
                      setExtraUsername('');
                    }}
                    className="px-3 rounded-xl bg-[#1682FB] text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {suite.profile.extraUsernames.map((u) => (
                    <span key={u} className="px-2.5 py-1 rounded-full bg-white dark:bg-[#233245] text-[11px] font-mono flex items-center gap-1">
                      @{u}
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSuite((p) => ({
                            ...p,
                            profile: {
                              ...p.profile,
                              extraUsernames: p.profile.extraUsernames.filter((x) => x !== u),
                            },
                          }))
                        }
                        className="text-red-500 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSuite((p) => ({ ...p, profile: { ...p.profile, verificationStatus: 'pending' } }));
                    flash('Blue verification badge request submitted!');
                  }}
                  className="px-4 py-2 rounded-full bg-sky-600 text-white text-xs font-bold cursor-pointer"
                >
                  Request Blue Badge ({suite.profile.verificationStatus})
                </button>
                <button
                  type="button"
                  onClick={exportAccountData}
                  className="px-4 py-2 rounded-full bg-[#1682FB] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Account Data</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSuite((p) => ({ ...p, profile: { ...p.profile, deactivated: !p.profile.deactivated } }));
                    flash('Deactivation status updated.');
                  }}
                  className="px-4 py-2 rounded-full bg-red-600/15 text-red-500 text-xs font-bold cursor-pointer"
                >
                  {suite.profile.deactivated ? 'Reactivate Account' : 'Deactivate Account'}
                </button>
              </div>
            </div>
          )}

          {/* NOTIFICATIONS */}
          {tab === 'notifications' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['allEnabled', 'All Notifications'],
                    ['messages', 'Messages'],
                    ['groups', 'Groups'],
                    ['channels', 'Channels'],
                    ['calls', 'Calls'],
                    ['missedCalls', 'Missed Calls'],
                    ['contactJoined', 'Contact Joined'],
                    ['birthdays', 'Birthdays'],
                    ['security', 'Security Alerts'],
                    ['loginAlerts', 'Login Alerts'],
                    ['deviceAlerts', 'Device Alerts'],
                    ['mentions', 'Mentions'],
                    ['replies', 'Replies'],
                    ['reactions', 'Reactions'],
                    ['lockScreenPrivacy', 'Lock-Screen Privacy'],
                    ['quietHoursEnabled', 'Quiet Hours'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between text-[11px] font-semibold">
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(suite.notifications[key])}
                      onChange={(e) =>
                        onUpdateSuite((p) => ({
                          ...p,
                          notifications: { ...p.notifications, [key]: e.target.checked },
                        }))
                      }
                      className="accent-[#1682FB]"
                    />
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <select
                  value={suite.notifications.vibration}
                  onChange={(e) =>
                    onUpdateSuite((p) => ({
                      ...p,
                      notifications: { ...p.notifications, vibration: e.target.value as 'off' | 'short' | 'default' | 'long' },
                    }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                >
                  <option value="off">Vibration: Off</option>
                  <option value="short">Vibration: Short</option>
                  <option value="default">Vibration: Default</option>
                  <option value="long">Vibration: Long</option>
                </select>
                <select
                  value={suite.notifications.previewMode}
                  onChange={(e) =>
                    onUpdateSuite((p) => ({
                      ...p,
                      notifications: { ...p.notifications, previewMode: e.target.value as 'full' | 'name_only' | 'hidden' },
                    }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                >
                  <option value="full">Preview: Full Message</option>
                  <option value="name_only">Preview: Name Only</option>
                  <option value="hidden">Preview: Hidden</option>
                </select>
                <select
                  value={suite.notifications.priority}
                  onChange={(e) =>
                    onUpdateSuite((p) => ({
                      ...p,
                      notifications: { ...p.notifications, priority: e.target.value as 'low' | 'normal' | 'high' },
                    }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                >
                  <option value="low">Priority: Low</option>
                  <option value="normal">Priority: Normal</option>
                  <option value="high">Priority: High</option>
                </select>
              </div>
              <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1.5 font-bold">
                  <input
                    type="checkbox"
                    checked={suite.notifications.dndEnabled}
                    onChange={(e) =>
                      onUpdateSuite((p) => ({ ...p, notifications: { ...p.notifications, dndEnabled: e.target.checked } }))
                    }
                    className="accent-[#1682FB]"
                  />
                  Scheduled DND
                </label>
                <input
                  type="time"
                  value={suite.notifications.dndStart}
                  onChange={(e) => onUpdateSuite((p) => ({ ...p, notifications: { ...p.notifications, dndStart: e.target.value } }))}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-[#233245]"
                />
                <span>to</span>
                <input
                  type="time"
                  value={suite.notifications.dndEnd}
                  onChange={(e) => onUpdateSuite((p) => ({ ...p, notifications: { ...p.notifications, dndEnd: e.target.value } }))}
                  className="px-2 py-1 rounded-lg bg-white dark:bg-[#233245]"
                />
              </div>
              <div className="flex gap-2">
                <input
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Add custom notification category..."
                  className="flex-1 px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newCatName.trim()) return;
                    onUpdateSuite((p) => ({
                      ...p,
                      notifications: {
                        ...p.notifications,
                        customCategories: [...p.notifications.customCategories, { id: `cat_${Date.now()}`, name: newCatName.trim(), muted: false }],
                      },
                    }));
                    setNewCatName('');
                  }}
                  className="px-4 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                >
                  Add
                </button>
              </div>
            </div>
          )}

          {/* STORAGE */}
          {tab === 'storage' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
                  <div className="text-[10px] text-[#657A94]">Total</div>
                  <div className="text-sm font-extrabold">{formatBytes(storageStats.total)}</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
                  <div className="text-[10px] text-[#657A94]">Chats</div>
                  <div className="text-sm font-extrabold">{formatBytes(storageStats.chatBytes)}</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
                  <div className="text-[10px] text-[#657A94]">Media</div>
                  <div className="text-sm font-extrabold">{formatBytes(storageStats.mediaBytes)}</div>
                </div>
                <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B]">
                  <div className="text-[10px] text-[#657A94]">Docs</div>
                  <div className="text-sm font-extrabold">{formatBytes(storageStats.docBytes)}</div>
                </div>
              </div>
              <div className="p-3 rounded-2xl bg-amber-500/10 text-xs flex flex-wrap items-center justify-between gap-2">
                <span>Duplicates detected: <strong>{storageStats.duplicates}</strong> · Large files: <strong>{storageStats.largeCount}</strong></span>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateSuite((p) => ({ ...p, storage: { ...p.storage, cacheClearedAtMs: Date.now() } }));
                    flash('Temporary cache cleared!');
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#1682FB] text-white text-[11px] font-bold cursor-pointer"
                >
                  Clear Cache & Temp
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['dataSaver', 'Data Saver'],
                    ['lowDataMode', 'Low-Data Mode'],
                    ['wifiOnlyDownloads', 'Wi-Fi Only Downloads'],
                    ['mobileDataAllowed', 'Mobile Data Allowed'],
                    ['backgroundDataAllowed', 'Background Data'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between text-xs">
                    <span>{lbl}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(suite.storage[k])}
                      onChange={(e) => onUpdateSuite((p) => ({ ...p, storage: { ...p.storage, [k]: e.target.checked } }))}
                      className="accent-[#1682FB]"
                    />
                  </label>
                ))}
                <select
                  value={suite.storage.uploadQuality}
                  onChange={(e) =>
                    onUpdateSuite((p) => ({
                      ...p,
                      storage: { ...p.storage, uploadQuality: e.target.value as 'auto' | 'data_saver' | 'hd' },
                    }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                >
                  <option value="auto">Upload: Auto</option>
                  <option value="data_saver">Upload: Data Saver</option>
                  <option value="hd">Upload: HD Quality</option>
                </select>
              </div>
              <div className="space-y-1">
                <div className="text-[11px] font-bold uppercase text-[#657A94]">Usage Per Chat / Group</div>
                {storageStats.perChat.map((pc) => (
                  <div key={pc.chatId} className="p-2 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between text-xs">
                    <span className="truncate font-semibold">{pc.title}</span>
                    <span className="text-[11px] text-[#1682FB] font-mono shrink-0">{formatBytes(pc.bytes)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* APPEARANCE */}
          {tab === 'appearance' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(['light', 'dark', 'amoled', 'auto'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      onUpdateSuite((p) => ({ ...p, appearance: { ...p.appearance, themeMode: m } }));
                      if (onThemeChange && (m === 'light' || m === 'dark')) onThemeChange(m);
                      else if (onThemeChange && m === 'amoled') onThemeChange('dark');
                    }}
                    className={`py-2.5 rounded-xl text-xs font-bold uppercase cursor-pointer ${
                      suite.appearance.themeMode === m ? 'bg-[#1682FB] text-white' : 'bg-[#EFF3F8] dark:bg-[#17212B]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <div className="text-xs font-bold">Accent Color</div>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_PRESETS.map((ac) => (
                    <button
                      key={ac.color}
                      type="button"
                      onClick={() => onUpdateSuite((p) => ({ ...p, appearance: { ...p.appearance, accentColor: ac.color } }))}
                      style={{ backgroundColor: ac.color }}
                      className={`px-3 py-1.5 rounded-full text-white text-[11px] font-bold cursor-pointer ${
                        suite.appearance.accentColor === ac.color ? 'ring-2 ring-offset-2 ring-white' : ''
                      }`}
                    >
                      {ac.name}
                    </button>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={suite.appearance.fontFamily}
                  onChange={(e) =>
                    onUpdateSuite((p) => ({
                      ...p,
                      appearance: { ...p.appearance, fontFamily: e.target.value as MingleSuiteState['appearance']['fontFamily'] },
                    }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                >
                  {FONT_STYLE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.name} · {opt.vibe}
                    </option>
                  ))}
                </select>
                <select
                  value={suite.appearance.layoutDensity}
                  onChange={(e) =>
                    onUpdateSuite((p) => ({
                      ...p,
                      appearance: { ...p.appearance, layoutDensity: e.target.value as 'compact' | 'comfortable' | 'large' },
                    }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                >
                  <option value="compact">Layout: Compact</option>
                  <option value="comfortable">Layout: Comfortable</option>
                  <option value="large">Layout: Large</option>
                </select>
                <select
                  value={suite.appearance.appIcon}
                  onChange={(e) =>
                    onUpdateSuite((p) => ({
                      ...p,
                      appearance: { ...p.appearance, appIcon: e.target.value as MingleSuiteState['appearance']['appIcon'] },
                    }))
                  }
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                >
                  <option value="classic">App Icon: Classic</option>
                  <option value="midnight">App Icon: Midnight</option>
                  <option value="gold">App Icon: Gold</option>
                  <option value="neon">App Icon: Neon</option>
                </select>
                <label className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between text-xs font-semibold">
                  <span>RTL Language Layout</span>
                  <input
                    type="checkbox"
                    checked={suite.appearance.rtlEnabled}
                    onChange={(e) =>
                      onUpdateSuite((p) => ({ ...p, appearance: { ...p.appearance, rtlEnabled: e.target.checked } }))
                    }
                    className="accent-[#1682FB]"
                  />
                </label>
              </div>
            </div>
          )}

          {/* ADVANCED */}
          {tab === 'advanced' && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['batterySaver', 'Battery Saver'],
                    ['backgroundActivity', 'Background Activity'],
                    ['reducedMotion', 'Reduced Motion'],
                    ['highContrast', 'High Contrast Mode'],
                    ['screenReaderHints', 'Screen Reader Hints'],
                    ['keyboardShortcuts', 'Keyboard Shortcuts'],
                    ['autoUpdates', 'Automatic Updates'],
                    ['betaFeatures', 'Beta Features'],
                    ['experimentalFeatures', 'Experimental Labs'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between text-xs">
                    <span>{lbl}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(suite.advanced[k])}
                      onChange={(e) => onUpdateSuite((p) => ({ ...p, advanced: { ...p.advanced, [k]: e.target.checked } }))}
                      className="accent-[#1682FB]"
                    />
                  </label>
                ))}
                <div className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between text-xs">
                  <span>Auto-Lock (min)</span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={suite.advanced.autoLockMinutes}
                    onChange={(e) =>
                      onUpdateSuite((p) => ({ ...p, advanced: { ...p.advanced, autoLockMinutes: Number(e.target.value) || 0 } }))
                    }
                    className="w-14 px-2 py-1 rounded bg-white dark:bg-[#233245] text-center"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  value={suite.advanced.proxyHost}
                  onChange={(e) => onUpdateSuite((p) => ({ ...p, advanced: { ...p.advanced, proxyHost: e.target.value } }))}
                  placeholder="Proxy Host (optional)"
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                />
                <input
                  value={suite.advanced.proxyPort}
                  onChange={(e) => onUpdateSuite((p) => ({ ...p, advanced: { ...p.advanced, proxyPort: e.target.value } }))}
                  placeholder="Proxy Port"
                  className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs"
                />
              </div>
              <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold">Connection Diagnostics</div>
                  <div className="text-[10.5px] text-[#657A94]">
                    {pingStatus || `Online: ${navigator.onLine ? 'Yes' : 'No'} · Version 2.5.0`}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const start = performance.now();
                    window.setTimeout(() => {
                      const ms = Math.max(12, Math.round(performance.now() - start));
                      setPingStatus(`Connected · ${navigator.onLine ? 'Healthy' : 'Offline'} (~${ms}ms UI)`);
                    }, 150);
                  }}
                  className="px-3 py-1.5 rounded-full bg-[#1682FB] text-white text-[11px] font-bold cursor-pointer"
                >
                  Run Check
                </button>
              </div>
            </div>
          )}

          {/* BUSINESS & SHOPPING */}
          {tab === 'business' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <label className="flex items-center justify-between text-xs font-bold">
                  <span>Enable Business Account Mode</span>
                  <input
                    type="checkbox"
                    checked={suite.business.enabled}
                    onChange={(e) => onUpdateSuite((p) => ({ ...p, business: { ...p.business, enabled: e.target.checked } }))}
                    className="accent-[#1682FB]"
                  />
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={suite.business.name}
                    onChange={(e) => onUpdateSuite((p) => ({ ...p, business: { ...p.business, name: e.target.value } }))}
                    placeholder="Business Name"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                  />
                  <input
                    value={suite.business.category}
                    onChange={(e) => onUpdateSuite((p) => ({ ...p, business: { ...p.business, category: e.target.value } }))}
                    placeholder="Category"
                    className="px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                  />
                </div>
                <input
                  value={suite.business.greetingMessage}
                  onChange={(e) => onUpdateSuite((p) => ({ ...p, business: { ...p.business, greetingMessage: e.target.value } }))}
                  placeholder="Greeting Message"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                />
                <input
                  value={suite.business.awayMessage}
                  onChange={(e) => onUpdateSuite((p) => ({ ...p, business: { ...p.business, awayMessage: e.target.value } }))}
                  placeholder="Away Message"
                  className="w-full px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs"
                />
              </div>

              {/* Catalog CRUD */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-bold text-[#1668C7] dark:text-[#1682FB]">
                  <span>Catalog & Shopping Cart</span>
                  <span>Loyalty Points: {suite.business.loyaltyPoints}</span>
                </div>
                <div className="flex gap-2">
                  <input value={prodTitle} onChange={(e) => setProdTitle(e.target.value)} placeholder="Product name" className="flex-1 px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs" />
                  <input value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} placeholder="₹ Price" type="number" className="w-24 px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs" />
                  <input value={prodCategory} onChange={(e) => setProdCategory(e.target.value)} placeholder="Cat" className="w-24 px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs hidden sm:block" />
                  <button
                    type="button"
                    onClick={() => {
                      if (!prodTitle.trim() || !Number(prodPrice)) return;
                      const prod: ProductItem = {
                        id: `prod_${Date.now()}`,
                        title: prodTitle.trim(),
                        category: prodCategory.trim() || 'General',
                        priceInr: Number(prodPrice),
                        description: 'Added via Business Catalog',
                        photoEmoji: '🛍️',
                        inStock: true,
                      };
                      onUpdateSuite((p) => ({ ...p, business: { ...p.business, catalog: [prod, ...p.business.catalog] } }));
                      setProdTitle('');
                      setProdPrice('');
                    }}
                    className="px-3 rounded-xl bg-[#1682FB] text-white cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {suite.business.catalog.map((pr) => (
                    <div key={pr.id} className="p-3 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <div className="font-bold truncate">{pr.photoEmoji} {pr.title}</div>
                        <div className="text-[10.5px] text-[#657A94]">{pr.category} · ₹{pr.priceInr}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSuite((p) => {
                            const existing = p.business.cart.find((c) => c.productId === pr.id);
                            const nextCart = existing
                              ? p.business.cart.map((c) => (c.productId === pr.id ? { ...c, qty: c.qty + 1 } : c))
                              : [...p.business.cart, { productId: pr.id, qty: 1 }];
                            return { ...p, business: { ...p.business, cart: nextCart } };
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-[#1682FB] text-white text-[10px] font-bold cursor-pointer shrink-0"
                      >
                        + Cart
                      </button>
                    </div>
                  ))}
                </div>

                {suite.business.cart.length > 0 && (
                  <div className="p-3 rounded-2xl bg-[#1682FB]/10 border border-[#1682FB]/30 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold">Cart: ₹{cartTotal}</span>
                    {paymentsBlockedByParent ? (
                      <span className="px-2.5 py-1 rounded-full bg-rose-500/15 text-rose-500 font-bold text-[11px] flex items-center gap-1">
                        <Lock className="w-3 h-3" />
                        <span>Checkout Blocked by Parental Controls</span>
                      </span>
                    ) : (
                      <>
                        <input value={couponInput} onChange={(e) => setCouponInput(e.target.value)} placeholder="Coupon (WELCOME10)" className="px-2.5 py-1 rounded-lg bg-white dark:bg-[#233245] text-[11px]" />
                        <button type="button" onClick={placeOrder} className="px-3 py-1 rounded-full bg-[#1682FB] text-white font-bold text-[11px] cursor-pointer">
                          Place Order
                        </button>
                      </>
                    )}
                  </div>
                )}

                {suite.business.orders.map((ord) => (
                  <div key={ord.id} className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between text-xs">
                    <div>
                      <div className="font-bold">{ord.invoiceNo} · ₹{ord.totalInr}</div>
                      <div className="text-[10px] text-[#657A94]">{ord.status.toUpperCase()} · {ord.items.length} item(s)</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadJsonFile(`${ord.invoiceNo}.json`, ord)}
                      className="text-[#1682FB] font-bold text-[10.5px] cursor-pointer"
                    >
                      Receipt
                    </button>
                  </div>
                ))}
              </div>

              {/* CRM & Appointments */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                  <div className="text-xs font-bold">Customer CRM</div>
                  <div className="flex gap-1.5">
                    <input value={crmName} onChange={(e) => setCrmName(e.target.value)} placeholder="Name" className="w-1/2 px-2 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-[11px]" />
                    <input value={crmPhone} onChange={(e) => setCrmPhone(e.target.value)} placeholder="Phone" className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-[11px]" />
                    <button
                      type="button"
                      onClick={() => {
                        if (!crmName.trim()) return;
                        onUpdateSuite((p) => ({
                          ...p,
                          business: {
                            ...p.business,
                            customers: [{ id: `c_${Date.now()}`, name: crmName.trim(), phone: crmPhone.trim(), label: 'Lead', note: '', ordersCount: 0 }, ...p.business.customers],
                          },
                        }));
                        setCrmName('');
                        setCrmPhone('');
                      }}
                      className="px-2 rounded-lg bg-[#1682FB] text-white cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  {suite.business.customers.slice(0, 4).map((c) => (
                    <div key={c.id} className="text-[11px] flex justify-between">
                      <span>{c.name} ({c.label})</span>
                      <span className="text-[#657A94]">{c.phone}</span>
                    </div>
                  ))}
                </div>

                <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                  <div className="text-xs font-bold">Appointment Booking</div>
                  <input value={apptName} onChange={(e) => setApptName(e.target.value)} placeholder="Customer" className="w-full px-2 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-[11px]" />
                  <div className="flex gap-1.5">
                    <input value={apptService} onChange={(e) => setApptService(e.target.value)} placeholder="Service" className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-[11px]" />
                    <input value={apptTime} onChange={(e) => setApptTime(e.target.value)} type="datetime-local" className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-[10px]" />
                    <button
                      type="button"
                      onClick={() => {
                        if (!apptName.trim()) return;
                        onUpdateSuite((p) => ({
                          ...p,
                          business: {
                            ...p.business,
                            appointments: [{ id: `ap_${Date.now()}`, customerName: apptName.trim(), service: apptService.trim() || 'Booking', dateTime: apptTime, status: 'confirmed' }, ...p.business.appointments],
                          },
                        }));
                        setApptName('');
                        setApptService('');
                      }}
                      className="px-2 rounded-lg bg-[#1682FB] text-white cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* PAYMENTS & BILLS */}
          {tab === 'payments' && (
            <div className="space-y-4">
              {paymentsBlockedByParent && (
                <div className="p-3.5 rounded-2xl bg-rose-500/12 border border-rose-500/35 text-xs text-rose-600 dark:text-rose-300 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>
                      <strong>Parental Controls Active:</strong> UPI & Payments are locked on this account.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTab('nextlevel')}
                    className="px-2.5 py-1 rounded-full bg-rose-600 text-white text-[10.5px] font-bold shrink-0 cursor-pointer"
                  >
                    Parent PIN
                  </button>
                </div>
              )}
              <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">
                <strong>Compliance Note:</strong> Live bank-to-bank transfers & merchant payouts require regulated payment providers (UPI/bank licensing). Below you can use UPI deep links, payment requests, split bills, receipts & expense tracking safely.
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                <input disabled={paymentsBlockedByParent} value={suite.payments.upiId} onChange={(e) => onUpdateSuite((p) => ({ ...p, payments: { ...p.payments, upiId: e.target.value } }))} placeholder="Your UPI ID (name@bank)" className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs disabled:opacity-50" />
                <input disabled={paymentsBlockedByParent} value={suite.payments.paymentPin} onChange={(e) => onUpdateSuite((p) => ({ ...p, payments: { ...p.payments, paymentPin: e.target.value.slice(0, 6) } }))} type="password" placeholder="App Payment PIN" className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs disabled:opacity-50" />
                <select disabled={paymentsBlockedByParent} value={suite.payments.currency} onChange={(e) => onUpdateSuite((p) => ({ ...p, payments: { ...p.payments, currency: e.target.value as MingleSuiteState['payments']['currency'] } }))} className="px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#233245] text-xs disabled:opacity-50">
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="AED">AED</option>
                </select>
              </div>
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold">Record Payment / Send Request / Refund</div>
                <div className="grid grid-cols-3 gap-2">
                  <input disabled={paymentsBlockedByParent} value={payParty} onChange={(e) => setPayParty(e.target.value)} placeholder="Person / Merchant" className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs disabled:opacity-50" />
                  <input disabled={paymentsBlockedByParent} value={payAmt} onChange={(e) => setPayAmt(e.target.value)} type="number" placeholder="Amount" className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs disabled:opacity-50" />
                  <input disabled={paymentsBlockedByParent} value={payNote} onChange={(e) => setPayNote(e.target.value)} placeholder="Note" className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs disabled:opacity-50" />
                </div>
                <div className="flex flex-wrap gap-2">
                  {(['send', 'receive', 'request', 'refund'] as const).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      disabled={paymentsBlockedByParent}
                      onClick={() => {
                        if (paymentsBlockedByParent) {
                          return flash('Payments locked by Parental Controls.');
                        }
                        if (!payParty.trim() || !Number(payAmt)) return;
                        onUpdateSuite((p) => ({
                          ...p,
                          payments: {
                            ...p.payments,
                            transactions: [
                              {
                                id: `tx_${Date.now()}`,
                                type: tp,
                                counterparty: payParty.trim(),
                                amount: Number(payAmt),
                                currency: p.payments.currency,
                                note: payNote.trim(),
                                status: tp === 'request' ? 'requested' : tp === 'refund' ? 'refunded' : 'completed',
                                atMs: Date.now(),
                                refId: `REF${String(Date.now()).slice(-6)}`,
                              },
                              ...p.payments.transactions,
                            ],
                          },
                        }));
                        setPayParty('');
                        setPayAmt('');
                        setPayNote('');
                        flash(`${tp.toUpperCase()} entry logged!`);
                      }}
                      className="px-3 py-1.5 rounded-full bg-[#1682FB] disabled:opacity-45 text-white text-[11px] font-bold uppercase cursor-pointer"
                    >
                      + {tp}
                    </button>
                  ))}
                  {!paymentsBlockedByParent && suite.payments.upiId && Number(payAmt) > 0 && (
                    <a
                      href={`upi://pay?pa=${encodeURIComponent(suite.payments.upiId)}&am=${encodeURIComponent(payAmt)}&cu=INR&tn=${encodeURIComponent(payNote || 'MingleWaveChat')}`}
                      className="px-3 py-1.5 rounded-full bg-amber-500 text-[#0B1220] text-[11px] font-bold"
                    >
                      Open UPI App
                    </a>
                  )}
                </div>
              </div>

              {/* Split Bill Calculator */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold">Split Bills & Group Expense Tracker</div>
                <div className="grid grid-cols-3 gap-2">
                  <input value={splitTitle} onChange={(e) => setSplitTitle(e.target.value)} placeholder="Trip / Dinner" className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs" />
                  <input value={splitTotal} onChange={(e) => setSplitTotal(e.target.value)} type="number" placeholder="Total ₹" className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs" />
                  <input value={splitMembers} onChange={(e) => setSplitMembers(e.target.value)} placeholder="A, B, C" className="px-2.5 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs" />
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const list = splitMembers.split(',').map((x) => x.trim()).filter(Boolean);
                    const total = Number(splitTotal);
                    if (!splitTitle.trim() || !total || list.length === 0) return;
                    onUpdateSuite((p) => ({
                      ...p,
                      payments: {
                        ...p.payments,
                        splitBills: [{ id: `sb_${Date.now()}`, title: splitTitle.trim(), totalAmount: total, members: list, perPerson: Math.ceil(total / list.length), settled: false, atMs: Date.now() }, ...p.payments.splitBills],
                      },
                    }));
                    setSplitTitle('');
                    setSplitTotal('');
                  }}
                  className="px-4 py-1.5 rounded-full bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                >
                  Split Bill
                </button>
                {suite.payments.splitBills.map((sb) => (
                  <div key={sb.id} className="text-xs p-2 rounded-xl bg-white dark:bg-[#233245] flex justify-between">
                    <span>{sb.title} ({sb.members.length} ppl)</span>
                    <strong className="text-[#1682FB]">₹{sb.perPerson} each</strong>
                  </div>
                ))}
              </div>
              {suite.payments.transactions.map((tx) => (
                <div key={tx.id} className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between text-xs">
                  <div>
                    <div className="font-bold uppercase">{tx.type} · {tx.counterparty}</div>
                    <div className="text-[10px] text-[#657A94]">{tx.refId} · {tx.note || tx.status}</div>
                  </div>
                  <span className="font-bold text-[#1682FB]">{tx.currency} {tx.amount}</span>
                </div>
              ))}
            </div>
          )}

          {/* NEXT-LEVEL */}
          {tab === 'nextlevel' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {(
                  [
                    ['liveLocationSharing', 'Live Location (Consent)'],
                    ['nearbyOptIn', 'Nearby Users Opt-In'],
                    ['nearbyGroupsOptIn', 'Nearby Groups Opt-In'],
                    ['nearbyBusinessOptIn', 'Nearby Business'],
                    ['walkieTalkieMode', 'Walkie-Talkie Mode'],
                    ['suspiciousWarningEnabled', 'Suspicious Warnings'],
                    ['creatorMode', 'Creator Mode'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="p-2.5 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] flex items-center justify-between text-[11px] font-semibold">
                    <span>{lbl}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(suite.nextLevel[k])}
                      onChange={(e) => onUpdateSuite((p) => ({ ...p, nextLevel: { ...p.nextLevel, [k]: e.target.checked } }))}
                      className="accent-[#1682FB]"
                    />
                  </label>
                ))}
              </div>

              {/* Real Enforced Parental Controls Panel */}
              <div className="p-4 rounded-2xl bg-[#1682FB]/10 border border-[#1682FB]/35 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-[#1682FB]" />
                    <div>
                      <div className="text-xs font-extrabold text-[#0B1220] dark:text-white flex items-center gap-1.5">
                        <span>Parental Controls & Child Safety</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase ${
                            suite.nextLevel.parentalControlsEnabled
                              ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300'
                              : 'bg-slate-500/20 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {suite.nextLevel.parentalControlsEnabled ? 'ACTIVE' : 'OFF'}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-[#657A94] dark:text-[#8DA2C0]">
                        {suite.nextLevel.parentalDailyLimitMin > 0
                          ? `Today Used: ${suite.nextLevel.parentalDailyUsedMin || 0} / ${suite.nextLevel.parentalDailyLimitMin + (suite.nextLevel.parentalBonusMin || 0)} min`
                          : 'Unlimited daily screen time'}
                      </div>
                    </div>
                  </div>
                  {suite.nextLevel.parentalControlsEnabled && suite.nextLevel.parentalPin && parentalUnlocked && (
                    <button
                      type="button"
                      onClick={() => setParentalUnlocked(false)}
                      className="px-2.5 py-1 rounded-full bg-[#1682FB] text-white text-[10.5px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Lock className="w-3 h-3" />
                      <span>Lock Settings</span>
                    </button>
                  )}
                </div>

                {suite.nextLevel.parentalControlsEnabled &&
                suite.nextLevel.parentalPin &&
                !parentalUnlocked ? (
                  <div className="p-3 rounded-xl bg-white dark:bg-[#0E1621] border border-black/10 dark:border-white/10 space-y-2">
                    <div className="text-xs font-bold flex items-center gap-1.5 text-[#0B1220] dark:text-white">
                      <Lock className="w-3.5 h-3.5 text-amber-500" />
                      <span>Enter 4-Digit Parent PIN to Modify Parental Controls</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={4}
                        value={parentPinUnlockInput}
                        onChange={(e) => {
                          setParentPinError('');
                          setParentPinUnlockInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                        }}
                        placeholder="4-digit Parent PIN"
                        className="flex-1 px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] text-xs font-mono tracking-widest"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (parentPinUnlockInput === suite.nextLevel.parentalPin) {
                            setParentalUnlocked(true);
                            setParentPinUnlockInput('');
                            setParentPinError('');
                            flash('Parental Controls unlocked!');
                          } else {
                            setParentPinError('Incorrect Parent PIN.');
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Unlock</span>
                      </button>
                    </div>
                    {parentPinError && (
                      <div className="text-[11px] font-semibold text-rose-500">{parentPinError}</div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {!suite.nextLevel.parentalPin && (
                      <div className="p-2.5 rounded-xl bg-white/80 dark:bg-[#0E1621]/80 flex flex-wrap items-center gap-2">
                        <input
                          type="password"
                          inputMode="numeric"
                          maxLength={4}
                          value={newParentPinInput}
                          onChange={(e) => {
                            setParentPinError('');
                            setNewParentPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                          }}
                          placeholder="Set 4-digit Parent PIN"
                          className="flex-1 min-w-[140px] px-3 py-1.5 rounded-lg bg-[#EFF3F8] dark:bg-[#17212B] text-xs font-mono tracking-widest"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (!/^\d{4}$/.test(newParentPinInput)) {
                              setParentPinError('Enter an exact 4-digit PIN.');
                              return;
                            }
                            onUpdateSuite((p) => ({
                              ...p,
                              nextLevel: {
                                ...p.nextLevel,
                                parentalPin: newParentPinInput,
                                parentalControlsEnabled: true,
                              },
                            }));
                            setNewParentPinInput('');
                            setParentPinError('');
                            flash('Parent PIN saved & Parental Controls enabled!');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#1682FB] text-white text-[11px] font-bold cursor-pointer"
                        >
                          Save PIN & Enable
                        </button>
                      </div>
                    )}
                    {parentPinError && (
                      <div className="text-[11px] font-semibold text-rose-500">{parentPinError}</div>
                    )}

                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#17212B] text-xs">
                      <span className="font-bold">Enable Parental Controls</span>
                      <input
                        type="checkbox"
                        disabled={isMinorAccount && suite.nextLevel.parentalControlsEnabled && !suite.nextLevel.parentalPin}
                        checked={suite.nextLevel.parentalControlsEnabled}
                        onChange={(e) => {
                          if (e.target.checked && !suite.nextLevel.parentalPin) {
                            setParentPinError('Set a 4-digit Parent PIN above first to turn on Parental Controls.');
                            return;
                          }
                          onUpdateSuite((p) => ({
                            ...p,
                            nextLevel: { ...p.nextLevel, parentalControlsEnabled: e.target.checked },
                          }));
                        }}
                        className="accent-[#1682FB] w-4 h-4"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(
                        [
                          ['parentalBlockPublicDiscovery', 'Block Public Discovery & Search'],
                          ['parentalBlockPayments', 'Block Payments, UPI & Checkout'],
                          ['parentalBlockExternalLinks', 'Block External Links & APKs'],
                          ['parentalBlockUnknownCalls', 'Block Unknown Calls & Strangers'],
                          ['parentalSafeWordFilter', 'Safe-Word Profanity Filter'],
                        ] as const
                      ).map(([k, lbl]) => (
                        <label
                          key={k}
                          className="p-2.5 rounded-xl bg-white dark:bg-[#17212B] flex items-center justify-between gap-2 text-[11px] font-semibold"
                        >
                          <span>{lbl}</span>
                          <input
                            type="checkbox"
                            checked={Boolean(suite.nextLevel[k])}
                            onChange={(e) =>
                              onUpdateSuite((p) => ({
                                ...p,
                                nextLevel: { ...p.nextLevel, [k]: e.target.checked },
                              }))
                            }
                            className="accent-[#1682FB]"
                          />
                        </label>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-white dark:bg-[#17212B] text-xs">
                      <span className="font-semibold">Daily Screen Time Limit</span>
                      <select
                        value={suite.nextLevel.parentalDailyLimitMin}
                        onChange={(e) =>
                          onUpdateSuite((p) => ({
                            ...p,
                            nextLevel: {
                              ...p.nextLevel,
                              parentalDailyLimitMin: Number(e.target.value),
                            },
                          }))
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-[#EFF3F8] dark:bg-[#233245] text-xs font-bold"
                      >
                        <option value={30}>30 min / day</option>
                        <option value={60}>1 hour / day</option>
                        <option value={90}>1.5 hours / day</option>
                        <option value={120}>2 hours / day</option>
                        <option value={180}>3 hours / day</option>
                        <option value={0}>Unlimited</option>
                      </select>
                    </div>
                  </div>
                )}
              </div>

              {/* Audio Rooms */}
              <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                <div className="text-xs font-bold">Live Audio Rooms & Shared Spaces</div>
                <div className="flex gap-2">
                  <input value={roomTitle} onChange={(e) => setRoomTitle(e.target.value)} placeholder="Start a live audio room..." className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs" />
                  <button
                    type="button"
                    onClick={() => {
                      if (!roomTitle.trim()) return;
                      onUpdateSuite((p) => ({
                        ...p,
                        nextLevel: {
                          ...p.nextLevel,
                          audioRooms: [{ id: `rm_${Date.now()}`, title: roomTitle.trim(), topic: 'Live Talk', hostName: account?.displayName || 'You', listeners: 1, joined: true, live: true }, ...p.nextLevel.audioRooms],
                        },
                      }));
                      setRoomTitle('');
                    }}
                    className="px-3 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer"
                  >
                    Host
                  </button>
                </div>
                {suite.nextLevel.audioRooms.map((rm) => (
                  <div key={rm.id} className="p-2 rounded-xl bg-white dark:bg-[#233245] flex items-center justify-between text-xs">
                    <span><strong>{rm.title}</strong> · {rm.listeners} listening</span>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateSuite((p) => ({
                          ...p,
                          nextLevel: {
                            ...p.nextLevel,
                            audioRooms: p.nextLevel.audioRooms.map((x) =>
                              x.id === rm.id ? { ...x, joined: !x.joined, listeners: x.listeners + (x.joined ? -1 : 1) } : x
                            ),
                          },
                        }))
                      }
                      className="px-2.5 py-1 rounded-full bg-[#1682FB] text-white text-[10px] font-bold cursor-pointer"
                    >
                      {rm.joined ? 'Leave' : 'Join'}
                    </button>
                  </div>
                ))}
              </div>

              {/* Shared Tasks & Calendar Events */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                  <div className="text-xs font-bold">Shared Task Lists</div>
                  <div className="flex gap-1.5">
                    <input value={taskTitle} onChange={(e) => setTaskTitle(e.target.value)} placeholder="Add shared task" className="flex-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-xs" />
                    <button
                      type="button"
                      onClick={() => {
                        if (!taskTitle.trim()) return;
                        onUpdateSuite((p) => ({ ...p, nextLevel: { ...p.nextLevel, sharedTasks: [{ id: `t_${Date.now()}`, title: taskTitle.trim(), assignee: 'Team', done: false }, ...p.nextLevel.sharedTasks] } }));
                        setTaskTitle('');
                      }}
                      className="px-2.5 rounded-lg bg-[#1682FB] text-white cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  {suite.nextLevel.sharedTasks.map((tk) => (
                    <label key={tk.id} className="flex items-center gap-2 text-xs">
                      <input type="checkbox" checked={tk.done} onChange={() => onUpdateSuite((p) => ({ ...p, nextLevel: { ...p.nextLevel, sharedTasks: p.nextLevel.sharedTasks.map((x) => (x.id === tk.id ? { ...x, done: !x.done } : x)) } }))} className="accent-[#1682FB]" />
                      <span className={tk.done ? 'line-through opacity-55' : ''}>{tk.title}</span>
                    </label>
                  ))}
                </div>

                <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                  <div className="text-xs font-bold">Shared Calendar & Events</div>
                  <div className="flex gap-1.5">
                    <input value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="Event title" className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-xs" />
                    <input type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="px-2 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-[10px]" />
                    <button
                      type="button"
                      onClick={() => {
                        if (!eventTitle.trim()) return;
                        onUpdateSuite((p) => ({ ...p, nextLevel: { ...p.nextLevel, sharedEvents: [{ id: `ev_${Date.now()}`, title: eventTitle.trim(), dateTime: eventDate, location: 'Online' }, ...p.nextLevel.sharedEvents] } }));
                        setEventTitle('');
                      }}
                      className="px-2.5 rounded-lg bg-[#1682FB] text-white cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  {suite.nextLevel.sharedEvents.map((ev) => (
                    <div key={ev.id} className="text-xs">{ev.title} · <span className="text-[#657A94]">{ev.dateTime}</span></div>
                  ))}
                </div>
              </div>

              {/* Emergency SOS & Digital Gifts */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-2xl bg-red-500/10 border border-red-500/30 space-y-2">
                  <div className="text-xs font-bold text-red-500">Emergency SOS Contacts</div>
                  <div className="flex gap-1.5">
                    <input value={sosName} onChange={(e) => setSosName(e.target.value)} placeholder="Name" className="w-1/2 px-2 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-xs" />
                    <input value={sosPhone} onChange={(e) => setSosPhone(e.target.value)} placeholder="Phone" className="flex-1 px-2 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-xs" />
                    <button
                      type="button"
                      onClick={() => {
                        if (!sosName.trim() || !sosPhone.trim()) return;
                        onUpdateSuite((p) => ({ ...p, nextLevel: { ...p.nextLevel, sosContacts: [...p.nextLevel.sosContacts, { id: `sos_${Date.now()}`, name: sosName.trim(), phone: sosPhone.trim() }] } }));
                        setSosName('');
                        setSosPhone('');
                      }}
                      className="px-2.5 rounded-lg bg-red-600 text-white cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                  {suite.nextLevel.sosContacts.map((sc) => (
                    <div key={sc.id} className="flex justify-between text-xs">
                      <a href={`tel:${sc.phone}`} className="font-bold text-red-500">{sc.name}: {sc.phone}</a>
                      <button type="button" onClick={() => onUpdateSuite((p) => ({ ...p, nextLevel: { ...p.nextLevel, sosContacts: p.nextLevel.sosContacts.filter((x) => x.id !== sc.id) } }))} className="text-red-500 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                    </div>
                  ))}
                </div>

                <div className="p-3 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2">
                  <div className="text-xs font-bold">Send Digital Gift</div>
                  <input value={giftTo} onChange={(e) => setGiftTo(e.target.value)} placeholder="Recipient name" className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#233245] text-xs" />
                  <div className="flex flex-wrap gap-1.5">
                    {['🌹 Rose', '👑 Crown', '🚀 Rocket', '💎 Gem'].map((gf) => (
                      <button
                        key={gf}
                        type="button"
                        onClick={() => {
                          if (!giftTo.trim()) return flash('Enter recipient name first.');
                          onUpdateSuite((p) => ({ ...p, nextLevel: { ...p.nextLevel, giftsSent: [{ id: `g_${Date.now()}`, gift: gf, to: giftTo.trim(), atMs: Date.now() }, ...p.nextLevel.giftsSent] } }));
                          flash(`Sent ${gf} to ${giftTo.trim()}!`);
                        }}
                        className="px-2.5 py-1 rounded-full bg-white dark:bg-[#233245] text-xs font-semibold cursor-pointer"
                      >
                        {gf}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Mini Chat Game: Tic-Tac-Toe */}
              <div className="p-3.5 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] flex flex-col sm:flex-row items-center gap-4">
                <div className="space-y-1 text-center sm:text-left">
                  <div className="text-xs font-bold flex items-center justify-center sm:justify-start gap-1.5">
                    <Gamepad2 className="w-4 h-4 text-[#1682FB]" />
                    <span>Mini Game: Tic-Tac-Toe</span>
                  </div>
                  <div className="text-[11px] text-[#657A94]">
                    {winner ? (winner === 'Draw' ? 'Match Draw!' : `Winner: ${winner}!`) : `Turn: ${xTurn ? 'X' : 'O'}`}
                  </div>
                  <button type="button" onClick={() => { setBoard(Array(9).fill(null)); setXTurn(true); }} className="px-3 py-1 rounded-full bg-[#1682FB] text-white text-[10.5px] font-bold cursor-pointer">
                    Reset
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {board.map((cell, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (cell || winner) return;
                        const next = [...board];
                        next[idx] = xTurn ? 'X' : 'O';
                        setBoard(next);
                        setXTurn(!xTurn);
                      }}
                      className="w-11 h-11 rounded-xl bg-white dark:bg-[#233245] font-extrabold text-sm text-[#1682FB] cursor-pointer"
                    >
                      {cell}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
