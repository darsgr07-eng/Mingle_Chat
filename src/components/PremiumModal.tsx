import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Coins,
  Copy,
  CreditCard,
  Crown,
  Download,
  Eye,
  EyeOff,
  Ghost,
  Gift,
  Loader2,
  Lock,
  Plus,
  Receipt,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import {
  COIN_PREMIUM_COST,
  COIN_PREMIUM_OPTIONS,
  DEFAULT_PREMIUM_PLANS,
  downloadJsonFile,
  getPlanRequiredForFeature,
  getPlanSpecById,
  hasPremiumFeature,
  type CanonicalPremiumPlanId,
  type MingleFeatureState,
  type PremiumFeatureKey,
  type PremiumPlanId,
  type PremiumPlanSpec,
  type PremiumProvider,
  type PremiumStatusSnapshot,
} from '../lib/features';
import {
  claimAllPendingCoins,
  loadArcadeProfile,
  onArcadeProfileUpdated,
} from '../game/arcadeStore';
import {
  adminAdjustUserCoinsInFirestore,
  claimPendingCoinsInFirestore,
  listAllArcadeWalletsForAdmin,
  redeemCoinsForPremiumInFirestore,
  type CloudArcadeWallet,
} from '../lib/arcadeWalletFirestore';
import {
  adminGrantOrRevokeInFirestore,
  createRedeemCodesInFirestore,
  redeemCodeAtomicallyInFirestore,
  revokeRedeemCodeInFirestore,
} from '../lib/redeemFirestore';
import {
  reviewUpiRequestInFirestore,
  saveMerchantUpiConfigInFirestore,
  submitUpiProofInFirestore,
} from '../lib/upiFirestore';

interface PremiumModalProps {
  features: MingleFeatureState;
  onUpdateFeatures: (updater: (prev: MingleFeatureState) => MingleFeatureState) => void;
  contactsCount: number;
  callsCount: number;
  premiumStatus: PremiumStatusSnapshot | null;
  premiumLoading: boolean;
  onGetIdToken: () => Promise<string>;
  onRefreshPremiumStatus: () => Promise<PremiumStatusSnapshot | null>;
  userUid: string;
  userName: string;
  userEmail: string;
  userPhone: string;
  onClose: () => void;
}

type PaymentTab = 'gpay' | 'phonepe' | 'card' | 'redeem';

const PREMIUM_PERKS: {
  key: PremiumFeatureKey;
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  desc: string;
}[] = [
  { key: 'noAds', icon: Sparkles, title: 'No Advertisements', desc: '100% ad-free calling, chatting & updates experience' },
  { key: 'premiumBadge', icon: Crown, title: 'Premium Crown Badge', desc: 'Verified crown badge displayed beside your name' },
  { key: 'whoViewedProfile', icon: Eye, title: 'Who Viewed Your Profile', desc: 'See recent viewers from Profile, Chat, Status & Channels' },
  { key: 'hidePhoneNumber', icon: Lock, title: 'Hide Phone Number', desc: 'Mask your mobile number across profile, chats & calls' },
  { key: 'ghostCall', icon: Ghost, title: 'Ghost Call (Anonymous Calling)', desc: 'Hide your caller ID when placing voice or video calls' },
  { key: 'incognitoMode', icon: EyeOff, title: 'Incognito Mode', desc: 'Hide online status & blue read ticks invisibly' },
  { key: 'advancedSpamBlock', icon: ShieldAlert, title: 'Advanced Spam Blocking', desc: 'Truecaller-style auto-block for spam & scam numbers' },
  { key: 'backups', icon: Download, title: 'Contact, Call & Blocklist Backup', desc: 'Export encrypted JSON protection backups anytime' },
  { key: 'familyProtection', icon: Users, title: 'Family Protection & Remote Sync', desc: 'Protect family numbers with shared spam block rules' },
  { key: 'aiCallAssistant', icon: Shield, title: 'AI Call Assistant', desc: 'AI answers & talks naturally inside calls' },
  { key: 'aiCallSummaries', icon: ShieldCheck, title: 'AI Call Recording Summaries', desc: 'Auto-summarize recorded call transcripts with AI' },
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

function formatProviderLabel(provider: PremiumProvider | ''): string {
  switch (provider) {
    case 'gpay':
      return 'Google Pay (GPay)';
    case 'phonepe':
      return 'PhonePe';
    case 'card':
      return 'Credit / Debit Card';
    case 'redeem':
      return 'Redeem Code';
    case 'coins':
      return '10,000 Game Coins';
    case 'admin':
      return 'Owner Grant';
    default:
      return 'Verified';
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
  userUid,
  userEmail,
  onClose,
}) => {
  const [selectedPlanId, setSelectedPlanId] = useState<CanonicalPremiumPlanId>('guard');
  const [activeTab, setActiveTab] = useState<PaymentTab>('gpay');

  // UPI (GPay / PhonePe) state
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [utrInput, setUtrInput] = useState('');
  const [submittingUpi, setSubmittingUpi] = useState(false);
  const [setupUpiId, setSetupUpiId] = useState('');
  const [setupMerchantName, setSetupMerchantName] = useState('MingleWaveChat');
  const [savingUpiCfg, setSavingUpiCfg] = useState(false);

  // Card Checkout state
  const [startingCard, setStartingCard] = useState(false);

  // Redeem Code state
  const [redeemInput, setRedeemInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);

  // Game Coins -> Premium state
  const [arcadeWallet, setArcadeWallet] = useState(() => {
    const p = loadArcadeProfile();
    return { coins: p.coins, pendingCoins: p.pendingCoins };
  });
  const [redeemingCoinPlan, setRedeemingCoinPlan] = useState<CanonicalPremiumPlanId | null>(null);

  useEffect(() => {
    return onArcadeProfileUpdated((updated) => {
      setArcadeWallet({ coins: updated.coins, pendingCoins: updated.pendingCoins });
    });
  }, []);

  // Family protection state
  const [familyName, setFamilyName] = useState('');
  const [familyPhone, setFamilyPhone] = useState('');

  // Admin panel state (shown only when server verifies owner email)
  const [adminGenPlan, setAdminGenPlan] = useState<CanonicalPremiumPlanId>('privacy');
  const [adminGenCount, setAdminGenCount] = useState(1);
  const [adminGeneratedCodes, setAdminGeneratedCodes] = useState<
    { id: string; code: string; planId: PremiumPlanId; expiresAtMs?: number }[]
  >([]);
  const [adminGrantTarget, setAdminGrantTarget] = useState('');
  const [adminBusy, setAdminBusy] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [coinTargetInput, setCoinTargetInput] = useState('');
  const [coinAmountInput, setCoinAmountInput] = useState('1000');
  const [coinMode, setCoinMode] = useState<'add' | 'deduct' | 'set'>('add');
  const [adminWallets, setAdminWallets] = useState<CloudArcadeWallet[]>([]);
  const [coinBusy, setCoinBusy] = useState(false);
  const [loadingWallets, setLoadingWallets] = useState(false);

  useEffect(() => {
    const hasLiveCodes =
      adminGeneratedCodes.some((c) => c.expiresAtMs && c.expiresAtMs > Date.now()) ||
      Boolean(
        premiumStatus?.adminRedeemCodes?.some(
          (c) => c.status === 'active' && c.expiresAtMs && c.expiresAtMs > Date.now()
        )
      );
    if (!hasLiveCodes) return;
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [adminGeneratedCodes, premiumStatus?.adminRedeemCodes]);

  const formatCountdown = (expiresAtMs?: number): string => {
    if (!expiresAtMs) return '';
    const diff = expiresAtMs - nowTick;
    if (diff <= 0) return 'Expired';
    const totalSec = Math.ceil(diff / 1000);
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} left`;
  };

  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const plans: PremiumPlanSpec[] =
    premiumStatus?.plans && premiumStatus.plans.length > 0
      ? premiumStatus.plans
      : DEFAULT_PREMIUM_PLANS;

  const isPremiumActive = Boolean(premiumStatus?.isPremium);
  const activePlanSpec = isPremiumActive
    ? getPlanSpecById(premiumStatus?.canonicalPlanId || premiumStatus?.planId)
    : null;
  const selectedPlan = plans.find((p) => p.id === selectedPlanId) || plans[0];

  const upiId = premiumStatus?.merchantUpiId || '';
  const upiName = premiumStatus?.merchantName || 'MingleWaveChat';
  const upiConfigured = Boolean(premiumStatus?.upiConfigured && upiId);
  const cardConfigured = Boolean(premiumStatus?.cardConfigured);

  const upiNote = `MingleWaveChat ${selectedPlan.name}`;
  const upiParams = new URLSearchParams({
    pa: upiId,
    pn: upiName,
    am: String(selectedPlan.amountInr),
    cu: 'INR',
    tn: upiNote,
  }).toString();

  const universalUpiUrl = `upi://pay?${upiParams}`;
  const gpayDeepLink = `tez://upi/pay?${upiParams}`;
  const phonepeDeepLink = `phonepe://pay?${upiParams}`;

  useEffect(() => {
    void onRefreshPremiumStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refreshAdminWallets = async () => {
    if (!premiumStatus?.isAdmin) return;
    setLoadingWallets(true);
    try {
      const list = await listAllArcadeWalletsForAdmin();
      setAdminWallets(list);
    } finally {
      setLoadingWallets(false);
    }
  };

  useEffect(() => {
    if (!premiumStatus?.isAdmin) return;
    void refreshAdminWallets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [premiumStatus?.isAdmin]);

  useEffect(() => {
    if (upiId && !setupUpiId) {
      setSetupUpiId(upiId);
    }
    if (upiName && upiName !== 'MingleWaveChat' && setupMerchantName === 'MingleWaveChat') {
      setSetupMerchantName(upiName);
    }
  }, [upiId, upiName, setupUpiId, setupMerchantName]);

  useEffect(() => {
    if (!upiConfigured) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(universalUpiUrl, {
      width: 220,
      margin: 2,
      color: { dark: '#0B1220', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [upiConfigured, universalUpiUrl]);

  const flash = (text: string, type: 'ok' | 'err' = 'ok') => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 5500);
  };

  const copyText = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      flash(`${label} copied!`);
    } catch {
      flash(`Copy failed — manually select: ${val}`, 'err');
    }
  };

  const daysRemaining =
    isPremiumActive && premiumStatus?.expiresAtMs
      ? Math.max(1, Math.ceil((premiumStatus.expiresAtMs - Date.now()) / (24 * 60 * 60 * 1000)))
      : 0;

  const handleSaveMerchantUpi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingUpiCfg) return;
    setSavingUpiCfg(true);
    try {
      await saveMerchantUpiConfigInFirestore({
        merchantUpiId: setupUpiId,
        merchantName: setupMerchantName || 'MingleWaveChat',
        updatedByEmail: userEmail,
      });
      await onRefreshPremiumStatus();
      flash('Google Pay / PhonePe UPI ID saved! Live across all devices & URLs.', 'ok');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Could not save UPI ID.', 'err');
    } finally {
      setSavingUpiCfg(false);
    }
  };

  const handleSubmitUpiProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingUpi) return;
    if (!utrInput.trim()) {
      flash('Enter the 12-digit UTR / Reference Number after payment.', 'err');
      return;
    }
    if (!userUid) {
      flash('Please sign in to your account first.', 'err');
      return;
    }
    setSubmittingUpi(true);
    try {
      await submitUpiProofInFirestore({
        uid: userUid,
        email: userEmail,
        planId: selectedPlan.id,
        app: activeTab === 'phonepe' ? 'phonepe' : 'gpay',
        utr: utrInput.trim(),
      });
      setUtrInput('');
      await onRefreshPremiumStatus();
      flash(
        'UTR submitted! Once the owner verifies the payment and approves it, Premium will activate automatically.',
        'ok'
      );
    } catch (err) {
      flash(
        err instanceof Error ? err.message : 'Could not submit payment proof. Please try again.',
        'err'
      );
    } finally {
      setSubmittingUpi(false);
    }
  };

  const handlePayWithCard = async () => {
    if (startingCard) return;
    setStartingCard(true);
    try {
      const token = await onGetIdToken();
      if (!token) {
        flash('Please sign in to your account first.', 'err');
        return;
      }
      const resp = await apiFetch('/api/premium/create-card-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ planId: selectedPlan.id }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        checkoutUrl?: string;
        error?: string;
      };
      if (!resp.ok || !data.checkoutUrl) {
        flash(data.error || 'Card checkout unavailable right now.', 'err');
        return;
      }
      window.location.href = data.checkoutUrl;
    } catch {
      flash('Could not connect to card checkout server.', 'err');
    } finally {
      setStartingCard(false);
    }
  };

  const handleRedeemCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (redeeming) return;
    const rawCode = redeemInput.trim();
    if (!rawCode) {
      flash('Enter a redeem code (e.g. MWC-XXXX-XXXX-XXXX).', 'err');
      return;
    }
    if (!userUid) {
      flash('Please sign in to your account first.', 'err');
      return;
    }
    setRedeeming(true);
    try {
      // 1) Primary: shared Firestore transaction (works across ALL URLs, devices, Render & GitHub Pages!)
      const fsResult = await redeemCodeAtomicallyInFirestore(userUid, userEmail, rawCode);
      if (fsResult.ok) {
        setRedeemInput('');
        await onRefreshPremiumStatus();
        flash(
          `Redeem Code verified! ${fsResult.planName} (${fsResult.durationDays}d) is now ACTIVE on your account!`,
          'ok'
        );
        return;
      }

      // 2) Legacy fallback: check server /tmp store ONLY if code wasn't in Firestore
      if (fsResult.reason === 'not_found') {
        try {
          const token = await onGetIdToken();
          if (token) {
            const resp = await apiFetch('/api/premium/redeem-code', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ code: rawCode }),
            });
            const data = (await resp.json().catch(() => ({}))) as {
              redeemed?: boolean;
              planName?: string;
              error?: string;
            };
            if (resp.ok && data.redeemed) {
              setRedeemInput('');
              await onRefreshPremiumStatus();
              flash(
                `Redeem Code verified! ${data.planName || 'Premium'} is now ACTIVE on your account!`,
                'ok'
              );
              return;
            }
          }
        } catch {
          // Ignore server fallback failure on static hosts
        }
      }

      flash(fsResult.message || 'Invalid Redeem Code.', 'err');
    } catch {
      flash('Network error while redeeming code.', 'err');
    } finally {
      setRedeeming(false);
    }
  };

  const handleClaimPendingCoinsForModal = async () => {
    if (userUid) {
      const res = await claimPendingCoinsInFirestore(userUid);
      setArcadeWallet({
        coins: res.profile.coins,
        pendingCoins: res.profile.pendingCoins,
      });
      if (res.ok && res.claimed > 0) {
        flash(`Claimed +${res.claimed.toLocaleString()} game coins into your cloud wallet!`);
      } else if (!res.ok) {
        flash(res.error || 'Could not claim coins right now.', 'err');
      }
      return;
    }
    const res = claimAllPendingCoins();
    setArcadeWallet({
      coins: res.profile.coins,
      pendingCoins: res.profile.pendingCoins,
    });
    if (res.claimed > 0) {
      flash(`Claimed +${res.claimed.toLocaleString()} game coins!`);
    }
  };

  const handleRedeemCoinsForPlan = async (planId: CanonicalPremiumPlanId) => {
    if (redeemingCoinPlan) return;
    if (!userUid) {
      flash('Please sign in to your account first.', 'err');
      return;
    }
    setRedeemingCoinPlan(planId);
    try {
      const res = await redeemCoinsForPremiumInFirestore(userUid, userEmail, planId);
      if (!res.ok) {
        const latest = loadArcadeProfile();
        setArcadeWallet({ coins: latest.coins, pendingCoins: latest.pendingCoins });
        flash(res.message, 'err');
        return;
      }
      const latest = loadArcadeProfile();
      setArcadeWallet({ coins: latest.coins, pendingCoins: latest.pendingCoins });
      await onRefreshPremiumStatus();
      flash(
        `${res.planName} (${res.durationLabel}) is now ACTIVE! Remaining: ${res.remainingCoins.toLocaleString()} coins.`,
        'ok'
      );
    } catch {
      flash('Network error while redeeming coins. Your cloud coins are safe.', 'err');
    } finally {
      setRedeemingCoinPlan(null);
    }
  };

  const handleAdminAdjustCoins = async () => {
    if (coinBusy) return;
    const rawAmount = Number(coinAmountInput);
    if (!Number.isFinite(rawAmount) || rawAmount < 0) {
      flash('Enter a valid coin amount.', 'err');
      return;
    }
    const target = coinTargetInput.trim();
    const isEmail = target.includes('@');
    setCoinBusy(true);
    try {
      const res = await adminAdjustUserCoinsInFirestore({
        targetEmail: isEmail ? target : undefined,
        targetUid: target && !isEmail ? target : undefined,
        fallbackUid: !target ? userUid : undefined,
        amount: rawAmount,
        mode: coinMode,
      });
      if (!res.ok) {
        flash(res.error, 'err');
        return;
      }
      const actionLabel =
        coinMode === 'add' ? 'Added coins to' : coinMode === 'deduct' ? 'Deducted coins from' : 'Set coins for';
      flash(
        `${actionLabel} ${res.email || res.uid.slice(0, 10)}: ${res.previousCoins.toLocaleString()} → ${res.newCoins.toLocaleString()} coins!`,
        'ok'
      );
      await refreshAdminWallets();
    } finally {
      setCoinBusy(false);
    }
  };

  const handleAdminGenerateCodes = async () => {
    if (!userUid) {
      flash('Please sign in with the owner account first.', 'err');
      return;
    }
    setAdminBusy(true);
    try {
      const generated = await createRedeemCodesInFirestore(userUid, adminGenPlan, adminGenCount);
      setAdminGeneratedCodes(generated);
      await onRefreshPremiumStatus();
      flash(
        `${generated.length} single-use Redeem Code(s) generated! Valid for 15 minutes across all devices & URLs.`,
        'ok'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.toLowerCase().includes('permission')) {
        flash('Only verified owner (support.nexxora.msd@gmail.com) can generate redeem codes.', 'err');
      } else {
        flash(msg || 'Failed to generate redeem codes.', 'err');
      }
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAdminReviewUpi = async (requestId: string, decision: 'approve' | 'reject') => {
    setAdminBusy(true);
    try {
      try {
        await reviewUpiRequestInFirestore({
          requestId,
          decision,
          adminEmail: userEmail,
        });
      } catch {
        const token = await onGetIdToken();
        const resp = await apiFetch('/api/premium/admin-review-upi', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ requestId, decision }),
        });
        const data = (await resp.json().catch(() => ({}))) as { error?: string };
        if (!resp.ok) {
          flash(data.error || 'Could not review UPI request.', 'err');
          return;
        }
      }
      await onRefreshPremiumStatus();
      flash(
        decision === 'approve' ? 'UPI payment approved & Premium activated!' : 'UPI request rejected.',
        'ok'
      );
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Failed to review UPI request.', 'err');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAdminRevokeCode = async (codeId: string) => {
    setAdminBusy(true);
    try {
      const isHexHash = /^[a-f0-9]{64}$/.test(codeId);
      if (isHexHash) {
        await revokeRedeemCodeInFirestore(codeId);
        await onRefreshPremiumStatus();
        flash('Redeem code cancelled.');
        return;
      }
      const token = await onGetIdToken();
      const resp = await apiFetch('/api/premium/admin-revoke-code', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ codeId }),
      });
      if (resp.ok) {
        await onRefreshPremiumStatus();
        flash('Redeem code cancelled.');
      } else {
        flash('Could not cancel redeem code.', 'err');
      }
    } catch {
      flash('Could not cancel redeem code.', 'err');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAdminGrant = async (action: 'grant' | 'revoke', overrideUid?: string) => {
    setAdminBusy(true);
    try {
      const target = (overrideUid || adminGrantTarget || userEmail).trim();
      const isEmail = target.includes('@');
      const fsRes = await adminGrantOrRevokeInFirestore({
        action,
        planId: adminGenPlan,
        targetEmail: isEmail ? target : undefined,
        targetUid: isEmail ? undefined : target,
        fallbackUid: !adminGrantTarget && !overrideUid ? userUid : undefined,
        fallbackEmail: !adminGrantTarget && !overrideUid ? userEmail : undefined,
      });
      if (!fsRes.ok) {
        // Fallback to server API (e.g. if user is only in Auth and not userLookup)
        const token = await onGetIdToken();
        if (token) {
          const resp = await apiFetch('/api/premium/admin-grant', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              action,
              planId: adminGenPlan,
              targetEmail: isEmail ? target : undefined,
              targetUid: isEmail ? undefined : target,
            }),
          });
          const data = (await resp.json().catch(() => ({}))) as { error?: string };
          if (!resp.ok) {
            flash(data.error || fsRes.error || 'Admin action failed.', 'err');
            return;
          }
        } else {
          flash(fsRes.error || 'Admin action failed.', 'err');
          return;
        }
      }
      await onRefreshPremiumStatus();
      setAdminGrantTarget('');
      flash(action === 'grant' ? 'Premium granted by owner (synced across all devices).' : 'Premium revoked.');
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Admin action failed.', 'err');
    } finally {
      setAdminBusy(false);
    }
  };

  const handleAddFamilyMember = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isPremiumActive || !familyName.trim() || !familyPhone.trim()) return;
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
      <div className="w-full max-w-lg bg-white dark:bg-[#0B1220] rounded-t-3xl sm:rounded-3xl max-h-[92dvh] flex flex-col overflow-hidden border border-amber-400/30 shadow-2xl">
        <header className="px-5 py-4 bg-gradient-to-r from-[#0F2A24] via-[#1668C7] to-amber-600 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-white/15 flex items-center justify-center">
              <Crown className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-base font-bold leading-tight">MingleWaveChat Premium</h2>
              <p className="text-[11px] text-white/85">
                {isPremiumActive
                  ? `Active · ${premiumStatus?.planName || 'Premium'} (${daysRemaining}d left)`
                  : 'GPay · PhonePe · Credit/Debit Card · Redeem Code'}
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
                  : 'bg-[#1682FB]/15 border-[#1682FB]/30 text-[#1668C7] dark:text-[#2AABEE]'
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

          {/* Active Subscription Banner */}
          {isPremiumActive && premiumStatus && (
            <div className="p-4 rounded-2xl bg-gradient-to-br from-emerald-500/15 via-amber-500/10 to-transparent border border-[#1682FB]/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#1682FB]" />
                  <div>
                    <div className="text-sm font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                      {premiumStatus.planName || 'Premium Plan'} Active
                    </div>
                    <div className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">
                      Server-verified · Valid until {formatDate(premiumStatus.expiresAtMs)}
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-amber-400 text-[#0B1220] text-[10px] font-bold flex items-center gap-1 shrink-0">
                  <Crown className="w-3 h-3" />
                  <span>PRO</span>
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10.5px] text-[#4D627B] dark:text-[#9DB2CB] bg-white/60 dark:bg-[#17212B]/80 p-2.5 rounded-xl">
                <div>
                  <span className="block text-[9.5px] uppercase tracking-wide opacity-70">Ref ID</span>
                  <span className="font-mono font-semibold text-[#0B1220] dark:text-[#EEF4FC] break-all">
                    {premiumStatus.paymentId || 'Verified'}
                  </span>
                </div>
                <div>
                  <span className="block text-[9.5px] uppercase tracking-wide opacity-70">
                    Method
                  </span>
                  <span className="font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                    {formatProviderLabel(premiumStatus.provider)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Tiered Plan Group Selection (2x2 Grid) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wide text-[#1668C7] dark:text-[#1682FB]">
                {isPremiumActive ? 'Upgrade / Renew Tier' : '1. Choose a Premium Group'}
              </div>
              <span className="text-[10px] font-semibold text-[#657A94] dark:text-[#7C92AD]">
                4 tiers · ₹49 to ₹499
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {plans.map((plan) => {
                const selected = plan.id === selectedPlanId;
                const isCurrentTier = activePlanSpec?.id === plan.id;
                const isMax = plan.id === 'max';
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSelectedPlanId(plan.id)}
                    className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col gap-2 ${
                      selected
                        ? isMax
                          ? 'border-amber-500 bg-gradient-to-br from-amber-500/15 to-[#1682FB]/10 shadow-sm'
                          : 'border-[#1682FB] bg-[#1682FB]/10 shadow-sm'
                        : 'border-black/10 dark:border-white/10 bg-[#EFF3F8] dark:bg-[#17212B] hover:border-[#1682FB]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[9px] font-bold uppercase ${
                          isMax
                            ? 'bg-amber-400 text-[#0B1220]'
                            : selected
                              ? 'bg-[#1682FB] text-white'
                              : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {plan.badge}
                      </span>
                      {isCurrentTier ? (
                        <span className="text-[9.5px] font-bold text-[#1668C7] dark:text-[#2AABEE]">
                          Current
                        </span>
                      ) : (
                        <span className="text-[10px] font-medium text-[#657A94] dark:text-[#7C92AD]">
                          {plan.durationDays} days
                        </span>
                      )}
                    </div>
                    <div>
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="text-[13px] font-bold text-[#0B1220] dark:text-[#EEF4FC] leading-tight">
                          {plan.name}
                        </div>
                        <div className="text-base font-extrabold text-[#0B1220] dark:text-[#EEF4FC] shrink-0">
                          ₹{plan.amountInr}
                        </div>
                      </div>
                      <div className="text-[10px] font-semibold text-[#1668C7] dark:text-[#1682FB] mt-0.5">
                        {plan.groupLabel}
                      </div>
                    </div>
                    <ul className="space-y-1 pt-1 border-t border-black/5 dark:border-white/10">
                      {(plan.highlights || []).map((h) => (
                        <li
                          key={h}
                          className="text-[10.5px] text-[#4D627B] dark:text-[#9DB2CB] flex items-center gap-1.5"
                        >
                          <Check className="w-3 h-3 text-[#1682FB] shrink-0" />
                          <span className="truncate">{h}</span>
                        </li>
                      ))}
                    </ul>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4 Payment Method Tabs */}
          <div className="space-y-3">
            <div className="text-xs font-bold uppercase tracking-wide text-[#1668C7] dark:text-[#1682FB]">
              2. Payment Method
            </div>
            <div className="grid grid-cols-4 gap-1.5 bg-[#EFF3F8] dark:bg-[#17212B] p-1 rounded-2xl">
              {(
                [
                  { id: 'gpay', label: 'GPay', icon: Smartphone },
                  { id: 'phonepe', label: 'PhonePe', icon: Smartphone },
                  { id: 'card', label: 'Card', icon: CreditCard },
                  { id: 'redeem', label: 'Redeem', icon: Gift },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab.id);
                    }}
                    className={`py-2 px-1 rounded-xl text-[11px] font-bold flex flex-col items-center gap-0.5 cursor-pointer transition-colors relative ${
                      active
                        ? 'bg-[#1682FB] text-white shadow-sm'
                        : 'text-[#4D627B] dark:text-[#9DB2CB] hover:bg-black/5 dark:hover:bg-white/5'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                    {(tab.id === 'gpay' || tab.id === 'phonepe') && upiConfigured && (
                      <span className="text-[8.5px] font-bold uppercase opacity-90">
                        Live
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* GPay / PhonePe Panel */}
            {(activeTab === 'gpay' || activeTab === 'phonepe') && (
              <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                    {activeTab === 'gpay' ? 'Pay with Google Pay (GPay)' : 'Pay with PhonePe'} · ₹
                    {selectedPlan.amountInr}
                  </div>
                  <span className="text-[10px] font-semibold text-[#1668C7] dark:text-[#2AABEE]">
                    {selectedPlan.name}
                  </span>
                </div>

                {!upiConfigured ? (
                  premiumStatus?.isAdmin ? (
                    <form
                      onSubmit={handleSaveMerchantUpi}
                      className="p-3.5 rounded-xl bg-white dark:bg-[#0B1220] border border-[#1682FB]/35 space-y-2.5"
                    >
                      <div className="text-xs font-bold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-1.5">
                        <Smartphone className="w-4 h-4 text-[#1682FB]" />
                        <span>Enable Google Pay (GPay) & PhonePe Now</span>
                      </div>
                      <p className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">
                        Enter your receiving UPI ID once — QR code, GPay & PhonePe deep links will go live immediately for all users on every URL (including GitHub Pages).
                      </p>
                      <input
                        type="text"
                        value={setupUpiId}
                        onChange={(e) => setSetupUpiId(e.target.value)}
                        placeholder="Your UPI ID (e.g. yourname@okaxis)"
                        className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] text-xs font-mono text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                      />
                      <input
                        type="text"
                        value={setupMerchantName}
                        onChange={(e) => setSetupMerchantName(e.target.value)}
                        placeholder="Display Name (e.g. MingleWaveChat)"
                        className="w-full px-3 py-2 rounded-xl bg-[#EFF3F8] dark:bg-[#17212B] text-xs text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                      />
                      <button
                        type="submit"
                        disabled={savingUpiCfg}
                        className="w-full py-2.5 rounded-xl bg-[#1682FB] hover:bg-[#1668C7] text-white text-xs font-bold cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
                      >
                        {savingUpiCfg ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                        <span>{savingUpiCfg ? 'Saving...' : 'Save & Enable Google Pay / PhonePe'}</span>
                      </button>
                    </form>
                  ) : (
                    <div className="p-3.5 rounded-xl bg-white dark:bg-[#0B1220] border border-black/10 dark:border-white/10 text-[11px] text-[#4D627B] dark:text-[#9DB2CB] space-y-2">
                      <div className="font-bold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-1.5">
                        <Smartphone className="w-4 h-4 text-[#1682FB]" />
                        <span>Google Pay / PhonePe UPI Setup Pending</span>
                      </div>
                      <p>
                        The app owner is adding the receiving UPI ID right now. Please tap refresh in a moment or ask the owner to enable GPay UPI in Owner Controls.
                      </p>
                      <button
                        type="button"
                        onClick={() => void onRefreshPremiumStatus()}
                        className="px-3 py-1.5 rounded-lg bg-[#1682FB] text-white text-[11px] font-bold cursor-pointer inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Refresh GPay Status</span>
                      </button>
                    </div>
                  )
                ) : (
                  <>
                    <div className="flex flex-col sm:flex-row items-center gap-3 bg-white dark:bg-[#0B1220] p-3 rounded-2xl border border-black/5 dark:border-white/10">
                      {qrDataUrl && (
                        <img
                          src={qrDataUrl}
                          alt="UPI Payment QR Code"
                          className="w-32 h-32 rounded-xl border border-black/10 shrink-0"
                        />
                      )}
                      <div className="flex-1 w-full space-y-2 text-center sm:text-left">
                        <div className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">
                          Scan the QR or tap the button below to pay{' '}
                          <strong>₹{selectedPlan.amountInr}</strong>:
                        </div>
                        <div className="flex items-center justify-center sm:justify-start gap-1.5">
                          <code className="px-2 py-1 rounded-lg bg-[#EFF3F8] dark:bg-[#17212B] text-[11px] font-bold text-[#0B1220] dark:text-[#EEF4FC] break-all">
                            {upiId}
                          </code>
                          <button
                            type="button"
                            onClick={() => void copyText(upiId, 'UPI ID')}
                            className="p-1.5 rounded-lg bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] cursor-pointer"
                            aria-label="Copy UPI ID"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-1.5 justify-center sm:justify-start">
                          <a
                            href={activeTab === 'gpay' ? gpayDeepLink : phonepeDeepLink}
                            className="px-3 py-1.5 rounded-full bg-[#1682FB] text-white text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <Smartphone className="w-3.5 h-3.5" />
                            <span>Open {activeTab === 'gpay' ? 'GPay' : 'PhonePe'}</span>
                          </a>
                          <a
                            href={universalUpiUrl}
                            className="px-3 py-1.5 rounded-full bg-white dark:bg-[#233245] border border-black/10 dark:border-white/10 text-[11px] font-semibold text-[#0B1220] dark:text-[#EEF4FC]"
                          >
                            Any UPI App
                          </a>
                        </div>
                      </div>
                    </div>

                    <form onSubmit={handleSubmitUpiProof} className="space-y-2">
                      <label className="block text-[11px] font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                        Enter your 12-digit UTR / Ref Number after payment:
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={utrInput}
                          onChange={(e) => setUtrInput(e.target.value)}
                          placeholder="e.g. 435612345678"
                          maxLength={22}
                          className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs font-mono text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                        />
                        <button
                          type="submit"
                          disabled={submittingUpi}
                          className="px-4 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
                        >
                          {submittingUpi ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                          <span>Submit</span>
                        </button>
                      </div>
                    </form>
                  </>
                )}

                {premiumStatus?.myPendingUpi && premiumStatus.myPendingUpi.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="text-[10px] font-bold uppercase tracking-wide text-[#657A94] dark:text-[#7C92AD]">
                      Your UPI Requests
                    </div>
                    {premiumStatus.myPendingUpi.map((r) => (
                      <div
                        key={r.requestId}
                        className="p-2 rounded-xl bg-white dark:bg-[#233245] flex items-center justify-between text-[11px]"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-mono font-semibold">{r.utr}</span>
                          <span className="text-[#657A94] dark:text-[#7C92AD]">
                            {' '}
                            · {r.app.toUpperCase()} ₹{r.amountInr}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase shrink-0 ${
                            r.status === 'approved'
                              ? 'bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE]'
                              : r.status === 'rejected'
                                ? 'bg-red-500/15 text-red-500'
                                : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Credit / Debit Card Panel */}
            {activeTab === 'card' && (
              <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-1.5">
                    <CreditCard className="w-4 h-4 text-[#1682FB]" />
                    <span>Credit Card / Debit Card</span>
                  </div>
                  {premiumStatus?.cardMode === 'test' && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-400 text-[#0B1220] text-[9px] font-bold uppercase">
                      Test Mode
                    </span>
                  )}
                </div>

                {!cardConfigured ? (
                  <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-[11px] text-[#4D627B] dark:text-[#9DB2CB] space-y-2">
                    <div className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span>Card Gateway Requires Server Backend</span>
                    </div>
                    <p>
                      Card checkout requires the Node backend with{' '}
                      <span className="font-mono text-[#0B1220] dark:text-[#EEF4FC]">
                        STRIPE_SECRET_KEY
                      </span>{' '}
                      (on static hosts like GitHub Pages, set{' '}
                      <span className="font-mono text-[#0B1220] dark:text-[#EEF4FC]">
                        VITE_API_BASE_URL
                      </span>
                      ). Use a <strong>Redeem Code</strong> right now to activate any tier instantly across all devices.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('gpay');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#1682FB] text-white text-[11px] font-bold cursor-pointer"
                    >
                      Pay with Google Pay (GPay)
                    </button>
                  </div>
                ) : (
                  <p className="text-[11.5px] text-[#4D627B] dark:text-[#9DB2CB]">
                    Safely use your Visa, Mastercard, or Debit/Credit card on the encrypted checkout page. Premium activates automatically once payment is verified.
                  </p>
                )}

                <button
                  type="button"
                  onClick={() => void handlePayWithCard()}
                  disabled={startingCard}
                  className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#1682FB] to-amber-500 text-white text-xs font-bold shadow-md cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2"
                >
                  {startingCard ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Opening Secure Card Checkout...</span>
                    </>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4" />
                      <span>Pay ₹{selectedPlan.amountInr} with Credit / Debit Card</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Redeem Code Panel (100% Working Live Now!) */}
            {activeTab === 'redeem' && (
              <form
                onSubmit={handleRedeemCode}
                className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-3"
              >
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-[#0B1220] dark:text-[#EEF4FC] flex items-center gap-1.5">
                    <Gift className="w-4 h-4 text-[#1682FB]" />
                    <span>Redeem Premium Code</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE] text-[9.5px] font-bold uppercase">
                    Instant
                  </span>
                </div>
                <p className="text-[11px] text-[#4D627B] dark:text-[#9DB2CB]">
                  Enter your single-use MingleWaveChat Redeem Code (e.g.{' '}
                  <span className="font-mono">MWC-ABCD-EFGH-2345</span>). Each code expires{' '}
                  <strong>15 minutes</strong> after it is created.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={redeemInput}
                    onChange={(e) => setRedeemInput(e.target.value.toUpperCase())}
                    placeholder="MWC-XXXX-XXXX-XXXX"
                    maxLength={40}
                    className="flex-1 px-3 py-2.5 rounded-xl bg-white dark:bg-[#233245] text-xs font-mono tracking-wider text-[#0B1220] dark:text-[#EEF4FC] focus:outline-none focus:ring-2 focus:ring-[#1682FB]"
                  />
                  <button
                    type="submit"
                    disabled={redeeming}
                    className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#1682FB] to-amber-500 text-white text-xs font-bold cursor-pointer disabled:opacity-60 flex items-center gap-1.5 shrink-0"
                  >
                    {redeeming ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    )}
                    <span>Redeem</span>
                  </button>
                </div>
              </form>
            )}

            {/* Unlock with 10,000 Game Coins Card */}
            <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/15 via-orange-500/10 to-transparent border border-amber-400/40 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Coins className="w-4 h-4 text-amber-500 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                      Unlock Free with 10,000 Game Coins
                    </div>
                    <div className="text-[10.5px] text-[#4D627B] dark:text-[#9DB2CB]">
                      Wallet: <strong>{arcadeWallet.coins.toLocaleString()}</strong> /{' '}
                      {COIN_PREMIUM_COST.toLocaleString()} claimed coins
                    </div>
                  </div>
                </div>
                {arcadeWallet.pendingCoins > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleClaimPendingCoinsForModal()}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 text-[10px] font-bold cursor-pointer shrink-0"
                  >
                    Claim +{arcadeWallet.pendingCoins.toLocaleString()}
                  </button>
                )}
              </div>

              <div className="h-2 w-full rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-500 transition-all"
                  style={{ width: `${Math.min(100, (arcadeWallet.coins / COIN_PREMIUM_COST) * 100)}%` }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                {COIN_PREMIUM_OPTIONS.map((opt) => {
                  const canAfford = arcadeWallet.coins >= COIN_PREMIUM_COST;
                  const isBusy = redeemingCoinPlan === opt.planId;
                  return (
                    <button
                      key={opt.planId}
                      type="button"
                      disabled={!canAfford || redeemingCoinPlan !== null}
                      onClick={() => void handleRedeemCoinsForPlan(opt.planId)}
                      className={`p-2.5 rounded-xl border text-left transition flex flex-col gap-0.5 ${
                        canAfford
                          ? 'border-amber-400 bg-white/80 dark:bg-[#17212B] hover:border-amber-500 cursor-pointer'
                          : 'border-black/10 dark:border-white/10 bg-white/40 dark:bg-[#17212B]/50 opacity-70 cursor-not-allowed'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11.5px] font-bold text-[#0B1220] dark:text-[#EEF4FC]">
                          {opt.shortLabel}
                        </span>
                        <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                          {isBusy ? '...' : opt.durationLabel}
                        </span>
                      </div>
                      <span className="text-[9.5px] text-[#657A94] dark:text-[#7C92AD]">
                        {opt.planName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Tier Feature Breakdown Checklist */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold uppercase tracking-wide text-[#1668C7] dark:text-[#1682FB]">
                Features in {selectedPlan.name} ({selectedPlan.features.length}/{PREMIUM_PERKS.length})
              </div>
              {activePlanSpec && (
                <span className="text-[10px] font-semibold text-[#657A94] dark:text-[#7C92AD]">
                  Active: {activePlanSpec.name}
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-2">
              {PREMIUM_PERKS.map((perk) => {
                const Icon = perk.icon;
                const includedInSelected = selectedPlan.features.includes(perk.key);
                const unlockedNow = hasPremiumFeature(features, perk.key);
                const requiredPlan = getPlanRequiredForFeature(perk.key);
                return (
                  <div
                    key={perk.key}
                    className={`p-3 rounded-xl flex items-start gap-3 transition-colors ${
                      includedInSelected || unlockedNow
                        ? 'bg-[#EFF3F8] dark:bg-[#17212B]'
                        : 'bg-[#EFF3F8]/55 dark:bg-[#17212B]/50 opacity-75'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        unlockedNow
                          ? 'bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE]'
                          : includedInSelected
                            ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                            : 'bg-black/5 dark:bg-white/5 text-[#7C92AD]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-[#0B1220] dark:text-[#EEF4FC]">
                        {perk.title}
                      </div>
                      <div className="text-[11px] text-[#657A94] dark:text-[#7C92AD]">
                        {perk.desc}
                      </div>
                    </div>
                    {unlockedNow ? (
                      <Check className="w-4 h-4 text-[#1682FB] shrink-0 mt-1" />
                    ) : includedInSelected ? (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[9px] font-bold shrink-0 mt-1">
                        In Plan
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-black/5 dark:bg-white/10 text-[#657A94] dark:text-[#7C92AD] text-[9px] font-semibold shrink-0 mt-1">
                        <Lock className="w-2.5 h-2.5" />
                        <span>{requiredPlan.name}</span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Unlocked Controls (Individually Gated by Active Tier) */}
          {isPremiumActive && (
            <>
              <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-3">
                <div className="text-xs font-bold text-[#1668C7] dark:text-[#1682FB]">
                  Active Tier Controls
                </div>
                {(
                  [
                    {
                      key: 'ghostCallEnabled' as const,
                      feature: 'ghostCall' as PremiumFeatureKey,
                      label: 'Ghost Call (Anonymous Caller ID)',
                    },
                    {
                      key: 'incognitoMode' as const,
                      feature: 'incognitoMode' as PremiumFeatureKey,
                      label: 'Incognito Mode (Hide Online & Read)',
                    },
                    {
                      key: 'autoBlockSpam' as const,
                      feature: 'advancedSpamBlock' as PremiumFeatureKey,
                      label: 'Advanced Spam Auto-Block',
                    },
                    {
                      key: 'remoteFamilySpamSync' as const,
                      feature: 'familyProtection' as PremiumFeatureKey,
                      label: 'Remote Family Spam Management',
                    },
                  ] as const
                ).map((item) => {
                  const unlocked = hasPremiumFeature(features, item.feature);
                  const reqPlan = getPlanRequiredForFeature(item.feature);
                  return (
                    <div
                      key={item.key}
                      className="flex items-center justify-between gap-2 text-xs font-medium text-[#0B1220] dark:text-[#EEF4FC]"
                    >
                      <span className={unlocked ? '' : 'opacity-60'}>{item.label}</span>
                      {unlocked ? (
                        <input
                          type="checkbox"
                          checked={Boolean(features[item.key])}
                          onChange={(e) =>
                            onUpdateFeatures((prev) => ({
                              ...prev,
                              [item.key]: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 accent-[#1682FB] cursor-pointer"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => setSelectedPlanId(reqPlan.id)}
                          className="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold cursor-pointer shrink-0"
                        >
                          Upgrade · {reqPlan.name}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {hasPremiumFeature(features, 'backups') ? (
                <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
                  <div className="text-xs font-bold text-[#1668C7] dark:text-[#1682FB]">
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
                      className="p-2.5 rounded-xl bg-white dark:bg-[#233245] text-[11px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer"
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
                      className="p-2.5 rounded-xl bg-white dark:bg-[#233245] text-[11px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer"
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
                      className="p-2.5 rounded-xl bg-white dark:bg-[#233245] text-[11px] font-semibold text-[#0B1220] dark:text-[#EEF4FC] cursor-pointer"
                    >
                      Blocklist ({features.blockedNumbers.length})
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-[#EFF3F8]/70 dark:bg-[#17212B]/70 flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 text-[#4D627B] dark:text-[#9DB2CB]">
                    <Lock className="w-4 h-4 shrink-0" />
                    <span>Backups & Family Guard require TrueGuard Plus</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedPlanId('guard')}
                    className="px-2.5 py-1 rounded-full bg-[#1682FB] text-white text-[10px] font-bold cursor-pointer shrink-0"
                  >
                    Upgrade
                  </button>
                </div>
              )}

              {hasPremiumFeature(features, 'familyProtection') && (
                <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-3">
                  <div className="text-xs font-bold text-[#1668C7] dark:text-[#1682FB]">
                    Family Protection & Remote Spam Control
                  </div>
                  <form onSubmit={handleAddFamilyMember} className="flex gap-2">
                    <input
                      type="text"
                      value={familyName}
                      onChange={(e) => setFamilyName(e.target.value)}
                      placeholder="Name"
                      className="w-1/3 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs focus:outline-none"
                    />
                    <input
                      type="tel"
                      value={familyPhone}
                      onChange={(e) => setFamilyPhone(e.target.value)}
                      placeholder="+91 Phone"
                      className="flex-1 px-3 py-2 rounded-xl bg-white dark:bg-[#233245] text-xs focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3 rounded-xl bg-[#1682FB] text-white cursor-pointer"
                      aria-label="Add family member"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </form>
                  {features.familyMembers.map((fm) => (
                    <div
                      key={fm.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-white dark:bg-[#233245] text-xs"
                    >
                      <div>
                        <div className="font-semibold text-[#0B1220] dark:text-[#EEF4FC]">{fm.name}</div>
                        <div className="text-[10.5px] text-[#657A94] dark:text-[#7C92AD]">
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
            </>
          )}

          {/* Billing / Receipt History */}
          {premiumStatus && premiumStatus.history.length > 0 && (
            <div className="p-4 rounded-2xl bg-[#EFF3F8] dark:bg-[#17212B] space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#1668C7] dark:text-[#1682FB]">
                <Receipt className="w-3.5 h-3.5" />
                <span>Billing & Receipt History</span>
              </div>
              <div className="space-y-1.5">
                {premiumStatus.history.map((h) => (
                  <div
                    key={`${h.orderId}_${h.paymentId}`}
                    className="p-2.5 rounded-xl bg-white dark:bg-[#233245] flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0B1220] dark:text-[#EEF4FC] truncate">
                        {h.planName} · {formatProviderLabel(h.provider)}
                      </div>
                      <div className="text-[10px] text-[#657A94] dark:text-[#7C92AD] font-mono truncate">
                        {h.paymentId} · {formatDate(h.activatedAtMs)}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold uppercase shrink-0 ${
                        h.status === 'active'
                          ? 'bg-[#1682FB]/15 text-[#1668C7] dark:text-[#2AABEE]'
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

          {/* Owner-Only Admin Panel: Generate Redeem Codes + Approve GPay/PhonePe UTR + VIP Grant */}
          {premiumStatus?.isAdmin && (
            <div className="p-4 rounded-2xl bg-slate-900 text-slate-100 border border-amber-400/30 space-y-4">
              <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <Crown className="w-4 h-4" />
                <span>Owner Control Panel (GPay UPI, Approvals & Codes)</span>
              </div>

              {/* Google Pay / PhonePe Receiving UPI ID Settings */}
              <form onSubmit={handleSaveMerchantUpi} className="space-y-2 pb-3 border-b border-white/10">
                <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                  Google Pay / PhonePe Receiving UPI ID
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={setupUpiId}
                    onChange={(e) => setSetupUpiId(e.target.value)}
                    placeholder="yourname@okaxis"
                    className="px-2.5 py-2 rounded-xl bg-slate-800 text-xs font-mono text-white placeholder:text-slate-400 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={setupMerchantName}
                    onChange={(e) => setSetupMerchantName(e.target.value)}
                    placeholder="MingleWaveChat"
                    className="px-2.5 py-2 rounded-xl bg-slate-800 text-xs text-white placeholder:text-slate-400 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={savingUpiCfg}
                  className="px-3 py-1.5 rounded-xl bg-[#1682FB] hover:bg-[#1668C7] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingUpiCfg ? 'Saving...' : upiConfigured ? 'Update GPay UPI ID' : 'Save & Enable GPay UPI'}
                </button>
              </form>

              {/* Generate Redeem Codes */}
              <div className="space-y-2">
                <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                  Generate Single-Use Redeem Codes
                </div>
                <div className="flex gap-2">
                  <select
                    value={adminGenPlan}
                    onChange={(e) => setAdminGenPlan(e.target.value as CanonicalPremiumPlanId)}
                    className="flex-1 px-2.5 py-2 rounded-xl bg-slate-800 text-xs text-white focus:outline-none"
                  >
                    <option value="starter">Basic Shield (₹49 / 30d)</option>
                    <option value="privacy">Privacy Pro (₹99 / 30d)</option>
                    <option value="guard">TrueGuard Plus (₹179 / 60d)</option>
                    <option value="max">Ultimate Max (₹499 / 180d)</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={adminGenCount}
                    onChange={(e) => setAdminGenCount(Number(e.target.value) || 1)}
                    className="w-16 px-2.5 py-2 rounded-xl bg-slate-800 text-xs text-white text-center focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={adminBusy}
                    onClick={() => void handleAdminGenerateCodes()}
                    className="px-3 py-2 rounded-xl bg-amber-400 text-[#0B1220] text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    Generate
                  </button>
                </div>

                {adminGeneratedCodes.length > 0 && (
                  <div className="p-2.5 rounded-xl bg-slate-800 space-y-1.5">
                    <div className="text-[10px] text-amber-300 font-semibold">
                      New Codes (Share quickly — each code expires in 15 minutes):
                    </div>
                    {adminGeneratedCodes.map((gc) => {
                      const countdown = formatCountdown(gc.expiresAtMs);
                      const isExp = countdown === 'Expired';
                      return (
                        <div
                          key={gc.id}
                          className="flex items-center justify-between gap-2 text-xs font-mono bg-slate-900 px-2.5 py-1.5 rounded-lg"
                        >
                          <span className={isExp ? 'text-red-400 line-through' : 'text-emerald-300'}>
                            {gc.code}
                          </span>
                          <div className="flex items-center gap-2 shrink-0">
                            {countdown && (
                              <span
                                className={`text-[10px] font-sans font-semibold px-1.5 py-0.5 rounded ${
                                  isExp
                                    ? 'bg-red-500/20 text-red-300'
                                    : 'bg-amber-400/20 text-amber-300'
                                }`}
                              >
                                {countdown}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => void copyText(gc.code, 'Redeem Code')}
                              className="text-amber-300 hover:text-amber-200 cursor-pointer"
                              aria-label="Copy code"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {premiumStatus.adminRedeemCodes && premiumStatus.adminRedeemCodes.length > 0 && (
                  <div className="space-y-1 max-h-36 overflow-y-auto">
                    {premiumStatus.adminRedeemCodes.map((rc) => {
                      const isExpired =
                        rc.status === 'expired' ||
                        (rc.status === 'active' && Boolean(rc.expiresAtMs && rc.expiresAtMs <= nowTick));
                      const displayStatus = isExpired ? 'expired' : rc.status;
                      const countdown = rc.status === 'active' && !isExpired ? formatCountdown(rc.expiresAtMs) : '';
                      return (
                        <div
                          key={rc.id}
                          className="flex items-center justify-between gap-2 text-[10.5px] bg-slate-800/70 px-2.5 py-1.5 rounded-lg"
                        >
                          <span className="font-mono truncate">
                            {rc.maskedCode} · {rc.planId}{' '}
                            <span
                              className={
                                displayStatus === 'expired'
                                  ? 'text-red-400'
                                  : displayStatus === 'active'
                                    ? 'text-emerald-300'
                                    : 'text-slate-400'
                              }
                            >
                              ({displayStatus}{countdown ? ` · ${countdown}` : ''})
                            </span>
                          </span>
                          {rc.status === 'active' && !isExpired && (
                            <button
                              type="button"
                              onClick={() => void handleAdminRevokeCode(rc.id)}
                              className="text-red-400 font-semibold cursor-pointer shrink-0"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Pending GPay / PhonePe UTR Approvals */}
              {premiumStatus.adminPendingUpi && premiumStatus.adminPendingUpi.length > 0 && (
                <div className="space-y-2 pt-2 border-t border-white/10">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                    Pending GPay / PhonePe Verifications ({premiumStatus.adminPendingUpi.length})
                  </div>
                  {premiumStatus.adminPendingUpi.map((req) => (
                    <div
                      key={req.requestId}
                      className="p-2.5 rounded-xl bg-slate-800 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold truncate">
                          {req.email || req.uid} · {req.app.toUpperCase()} ₹{req.amountInr}
                        </div>
                        <div className="font-mono text-amber-300 text-[10px]">
                          UTR: {req.utr} ({req.planId})
                        </div>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={adminBusy}
                          onClick={() => void handleAdminReviewUpi(req.requestId, 'approve')}
                          className="px-2 py-1 rounded-lg bg-[#1682FB] text-white font-bold text-[10px] cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={adminBusy}
                          onClick={() => void handleAdminReviewUpi(req.requestId, 'reject')}
                          className="px-2 py-1 rounded-lg bg-red-600 text-white font-bold text-[10px] cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Direct Owner Grant */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                  Manual VIP Grant / Revoke
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={adminGrantTarget}
                    onChange={(e) => setAdminGrantTarget(e.target.value)}
                    placeholder="User email or UID (blank = you)"
                    className="flex-1 px-3 py-2 rounded-xl bg-slate-800 text-xs text-white placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={adminBusy}
                    onClick={() => void handleAdminGrant('grant')}
                    className="px-3 py-2 rounded-xl bg-[#1682FB] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    Grant
                  </button>
                </div>
                {premiumStatus.adminSubscribers && premiumStatus.adminSubscribers.length > 0 && (
                  <div className="space-y-1">
                    {premiumStatus.adminSubscribers.map((sub) => (
                      <div
                        key={sub.uid}
                        className="flex items-center justify-between gap-2 text-[10.5px] bg-slate-800/70 px-2.5 py-1.5 rounded-lg"
                      >
                        <span className="truncate">
                          {sub.email || sub.uid} · {sub.planId} ({sub.provider})
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleAdminGrant('revoke', sub.uid)}
                          className="text-red-400 font-semibold cursor-pointer shrink-0"
                        >
                          Revoke
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Admin Game Coins Manager (Grant / Deduct / Set) */}
              <div className="space-y-2.5 pt-3 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wide text-amber-300 flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5" />
                    <span>Admin Game Coins Manager (Grant / Deduct / Set)</span>
                  </div>
                  <button
                    type="button"
                    disabled={loadingWallets}
                    onClick={() => void refreshAdminWallets()}
                    className="text-[10px] font-semibold text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3 h-3 ${loadingWallets ? 'animate-spin' : ''}`} />
                    Refresh
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={coinTargetInput}
                    onChange={(e) => setCoinTargetInput(e.target.value)}
                    placeholder="User email or UID (blank = you)"
                    className="px-3 py-2 rounded-xl bg-slate-800 text-xs text-white placeholder:text-slate-400 focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    max={10000000}
                    value={coinAmountInput}
                    onChange={(e) => setCoinAmountInput(e.target.value)}
                    placeholder="Exact coins amount"
                    className="px-3 py-2 rounded-xl bg-slate-800 text-xs font-mono text-white placeholder:text-slate-400 focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    {[500, 1000, 5000, 10000].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setCoinAmountInput(String(preset))}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10.5px] font-mono text-amber-300 cursor-pointer"
                      >
                        {preset.toLocaleString()}
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 bg-slate-800 p-0.5 rounded-lg">
                    {(['add', 'deduct', 'set'] as const).map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setCoinMode(mode)}
                        className={`px-2.5 py-1 rounded-md text-[10.5px] font-bold capitalize cursor-pointer ${
                          coinMode === mode
                            ? mode === 'deduct'
                              ? 'bg-red-500 text-white'
                              : mode === 'set'
                                ? 'bg-amber-400 text-[#0B1220]'
                                : 'bg-emerald-500 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {mode}
                      </button>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={coinBusy}
                  onClick={() => void handleAdminAdjustCoins()}
                  className="w-full py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#0B1220] text-xs font-extrabold cursor-pointer disabled:opacity-60 flex items-center justify-center gap-1.5"
                >
                  {coinBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Coins className="w-3.5 h-3.5" />}
                  <span>
                    {coinMode === 'add'
                      ? `Add +${Number(coinAmountInput || 0).toLocaleString()} Coins`
                      : coinMode === 'deduct'
                        ? `Deduct -${Number(coinAmountInput || 0).toLocaleString()} Coins`
                        : `Set Balance to ${Number(coinAmountInput || 0).toLocaleString()} Coins`}
                  </span>
                </button>

                {adminWallets.length > 0 && (
                  <div className="space-y-1 max-h-40 overflow-y-auto pr-0.5">
                    <div className="text-[10px] text-slate-400 font-semibold">
                      Player Wallets ({adminWallets.length}) — tap to fill target
                    </div>
                    {adminWallets.map((w) => (
                      <button
                        key={w.uid}
                        type="button"
                        onClick={() => setCoinTargetInput(w.uid)}
                        className="w-full flex items-center justify-between gap-2 text-[10.5px] bg-slate-800/75 hover:bg-slate-800 px-2.5 py-1.5 rounded-lg cursor-pointer text-left"
                      >
                        <span className="font-mono text-slate-200 truncate">
                          {w.uid === userUid ? `You (${w.uid.slice(0, 8)}…)` : `${w.uid.slice(0, 14)}…`}
                        </span>
                        <span className="font-mono text-amber-300 font-semibold shrink-0">
                          {w.coins.toLocaleString()} coins
                          {w.pendingCoins > 0 ? ` (+${w.pendingCoins.toLocaleString()} pending)` : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
