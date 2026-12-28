import { initializeApp } from 'firebase/app';
import { getAuth, GithubAuthProvider, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
export const githubProvider = new GithubAuthProvider();
githubProvider.addScope('user:email');
githubProvider.setCustomParameters({ allow_signup: 'true' });

export const ADMIN_SUPPORT_EMAIL = 'support.nexxora.msd@gmail.com';

export function isAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === ADMIN_SUPPORT_EMAIL;
}

export function formatFirebaseAuthError(err: unknown, providerLabel = 'Sign-in'): string {
  const code = (err as { code?: string })?.code || '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  if (code === 'auth/unauthorized-domain') {
    return `Domain "${host}" is not added to Firebase Authorized Domains. Add "${host}" in Firebase Console -> Authentication -> Settings -> Authorized domains (project: ${firebaseConfig.projectId}). Email/Password sign-in above works immediately without adding the domain.`;
  }
  if (code === 'auth/internal-error') {
    return `${providerLabel} failed (auth/internal-error). Please try "Continue with Google" or Email Login — and if on GitHub Pages, make sure "${host}" is added to Firebase Authorized domains.`;
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the login popup. Please allow popups and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Please check your internet connection and try again.';
  }
  if (code === 'auth/operation-not-allowed' || code === 'auth/configuration-not-found') {
    return `${providerLabel} is not enabled in the Firebase Console (project: ${firebaseConfig.projectId}).`;
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this email using a different sign-in method (such as Google or Email). Please sign in using that method.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return err instanceof Error ? err.message : `Unable to complete ${providerLabel}.`;
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();

export function sanitizeId(input: string): string {
  const cleaned = input.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

export function sanitizeEmailLookupKey(email: string): string {
  return `em_${email.trim().toLowerCase().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 110)}`;
}

export function extractIndianTenDigits(raw: string): string {
  const trimmed = raw.trim();
  let digits = trimmed.replace(/\D/g, '');
  if ((trimmed.startsWith('+91') || (digits.length === 12 && digits.startsWith('91'))) && digits.length >= 12) {
    digits = digits.slice(2);
  }
  return digits.slice(0, 10);
}

export function isValidIndianTenDigits(digits: string): boolean {
  return /^\d{10}$/.test(digits);
}

export function formatIndianPhone(raw: string): string {
  const digits = extractIndianTenDigits(raw);
  if (!digits) return '';
  return `+91 ${digits}`;
}

export function sanitizePhoneLookupKey(raw: string): string {
  const digits = extractIndianTenDigits(raw);
  if (!isValidIndianTenDigits(digits)) return '';
  return `ph_91${digits}`;
}

export function normalizeUsername(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^@+/, '')
    .replace(/[^a-z0-9_]/g, '')
    .slice(0, 24);
}

export function isValidUsername(raw: string): boolean {
  const cleaned = normalizeUsername(raw);
  return /^[a-z0-9_]{3,24}$/.test(cleaned);
}

export function sanitizeUsernameLookupKey(raw: string): string {
  const cleaned = normalizeUsername(raw);
  if (!isValidUsername(cleaned)) return '';
  return `un_${cleaned}`;
}

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

