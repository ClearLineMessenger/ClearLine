// ClearLine PWA Push & Notification Click Worker

self.addEventListener('push', (event) => {
  let payload = {
    title: 'ClearLine',
    body: 'New encrypted message',
    tag: 'clearline-message',
    chatId: '',
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: typeof parsed.title === 'string' && parsed.title ? parsed.title : payload.title,
          body: typeof parsed.body === 'string' && parsed.body ? parsed.body : payload.body,
          tag: typeof parsed.tag === 'string' && parsed.tag ? parsed.tag : payload.tag,
          chatId: typeof parsed.chatId === 'string' ? parsed.chatId : '',
        };
      }
    } catch {
      const text = event.data.text ? event.data.text() : '';
      if (text) payload.body = text;
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: payload.tag,
      data: { chatId: payload.chatId },
      actions: [
        { action: 'open', title: 'Open Chat' },
        { action: 'dismiss', title: 'Dismiss' },
      ],
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  if (event.action === 'dismiss') {
    return;
  }

  const data = event.notification && event.notification.data ? event.notification.data : {};
  const chatId = typeof data.chatId === 'string' ? data.chatId : '';
  const targetUrl = chatId ? '/?chatId=' + encodeURIComponent(chatId) : '/';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windowClients) => {
      for (let i = 0; i < windowClients.length; i += 1) {
        const client = windowClients[i];
        if (client && 'focus' in client) {
          client.postMessage({
            type: 'CLEARLINE_NOTIFICATION_CLICK',
            chatId,
          });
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
