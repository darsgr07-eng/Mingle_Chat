import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, sanitizeId } from './firebase';

export type ModerationStatus = 'active' | 'suspended' | 'restricted' | 'banned';

export interface UserModerationDoc {
  uid: string;
  status: ModerationStatus;
  verified: boolean;
  reason: string;
  restrictedUntilMs: number;
  blockCalls?: boolean;
  blockMessages?: boolean;
  blockStatus?: boolean;
  blockCommunities?: boolean;
  blockGroups?: boolean;
  blockChannels?: boolean;
  blockMedia?: boolean;
  blockNewChats?: boolean;
  blockProfileEdit?: boolean;
  warningMessage?: string;
  updatedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function getEffectiveModerationStatus(
  mod: UserModerationDoc | null | undefined,
  nowMs: number = Date.now()
): ModerationStatus {
  if (!mod) return 'active';
  if (
    mod.status === 'restricted' &&
    mod.restrictedUntilMs > 0 &&
    nowMs >= mod.restrictedUntilMs
  ) {
    return 'active';
  }
  return mod.status;
}

export function isUserHardBlocked(
  mod: UserModerationDoc | null | undefined,
  nowMs: number = Date.now()
): boolean {
  const effective = getEffectiveModerationStatus(mod, nowMs);
  return effective === 'banned' || effective === 'suspended';
}

export function isUserRestrictedOrBlocked(
  mod: UserModerationDoc | null | undefined,
  nowMs: number = Date.now()
): boolean {
  const effective = getEffectiveModerationStatus(mod, nowMs);
  return effective === 'banned' || effective === 'suspended' || effective === 'restricted';
}

export function subscribeMyModeration(
  uid: string,
  onUpdate: (doc: UserModerationDoc | null) => void
): () => void {
  const safeUid = sanitizeId(uid);
  if (!safeUid) {
    onUpdate(null);
    return () => undefined;
  }
  const ref = doc(db, 'userModeration', safeUid);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const data = snap.data() as Partial<UserModerationDoc>;
      onUpdate({
        uid: safeUid,
        status:
          data.status === 'banned' ||
          data.status === 'suspended' ||
          data.status === 'restricted'
            ? data.status
            : 'active',
        verified: Boolean(data.verified),
        reason: typeof data.reason === 'string' ? data.reason : '',
        restrictedUntilMs:
          typeof data.restrictedUntilMs === 'number' ? data.restrictedUntilMs : 0,
        blockCalls: Boolean(data.blockCalls),
        blockMessages: Boolean(data.blockMessages),
        blockStatus: Boolean(data.blockStatus),
        blockCommunities: Boolean(data.blockCommunities),
        blockGroups: Boolean(data.blockGroups),
        blockChannels: Boolean(data.blockChannels),
        blockMedia: Boolean(data.blockMedia),
        blockNewChats: Boolean(data.blockNewChats),
        blockProfileEdit: Boolean(data.blockProfileEdit),
        warningMessage:
          typeof data.warningMessage === 'string' ? data.warningMessage : '',
        updatedByEmail:
          typeof data.updatedByEmail === 'string' ? data.updatedByEmail : '',
        createdAt: data.createdAt,
        updatedAt: data.updatedAt,
      });
    },
    (err) => {
      console.warn('Moderation listener error:', err);
    }
  );
}

async function ensureFreshAdminClaims(): Promise<{
  email: string;
  emailVerified: boolean;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You are not signed in. Please sign in as support.nexxora.msd@gmail.com.');
  }
  await user.reload().catch(() => undefined);
  const tokenResult = await user.getIdTokenResult(true);
  const email = String(tokenResult.claims.email || user.email || '').trim().toLowerCase();
  const emailVerified = Boolean(tokenResult.claims.email_verified);
  return { email, emailVerified };
}

export async function listAllModerationDocs(): Promise<Record<string, UserModerationDoc>> {
  const claims = await ensureFreshAdminClaims();
  if (!claims.emailVerified) {
    throw new Error(
      `Your auth token for ${claims.email} still has email_verified=false. Please Sign Out and Sign In again so Firebase refreshes your verified token.`
    );
  }
  const q = query(collection(db, 'userModeration'), limit(500));
  const snap = await getDocs(q);
  const map: Record<string, UserModerationDoc> = {};
  snap.forEach((d) => {
    const data = d.data() as Partial<UserModerationDoc>;
    const uid = sanitizeId(d.id || data.uid || '');
    if (!uid) return;
    map[uid] = {
      uid,
      status:
        data.status === 'banned' ||
        data.status === 'suspended' ||
        data.status === 'restricted'
          ? data.status
          : 'active',
      verified: Boolean(data.verified),
      reason: typeof data.reason === 'string' ? data.reason : '',
      restrictedUntilMs:
        typeof data.restrictedUntilMs === 'number' ? data.restrictedUntilMs : 0,
      blockCalls: Boolean(data.blockCalls),
      blockMessages: Boolean(data.blockMessages),
      blockStatus: Boolean(data.blockStatus),
      blockCommunities: Boolean(data.blockCommunities),
      blockGroups: Boolean(data.blockGroups),
      blockChannels: Boolean(data.blockChannels),
      blockMedia: Boolean(data.blockMedia),
      blockNewChats: Boolean(data.blockNewChats),
      blockProfileEdit: Boolean(data.blockProfileEdit),
      warningMessage:
        typeof data.warningMessage === 'string' ? data.warningMessage : '',
      updatedByEmail:
        typeof data.updatedByEmail === 'string' ? data.updatedByEmail : '',
      createdAt: data.createdAt,
      updatedAt: data.updatedAt,
    };
  });
  return map;
}

export async function setUserModerationInFirestore(params: {
  uid: string;
  status: ModerationStatus;
  verified: boolean;
  reason?: string;
  restrictedUntilMs?: number;
  blockCalls?: boolean;
  blockMessages?: boolean;
  blockStatus?: boolean;
  blockCommunities?: boolean;
  blockGroups?: boolean;
  blockChannels?: boolean;
  blockMedia?: boolean;
  blockNewChats?: boolean;
  blockProfileEdit?: boolean;
  warningMessage?: string;
  updatedByEmail: string;
}): Promise<UserModerationDoc> {
  const safeUid = sanitizeId(params.uid);
  if (!safeUid) {
    throw new Error('Invalid user UID.');
  }

  const claims = await ensureFreshAdminClaims();
  if (!claims.emailVerified) {
    throw new Error(
      `Token claim email_verified is false for ${claims.email}. Please Sign Out and Sign In again to activate your verified admin session.`
    );
  }

  const cleanReason = (params.reason || '').trim().slice(0, 500);
  const cleanEmail = (claims.email || params.updatedByEmail || '').trim().slice(0, 200);
  const cleanUntil =
    params.status === 'restricted' && typeof params.restrictedUntilMs === 'number'
      ? Math.max(0, Math.round(params.restrictedUntilMs))
      : 0;

  const ref = doc(db, 'userModeration', safeUid);
  let exists = false;
  let prev: Partial<UserModerationDoc> | null = null;
  try {
    const snap = await getDoc(ref);
    exists = snap.exists();
    if (exists) {
      prev = snap.data() as Partial<UserModerationDoc>;
    }
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Read failed (${code || 'unknown'}) on userModeration/${safeUid} [token:${claims.email}, verified:${claims.emailVerified}]: ${msg}`);
  }

  const cleanBlockCalls =
    params.blockCalls !== undefined ? Boolean(params.blockCalls) : Boolean(prev?.blockCalls);
  const cleanBlockMessages =
    params.blockMessages !== undefined ? Boolean(params.blockMessages) : Boolean(prev?.blockMessages);
  const cleanBlockStatus =
    params.blockStatus !== undefined ? Boolean(params.blockStatus) : Boolean(prev?.blockStatus);
  const cleanBlockCommunities =
    params.blockCommunities !== undefined ? Boolean(params.blockCommunities) : Boolean(prev?.blockCommunities);
  const cleanBlockGroups =
    params.blockGroups !== undefined ? Boolean(params.blockGroups) : Boolean(prev?.blockGroups);
  const cleanBlockChannels =
    params.blockChannels !== undefined ? Boolean(params.blockChannels) : Boolean(prev?.blockChannels);
  const cleanBlockMedia =
    params.blockMedia !== undefined ? Boolean(params.blockMedia) : Boolean(prev?.blockMedia);
  const cleanBlockNewChats =
    params.blockNewChats !== undefined ? Boolean(params.blockNewChats) : Boolean(prev?.blockNewChats);
  const cleanBlockProfileEdit =
    params.blockProfileEdit !== undefined ? Boolean(params.blockProfileEdit) : Boolean(prev?.blockProfileEdit);
  const cleanWarning =
    params.warningMessage !== undefined
      ? params.warningMessage.trim().slice(0, 500)
      : typeof prev?.warningMessage === 'string'
      ? prev.warningMessage.trim().slice(0, 500)
      : '';

  const flagFields = {
    blockCalls: cleanBlockCalls,
    blockMessages: cleanBlockMessages,
    blockStatus: cleanBlockStatus,
    blockCommunities: cleanBlockCommunities,
    blockGroups: cleanBlockGroups,
    blockChannels: cleanBlockChannels,
    blockMedia: cleanBlockMedia,
    blockNewChats: cleanBlockNewChats,
    blockProfileEdit: cleanBlockProfileEdit,
    warningMessage: cleanWarning,
  };

  try {
    if (exists) {
      await updateDoc(ref, {
        status: params.status,
        verified: Boolean(params.verified),
        reason: cleanReason,
        restrictedUntilMs: cleanUntil,
        ...flagFields,
        updatedByEmail: cleanEmail,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: safeUid,
        status: params.status,
        verified: Boolean(params.verified),
        reason: cleanReason,
        restrictedUntilMs: cleanUntil,
        ...flagFields,
        updatedByEmail: cleanEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      uid: safeUid,
      status: params.status,
      verified: Boolean(params.verified),
      reason: cleanReason,
      restrictedUntilMs: cleanUntil,
      ...flagFields,
      updatedByEmail: cleanEmail,
    };
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    const msg = err instanceof Error ? err.message : String(err);
    throw new Error(`Write failed (${code || 'unknown'}) on userModeration/${safeUid} [token:${claims.email}, verified:${claims.emailVerified}]: ${msg}`);
  }
}

export async function listRegisteredUserLookups(): Promise<
  { uid: string; displayName: string; phone?: string; photoURL?: string; isOnline?: boolean }[]
> {
  const q = query(collection(db, 'userLookup'), limit(200));
  const snap = await getDocs(q);
  const byUid = new Map<
    string,
    { uid: string; displayName: string; phone?: string; photoURL?: string; isOnline?: boolean }
  >();
  snap.forEach((d) => {
    const data = d.data() as {
      uid?: string;
      displayName?: string;
      phone?: string;
      photoURL?: string;
      isOnline?: boolean;
    };
    const uid = sanitizeId(data.uid || '');
    if (!uid) return;
    const prev = byUid.get(uid);
    byUid.set(uid, {
      uid,
      displayName: data.displayName || prev?.displayName || 'MingleWaveChat User',
      phone: data.phone || prev?.phone || '',
      photoURL: data.photoURL || prev?.photoURL || '',
      isOnline: Boolean(data.isOnline || prev?.isOnline),
    });
  });
  return Array.from(byUid.values());
}
