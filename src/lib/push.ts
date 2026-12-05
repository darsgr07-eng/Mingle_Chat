import { getApiUrl } from './api';

let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function isPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator
  );
}

export function isBackgroundPushSupported(): boolean {
  return isPushSupported() && 'PushManager' in window;
}

export function getNotificationPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (!swRegistrationPromise) {
    const swUrl = `${import.meta.env.BASE_URL}sw.js`;
    swRegistrationPromise = navigator.serviceWorker
      .register(swUrl)
      .then((reg) => reg)
      .catch(() => null);
  }
  return swRegistrationPromise;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!isBackgroundPushSupported()) return null;
  const reg = await registerPushServiceWorker();
  if (!reg) return null;
  return reg.pushManager.getSubscription().catch(() => null);
}

export async function subscribeAdminToBackgroundPush(idToken: string): Promise<{
  ok: boolean;
  permission: NotificationPermission | 'unsupported';
  backgroundPushActive: boolean;
  message: string;
}> {
  if (!isPushSupported()) {
    return {
      ok: false,
      permission: 'unsupported',
      backgroundPushActive: false,
      message: 'This browser does not support notifications.',
    };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      backgroundPushActive: false,
      message:
        permission === 'denied'
          ? 'Notifications are blocked in browser settings. Please allow notifications for this site.'
          : 'Notification permission was dismissed.',
    };
  }

  const reg = await registerPushServiceWorker();
  if (!reg || !('PushManager' in window)) {
    return {
      ok: true,
      permission,
      backgroundPushActive: false,
      message:
        'Browser notifications enabled while tab is active (Service Worker PushManager unavailable here).',
    };
  }

  try {
    const keyRes = await fetch(getApiUrl('/api/push/vapid-public-key'));
    if (!keyRes.ok) {
      throw new Error('Could not fetch push key from server.');
    }
    const { publicKey } = (await keyRes.json()) as { publicKey?: string };
    if (!publicKey) {
      throw new Error('Push public key unavailable.');
    }

    let sub = await reg.pushManager.getSubscription();
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const saveRes = await fetch(getApiUrl('/api/push/subscribe'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });

    if (!saveRes.ok) {
      const errBody = (await saveRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'Failed to register admin device for push.');
    }

    return {
      ok: true,
      permission,
      backgroundPushActive: true,
      message: 'Background push notifications enabled for this device!',
    };
  } catch (err) {
    return {
      ok: true,
      permission,
      backgroundPushActive: false,
      message:
        err instanceof Error
          ? `Desktop alerts active; background push warning: ${err.message}`
          : 'Desktop alerts active.',
    };
  }
}

export async function unsubscribeAdminFromBackgroundPush(idToken: string): Promise<void> {
  const sub = await getExistingPushSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => false);
  await fetch(getApiUrl('/api/push/unsubscribe'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ endpoint }),
  }).catch(() => undefined);
}

export async function sendTestPushNotification(idToken: string): Promise<{
  ok: boolean;
  sent: number;
  error?: string;
}> {
  try {
    const res = await fetch(getApiUrl('/api/push/test'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({}),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      sent?: number;
      error?: string;
    };
    if (!res.ok) {
      return { ok: false, sent: 0, error: data.error || 'Test push failed.' };
    }
    return { ok: true, sent: data.sent || 0 };
  } catch (err) {
    return {
      ok: false,
      sent: 0,
      error: err instanceof Error ? err.message : 'Unable to reach push server.',
    };
  }
}

export async function notifyServerOfBugReport(
  idToken: string,
  payload: {
    reportId: string;
    title: string;
    category: string;
    reporterName: string;
  }
): Promise<void> {
  try {
    await fetch(getApiUrl('/api/push/bug-report'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking: Firestore save already succeeded
  }
}

export async function showSystemBugNotification(
  title: string,
  body: string,
  reportId?: string
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const reg = await registerPushServiceWorker();
  if (reg && 'showNotification' in reg) {
    await reg
      .showNotification(title, {
        body,
        tag: `bug_${reportId || Date.now()}`,
        requireInteraction: true,
        data: {
          url: `${import.meta.env.BASE_URL}?section=report_bug`,
          reportId: reportId || '',
        },
      })
      .catch(() => undefined);
    return;
  }

  try {
    new Notification(title, {
      body,
      tag: `bug_${reportId || Date.now()}`,
    });
  } catch {
    // Ignore browser notification restrictions
  }
}
