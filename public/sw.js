function resolveSafeNotificationUrl(rawUrl) {
  const str = String(rawUrl || '/').trim();
  if (!str) return '/';
  if (str.startsWith('/') && !str.startsWith('//')) return str;
  try {
    const parsed = new URL(str, self.location.origin);
    if (parsed.origin === self.location.origin && (parsed.protocol === 'https:' || parsed.protocol === 'http:')) {
      return parsed.href;
    }
  } catch (_) {}
  return '/';
}

self.addEventListener('push', function (event) {
  if (!event.data) return;
  let data = {};
  try {
    data = event.data.json() || {};
  } catch (_) {
    try {
      data = { body: event.data.text() };
    } catch (__) {
      return;
    }
  }

  const options = {
    body: String(data.body || '').slice(0, 400),
    icon: '/logo.png',
    badge: '/logo.png',
    vibrate: [200, 100, 200, 100, 200, 100, 200],
    data: {
      url: resolveSafeNotificationUrl(data.url),
    },
  };

  event.waitUntil(
    self.registration.showNotification(String(data.title || 'Distric House').slice(0, 120), options)
  );
});

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  const safeUrl = resolveSafeNotificationUrl(event.notification?.data?.url);
  event.waitUntil(clients.openWindow(safeUrl));
});
