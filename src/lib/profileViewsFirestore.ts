import {
  collection,
  deleteDoc,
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

export type ProfileViewSource = 'Profile' | 'Chat' | 'Status' | 'Channel';

export interface ProfileViewDoc {
  viewerId: string;
  targetUid: string;
  viewerName: string;
  viewerAvatar: string;
  source: ProfileViewSource;
  viewCount: number;
  viewedAtMs: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export async function recordProfileViewInFirestore(params: {
  targetUid: string;
  viewerName: string;
  viewerAvatar: string;
  source: ProfileViewSource;
  isIncognito: boolean;
}): Promise<void> {
  // Never leave a footprint when Incognito Mode is active
  if (params.isIncognito) return;
  const user = auth.currentUser;
  if (!user) return;
  const viewerId = sanitizeId(user.uid);
  const targetUid = sanitizeId(params.targetUid);
  if (!viewerId || !targetUid || viewerId === targetUid) return;
  if (targetUid.startsWith('demo_') || targetUid === 'mingle_assistant') return;

  const viewRef = doc(db, 'users', targetUid, 'profileViews', viewerId);
  const safeName = (params.viewerName || user.displayName || 'MingleWaveChat User')
    .trim()
    .slice(0, 80) || 'MingleWaveChat User';
  const safeAvatar = (params.viewerAvatar || '').slice(0, 50000);
  const now = Date.now();

  try {
    const existing = await getDoc(viewRef).catch(() => null);
    if (existing && existing.exists()) {
      const prev = existing.data() as Partial<ProfileViewDoc>;
      const nextCount = Math.min(100000, Math.max(1, Number(prev.viewCount || 1)) + 1);
      await updateDoc(viewRef, {
        viewerName: safeName,
        viewerAvatar: safeAvatar,
        source: params.source,
        viewCount: nextCount,
        viewedAtMs: now,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(viewRef, {
        viewerId,
        targetUid,
        viewerName: safeName,
        viewerAvatar: safeAvatar,
        source: params.source,
        viewCount: 1,
        viewedAtMs: now,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-blocking: ignore if offline or target profile permissions differ
  }
}

export function subscribeProfileViews(
  ownerUid: string,
  onUpdate: (views: ProfileViewDoc[]) => void
): () => void {
  const safeOwnerUid = sanitizeId(ownerUid);
  if (!safeOwnerUid) {
    onUpdate([]);
    return () => {};
  }
  const q = query(
    collection(db, 'users', safeOwnerUid, 'profileViews'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => d.data() as ProfileViewDoc)
        .filter((item) => item && item.viewerId)
        .sort((a, b) => (b.viewedAtMs || 0) - (a.viewedAtMs || 0));
      onUpdate(list);
    },
    (err) => {
      console.warn('Profile views listener warning:', err);
    }
  );
}

export async function clearProfileViewsInFirestore(ownerUid: string): Promise<void> {
  const safeOwnerUid = sanitizeId(ownerUid);
  if (!safeOwnerUid) return;
  const snap = await getDocs(
    query(collection(db, 'users', safeOwnerUid, 'profileViews'), limit(100))
  );
  await Promise.all(
    snap.docs.map((d) =>
      deleteDoc(doc(db, 'users', safeOwnerUid, 'profileViews', d.id)).catch(() => undefined)
    )
  );
}
