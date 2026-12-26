self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('workbox-') || k.includes('precache'))
            .map((k) => caches.delete(k))
        )
      )
      .catch(() => undefined)
      .then(() => self.clients.claim())
  );
});

self.addEventListener('push', (event) => {
  let payload = {
    type: 'bug_report',
    title: 'MingleWaveChat Notification',
    body: 'You have a new update.',
    tag: 'mingle-alert',
    url: './',
    reportId: '',
    chatId: '',
    callId: '',
    callType: 'audio',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      payload = {
        ...payload,
        ...parsed,
      };
    } catch {
      const text = event.data.text();
      if (text) payload.body = text;
    }
  }

  const isCall = payload.type === 'incoming_call';
  const isCancelCall = payload.type === 'cancel_call';
  const isMessage = payload.type === 'chat_message';

  if (isCancelCall && payload.callId) {
    const tag = `call_${payload.callId}`;
    event.waitUntil(
      self.registration
        .getNotifications({ tag })
        .then((list) => list.forEach((n) => n.close()))
        .catch(() => undefined)
    );
    return;
  }

  // Drop stale incoming call pushes so phones that were offline/switched off never ring hours or days later
  if (isCall) {
    const sentAtMs = Number(payload.sentAtMs || 0);
    if (!sentAtMs || Date.now() - sentAtMs > 45000) {
      return;
    }
  }

  const notifOptions = {
    body: payload.body,
    icon: './pwa-192x192.png',
    badge: './pwa-192x192.png',
    tag:
      payload.tag ||
      (isCall
        ? `call_${payload.callId || Date.now()}`
        : isMessage
          ? `msg_${payload.chatId || Date.now()}`
          : `bug_${payload.reportId || Date.now()}`),
    renotify: !isCall,
    requireInteraction: !isMessage && !isCall,
    silent: false,
    timestamp: Date.now(),
    vibrate: isCall
      ? [500, 220, 500, 220, 500]
      : [220, 100, 220],
    actions: isCall
      ? [
          { action: 'accept', title: 'Answer' },
          { action: 'decline', title: 'Decline' },
        ]
      : isMessage
        ? [{ action: 'open', title: 'Open & Reply' }]
        : [],
    data: {
      type: payload.type,
      url:
        payload.url ||
        (isCall
          ? `./?incoming_call=${encodeURIComponent(payload.callId || '')}`
          : isMessage
            ? `./?chatId=${encodeURIComponent(payload.chatId || '')}`
            : './?section=report_bug'),
      reportId: payload.reportId || '',
      chatId: payload.chatId || '',
      callId: payload.callId || '',
    },
  };

  event.waitUntil(
    self.registration.showNotification(payload.title, notifOptions)
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const action = event.action || '';
  const type = data.type || 'bug_report';

  let targetUrl = data.url || './';
  if (type === 'incoming_call' && data.callId && action) {
    targetUrl = `./?incoming_call=${encodeURIComponent(data.callId)}&action=${encodeURIComponent(action)}`;
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            if (type === 'incoming_call') {
              client.postMessage({
                type: 'INCOMING_CALL_ACTION',
                action: action || 'open',
                callId: data.callId || '',
              });
            } else if (type === 'chat_message') {
              client.postMessage({
                type: 'OPEN_CHAT',
                chatId: data.chatId || '',
              });
            } else {
              client.postMessage({
                type: 'OPEN_ADMIN_BUG_REPORTS',
                reportId: data.reportId || '',
              });
            }
            return client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
