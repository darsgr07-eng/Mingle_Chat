import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType, sanitizeEmailLookupKey } from './firebase';
import {
  COIN_PREMIUM_COST,
  COIN_PREMIUM_OPTIONS,
  DEFAULT_PREMIUM_PLANS,
  getPlanSpecById,
  type CanonicalPremiumPlanId,
} from './features';
import {
  applyCloudWalletToLocal,
  loadArcadeProfile,
  type ArcadeProfile,
  type VehicleUpgrades,
} from '../game/arcadeStore';

const DAY_MS = 24 * 60 * 60 * 1000;
const STARTING_COINS = 250;
const EARN_FLUSH_DEBOUNCE_MS = 2400;
const MAX_PENDING_DELTA_PER_WRITE = 1200;
const MAX_XP_DELTA_PER_WRITE = 500;

export interface CloudArcadeWallet {
  uid: string;
  coins: number;
  pendingCoins: number;
  totalClaimedCoins: number;
  xp: number;
  ownedCars: string[];
  equippedCar: string;
  ownedBikes: string[];
  equippedBike: string;
  carUpgrades: Record<string, VehicleUpgrades>;
  bikeUpgrades: Record<string, VehicleUpgrades>;
  completedLevels: Record<string, number[]>;
  lastDailyClaim: string;
  dailyStreak: number;
  lastRedeemAtMs: number;
  lastRedeemPlanId: '' | CanonicalPremiumPlanId;
  lastRedeemNonce: string;
  garageInvestedCoins: number;
}

export type CoinRedeemResult =
  | {
      ok: true;
      planId: CanonicalPremiumPlanId;
      planName: string;
      durationDays: number;
      durationLabel: string;
      expiresAtMs: number;
      remainingCoins: number;
      paymentId: string;
    }
  | {
      ok: false;
      reason: 'auth_required' | 'insufficient_coins' | 'permission_denied' | 'error';
      message: string;
    };

function buildInitialWalletDoc(uid: string): Record<string, unknown> {
  return {
    uid,
    coins: STARTING_COINS,
    pendingCoins: 0,
    totalClaimedCoins: 0,
    xp: 0,
    ownedCars: ['hatchback'],
    equippedCar: 'hatchback',
    ownedBikes: ['dirt'],
    equippedBike: 'dirt',
    carUpgrades: {},
    bikeUpgrades: {},
    completedLevels: {},
    lastDailyClaim: '',
    dailyStreak: 0,
    lastRedeemAtMs: 0,
    lastRedeemPlanId: '',
    lastRedeemNonce: '',
    garageInvestedCoins: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function parseWalletDoc(uid: string, d: Record<string, unknown>): CloudArcadeWallet {
  const ownedCars = Array.isArray(d.ownedCars) && d.ownedCars.length > 0
    ? Array.from(new Set(['hatchback', ...d.ownedCars.map(String)])).slice(0, 150)
    : ['hatchback'];
  const ownedBikes = Array.isArray(d.ownedBikes) && d.ownedBikes.length > 0
    ? Array.from(new Set(['dirt', ...d.ownedBikes.map(String)])).slice(0, 150)
    : ['dirt'];
  const rawPlan = String(d.lastRedeemPlanId || '');
  const lastRedeemPlanId: '' | CanonicalPremiumPlanId =
    rawPlan === 'starter' || rawPlan === 'privacy' || rawPlan === 'guard' || rawPlan === 'max'
      ? rawPlan
      : '';
  return {
    uid: String(d.uid || uid),
    coins: Math.max(0, Math.floor(Number(d.coins) || 0)),
    pendingCoins: Math.max(0, Math.floor(Number(d.pendingCoins) || 0)),
    totalClaimedCoins: Math.max(0, Math.floor(Number(d.totalClaimedCoins) || 0)),
    xp: Math.max(0, Math.floor(Number(d.xp) || 0)),
    ownedCars,
    equippedCar: ownedCars.includes(String(d.equippedCar || '')) ? String(d.equippedCar) : 'hatchback',
    ownedBikes,
    equippedBike: ownedBikes.includes(String(d.equippedBike || '')) ? String(d.equippedBike) : 'dirt',
    carUpgrades: (d.carUpgrades && typeof d.carUpgrades === 'object' ? d.carUpgrades : {}) as Record<string, VehicleUpgrades>,
    bikeUpgrades: (d.bikeUpgrades && typeof d.bikeUpgrades === 'object' ? d.bikeUpgrades : {}) as Record<string, VehicleUpgrades>,
    completedLevels: (d.completedLevels && typeof d.completedLevels === 'object' ? d.completedLevels : {}) as Record<string, number[]>,
    lastDailyClaim: String(d.lastDailyClaim || '').slice(0, 16),
    dailyStreak: Math.max(0, Math.min(3650, Math.floor(Number(d.dailyStreak) || 0))),
    lastRedeemAtMs: Math.max(0, Number(d.lastRedeemAtMs) || 0),
    lastRedeemPlanId,
    lastRedeemNonce: String(d.lastRedeemNonce || '').slice(0, 64),
    garageInvestedCoins: Math.max(0, Math.floor(Number(d.garageInvestedCoins) || 0)),
  };
}

function makeNonce(uid: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `coins_${uid.slice(0, 8)}_${Date.now()}_${rand}`.slice(0, 64);
}

// ---------- Pending Earn Batch Queue (quota-friendly & respects 2s server cooldown) ----------
interface QueuedEarnState {
  uid: string;
  pendingDelta: number;
  xpDelta: number;
  completedLevels?: Record<string, number[]>;
  lastDailyClaim?: string;
  dailyStreak?: number;
}

let queuedEarn: QueuedEarnState | null = null;
let inFlightPendingDelta = 0;
let inFlightUid = '';
let flushTimer: number | null = null;
let flushingPromise: Promise<void> | null = null;
let lastEarnWriteAtMs = 0;

export function getQueuedPendingDelta(uid: string): number {
  if (!queuedEarn || queuedEarn.uid !== uid) return 0;
  const inflight = inFlightUid === uid ? inFlightPendingDelta : 0;
  return Math.max(0, queuedEarn.pendingDelta - inflight);
}

export async function ensureArcadeWalletInCloud(uid: string): Promise<CloudArcadeWallet | null> {
  if (!uid) return null;
  const path = `arcadeWallets/${uid}`;
  const ref = doc(db, 'arcadeWallets', uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const wallet = parseWalletDoc(uid, snap.data() as Record<string, unknown>);
      applyCloudWalletToLocal(wallet);
      return wallet;
    }
    await setDoc(ref, buildInitialWalletDoc(uid));
    lastEarnWriteAtMs = Date.now();
    const created: CloudArcadeWallet = {
      uid,
      coins: STARTING_COINS,
      pendingCoins: 0,
      totalClaimedCoins: 0,
      xp: 0,
      ownedCars: ['hatchback'],
      equippedCar: 'hatchback',
      ownedBikes: ['dirt'],
      equippedBike: 'dirt',
      carUpgrades: {},
      bikeUpgrades: {},
      completedLevels: {},
      lastDailyClaim: '',
      dailyStreak: 0,
      lastRedeemAtMs: 0,
      lastRedeemPlanId: '',
      lastRedeemNonce: '',
      garageInvestedCoins: 0,
    };
    applyCloudWalletToLocal(created);
    return created;
  } catch (err) {
    console.warn('Wallet sync init failed:', err);
    try {
      handleFirestoreError(err, OperationType.GET, path);
    } catch {
      // swallow so games remain playable offline
    }
    return null;
  }
}

export function subscribeArcadeWallet(
  uid: string,
  onChange?: (wallet: CloudArcadeWallet) => void,
): Unsubscribe {
  if (!uid) return () => {};
  const ref = doc(db, 'arcadeWallets', uid);
  let creating = false;
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        if (!creating) {
          creating = true;
          void ensureArcadeWalletInCloud(uid).then((w) => {
            if (w && onChange) onChange(w);
          });
        }
        return;
      }
      const wallet = parseWalletDoc(uid, snap.data() as Record<string, unknown>);
      // Keep local queued delta visible in local UI until flushed
      const extraPending = getQueuedPendingDelta(uid);
      if (extraPending > 0) {
        applyCloudWalletToLocal({
          ...wallet,
          pendingCoins: wallet.pendingCoins + extraPending,
        });
      } else {
        applyCloudWalletToLocal(wallet);
      }
      onChange?.(wallet);
    },
    (err) => {
      console.warn('Wallet snapshot error:', err);
    },
  );
}

export async function flushQueuedPendingCoins(uid: string): Promise<void> {
  if (!uid) return;
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (flushingPromise) {
    await flushingPromise;
  }
  if (!queuedEarn || queuedEarn.uid !== uid) return;
  if (queuedEarn.pendingDelta <= 0 && queuedEarn.xpDelta <= 0 && !queuedEarn.lastDailyClaim && !queuedEarn.completedLevels) {
    queuedEarn = null;
    return;
  }

  const run = async () => {
    const ref = doc(db, 'arcadeWallets', uid);
    while (queuedEarn && queuedEarn.uid === uid && (queuedEarn.pendingDelta > 0 || queuedEarn.xpDelta > 0 || queuedEarn.lastDailyClaim || queuedEarn.completedLevels)) {
      const waitMs = Math.max(0, lastEarnWriteAtMs + 2200 - Date.now());
      if (waitMs > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, waitMs));
      }
      if (!queuedEarn || queuedEarn.uid !== uid) break;
      const chunkCoins = Math.min(MAX_PENDING_DELTA_PER_WRITE, Math.max(0, Math.round(queuedEarn.pendingDelta)));
      const chunkXp = Math.min(MAX_XP_DELTA_PER_WRITE, Math.max(0, Math.round(queuedEarn.xpDelta)));
      const levelsSnapshot = queuedEarn.completedLevels;
      const dailyClaimSnapshot = queuedEarn.lastDailyClaim;
      const dailyStreakSnapshot = queuedEarn.dailyStreak;

      inFlightUid = uid;
      inFlightPendingDelta = chunkCoins;
      try {
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(ref);
          if (!snap.exists()) {
            tx.set(ref, buildInitialWalletDoc(uid));
            return;
          }
          const d = snap.data() as Record<string, unknown>;
          const curPending = Math.max(0, Math.floor(Number(d.pendingCoins) || 0));
          const curXp = Math.max(0, Math.floor(Number(d.xp) || 0));
          const patch: Record<string, unknown> = {
            pendingCoins: curPending + chunkCoins,
            xp: curXp + chunkXp,
            updatedAt: serverTimestamp(),
          };
          if (levelsSnapshot) patch.completedLevels = levelsSnapshot;
          if (dailyClaimSnapshot !== undefined) patch.lastDailyClaim = dailyClaimSnapshot.slice(0, 16);
          if (dailyStreakSnapshot !== undefined) patch.dailyStreak = Math.min(3650, Math.max(0, Math.floor(dailyStreakSnapshot)));
          tx.update(ref, patch);
        });
        lastEarnWriteAtMs = Date.now();
        inFlightPendingDelta = 0;
        inFlightUid = '';
        if (queuedEarn && queuedEarn.uid === uid) {
          queuedEarn.pendingDelta = Math.max(0, queuedEarn.pendingDelta - chunkCoins);
          queuedEarn.xpDelta = Math.max(0, queuedEarn.xpDelta - chunkXp);
          if (queuedEarn.completedLevels === levelsSnapshot) queuedEarn.completedLevels = undefined;
          if (queuedEarn.lastDailyClaim === dailyClaimSnapshot) queuedEarn.lastDailyClaim = undefined;
          if (queuedEarn.dailyStreak === dailyStreakSnapshot) queuedEarn.dailyStreak = undefined;
          if (
            queuedEarn.pendingDelta <= 0 &&
            queuedEarn.xpDelta <= 0 &&
            !queuedEarn.completedLevels &&
            queuedEarn.lastDailyClaim === undefined &&
            queuedEarn.dailyStreak === undefined
          ) {
            queuedEarn = null;
          }
        }
      } catch (err) {
        inFlightPendingDelta = 0;
        inFlightUid = '';
        const code = (err as { code?: string })?.code || '';
        if (code === 'permission-denied') {
          // Probably hit the 2s cooldown right after another write — schedule a single retry
          lastEarnWriteAtMs = Date.now();
          if (flushTimer === null) {
            flushTimer = window.setTimeout(() => {
              flushTimer = null;
              void flushQueuedPendingCoins(uid);
            }, EARN_FLUSH_DEBOUNCE_MS);
          }
        }
        break;
      }
    }
  };

  flushingPromise = run().finally(() => {
    flushingPromise = null;
  });
  await flushingPromise;
}

export function queuePendingCoinsSync(
  uid: string,
  deltaCoins: number,
  deltaXp = 0,
  extra?: {
    completedLevels?: Record<string, number[]>;
    lastDailyClaim?: string;
    dailyStreak?: number;
  },
): void {
  if (!uid) return;
  const safeCoins = Math.max(0, Math.round(deltaCoins));
  const safeXp = Math.max(0, Math.round(deltaXp));
  if (safeCoins === 0 && safeXp === 0 && !extra) return;

  if (!queuedEarn || queuedEarn.uid !== uid) {
    queuedEarn = { uid, pendingDelta: 0, xpDelta: 0 };
  }
  queuedEarn.pendingDelta += safeCoins;
  queuedEarn.xpDelta += safeXp;
  if (extra?.completedLevels) queuedEarn.completedLevels = extra.completedLevels;
  if (extra?.lastDailyClaim !== undefined) queuedEarn.lastDailyClaim = extra.lastDailyClaim;
  if (extra?.dailyStreak !== undefined) queuedEarn.dailyStreak = extra.dailyStreak;

  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
  }
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    void flushQueuedPendingCoins(uid);
  }, EARN_FLUSH_DEBOUNCE_MS);
}

export async function claimPendingCoinsInFirestore(
  uid: string,
): Promise<{ ok: boolean; claimed: number; profile: ArcadeProfile; error?: string }> {
  if (!uid) {
    return { ok: false, claimed: 0, profile: loadArcadeProfile(), error: 'Sign in to claim cloud coins.' };
  }
  await flushQueuedPendingCoins(uid);
  const ref = doc(db, 'arcadeWallets', uid);
  try {
    const claimed = await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) {
        tx.set(ref, buildInitialWalletDoc(uid));
        return 0;
      }
      const d = snap.data() as Record<string, unknown>;
      const pending = Math.max(0, Math.floor(Number(d.pendingCoins) || 0));
      if (pending <= 0) return 0;
      const curCoins = Math.max(0, Math.floor(Number(d.coins) || 0));
      const curTotal = Math.max(0, Math.floor(Number(d.totalClaimedCoins) || 0));
      const curXp = Math.max(0, Math.floor(Number(d.xp) || 0));
      const xpBonus = Math.min(80, Math.max(10, Math.floor(pending / 5)));

      tx.update(ref, {
        coins: curCoins + pending,
        pendingCoins: 0,
        totalClaimedCoins: curTotal + pending,
        xp: curXp + xpBonus,
        updatedAt: serverTimestamp(),
      });
      return pending;
    });
    const freshSnap = await getDoc(ref);
    if (freshSnap.exists()) {
      applyCloudWalletToLocal(parseWalletDoc(uid, freshSnap.data() as Record<string, unknown>));
    }
    return { ok: true, claimed, profile: loadArcadeProfile() };
  } catch (err) {
    console.warn('Cloud coin claim failed:', err);
    return {
      ok: false,
      claimed: 0,
      profile: loadArcadeProfile(),
      error: err instanceof Error ? err.message : 'Could not claim coins right now.',
    };
  }
}

export async function syncGaragePurchaseInFirestore(
  uid: string,
  price: number,
  profileAfter: ArcadeProfile,
  xpBonus = 0,
): Promise<boolean> {
  if (!uid || price < 0) return false;
  await flushQueuedPendingCoins(uid);
  const ref = doc(db, 'arcadeWallets', uid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      const curCoins = Math.max(0, Math.floor(Number(d.coins) || 0));
      const curPending = Math.max(0, Math.floor(Number(d.pendingCoins) || 0));
      const curTotalClaimed = Math.max(0, Math.floor(Number(d.totalClaimedCoins) || 0));
      const curInvested = Math.max(0, Math.floor(Number(d.garageInvestedCoins) || 0));
      const curXp = Math.max(0, Math.floor(Number(d.xp) || 0));

      const available = curCoins + curPending;
      if (available < price) throw new Error('Insufficient cloud balance');

      let nextCoins = curCoins;
      let nextPending = curPending;
      let nextTotalClaimed = curTotalClaimed;
      if (nextCoins < price) {
        nextCoins += nextPending;
        nextTotalClaimed += nextPending;
        nextPending = 0;
      }
      nextCoins -= price;

      const deltaSpent = (curCoins + curPending) - (nextCoins + nextPending);
      tx.update(ref, {
        coins: nextCoins,
        pendingCoins: nextPending,
        totalClaimedCoins: nextTotalClaimed,
        garageInvestedCoins: curInvested + deltaSpent,
        xp: curXp + Math.min(60, Math.max(0, Math.round(xpBonus))),
        ownedCars: profileAfter.ownedCars.slice(0, 150),
        equippedCar: profileAfter.equippedCar.slice(0, 64),
        ownedBikes: profileAfter.ownedBikes.slice(0, 150),
        equippedBike: profileAfter.equippedBike.slice(0, 64),
        carUpgrades: profileAfter.carUpgrades,
        bikeUpgrades: profileAfter.bikeUpgrades,
        updatedAt: serverTimestamp(),
      });
    });
    return true;
  } catch (err) {
    console.warn('Cloud garage purchase sync failed:', err);
    return false;
  }
}

export async function syncGarageSellInFirestore(
  uid: string,
  earned: number,
  profileAfter: ArcadeProfile,
): Promise<boolean> {
  if (!uid || earned < 0) return false;
  const ref = doc(db, 'arcadeWallets', uid);
  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const d = snap.data() as Record<string, unknown>;
      const curCoins = Math.max(0, Math.floor(Number(d.coins) || 0));
      const curInvested = Math.max(0, Math.floor(Number(d.garageInvestedCoins) || 0));
      const boundedEarned = Math.min(Math.round(earned), curInvested);

      tx.update(ref, {
        coins: curCoins + boundedEarned,
        garageInvestedCoins: curInvested - boundedEarned,
        ownedCars: profileAfter.ownedCars.slice(0, 150),
        equippedCar: profileAfter.equippedCar.slice(0, 64),
        ownedBikes: profileAfter.ownedBikes.slice(0, 150),
        equippedBike: profileAfter.equippedBike.slice(0, 64),
        carUpgrades: profileAfter.carUpgrades,
        bikeUpgrades: profileAfter.bikeUpgrades,
        updatedAt: serverTimestamp(),
      });
    });
    return true;
  } catch (err) {
    console.warn('Cloud garage sell sync failed:', err);
    return false;
  }
}

export async function syncEquipVehicleInFirestore(
  uid: string,
  equipped: { equippedCar?: string; equippedBike?: string },
): Promise<void> {
  if (!uid) return;
  try {
    const ref = doc(db, 'arcadeWallets', uid);
    const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (equipped.equippedCar) patch.equippedCar = equipped.equippedCar.slice(0, 64);
    if (equipped.equippedBike) patch.equippedBike = equipped.equippedBike.slice(0, 64);
    await updateDoc(ref, patch);
  } catch {
    // non-fatal equip sync
  }
}

/**
 * Atomically burns exactly 10,000 claimed coins from `arcadeWallets/{uid}`
 * AND activates `premiumEntitlements/{uid}` with `provider: 'coins'` in one
 * Firestore transaction enforced strictly by `firestore.rules`.
 */
export async function redeemCoinsForPremiumInFirestore(
  uid: string,
  email: string,
  planId: CanonicalPremiumPlanId,
): Promise<CoinRedeemResult> {
  if (!uid) {
    return {
      ok: false,
      reason: 'auth_required',
      message: 'Please sign in to redeem 10,000 coins for Premium.',
    };
  }

  const opt = COIN_PREMIUM_OPTIONS.find((o) => o.planId === planId);
  const spec = getPlanSpecById(planId) || DEFAULT_PREMIUM_PLANS[0];
  if (!opt) {
    return {
      ok: false,
      reason: 'error',
      message: 'Please select Basic, Pro, Plus, or Max.',
    };
  }

  // Flush any pending earned coins first so nothing is stuck client-side
  await flushQueuedPendingCoins(uid);

  const walletRef = doc(db, 'arcadeWallets', uid);
  const entRef = doc(db, 'premiumEntitlements', uid);
  const nonce = makeNonce(uid);

  try {
    const outcome = await runTransaction(db, async (tx) => {
      const walletSnap = await tx.get(walletRef);
      if (!walletSnap.exists()) {
        tx.set(walletRef, buildInitialWalletDoc(uid));
        return {
          ok: false as const,
          reason: 'insufficient_coins' as const,
          message: `You need ${COIN_PREMIUM_COST.toLocaleString()} claimed coins in your cloud wallet (currently ${STARTING_COINS}).`,
        };
      }

      const wd = walletSnap.data() as Record<string, unknown>;
      const curCoins = Math.max(0, Math.floor(Number(wd.coins) || 0));
      if (curCoins < COIN_PREMIUM_COST) {
        return {
          ok: false as const,
          reason: 'insufficient_coins' as const,
          message: `You need ${COIN_PREMIUM_COST.toLocaleString()} claimed coins in your cloud wallet (currently ${curCoins.toLocaleString()}).`,
        };
      }

      const entSnap = await tx.get(entRef);
      const nowMs = Date.now();
      let baseMs = nowMs;
      let exists = false;
      if (entSnap.exists()) {
        exists = true;
        const prev = entSnap.data() as Record<string, unknown>;
        const prevExp = Number(prev.expiresAtMs || 0);
        if (!prev.revoked && prevExp > nowMs) {
          baseMs = prevExp;
        }
      }

      const nextExpiresAtMs = baseMs + opt.durationDays * DAY_MS;

      tx.update(walletRef, {
        coins: curCoins - COIN_PREMIUM_COST,
        lastRedeemAtMs: nowMs,
        lastRedeemPlanId: planId,
        lastRedeemNonce: nonce,
        updatedAt: serverTimestamp(),
      });

      const entPayload: Record<string, unknown> = {
        uid,
        email: (email || '').trim().toLowerCase().slice(0, 200),
        planId,
        provider: 'coins',
        paymentId: nonce,
        redeemCodeHash: '',
        amountInr: 0,
        activatedAtMs: nowMs,
        expiresAtMs: nextExpiresAtMs,
        revoked: false,
        updatedAt: serverTimestamp(),
      };
      if (!exists) {
        entPayload.createdAt = serverTimestamp();
        tx.set(entRef, entPayload);
      } else {
        tx.update(entRef, entPayload);
      }

      return {
        ok: true as const,
        planId,
        planName: spec.name,
        durationDays: opt.durationDays,
        durationLabel: opt.durationLabel,
        expiresAtMs: nextExpiresAtMs,
        remainingCoins: curCoins - COIN_PREMIUM_COST,
        paymentId: nonce,
      };
    });

    if (outcome.ok) {
      const freshSnap = await getDoc(walletRef);
      if (freshSnap.exists()) {
        applyCloudWalletToLocal(parseWalletDoc(uid, freshSnap.data() as Record<string, unknown>));
      }
    }
    return outcome;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : '';
    if (code === 'permission-denied' || msg.toLowerCase().includes('permission')) {
      return {
        ok: false,
        reason: 'permission_denied',
        message: 'Could not verify your 10,000 cloud coins. Please sign in again and try once more.',
      };
    }
    return {
      ok: false,
      reason: 'error',
      message: msg || 'Network error while redeeming coins for Premium.',
    };
  }
}

export async function listAllArcadeWalletsForAdmin(): Promise<CloudArcadeWallet[]> {
  try {
    const q = query(collection(db, 'arcadeWallets'), limit(100));
    const snap = await getDocs(q);
    const list: CloudArcadeWallet[] = [];
    snap.forEach((docSnap) => {
      list.push(parseWalletDoc(docSnap.id, docSnap.data() as Record<string, unknown>));
    });
    list.sort((a, b) => b.coins - a.coins);
    return list;
  } catch (err) {
    console.warn('Admin wallet list failed:', err);
    return [];
  }
}

export async function adminAdjustUserCoinsInFirestore(params: {
  targetEmail?: string;
  targetUid?: string;
  fallbackUid?: string;
  amount: number;
  mode: 'add' | 'deduct' | 'set';
}): Promise<
  | { ok: true; uid: string; email: string; previousCoins: number; newCoins: number }
  | { ok: false; error: string }
> {
  const cleanAmount = Math.floor(Number(params.amount));
  if (!Number.isFinite(cleanAmount) || cleanAmount < 0 || cleanAmount > 10000000) {
    return { ok: false, error: 'Enter a valid coin amount (0 to 10,000,000).' };
  }
  if ((params.mode === 'add' || params.mode === 'deduct') && cleanAmount <= 0) {
    return { ok: false, error: 'Amount must be greater than 0.' };
  }

  let targetUid = (params.targetUid || '').trim();
  const targetEmail = (params.targetEmail || '').trim().toLowerCase();

  if (!targetUid && targetEmail) {
    try {
      const lookupSnap = await getDoc(doc(db, 'userLookup', sanitizeEmailLookupKey(targetEmail)));
      if (lookupSnap.exists()) {
        const d = lookupSnap.data() as Record<string, unknown>;
        targetUid = String(d.uid || '');
      } else {
        return { ok: false, error: `No registered user found with email ${targetEmail}.` };
      }
    } catch {
      return { ok: false, error: 'Could not look up that email address.' };
    }
  }

  if (!targetUid && params.fallbackUid) {
    targetUid = params.fallbackUid.trim();
  }
  if (!targetUid || !/^[a-zA-Z0-9_-]{1,128}$/.test(targetUid)) {
    return { ok: false, error: 'Please provide a valid user email or UID.' };
  }

  const walletRef = doc(db, 'arcadeWallets', targetUid);
  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(walletRef);
      if (!snap.exists()) {
        const base = STARTING_COINS;
        const nextCoins =
          params.mode === 'set'
            ? cleanAmount
            : params.mode === 'deduct'
              ? Math.max(0, base - cleanAmount)
              : base + cleanAmount;
        const boundedNext = Math.min(10000000, nextCoins);
        tx.set(walletRef, {
          ...buildInitialWalletDoc(targetUid),
          coins: boundedNext,
          totalClaimedCoins: params.mode === 'add' ? cleanAmount : 0,
        });
        return {
          previousCoins: params.mode === 'set' ? 0 : base,
          newCoins: boundedNext,
        };
      }
      const d = snap.data() as Record<string, unknown>;
      const prevCoins = Math.max(0, Math.floor(Number(d.coins) || 0));
      const prevTotalClaimed = Math.max(0, Math.floor(Number(d.totalClaimedCoins) || 0));
      const rawNext =
        params.mode === 'set'
          ? cleanAmount
          : params.mode === 'deduct'
            ? Math.max(0, prevCoins - cleanAmount)
            : prevCoins + cleanAmount;
      const nextCoins = Math.min(10000000, Math.max(0, rawNext));
      const nextTotalClaimed =
        params.mode === 'add'
          ? Math.min(10000000, prevTotalClaimed + cleanAmount)
          : prevTotalClaimed;

      tx.update(walletRef, {
        coins: nextCoins,
        totalClaimedCoins: nextTotalClaimed,
        updatedAt: serverTimestamp(),
      });
      return { previousCoins: prevCoins, newCoins: nextCoins };
    });

    return {
      ok: true,
      uid: targetUid,
      email: targetEmail,
      previousCoins: result.previousCoins,
      newCoins: result.newCoins,
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'permission-denied') {
      return { ok: false, error: 'Only verified Admin accounts can modify user coins.' };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to update user coins.',
    };
  }
}
