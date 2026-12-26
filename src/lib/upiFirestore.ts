import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, generateId, sanitizeId } from './firebase';
import {
  DEFAULT_PREMIUM_PLANS,
  getPlanSpecById,
  type CanonicalPremiumPlanId,
  type PremiumPlanId,
  type UpiProofRequestItem,
} from './features';
import { refreshFreshTokenVerification } from './adminFirestore';

const UPI_CONFIG_DOC_ID = 'upi';
const UPI_ID_REGEX = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface MerchantUpiConfigDoc {
  configId: string;
  merchantUpiId: string;
  merchantName: string;
  updatedByEmail: string;
}

export function isValidUpiId(raw: string): boolean {
  const clean = (raw || '').trim();
  return clean.length >= 3 && clean.length <= 120 && UPI_ID_REGEX.test(clean);
}

export async function fetchMerchantUpiConfigFromFirestore(): Promise<MerchantUpiConfigDoc | null> {
  try {
    const snap = await getDoc(doc(db, 'paymentConfig', UPI_CONFIG_DOC_ID));
    if (!snap.exists()) return null;
    const d = snap.data() as Partial<MerchantUpiConfigDoc>;
    const merchantUpiId = String(d.merchantUpiId || '').trim();
    if (!isValidUpiId(merchantUpiId)) return null;
    return {
      configId: UPI_CONFIG_DOC_ID,
      merchantUpiId,
      merchantName: String(d.merchantName || 'MingleWaveChat').trim().slice(0, 80) || 'MingleWaveChat',
      updatedByEmail: String(d.updatedByEmail || '').trim().slice(0, 200),
    };
  } catch {
    return null;
  }
}

export async function saveMerchantUpiConfigInFirestore(params: {
  merchantUpiId: string;
  merchantName: string;
  updatedByEmail: string;
}): Promise<MerchantUpiConfigDoc> {
  const claims = await refreshFreshTokenVerification(true);
  if (!claims.emailVerified) {
    throw new Error(
      `Your session for ${claims.email} is not email-verified. Please verify your email or sign in with Google.`
    );
  }
  const cleanUpi = params.merchantUpiId.trim();
  if (!isValidUpiId(cleanUpi)) {
    throw new Error('Enter a valid UPI ID (for example: yourname@okaxis, yourname@okhdfcbank, or yourname@ybl).');
  }
  const cleanName = (params.merchantName || 'MingleWaveChat').trim().slice(0, 80) || 'MingleWaveChat';
  const cleanEmail = (claims.email || params.updatedByEmail || '').trim().slice(0, 200);
  const ref = doc(db, 'paymentConfig', UPI_CONFIG_DOC_ID);
  const existing = await getDoc(ref).catch(() => null);

  if (existing && existing.exists()) {
    await updateDoc(ref, {
      merchantUpiId: cleanUpi,
      merchantName: cleanName,
      updatedByEmail: cleanEmail,
      updatedAt: serverTimestamp(),
    });
  } else {
    await setDoc(ref, {
      configId: UPI_CONFIG_DOC_ID,
      merchantUpiId: cleanUpi,
      merchantName: cleanName,
      updatedByEmail: cleanEmail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  }

  return {
    configId: UPI_CONFIG_DOC_ID,
    merchantUpiId: cleanUpi,
    merchantName: cleanName,
    updatedByEmail: cleanEmail,
  };
}

export async function submitUpiProofInFirestore(params: {
  uid: string;
  email: string;
  planId: CanonicalPremiumPlanId;
  app: 'gpay' | 'phonepe';
  utr: string;
}): Promise<UpiProofRequestItem> {
  const cleanUtr = params.utr.trim().replace(/\s+/g, '').slice(0, 30);
  if (cleanUtr.length < 6) {
    throw new Error('Enter a valid UTR / UPI Transaction Reference Number (at least 6 characters).');
  }
  const spec = getPlanSpecById(params.planId) || DEFAULT_PREMIUM_PLANS[1];
  const requestId = generateId('upi');
  const nowMs = Date.now();
  const cleanEmail = (params.email || '').trim().toLowerCase().slice(0, 200);

  await setDoc(doc(db, 'upiRequests', requestId), {
    requestId,
    uid: sanitizeId(params.uid),
    email: cleanEmail,
    planId: spec.id,
    amountInr: spec.amountInr,
    app: params.app === 'phonepe' ? 'phonepe' : 'gpay',
    utr: cleanUtr,
    status: 'pending',
    reviewNote: '',
    reviewedByEmail: '',
    createdAtMs: nowMs,
    reviewedAtMs: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  return {
    requestId,
    uid: sanitizeId(params.uid),
    email: cleanEmail,
    planId: spec.id,
    amountInr: spec.amountInr,
    app: params.app === 'phonepe' ? 'phonepe' : 'gpay',
    utr: cleanUtr,
    status: 'pending',
    createdAtMs: nowMs,
  };
}

export async function listMyUpiRequestsFromFirestore(
  uid: string
): Promise<UpiProofRequestItem[]> {
  if (!uid) return [];
  try {
    const q = query(
      collection(db, 'upiRequests'),
      where('uid', '==', uid),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          requestId: String(data.requestId || d.id),
          uid: String(data.uid || uid),
          email: String(data.email || ''),
          planId: (data.planId || 'guard') as PremiumPlanId,
          amountInr: Number(data.amountInr || 0),
          app: (data.app === 'phonepe' ? 'phonepe' : 'gpay') as 'gpay' | 'phonepe',
          utr: String(data.utr || ''),
          status: (data.status === 'approved' || data.status === 'rejected'
            ? data.status
            : 'pending') as 'pending' | 'approved' | 'rejected',
          createdAtMs: Number(data.createdAtMs || 0),
          reviewedAtMs: Number(data.reviewedAtMs || 0) || undefined,
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    return [];
  }
}

export async function listAdminUpiRequestsFromFirestore(): Promise<UpiProofRequestItem[]> {
  try {
    const q = query(
      collection(db, 'upiRequests'),
      where('status', '==', 'pending'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          requestId: String(data.requestId || d.id),
          uid: String(data.uid || ''),
          email: String(data.email || ''),
          planId: (data.planId || 'guard') as PremiumPlanId,
          amountInr: Number(data.amountInr || 0),
          app: (data.app === 'phonepe' ? 'phonepe' : 'gpay') as 'gpay' | 'phonepe',
          utr: String(data.utr || ''),
          status: 'pending' as const,
          createdAtMs: Number(data.createdAtMs || 0),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch {
    return [];
  }
}

export async function reviewUpiRequestInFirestore(params: {
  requestId: string;
  decision: 'approve' | 'reject';
  adminEmail: string;
  reviewNote?: string;
}): Promise<void> {
  const claims = await refreshFreshTokenVerification(true);
  if (!claims.emailVerified) {
    throw new Error('Verified admin session required to approve or reject UPI payments.');
  }
  const safeId = sanitizeId(params.requestId);
  const reqRef = doc(db, 'upiRequests', safeId);
  const reqSnap = await getDoc(reqRef);
  if (!reqSnap.exists()) {
    throw new Error('UPI payment request not found.');
  }
  const reqData = reqSnap.data();
  if (reqData.status !== 'pending') {
    throw new Error(`This request has already been ${String(reqData.status)}.`);
  }

  const nowMs = Date.now();
  const nextStatus = params.decision === 'approve' ? 'approved' : 'rejected';
  const cleanAdminEmail = (claims.email || params.adminEmail || '').trim().slice(0, 200);
  const cleanNote = (params.reviewNote || '').trim().slice(0, 300);

  await updateDoc(reqRef, {
    status: nextStatus,
    reviewNote: cleanNote,
    reviewedByEmail: cleanAdminEmail,
    reviewedAtMs: nowMs,
    updatedAt: serverTimestamp(),
  });

  if (nextStatus === 'approved') {
    const targetUid = sanitizeId(String(reqData.uid || ''));
    const planId = (String(reqData.planId || 'guard') as PremiumPlanId);
    const spec = getPlanSpecById(planId) || DEFAULT_PREMIUM_PLANS[1];
    const entRef = doc(db, 'premiumEntitlements', targetUid);
    const entSnap = await getDoc(entRef).catch(() => null);
    let baseMs = nowMs;
    if (entSnap?.exists()) {
      const prev = entSnap.data();
      const prevExp = Number(prev.expiresAtMs || 0);
      if (!prev.revoked && prevExp > nowMs) {
        baseMs = prevExp;
      }
    }
    const payload: Record<string, unknown> = {
      uid: targetUid,
      email: String(reqData.email || '').trim().toLowerCase().slice(0, 200),
      planId: spec.id,
      provider: reqData.app === 'phonepe' ? 'phonepe' : 'gpay',
      paymentId: String(reqData.utr || safeId).slice(0, 120),
      redeemCodeHash: '',
      amountInr: Number(reqData.amountInr || spec.amountInr),
      activatedAtMs: nowMs,
      expiresAtMs: baseMs + spec.durationDays * DAY_MS,
      revoked: false,
      updatedAt: serverTimestamp(),
    };
    if (entSnap?.exists()) {
      await updateDoc(entRef, payload);
    } else {
      payload.createdAt = serverTimestamp();
      await setDoc(entRef, payload);
    }
  }
}
