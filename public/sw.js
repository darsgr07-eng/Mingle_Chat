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
    sentAtMs: 0,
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

  // Drop very stale incoming call pushes (over 90s old) so offline phones never ring hours later
  if (isCall && payload.callId !== 'test_ring') {
    const sentAtMs = Number(payload.sentAtMs || 0);
    if (sentAtMs > 0 && Date.now() - sentAtMs > 90000) {
      return;
    }
  }

  const resolvedUrl = payload.url ||
    (isCall
      ? `./?incoming_call=${encodeURIComponent(payload.callId || '')}`
      : isMessage
        ? `./?chatId=${encodeURIComponent(payload.chatId || '')}`
        : './?section=report_bug');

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
    renotify: true,
    requireInteraction: isCall || (!isMessage && !isCall),
    silent: false,
    timestamp: Date.now(),
    vibrate: isCall
      ? [500, 220, 500, 220, 500, 220, 500]
      : [250, 120, 250],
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
      url: resolvedUrl,
      reportId: payload.reportId || '',
      chatId: payload.chatId || '',
      callId: payload.callId || '',
    },
  };

  const notifyClients = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clientList) => {
      for (const client of clientList) {
        try {
          client.postMessage({
            type: 'PUSH_RECEIVED_ALERT',
            alertType: payload.type,
            chatId: payload.chatId || '',
            callId: payload.callId || '',
          });
        } catch {
          // Ignore postMessage failure on closing windows
        }
      }
    })
    .catch(() => undefined);

  event.waitUntil(
    Promise.all([
      self.registration.showNotification(payload.title, notifOptions),
      notifyClients,
    ])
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

  let absoluteTargetUrl = targetUrl;
  try {
    absoluteTargetUrl = new URL(targetUrl, self.registration.scope).href;
  } catch {
    absoluteTargetUrl = targetUrl;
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
          return self.clients.openWindow(absoluteTargetUrl);
        }
        return undefined;
      })
  );
});
