import {
  collection,
  doc,
  getDoc,
  getDocs,
  orderBy,
  limit,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  db,
  sanitizeEmailLookupKey,
} from './firebase';
import {
  DEFAULT_PREMIUM_PLANS,
  getPlanSpecById,
  normalizePremiumPlanId,
  type AdminRedeemCodeSummary,
  type CanonicalPremiumPlanId,
  type PremiumAdminSubscriber,
  type PremiumPlanId,
  type PremiumProvider,
} from './features';

const REDEEM_HASH_SALT = 'mwc_redeem_v1:';
const REDEEM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY_MS = 24 * 60 * 60 * 1000;
export const REDEEM_CODE_TTL_MS = 15 * 60 * 1000;

export function normalizeRedeemCodeInput(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');
}

export async function hashRedeemCodeHex(raw: string): Promise<string> {
  const normalized = normalizeRedeemCodeInput(raw);
  if (!normalized) return '';
  const data = new TextEncoder().encode(`${REDEEM_HASH_SALT}${normalized}`);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  throw new Error('Secure crypto (SHA-256) is unavailable in this browser context.');
}

export function generateReadableRedeemCode(): string {
  const bytes = new Uint8Array(12);
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let raw = '';
  for (let i = 0; i < 12; i++) {
    raw += REDEEM_ALPHABET[bytes[i] % REDEEM_ALPHABET.length];
  }
  return `MWC-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
}

export function maskRedeemCode(code: string): string {
  const normalized = normalizeRedeemCodeInput(code);
  const last4 = normalized.slice(-4) || 'XXXX';
  return `MWC-••••-••••-${last4}`;
}

export interface FirestoreEntitlementRecord {
  uid: string;
  email: string;
  planId: PremiumPlanId;
  provider: PremiumProvider;
  paymentId: string;
  redeemCodeHash: string;
  amountInr: number;
  activatedAtMs: number;
  expiresAtMs: number;
  revoked: boolean;
}

export type RedeemCodeResult =
  | {
      ok: true;
      planId: CanonicalPremiumPlanId;
      planName: string;
      expiresAtMs: number;
      paymentId: string;
      durationDays: number;
    }
  | {
      ok: false;
      reason: 'invalid_format' | 'not_found' | 'already_redeemed' | 'revoked' | 'expired' | 'auth_required' | 'permission_denied' | 'error';
      message: string;
    };

export async function createRedeemCodesInFirestore(
  adminUid: string,
  planId: CanonicalPremiumPlanId,
  count: number
): Promise<{ id: string; code: string; planId: PremiumPlanId; maskedCode: string; expiresAtMs: number }[]> {
  const spec = getPlanSpecById(planId) || DEFAULT_PREMIUM_PLANS[1];
  const clampedCount = Math.min(10, Math.max(1, Math.floor(Number(count) || 1)));
  const generated: { id: string; code: string; planId: PremiumPlanId; maskedCode: string; expiresAtMs: number }[] = [];

  for (let i = 0; i < clampedCount; i++) {
    const code = generateReadableRedeemCode();
    const codeHash = await hashRedeemCodeHex(code);
    const maskedCode = maskRedeemCode(code);
    const createdAtMs = Date.now();
    const expiresAtMs = createdAtMs + REDEEM_CODE_TTL_MS;
    const ref = doc(db, 'redeemCodes', codeHash);
    await setDoc(ref, {
      codeHash,
      maskedCode,
      planId: spec.id,
      durationDays: spec.durationDays,
      status: 'active',
      createdByUid: adminUid,
      createdAtMs,
      expiresAtMs,
      redeemedByUid: '',
      redeemedByEmail: '',
      redeemedAtMs: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    generated.push({ id: codeHash, code, planId: spec.id, maskedCode, expiresAtMs });
  }
  return generated;
}

export async function revokeRedeemCodeInFirestore(codeHash: string): Promise<void> {
  const ref = doc(db, 'redeemCodes', codeHash);
  await updateDoc(ref, {
    status: 'revoked',
    updatedAt: serverTimestamp(),
  });
}

export async function listAdminRedeemCodesFromFirestore(): Promise<AdminRedeemCodeSummary[]> {
  const q = query(collection(db, 'redeemCodes'), orderBy('createdAtMs', 'desc'), limit(40));
  const snap = await getDocs(q);
  const nowMs = Date.now();
  const rows: AdminRedeemCodeSummary[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data();
    const createdAtMs = Number(d.createdAtMs || 0);
    const expiresAtMs = Number(d.expiresAtMs || 0) || (createdAtMs > 0 ? createdAtMs + REDEEM_CODE_TTL_MS : 0);
    const rawStatus = (d.status || 'active') as 'active' | 'redeemed' | 'revoked';
    const effectiveStatus: 'active' | 'redeemed' | 'revoked' | 'expired' =
      rawStatus === 'active' && expiresAtMs > 0 && nowMs > expiresAtMs ? 'expired' : rawStatus;
    rows.push({
      id: docSnap.id,
      maskedCode: String(d.maskedCode || ''),
      planId: (d.planId || 'privacy') as PremiumPlanId,
      status: effectiveStatus,
      createdAtMs,
      expiresAtMs,
      redeemedByEmail: d.redeemedByEmail ? String(d.redeemedByEmail) : undefined,
      redeemedAtMs: Number(d.redeemedAtMs || 0) || undefined,
    });
  });
  return rows;
}

export async function redeemCodeAtomicallyInFirestore(
  uid: string,
  email: string,
  rawCode: string
): Promise<RedeemCodeResult> {
  if (!uid) {
    return {
      ok: false,
      reason: 'auth_required',
      message: 'Please sign in to your account first.',
    };
  }
  const normalized = normalizeRedeemCodeInput(rawCode);
  if (normalized.length < 8) {
    return {
      ok: false,
      reason: 'invalid_format',
      message: 'Please enter a valid Redeem Code (e.g. MWC-XXXX-XXXX-XXXX).',
    };
  }

  let codeHash = '';
  try {
    codeHash = await hashRedeemCodeHex(rawCode);
  } catch {
    return {
      ok: false,
      reason: 'error',
      message: 'Your browser does not support secure hashing. Please open on an HTTPS URL.',
    };
  }

  const codeRef = doc(db, 'redeemCodes', codeHash);
  const entitlementRef = doc(db, 'premiumEntitlements', uid);

  try {
    const outcome = await runTransaction(db, async (tx) => {
      const codeSnap = await tx.get(codeRef);
      if (!codeSnap.exists()) {
        return {
          ok: false as const,
          reason: 'not_found' as const,
          message: 'Invalid Redeem Code. Please check the code and try again.',
        };
      }
      const codeData = codeSnap.data();
      const status = String(codeData.status || '');
      if (status === 'redeemed') {
        return {
          ok: false as const,
          reason: 'already_redeemed' as const,
          message: 'This Redeem Code has already been used.',
        };
      }
      if (status === 'revoked') {
        return {
          ok: false as const,
          reason: 'revoked' as const,
          message: 'This Redeem Code has been cancelled by the owner.',
        };
      }
      if (status !== 'active') {
        return {
          ok: false as const,
          reason: 'not_found' as const,
          message: 'Invalid Redeem Code.',
        };
      }

      const nowMs = Date.now();
      const createdAtMs = Number(codeData.createdAtMs || 0);
      const codeExpiresAtMs =
        Number(codeData.expiresAtMs || 0) ||
        (createdAtMs > 0 ? createdAtMs + REDEEM_CODE_TTL_MS : 0);
      if (codeExpiresAtMs > 0 && nowMs > codeExpiresAtMs) {
        return {
          ok: false as const,
          reason: 'expired' as const,
          message: 'This Redeem Code has expired. Codes are valid for 15 minutes after creation.',
        };
      }

      const rawPlanId = String(codeData.planId || 'privacy') as PremiumPlanId;
      const spec = getPlanSpecById(normalizePremiumPlanId(rawPlanId)) || DEFAULT_PREMIUM_PLANS[1];
      const durationDays = Math.min(3650, Math.max(1, Number(codeData.durationDays) || spec.durationDays));
      const maskedCode = String(codeData.maskedCode || `MWC-••••-••••-${normalized.slice(-4)}`);

      const entSnap = await tx.get(entitlementRef);
      let baseMs = nowMs;
      let existingCreated = false;
      if (entSnap.exists()) {
        existingCreated = true;
        const prev = entSnap.data();
        const prevExpires = Number(prev.expiresAtMs || 0);
        if (!prev.revoked && prevExpires > nowMs) {
          baseMs = prevExpires;
        }
      }
      const nextExpiresAtMs = baseMs + durationDays * DAY_MS;

      tx.update(codeRef, {
        status: 'redeemed',
        redeemedByUid: uid,
        redeemedByEmail: (email || '').trim().toLowerCase().slice(0, 200),
        redeemedAtMs: nowMs,
        updatedAt: serverTimestamp(),
      });

      const payload: Record<string, unknown> = {
        uid,
        email: (email || '').trim().toLowerCase().slice(0, 200),
        planId: rawPlanId,
        provider: 'redeem',
        paymentId: maskedCode,
        redeemCodeHash: codeHash,
        amountInr: 0,
        activatedAtMs: nowMs,
        expiresAtMs: nextExpiresAtMs,
        revoked: false,
        updatedAt: serverTimestamp(),
      };
      if (!existingCreated) {
        payload.createdAt = serverTimestamp();
        tx.set(entitlementRef, payload);
      } else {
        tx.update(entitlementRef, payload);
      }

      return {
        ok: true as const,
        planId: spec.id,
        planName: spec.name,
        expiresAtMs: nextExpiresAtMs,
        paymentId: maskedCode,
        durationDays,
      };
    });

    return outcome;
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : '';
    if (code === 'permission-denied' || msg.includes('permission')) {
      return {
        ok: false,
        reason: 'permission_denied',
        message: 'Could not verify code (it may have expired after 15 minutes, or please sign in again and retry).',
      };
    }
    if (code === 'aborted' || code === 'failed-precondition') {
      return {
        ok: false,
        reason: 'already_redeemed',
        message: 'This code was just redeemed by someone else or conflicted. Please refresh and check.',
      };
    }
    return {
      ok: false,
      reason: 'error',
      message: msg || 'Network error while verifying redeem code.',
    };
  }
}

export async function fetchUserEntitlementFromFirestore(
  uid: string
): Promise<FirestoreEntitlementRecord | null> {
  if (!uid) return null;
  try {
    const snap = await getDoc(doc(db, 'premiumEntitlements', uid));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      uid: String(d.uid || uid),
      email: String(d.email || ''),
      planId: (d.planId || 'privacy') as PremiumPlanId,
      provider: (d.provider || 'redeem') as PremiumProvider,
      paymentId: String(d.paymentId || ''),
      redeemCodeHash: String(d.redeemCodeHash || ''),
      amountInr: Number(d.amountInr || 0),
      activatedAtMs: Number(d.activatedAtMs || 0),
      expiresAtMs: Number(d.expiresAtMs || 0),
      revoked: Boolean(d.revoked),
    };
  } catch {
    return null;
  }
}

export async function listAdminSubscribersFromFirestore(): Promise<PremiumAdminSubscriber[]> {
  try {
    const q = query(
      collection(db, 'premiumEntitlements'),
      where('revoked', '==', false),
      limit(50)
    );
    const snap = await getDocs(q);
    const nowMs = Date.now();
    const rows: PremiumAdminSubscriber[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const expiresAtMs = Number(d.expiresAtMs || 0);
      if (expiresAtMs <= nowMs) return;
      rows.push({
        uid: String(d.uid || docSnap.id),
        email: String(d.email || ''),
        planId: (d.planId || 'privacy') as PremiumPlanId,
        provider: (d.provider || 'admin') as PremiumProvider,
        expiresAtMs,
        paymentId: String(d.paymentId || ''),
      });
    });
    rows.sort((a, b) => b.expiresAtMs - a.expiresAtMs);
    return rows;
  } catch {
    return [];
  }
}

export async function adminGrantOrRevokeInFirestore(params: {
  action: 'grant' | 'revoke';
  planId: CanonicalPremiumPlanId;
  targetEmail?: string;
  targetUid?: string;
  fallbackUid?: string;
  fallbackEmail?: string;
}): Promise<{ ok: true; uid: string; email: string } | { ok: false; error: string }> {
  let targetUid = (params.targetUid || '').trim();
  let targetEmail = (params.targetEmail || '').trim().toLowerCase();

  if (!targetUid && targetEmail) {
    try {
      const lookupSnap = await getDoc(doc(db, 'userLookup', sanitizeEmailLookupKey(targetEmail)));
      if (lookupSnap.exists()) {
        const d = lookupSnap.data();
        targetUid = String(d.uid || '');
      } else {
        return { ok: false, error: `No user found with email ${targetEmail}.` };
      }
    } catch {
      return { ok: false, error: 'Could not look up user email.' };
    }
  }

  if (!targetUid && params.fallbackUid) {
    targetUid = params.fallbackUid;
    targetEmail = targetEmail || (params.fallbackEmail || '').trim().toLowerCase();
  }

  if (!targetUid) {
    return { ok: false, error: 'Target user UID or email required.' };
  }

  const ref = doc(db, 'premiumEntitlements', targetUid);
  const existingSnap = await getDoc(ref);
  const nowMs = Date.now();
  const spec = getPlanSpecById(params.planId) || DEFAULT_PREMIUM_PLANS[1];

  if (params.action === 'revoke') {
    if (!existingSnap.exists()) {
      return { ok: false, error: 'No active Premium record found for this user.' };
    }
    await updateDoc(ref, {
      revoked: true,
      expiresAtMs: nowMs,
      updatedAt: serverTimestamp(),
    });
    return { ok: true, uid: targetUid, email: targetEmail };
  }

  const nextExpiresAtMs = nowMs + spec.durationDays * DAY_MS;
  const payload: Record<string, unknown> = {
    uid: targetUid,
    email: targetEmail.slice(0, 200),
    planId: spec.id,
    provider: 'admin',
    paymentId: `owner_grant_${nowMs}`,
    redeemCodeHash: '',
    amountInr: 0,
    activatedAtMs: nowMs,
    expiresAtMs: nextExpiresAtMs,
    revoked: false,
    updatedAt: serverTimestamp(),
  };

  if (!existingSnap.exists()) {
    payload.createdAt = serverTimestamp();
    await setDoc(ref, payload);
  } else {
    await updateDoc(ref, payload);
  }
  return { ok: true, uid: targetUid, email: targetEmail };
}
