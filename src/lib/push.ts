import {
  apiFetch,
  isStaticMissingBackendResponse,
  markStaticBackendMissing,
  shouldBypassMissingBackend,
} from './api';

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
    swRegistrationPromise = (async () => {
      try {
        const reg = await navigator.serviceWorker.register(swUrl);
        reg.update().catch(() => undefined);
        const readyReg = await Promise.race<ServiceWorkerRegistration>([
          navigator.serviceWorker.ready,
          new Promise<ServiceWorkerRegistration>((resolve) =>
            window.setTimeout(() => resolve(reg), 6000)
          ),
        ]);
        return readyReg || reg;
      } catch {
        swRegistrationPromise = null;
        return null;
      }
    })();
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

function uint8ArraysEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!isBackgroundPushSupported()) return null;
  const reg = await registerPushServiceWorker();
  if (!reg) return null;
  return reg.pushManager.getSubscription().catch(() => null);
}

async function ensurePushSubscription(reg: ServiceWorkerRegistration): Promise<PushSubscription> {
  if (shouldBypassMissingBackend()) {
    throw new Error(
      'Static build detected without a push server (set VITE_API_BASE_URL or use the Published server URL).'
    );
  }

  const keyRes = await apiFetch('/api/push/vapid-public-key');
  const rawKeyText = await keyRes.text().catch(() => '');
  if (isStaticMissingBackendResponse(keyRes, rawKeyText)) {
    markStaticBackendMissing();
    throw new Error(
      'Push server is not running on this static build (GitHub Pages). Closed-app push works on the Published server URL or when VITE_API_BASE_URL is configured.'
    );
  }
  if (!keyRes.ok) {
    throw new Error('Could not fetch push key from server.');
  }

  let publicKey = '';
  try {
    const parsed = JSON.parse(rawKeyText) as { publicKey?: string };
    publicKey = (parsed.publicKey || '').trim();
  } catch {
    throw new Error('Invalid push key response from server.');
  }
  if (!publicKey) {
    throw new Error('Push public key unavailable.');
  }

  const expectedKey = urlBase64ToUint8Array(publicKey);
  let sub = await reg.pushManager.getSubscription();
  if (sub) {
    const currentKeyBuffer = sub.options?.applicationServerKey;
    const matchesCurrentKey = currentKeyBuffer
      ? uint8ArraysEqual(new Uint8Array(currentKeyBuffer), expectedKey)
      : false;
    if (!matchesCurrentKey) {
      await sub.unsubscribe().catch(() => false);
      sub = null;
    }
  }

  if (!sub) {
    sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: expectedKey,
    });
  }
  return sub;
}

export async function subscribeUserToBackgroundPush(
  idToken: string,
  options?: { promptIfNeeded?: boolean }
): Promise<{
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
  if (permission === 'default' && options?.promptIfNeeded !== false) {
    permission = await Notification.requestPermission();
  }

  if (permission !== 'granted') {
    return {
      ok: false,
      permission,
      backgroundPushActive: false,
      message:
        permission === 'denied'
          ? 'Notifications are blocked in browser/phone settings. Please allow notifications for MingleWaveChat.'
          : 'Notification permission is required for lock-screen & closed-app alerts.',
    };
  }

  const reg = await registerPushServiceWorker();
  if (!reg || !('PushManager' in window)) {
    return {
      ok: true,
      permission,
      backgroundPushActive: false,
      message: 'Browser alerts enabled while app is open (PushManager unavailable on this device/browser).',
    };
  }

  try {
    const sub = await ensurePushSubscription(reg);
    const saveRes = await apiFetch('/api/push/subscribe-user', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ subscription: sub.toJSON() }),
    });

    if (!saveRes.ok) {
      const errBody = (await saveRes.json().catch(() => ({}))) as { error?: string };
      throw new Error(errBody.error || 'Failed to save background push subscription.');
    }

    return {
      ok: true,
      permission,
      backgroundPushActive: true,
      message: 'Closed-app push & lock-screen alerts are active for this device!',
    };
  } catch (err) {
    return {
      ok: true,
      permission,
      backgroundPushActive: false,
      message:
        err instanceof Error
          ? `Open-tab alerts active; closed-app push unavailable: ${err.message}`
          : 'Open-tab alerts active.',
    };
  }
}

export async function unsubscribeUserFromBackgroundPush(idToken: string): Promise<void> {
  const sub = await getExistingPushSubscription();
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => false);
  await apiFetch('/api/push/unsubscribe-user', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ endpoint }),
  }).catch(() => undefined);
}

export async function sendUserTestPush(idToken: string): Promise<{
  ok: boolean;
  sent: number;
  error?: string;
}> {
  try {
    const res = await apiFetch('/api/push/test-user', {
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

export async function notifyServerOfNewMessage(
  idToken: string,
  payload: {
    recipientUids: string[];
    chatId: string;
    senderName: string;
    preview: string;
  }
): Promise<void> {
  if (!idToken || payload.recipientUids.length === 0) return;
  try {
    await apiFetch('/api/push/notify-message', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking: Firestore message already persisted
  }
}

export async function notifyServerOfIncomingCall(
  idToken: string,
  payload: {
    calleeId: string;
    callId: string;
    callerName: string;
    callType: 'audio' | 'video';
  }
): Promise<void> {
  if (!idToken || !payload.calleeId) return;
  try {
    await apiFetch('/api/push/notify-call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking: Firestore call document already ringing
  }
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
    const sub = await ensurePushSubscription(reg);

    const saveRes = await apiFetch('/api/push/subscribe', {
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
  await apiFetch('/api/push/unsubscribe', {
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
    const res = await apiFetch('/api/push/test', {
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
    await apiFetch('/api/push/bug-report', {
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

export async function showIncomingCallNotification(
  callerName: string,
  callType: 'audio' | 'video',
  callId: string
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const title = `Incoming ${callType === 'video' ? 'Video' : 'Voice'} Call`;
  const body = `${callerName} is calling you on MingleWaveChat`;
  const reg = await registerPushServiceWorker();
  if (reg && 'showNotification' in reg) {
    await reg
      .showNotification(title, {
        body,
        icon: './pwa-192x192.png',
        badge: './pwa-192x192.png',
        tag: `call_${callId}`,
        renotify: true,
        requireInteraction: true,
        silent: false,
        vibrate: [500, 220, 500, 220, 500, 220, 500],
        actions: [
          { action: 'accept', title: 'Answer' },
          { action: 'decline', title: 'Decline' },
        ],
        data: {
          type: 'incoming_call',
          callId,
          url: `${import.meta.env.BASE_URL}?incoming_call=${encodeURIComponent(callId)}`,
        },
      } as NotificationOptions)
      .catch(() => undefined);
    return;
  }

  try {
    new Notification(title, {
      body,
      tag: `call_${callId}`,
      requireInteraction: false,
    });
  } catch {
    // Ignore browser notification restrictions
  }
}

export async function closeIncomingCallNotification(callId: string): Promise<void> {
  if (!callId || typeof window === 'undefined' || !('Notification' in window)) return;
  try {
    const reg = await registerPushServiceWorker();
    if (reg && 'getNotifications' in reg) {
      const list = await reg.getNotifications({ tag: `call_${callId}` });
      list.forEach((n) => n.close());
    }
  } catch {
    // Ignore
  }
}

export async function notifyServerOfCancelCall(
  idToken: string,
  payload: { calleeId: string; callId: string }
): Promise<void> {
  try {
    await apiFetch('/api/push/cancel-call', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    // Non-blocking cancel push
  }
}

export async function showIncomingMessageNotification(
  senderName: string,
  preview: string,
  chatId: string
): Promise<void> {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;

  const reg = await registerPushServiceWorker();
  if (reg && 'showNotification' in reg) {
    await reg
      .showNotification(senderName, {
        body: preview,
        icon: './pwa-192x192.png',
        badge: './pwa-192x192.png',
        tag: `msg_${chatId}`,
        renotify: true,
        silent: false,
        vibrate: [250, 120, 250],
        data: {
          type: 'chat_message',
          chatId,
          url: `${import.meta.env.BASE_URL}?chatId=${encodeURIComponent(chatId)}`,
        },
      } as NotificationOptions)
      .catch(() => undefined);
    return;
  }

  try {
    new Notification(senderName, {
      body: preview,
      tag: `msg_${chatId}`,
    });
  } catch {
    // Ignore browser notification restrictions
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
          type: 'bug_report',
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
