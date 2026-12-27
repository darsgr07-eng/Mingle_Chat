import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType, sanitizeId } from './firebase';

export const OWNER_ADMIN_EMAIL = 'support.nexxora.msd@gmail.com';

export type GlobalAdminRole =
  | 'Super Admin'
  | 'Moderator'
  | 'Support Lead'
  | 'Billing Manager'
  | 'Content Reviewer';

export interface GlobalAdminPermissions {
  manageUsers: boolean;
  moderateContent: boolean;
  manageBilling: boolean;
  manageSystem: boolean;
  sendAnnouncements: boolean;
  exportBackups: boolean;
}

export interface AdminAccountDoc {
  emailKey: string;
  email: string;
  name: string;
  role: GlobalAdminRole;
  permissions: GlobalAdminPermissions;
  active: boolean;
  addedAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type ModeratedEntityType = 'channel' | 'group' | 'community';

export interface EntityModerationDoc {
  entityId: string;
  entityType: ModeratedEntityType;
  targetId: string;
  suspended: boolean;
  verified: boolean;
  featured: boolean;
  reason: string;
  updatedByEmail: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export function emailToAdminDocKey(email: string): string {
  const cleaned = (email || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '_');
  return sanitizeId(cleaned).slice(0, 128);
}

export function makeEntityModDocId(
  entityType: ModeratedEntityType,
  targetId: string
): string {
  return sanitizeId(`${entityType}_${targetId}`).slice(0, 128);
}

export function isOwnerAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

export async function refreshFreshTokenVerification(forceRefresh = true): Promise<{
  email: string;
  emailVerified: boolean;
}> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('You must be signed in to perform this action.');
  }
  await user.reload().catch(() => undefined);
  const res = await user.getIdTokenResult(forceRefresh);
  const email = String(res.claims.email || user.email || '').trim().toLowerCase();
  const emailVerified = Boolean(res.claims.email_verified && user.emailVerified);
  return { email, emailVerified };
}

async function ensureFreshVerifiedToken(): Promise<{
  email: string;
  emailVerified: boolean;
}> {
  return refreshFreshTokenVerification(true);
}

export function subscribeMyAdminAccount(
  email: string | null | undefined,
  onUpdate: (doc: AdminAccountDoc | null) => void
): () => void {
  const key = emailToAdminDocKey(email || '');
  if (!key) {
    onUpdate(null);
    return () => undefined;
  }
  const ref = doc(db, 'adminAccounts', key);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onUpdate(null);
        return;
      }
      const data = snap.data() as Partial<AdminAccountDoc>;
      if (!data.active) {
        onUpdate(null);
        return;
      }
      onUpdate({
        emailKey: key,
        email: String(data.email || email || '').toLowerCase(),
        name: String(data.name || 'Admin'),
        role: (data.role as GlobalAdminRole) || 'Moderator',
        permissions: {
          manageUsers: Boolean(data.permissions?.manageUsers),
          moderateContent: Boolean(data.permissions?.moderateContent),
          manageBilling: Boolean(data.permissions?.manageBilling),
          manageSystem: Boolean(data.permissions?.manageSystem),
          sendAnnouncements: Boolean(data.permissions?.sendAnnouncements),
          exportBackups: Boolean(data.permissions?.exportBackups),
        },
        active: Boolean(data.active),
        addedAtMs: Number(data.addedAtMs || 0),
      });
    },
    () => {
      onUpdate(null);
    }
  );
}

export function subscribeAllAdminAccounts(
  onUpdate: (list: AdminAccountDoc[]) => void
): () => void {
  const q = query(collection(db, 'adminAccounts'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs
        .map((d) => d.data() as AdminAccountDoc)
        .filter((item) => item && item.email)
        .sort((a, b) => (a.addedAtMs || 0) - (b.addedAtMs || 0));
      onUpdate(rows);
    },
    (err) => {
      console.warn('Admin accounts listener warning:', err);
    }
  );
}

export async function upsertAdminAccountInFirestore(params: {
  email: string;
  name: string;
  role: GlobalAdminRole;
  permissions: GlobalAdminPermissions;
  active?: boolean;
}): Promise<AdminAccountDoc> {
  const claims = await ensureFreshVerifiedToken();
  if (claims.email !== OWNER_ADMIN_EMAIL || !claims.emailVerified) {
    throw new Error(
      `Only the verified Owner (${OWNER_ADMIN_EMAIL}) can add/edit global admins. Current session: ${
        claims.email || 'signed out'
      } (verified: ${claims.emailVerified ? 'yes' : 'no'}).`
    );
  }
  const cleanEmail = params.email.trim().toLowerCase().slice(0, 200);
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid admin email address.');
  }
  const emailKey = emailToAdminDocKey(cleanEmail);
  if (!emailKey) {
    throw new Error('Invalid email address format.');
  }
  const cleanName = (params.name || cleanEmail.split('@')[0]).trim().slice(0, 80);
  const active = params.active !== false;
  const now = Date.now();
  const ref = doc(db, 'adminAccounts', emailKey);
  const existing = await getDoc(ref).catch(() => null);

  if (existing && existing.exists()) {
    await updateDoc(ref, {
      name: cleanName,
      role: params.role,
      permissions: params.permissions,
      active,
      updatedAt: serverTimestamp(),
    });
    const prev = existing.data() as Partial<AdminAccountDoc>;
    return {
      emailKey,
      email: cleanEmail,
      name: cleanName,
      role: params.role,
      permissions: params.permissions,
      active,
      addedAtMs: Number(prev.addedAtMs || now),
    };
  }

  await setDoc(ref, {
    emailKey,
    email: cleanEmail,
    name: cleanName,
    role: params.role,
    permissions: params.permissions,
    active,
    addedAtMs: now,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return {
    emailKey,
    email: cleanEmail,
    name: cleanName,
    role: params.role,
    permissions: params.permissions,
    active,
    addedAtMs: now,
  };
}

export async function removeAdminAccountInFirestore(email: string): Promise<void> {
  const claims = await ensureFreshVerifiedToken();
  if (claims.email !== OWNER_ADMIN_EMAIL || !claims.emailVerified) {
    throw new Error(
      `Only the verified Owner (${OWNER_ADMIN_EMAIL}) can remove global admins. Current session: ${
        claims.email || 'signed out'
      } (verified: ${claims.emailVerified ? 'yes' : 'no'}).`
    );
  }
  const cleanEmail = email.trim().toLowerCase();
  if (cleanEmail === OWNER_ADMIN_EMAIL) {
    throw new Error('Cannot remove the Owner account.');
  }
  const emailKey = emailToAdminDocKey(cleanEmail);
  if (!emailKey) return;
  await deleteDoc(doc(db, 'adminAccounts', emailKey));
}

export function subscribeEntityModeration(
  onUpdate: (map: Record<string, EntityModerationDoc>) => void
): () => void {
  const q = query(collection(db, 'entityModeration'), limit(500));
  return onSnapshot(
    q,
    (snap) => {
      const map: Record<string, EntityModerationDoc> = {};
      snap.forEach((d) => {
        const data = d.data() as Partial<EntityModerationDoc>;
        const entityId = sanitizeId(d.id || data.entityId || '');
        if (!entityId) return;
        const entityType: ModeratedEntityType =
          data.entityType === 'channel' ||
          data.entityType === 'group' ||
          data.entityType === 'community'
            ? data.entityType
            : 'channel';
        map[entityId] = {
          entityId,
          entityType,
          targetId: String(data.targetId || ''),
          suspended: Boolean(data.suspended),
          verified: Boolean(data.verified),
          featured: Boolean(data.featured),
          reason: typeof data.reason === 'string' ? data.reason : '',
          updatedByEmail:
            typeof data.updatedByEmail === 'string' ? data.updatedByEmail : '',
        };
      });
      onUpdate(map);
    },
    (err) => {
      console.warn('Entity moderation listener warning:', err);
    }
  );
}

export async function setEntityModerationInFirestore(params: {
  entityType: ModeratedEntityType;
  targetId: string;
  suspended: boolean;
  verified?: boolean;
  featured?: boolean;
  reason?: string;
  updatedByEmail: string;
}): Promise<EntityModerationDoc> {
  const claims = await ensureFreshVerifiedToken();
  if (!claims.emailVerified) {
    throw new Error(
      `Your session for ${claims.email} is not email-verified. Please Sign Out and Sign In again.`
    );
  }
  const entityId = makeEntityModDocId(params.entityType, params.targetId);
  if (!entityId) throw new Error('Invalid entity ID.');
  const cleanTargetId = sanitizeId(params.targetId).slice(0, 128);
  const cleanReason = (params.reason || '').trim().slice(0, 300);
  const cleanEmail = (claims.email || params.updatedByEmail || '').trim().slice(0, 200);
  const ref = doc(db, 'entityModeration', entityId);
  const existing = await getDoc(ref).catch(() => null);

  if (existing && existing.exists()) {
    const prev = existing.data() as Partial<EntityModerationDoc>;
    const verified = params.verified !== undefined ? params.verified : Boolean(prev.verified);
    const featured = params.featured !== undefined ? params.featured : Boolean(prev.featured);
    await updateDoc(ref, {
      suspended: Boolean(params.suspended),
      verified,
      featured,
      reason: cleanReason,
      updatedByEmail: cleanEmail,
      updatedAt: serverTimestamp(),
    });
    return {
      entityId,
      entityType: params.entityType,
      targetId: cleanTargetId,
      suspended: Boolean(params.suspended),
      verified,
      featured,
      reason: cleanReason,
      updatedByEmail: cleanEmail,
    };
  }

  const verified = Boolean(params.verified);
  const featured = Boolean(params.featured);
  await setDoc(ref, {
    entityId,
    entityType: params.entityType,
    targetId: cleanTargetId,
    suspended: Boolean(params.suspended),
    verified,
    featured,
    reason: cleanReason,
    updatedByEmail: cleanEmail,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  return {
    entityId,
    entityType: params.entityType,
    targetId: cleanTargetId,
    suspended: Boolean(params.suspended),
    verified,
    featured,
    reason: cleanReason,
    updatedByEmail: cleanEmail,
  };
}

const ADMIN_GEMINI_CONFIG_DOC_ID = 'gemini';

export interface AdminGeminiConfigDoc {
  configId: string;
  geminiApiKey: string;
  updatedByEmail: string;
}

export async function fetchAdminGeminiConfigFromFirestore(): Promise<AdminGeminiConfigDoc | null> {
  const path = `adminConfig/${ADMIN_GEMINI_CONFIG_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, 'adminConfig', ADMIN_GEMINI_CONFIG_DOC_ID));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<AdminGeminiConfigDoc>;
    return {
      configId: ADMIN_GEMINI_CONFIG_DOC_ID,
      geminiApiKey: typeof data.geminiApiKey === 'string' ? data.geminiApiKey.trim().slice(0, 256) : '',
      updatedByEmail: typeof data.updatedByEmail === 'string' ? data.updatedByEmail.trim().slice(0, 200) : '',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('missing or insufficient permissions')) {
      return null;
    }
    console.warn(`Admin config fetch warning (${path}):`, err);
    return null;
  }
}

export async function saveAdminGeminiConfigInFirestore(params: {
  geminiApiKey: string;
  updatedByEmail: string;
}): Promise<AdminGeminiConfigDoc> {
  const claims = await ensureFreshVerifiedToken();
  if (!claims.emailVerified) {
    throw new Error(
      `Your session for ${claims.email} is not email-verified. Please verify your email or sign in with Google.`
    );
  }
  const cleanKey = (params.geminiApiKey || '').trim().replace(/^["']+|["']+$/g, '').trim().slice(0, 256);
  const cleanEmail = (claims.email || params.updatedByEmail || '').trim().slice(0, 200);
  const path = `adminConfig/${ADMIN_GEMINI_CONFIG_DOC_ID}`;
  const ref = doc(db, 'adminConfig', ADMIN_GEMINI_CONFIG_DOC_ID);
  const existing = await getDoc(ref).catch(() => null);

  if (existing && existing.exists()) {
    try {
      await updateDoc(ref, {
        geminiApiKey: cleanKey,
        updatedByEmail: cleanEmail,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        configId: ADMIN_GEMINI_CONFIG_DOC_ID,
        geminiApiKey: cleanKey,
        updatedByEmail: cleanEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  return {
    configId: ADMIN_GEMINI_CONFIG_DOC_ID,
    geminiApiKey: cleanKey,
    updatedByEmail: cleanEmail,
  };
}

const APP_RUNTIME_CONFIG_DOC_ID = 'runtime';

export interface AppRuntimeConfigDoc {
  configId: string;
  apiBaseUrl: string;
}

function sanitizeRuntimeBaseUrl(raw: string): string {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:') {
      throw new Error('Backend Server URL must start with https://');
    }
    return `${parsed.protocol}//${parsed.host}`.slice(0, 240);
  } catch (err) {
    throw new Error(
      err instanceof Error && err.message.includes('https://')
        ? err.message
        : 'Please enter a valid https:// backend server URL.'
    );
  }
}

export async function fetchAppRuntimeConfigFromFirestore(): Promise<AppRuntimeConfigDoc | null> {
  const path = `appConfig/${APP_RUNTIME_CONFIG_DOC_ID}`;
  try {
    const snap = await getDoc(doc(db, 'appConfig', APP_RUNTIME_CONFIG_DOC_ID));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<AppRuntimeConfigDoc>;
    return {
      configId: APP_RUNTIME_CONFIG_DOC_ID,
      apiBaseUrl: typeof data.apiBaseUrl === 'string' ? data.apiBaseUrl.trim().slice(0, 240) : '',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('missing or insufficient permissions')) {
      return null;
    }
    console.warn(`Runtime config fetch warning (${path}):`, err);
    return null;
  }
}

export async function saveAppRuntimeConfigInFirestore(
  apiBaseUrl: string
): Promise<AppRuntimeConfigDoc> {
  const claims = await ensureFreshVerifiedToken();
  if (!claims.emailVerified) {
    throw new Error(
      `Your session for ${claims.email} is not email-verified. Please verify your email or sign in with Google.`
    );
  }
  const cleanUrl = sanitizeRuntimeBaseUrl(apiBaseUrl);
  const path = `appConfig/${APP_RUNTIME_CONFIG_DOC_ID}`;
  const ref = doc(db, 'appConfig', APP_RUNTIME_CONFIG_DOC_ID);
  const existing = await getDoc(ref).catch(() => null);

  if (existing && existing.exists()) {
    try {
      await updateDoc(ref, {
        apiBaseUrl: cleanUrl,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  } else {
    try {
      await setDoc(ref, {
        configId: APP_RUNTIME_CONFIG_DOC_ID,
        apiBaseUrl: cleanUrl,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  return {
    configId: APP_RUNTIME_CONFIG_DOC_ID,
    apiBaseUrl: cleanUrl,
  };
}

