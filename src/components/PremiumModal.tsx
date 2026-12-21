import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CreditCard,
  Crown,
  Download,
  Eye,
  EyeOff,
  Ghost,
  Loader2,
  Lock,
  Plus,
  Receipt,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  DEFAULT_PREMIUM_PLANS,
  downloadJsonFile,
  type MingleFeatureState,
  type PremiumPlanId,
  type PremiumPlanSpec,
  type PremiumStatusSnapshot,
} from '../lib/features';

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
    contact?: string;
  };
  notes?: Record<string, string>;
  theme?: { color?: string };
  modal?: { ondismiss?: () => void };
  handler: (response: RazorpaySuccessResponse) => void;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, callback: (resp: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

let razorpayScriptPromise: Promise<boolean> | null = null;

function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.Razorpay) return Promise.resolve(true);
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)), { once: true });
      existing.addEventListener('error', () => {
        razorpayScriptPromise = null;
        resolve(false);
      }, { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.body.appendChild(script);
  });

  return razorpayScriptPromise;
}

interface PremiumModalProps {
  features: MingleFeatureState;
  onUpdateFeatures: (updater: (prev: MingleFeatureState) => MingleFeatureState) => void;
  contactsCount: number;
  callsCount: number;
  premiumStatus: PremiumStatusSnapshot | null;
  premiumLoading: boolean;
  onGetIdToken: () => Promise<string>;
  onRefreshPremiumStatus: () => Promise<PremiumStatusSnapshot | null>;
  userName: string;
  userEmail: string;
  userPhone: string;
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

function formatDate(ms: number): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export const PremiumModal: React.FC<PremiumModalProps> = ({
  features,
  onUpdateFeatures,
  contactsCount,
  callsCount,
  premiumStatus,
  premiumLoading,
  onGetIdToken,
  onRefreshPremiumStatus,
  userName,
  userEmail,
  userPhone,
  onClose,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<PremiumPlanId>('quarterly');
  const [paying, setPaying] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [setupRequiredBanner, setSetupRequiredBanner] = useState(false);
  const [familyName, setFamilyName] = useState('');
  const [familyPhone, setFamilyPhone] = useState('');
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Admin manual grant form (shown only if server confirms verified owner email)
  const [adminTarget, setAdminTarget] = useState('');
  const [adminPlanId, setAdminPlanId] = useState<PremiumPlanId>('monthly');
  const [adminBusy, setAdminBusy] = useState(false);

  const plans: PremiumPlanSpec[] =
    premiumStatus?.plans && premiumStatus.plans.length > 0
      ? premiumStatus.plans
      : DEFAULT_PREMIUM_PLANS;

  const isPremiumActive = Boolean(premiumStatus?.isPremium);
  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0];

  useEffect(() => {
    void onRefreshPremiumStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const flash = (text: string, type: 'ok' | 'err' = 'ok') => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 5000);
  };

  const daysRemaining =
    isPremiumActive && premiumStatus?.expiresAtMs
      ? Math.max(1, Math.ceil((premiumStatus.expiresAtMs - Date.now()) / (24 * 60 * 60 * 1000)))
      : 0;

  const handlePayNow = async () => {
    if (paying || verifying) return;
    setPaying(true);
    setNotice(null);
    setSetupRequiredBanner(false);

    try {
      const idToken = await onGetIdToken();
      if (!idToken) {
        flash('Pehle apna account sign in karein payment karne ke liye.', 'err');
        setPaying(false);
        return;
      }

      const createResp = await apiFetch('/api/premium/create-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ planId: selectedPlan.id }),
      });

      const orderData = (await createResp.json().catch(() => ({}))) as {
        error?: string;
        needsSetup?: boolean;
        keyId?: string;
        orderId?: string;
        amount?: number;
        currency?: string;
        plan?: PremiumPlanSpec;
        prefill?: { email?: string };
      };

      if (!createResp.ok) {
        if (orderData.needsSetup) {
          setSetupRequiredBanner(true);
        }
        flash(orderData.error || 'Could not start payment order.', 'err');
        setPaying(false);
        return;
      }

      const loaded = await loadRazorpayCheckoutScript();
      if (!loaded || !window.Razorpay || !orderData.keyId || !orderData.orderId) {
        flash('Razorpay Checkout load nahi ho paya. Internet check karke dobara try karein.', 'err');
        setPaying(false);
        return;
      }

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount || selectedPlan.amountPaise,
        currency: orderData.currency || 'INR',
        name: 'MingleWaveChat Premium',
        description: `${selectedPlan.name} (${selectedPlan.durationDays} days)`,
        order_id: orderData.orderId,
        prefill: {
          name: userName || undefined,
          email: orderData.prefill?.email || userEmail || undefined,
          contact: userPhone || undefined,
        },
        notes: {
          planId: selectedPlan.id,
        },
        theme: { color: '#00A884' },
        modal: {
          ondismiss: () => {
            setPaying(false);
          },
        },
        handler: async (paymentResp) => {
          setPaying(false);
          setVerifying(true);
          try {
            const freshToken = await onGetIdToken();
            const verifyResp = await apiFetch('/api/premium/verify-payment', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${freshToken}`,
              },
              body: JSON.stringify({
                razorpay_order_id: paymentResp.razorpay_order_id,
                razorpay_payment_id: paymentResp.razorpay_payment_id,
                razorpay_signature: paymentResp.razorpay_signature,
              }),
            });

            const verifyData = (await verifyResp.json().catch(() => ({}))) as {
              verified?: boolean;
              error?: string;
            };

            if (!verifyResp.ok || !verifyData.verified) {
              flash(verifyData.error || 'Payment verification failed on server.', 'err');
              return;
            }

            await onRefreshPremiumStatus();
            flash('Payment verified! MingleWaveChat Premium is now active on your account.', 'ok');
          } catch {
            flash('Network error while verifying payment. Please refresh status in a moment.', 'err');
          } finally {
            setVerifying(false);
          }
        },
      });

      rzp.on('payment.failed', (resp) => {
        setPaying(false);
        flash(resp.error?.description || 'Payment failed or cancelled.', 'err');
      });

      rzp.open();
    } catch {
      setPaying(false);
      flash('Unable to reach payment server right now. Please try again.', 'err');
    }
  };

  const handleAdminAction = async (action: 'grant' | 'revoke', overrideUid?: string) => {
    setAdminBusy(true);
    try {
      const idToken = await onGetIdToken();
      const target = (overrideUid || adminTarget || userEmail).trim();
      const isEmail = target.includes('@');
      const resp = await apiFetch('/api/premium/admin-grant', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          action,
          planId: adminPlanId,
          targetEmail: isEmail ? target : undefined,
          targetUid: isEmail ? undefined : target,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as { error?: string };
      if (!resp.ok) {
        flash(data.error || 'Admin action failed.', 'err');
        return;
      }
      await onRefreshPremiumStatus();
      setAdminTarget('');
      flash(action === 'grant' ? 'Premium granted by owner.' : 'Premium revoked.', 'ok');
    } catch {
      flash('Could not complete admin request.', 'err');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAddFamilyMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPremiumActive) return;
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

  const gatewayUnconfigured =
    setupRequiredBanner || (premiumStatus !== null && !premiumStatus.configured);

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-lg bg-white dark:bg-[#111B21] rounded-t-3xl sm:rounded-3xl max-h-[92dvh] flex flex-col overflow-hidden border border-amber-400/30 shadow-2xl">
        <header className="px-5 py-4 bg-gradient-to-r from-[#0F2A24] via-[#008069] to-amber-600 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
              <Crown className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold leading-tight">MingleWaveChat Premium</h2>
                {premiumStatus?.mode === 'test' && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-300 text-[#111B21] text-[9px] font-bold uppercase tracking-wide">
                    Test Mode
                  </span>
                )}
              </div>
              <p className="text-[11px] text-white/85">
                {isPremiumActive
                  ? `Active · ${premiumStatus?.planName || 'Premium'} (${daysRemaining}d left)`
                  : 'Real Subscription · UPI, GPay, PhonePe, Paytm & Cards'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void onRefreshPremiumStatus()}
              className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
              aria-label="Refresh Premium status"
            >
              <RefreshCw className={`w-4 h-4 ${premiumLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="w-9 h-9 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer"
              aria-label="Close Premium"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {notice && (
            <div
              className={`p-3 rounded-xl text-xs font-medium flex items-start gap-2 border ${
                notice.type === 'err'
                  ? 'bg-red-500/10 border-red-500/30 text-red-600 dark:text-red-300'
                  : 'bg-[#00A884]/15 border-[#00A884]/30 text-[#008069] dark:text-[#25D366]'
              }`}
            >
              {notice.type === 'err' ? (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{notice.text}</span>
            </div>
          )}

          {/* Server-Verified Active Subscription Card */}
          {isPremiumActive && premiumStatus && (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/15 via-amber-500/10 to-transparent border border-[#00A884]/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#00A884]" />
                  <div>
                    <div className="text-sm font-bold text-[#111B21] dark:text-[#E9EDEF]">
                      {premiumStatus.planName || 'Premium Plan'} Active
                    </div>
                    <div className="text-[11px] text-[#54656F] dark:text-[#AEBAC1]">
                      Server-verified · Valid until {formatDate(premiumStatus.expiresAtMs)}
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-400 text-[#111B21] text-[10px] font-bold flex items-center gap-1 shrink-0">
                  <Crown className="w-3 h-3" />
                  <span>PRO</span>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10.5px] text-[#54656F] dark:text-[#AEBAC1] bg-white/60 dark:bg-[#202C33]/80 p-2.5 rounded-xl">
                <div>
                  <span className="block text-[9.5px] uppercase tracking-wide opacity-70">
                    Payment ID
                  </span>
                  <span className="font-mono font-semibold text-[#111B21] dark:text-[#E9EDEF] break-all">
                    {premiumStatus.paymentId || 'Verified'}
                  </span>
                </div>
                <div>
                  <span className="block text-[9.5px] uppercase tracking-wide opacity-70">
                    Activated Via
                  </span>
                  <span className="font-semibold text-[#111B21] dark:text-[#E9EDEF] capitalize">
                    {premiumStatus.provider === 'razorpay' ? 'Razorpay (Verified)' : 'Owner Grant'}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Setup Required Honest Notice (when gateway keys are missing) */}
          {gatewayUnconfigured && (
            <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/35 space-y-2">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-700 dark:text-amber-300">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>Real Payment Gateway Setup Pending</span>
              </div>
              <p className="text-[11.5px] text-[#54656F] dark:text-[#AEBAC1] leading-relaxed">
                Free preview unlock hata diya gaya hai. Asli payments (UPI, GPay, PhonePe, Paytm,
                Cards) chalu karne ke liye owner ko{' '}
                <strong className="text-[#111B21] dark:text-[#E9EDEF]">Settings → Secrets</strong>{' '}
                mein Razorpay keys add karni hongi:
              </p>
              <div className="text-[11px] font-mono bg-white/80 dark:bg-[#202C33] rounded-xl p-2.5 text-[#111B21] dark:text-[#E9EDEF] space-y-1">
                <div>RAZORPAY_KEY_ID</div>
                <div>RAZORPAY_KEY_SECRET</div>
                <div className="text-[10px] font-sans text-[#667781] dark:text-[#8696A0] pt-0.5">
                  Optional webhook verification: <span className="font-mono">RAZORPAY_WEBHOOK_SECRET</span>
                </div>
              </div>
            </div>
          )}

          {/* Real Pricing Plans */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold uppercase tracking-wide text-[#008069] dark:text-[#00A884]">
                {isPremiumActive ? 'Extend / Renew Plan' : 'Choose a Real Plan'}
              </div>
              <div className="flex items-center gap-1 text-[10.5px] text-[#667781] dark:text-[#8696A0]">
                <CreditCard className="w-3.5 h-3.5" />
                <span>INR · Razorpay</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {plans.map((plan) => {
                const selected = plan.id === selectedPlanId;
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                      selected
                        ? 'border-[#00A884] bg-[#00A884]/10 shadow-sm'
                        : 'border-black/10 dark:border-white/10 bg-[#F0F2F5] dark:bg-[#202C33] hover:border-[#00A884]/50'
                    }`}
                  >
                    <div>
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase tracking-wide ${
                          selected
                            ? 'bg-[#00A884] text-white'
                            : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {plan.badge}
                      </span>
                      <div className="text-xs font-bold text-[#111B21] dark:text-[#E9EDEF] mt-1.5">
                        {plan.name}
                      </div>
                    </div>
                    <div>
                      <div className="text-xl font-extrabold text-[#111B21] dark:text-[#E9EDEF]">
                        ₹{plan.amountInr}
                      </div>
                      <div className="text-[10px] text-[#667781] dark:text-[#8696A0] leading-tight">
                        {plan.durationDays} days · {plan.tagline}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={handlePayNow}
              disabled={paying || verifying}
              className="w-full py-3 rounded-full text-sm font-bold cursor-pointer transition-all bg-gradient-to-r from-[#00A884] to-amber-500 text-white shadow-md hover:brightness-105 disabled:opacity-60 flex items-center justify-center gap-2"
            >
              {paying || verifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{verifying ? 'Verifying payment securely...' : 'Opening Razorpay...'}</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {isPremiumActive ? 'Extend' : 'Pay'} ₹{selectedPlan.amountInr} · UPI / Card /
                    GPay
                  </span>
                </>
              )}
            </button>
            <p className="text-[10.5px] text-center text-[#667781] dark:text-[#8696A0]">
              Secured by Razorpay · Server-side signature verified · Zero fake auto-unlock
            </p>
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
                    {isPremiumActive ? (
                      <Check className="w-4 h-4 text-[#00A884] shrink-0 mt-1" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-[#8696A0] shrink-0 mt-1.5" />
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Verified Controls — Only Unlocked After Real Subscription */}
          {isPremiumActive && (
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
                          aria-label="Remove family member"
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
                    No profile views recorded on this device yet. Real visits from chats, status &
                    channels will appear here.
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

          {/* Billing / Receipt History */}
          {premiumStatus && premiumStatus.history.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#F0F2F5] dark:bg-[#202C33] space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#008069] dark:text-[#00A884]">
                <Receipt className="w-3.5 h-3.5" />
                <span>Billing & Receipt History</span>
              </div>
              <div className="space-y-1.5">
                {premiumStatus.history.map((h) => (
                  <div
                    key={`${h.orderId}_${h.paymentId}`}
                    className="p-2.5 rounded-xl bg-white dark:bg-[#2A3942] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#111B21] dark:text-[#E9EDEF] truncate">
                        {h.planName} · ₹{h.amountInr}
                      </div>
                      <div className="text-[10px] text-[#667781] dark:text-[#8696A0] font-mono truncate">
                        {h.paymentId} · {formatDate(h.activatedAtMs)}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase shrink-0 ${
                        h.status === 'active'
                          ? 'bg-[#00A884]/15 text-[#008069] dark:text-[#25D366]'
                          : 'bg-red-500/15 text-red-500'
                      }`}
                    >
                      {h.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Owner-Only Admin Panel (strictly verified on server) */}
          {premiumStatus?.isAdmin && (
            <div className="p-4 rounded-2xl bg-slate-900 text-slate-100 border border-amber-400/30 space-y-3">
              <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <Crown className="w-3.5 h-3.5" />
                <span>Owner Control Panel (VIP / Manual Grant)</span>
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={adminTarget}
                  onChange={(e) => setAdminTarget(e.target.value)}
                  placeholder="User email or UID (blank = you)"
                  className="flex-1 px-3 py-2 rounded-xl bg-slate-800 text-xs text-white placeholder:text-slate-400 focus:outline-none"
                />
                <select
                  value={adminPlanId}
                  onChange={(e) => setAdminPlanId(e.target.value as PremiumPlanId)}
                  className="px-2.5 py-2 rounded-xl bg-slate-800 text-xs text-white focus:outline-none"
                >
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                </select>
                <button
                  type="button"
                  disabled={adminBusy}
                  onClick={() => void handleAdminAction('grant')}
                  className="px-3 py-2 rounded-xl bg-amber-400 text-[#111B21] text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  Grant
                </button>
              </div>
              {premiumStatus.adminSubscribers && premiumStatus.adminSubscribers.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[10px] uppercase tracking-wide text-slate-400">
                    Active Subscribers ({premiumStatus.adminSubscribers.length})
                  </div>
                  {premiumStatus.adminSubscribers.map((sub) => (
                    <div
                      key={sub.uid}
                      className="flex items-center justify-between gap-2 text-[11px] bg-slate-800/80 px-2.5 py-2 rounded-lg"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-semibold">{sub.email || sub.uid}</span>
                        <span className="text-slate-400">
                          {' '}
                          · {sub.planId} ({sub.provider})
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={adminBusy}
                        onClick={() => void handleAdminAction('revoke', sub.uid)}
                        className="text-red-400 hover:underline font-semibold cursor-pointer shrink-0"
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
