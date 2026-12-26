import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, generateId, sanitizeId } from './firebase';

export type UserReportCategory =
  | 'spam'
  | 'scam_fraud'
  | 'harassment'
  | 'hate_speech'
  | 'impersonation'
  | 'inappropriate_content'
  | 'privacy_violation'
  | 'other';

export type UserReportSeverity = 'low' | 'medium' | 'high';
export type UserReportStatus = 'open' | 'investigating' | 'resolved' | 'dismissed';
export type UserReportTargetType = 'user' | 'group' | 'community';

export interface UserReportReasonOption {
  id: UserReportCategory;
  label: string;
  description: string;
  defaultSeverity: UserReportSeverity;
}

export const REPORT_REASON_OPTIONS: UserReportReasonOption[] = [
  {
    id: 'spam',
    label: 'Spam or Unwanted Messages',
    description: 'Repeated promotions, chain messages, or automated bot spam.',
    defaultSeverity: 'low',
  },
  {
    id: 'scam_fraud',
    label: 'Scam, Fraud or Phishing',
    description: 'Asking for money, OTP codes, suspicious links, or fake offers.',
    defaultSeverity: 'high',
  },
  {
    id: 'harassment',
    label: 'Harassment, Threats or Bullying',
    description: 'Personal attacks, threats, stalking, or repeated unwanted contact.',
    defaultSeverity: 'high',
  },
  {
    id: 'hate_speech',
    label: 'Hate Speech or Violence',
    description: 'Abusive slurs, discrimination, or violent threats.',
    defaultSeverity: 'high',
  },
  {
    id: 'impersonation',
    label: 'Fake Account or Impersonation',
    description: 'Pretending to be another person, support team, or brand.',
    defaultSeverity: 'medium',
  },
  {
    id: 'inappropriate_content',
    label: 'Inappropriate or Explicit Content',
    description: 'Offensive, vulgar, or unsafe photos, videos, or text.',
    defaultSeverity: 'medium',
  },
  {
    id: 'privacy_violation',
    label: 'Privacy or Personal Data Leak',
    description: 'Sharing phone numbers, private photos, or personal info without consent.',
    defaultSeverity: 'high',
  },
  {
    id: 'other',
    label: 'Other Issue',
    description: 'Explain clearly what this account or group did.',
    defaultSeverity: 'low',
  },
];

export interface UserReportDoc {
  reportId: string;
  reporterUid: string;
  reporterName: string;
  reporterEmail: string;
  targetUid: string;
  targetName: string;
  targetType: UserReportTargetType;
  chatId: string;
  category: UserReportCategory;
  severity: UserReportSeverity;
  reasonLabel: string;
  details: string;
  blockAndFlag: boolean;
  status: UserReportStatus;
  adminNote: string;
  createdAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

const VALID_CATEGORIES: Set<UserReportCategory> = new Set([
  'spam',
  'scam_fraud',
  'harassment',
  'hate_speech',
  'impersonation',
  'inappropriate_content',
  'privacy_violation',
  'other',
]);

function normalizeUserReport(id: string, raw: Partial<UserReportDoc>): UserReportDoc {
  const category: UserReportCategory =
    raw.category && VALID_CATEGORIES.has(raw.category) ? raw.category : 'other';
  const severity: UserReportSeverity =
    raw.severity === 'high' || raw.severity === 'medium' ? raw.severity : 'low';
  const status: UserReportStatus =
    raw.status === 'investigating' ||
    raw.status === 'resolved' ||
    raw.status === 'dismissed'
      ? raw.status
      : 'open';
  const targetType: UserReportTargetType =
    raw.targetType === 'group' || raw.targetType === 'community' ? raw.targetType : 'user';
  return {
    reportId: sanitizeId(id || raw.reportId || 'rep'),
    reporterUid: sanitizeId(raw.reporterUid || 'unknown'),
    reporterName: (raw.reporterName || 'User').slice(0, 80),
    reporterEmail: (raw.reporterEmail || '').slice(0, 200),
    targetUid: raw.targetUid ? sanitizeId(raw.targetUid) : '',
    targetName: (raw.targetName || 'Unknown').slice(0, 100),
    targetType,
    chatId: (raw.chatId || '').slice(0, 128),
    category,
    severity,
    reasonLabel: (raw.reasonLabel || 'Reported').slice(0, 120),
    details: (raw.details || '').slice(0, 1500),
    blockAndFlag: Boolean(raw.blockAndFlag),
    status,
    adminNote: (raw.adminNote || '').slice(0, 500),
    createdAtMs: typeof raw.createdAtMs === 'number' ? raw.createdAtMs : 0,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
  };
}

export async function submitUserReportToFirestore(params: {
  reporterUid: string;
  reporterName: string;
  reporterEmail: string;
  targetUid: string;
  targetName: string;
  targetType: UserReportTargetType;
  chatId: string;
  category: UserReportCategory;
  reasonLabel: string;
  severity: UserReportSeverity;
  details: string;
  blockAndFlag: boolean;
}): Promise<UserReportDoc> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to submit a report.');
  }
  const reportId = generateId('urep');
  const now = Date.now();
  const safeTargetUid =
    params.targetUid && params.targetUid !== user.uid ? sanitizeId(params.targetUid) : '';
  const payload: UserReportDoc = {
    reportId,
    reporterUid: sanitizeId(user.uid),
    reporterName: (params.reporterName || user.displayName || 'MingleWaveChat User')
      .trim()
      .slice(0, 80) || 'MingleWaveChat User',
    reporterEmail: (params.reporterEmail || user.email || '').trim().slice(0, 200),
    targetUid: safeTargetUid,
    targetName: (params.targetName || 'Unknown User').trim().slice(0, 100) || 'Unknown User',
    targetType: params.targetType,
    chatId: (params.chatId || '').trim().slice(0, 128),
    category: params.category,
    severity: params.severity,
    reasonLabel: (params.reasonLabel || 'Reported').trim().slice(0, 120) || 'Reported',
    details: (params.details || '').trim().slice(0, 1500),
    blockAndFlag: Boolean(params.blockAndFlag),
    status: 'open',
    adminNote: '',
    createdAtMs: now,
  };

  await setDoc(doc(db, 'userReports', reportId), {
    ...payload,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return payload;
}

export function subscribeUserReports(
  uid: string,
  isVerifiedAdmin: boolean,
  onUpdate: (reports: UserReportDoc[]) => void
): () => void {
  const q = isVerifiedAdmin
    ? query(collection(db, 'userReports'), limit(300))
    : query(collection(db, 'userReports'), where('reporterUid', '==', uid), limit(100));

  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => normalizeUserReport(d.id, d.data() as Partial<UserReportDoc>))
        .sort((a, b) => b.createdAtMs - a.createdAtMs);
      onUpdate(list);
    },
    (err) => {
      console.warn('User reports listener warning:', err);
    }
  );
}

export async function updateUserReportInFirestore(
  reportId: string,
  patch: {
    status: UserReportStatus;
    adminNote?: string;
    severity?: UserReportSeverity;
  }
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in as admin to update reports.');
  }
  await user.reload().catch(() => undefined);
  const token = await user.getIdTokenResult(true);
  const email = String(token.claims.email || user.email || '').trim().toLowerCase();
  if (!email || !token.claims.email_verified) {
    throw new Error(
      `Verified admin access required (token: ${email || 'none'}, verified: ${Boolean(
        token.claims.email_verified
      )}). Please verify your email and sign back in.`
    );
  }
  const safeId = sanitizeId(reportId);
  const updates: Record<string, unknown> = {
    status: patch.status,
    updatedAt: serverTimestamp(),
  };
  if (patch.adminNote !== undefined) {
    updates.adminNote = patch.adminNote.trim().slice(0, 500);
  }
  if (patch.severity !== undefined) {
    updates.severity = patch.severity;
  }
  await updateDoc(doc(db, 'userReports', safeId), updates);
}

export async function deleteUserReportInFirestore(reportId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in as admin to dismiss reports.');
  }
  await user.reload().catch(() => undefined);
  const token = await user.getIdTokenResult(true);
  const email = String(token.claims.email || user.email || '').trim().toLowerCase();
  if (!email || !token.claims.email_verified) {
    throw new Error(
      `Verified admin access required (token: ${email || 'none'}, verified: ${Boolean(
        token.claims.email_verified
      )}). Please verify your email and sign back in.`
    );
  }
  const safeId = sanitizeId(reportId);
  if (!safeId) {
    throw new Error('Invalid report ID.');
  }
  await deleteDoc(doc(db, 'userReports', safeId));
}

