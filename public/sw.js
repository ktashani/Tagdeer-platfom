/**
 * Tagdeer shared service worker (public + merchant subdomains).
 * Bump SW_VERSION whenever this file changes so installed apps update cleanly.
 */
const SW_VERSION = 'v1';
const SHELL_CACHE = `tagdeer-shell-${SW_VERSION}`;
const SHELL_ASSETS = [
  '/offline.html',
  '/icons/icon-192.png',
  '/icons/merchant-icon-192.png',
  '/icons/badge-96.png',
];

function isMerchantOrigin() {
  try {
    const host = self.location?.hostname || '';
    return host.startsWith('merchant.') || host.startsWith('business.');
  } catch {
    return false;
  }
}

function defaultHomeUrl() {
  return isMerchantOrigin() ? '/dashboard' : '/';
}

/**
 * Only allow same-origin relative paths so a malformed payload cannot
 * redirect notification taps to an external origin.
 */
function sanitizeTargetUrl(rawUrl) {
  const fallback = defaultHomeUrl();
  if (typeof rawUrl !== 'string') return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return fallback;
  }
  try {
    const resolved = new URL(trimmed, self.location.origin);
    if (resolved.origin !== self.location.origin) {
      return fallback;
    }
    return `${resolved.pathname}${resolved.search}${resolved.hash}`;
  } catch {
    return fallback;
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('tagdeer-shell-') && key !== SHELL_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Only handle same-origin page navigations. Never intercept /api/*,
  // Supabase, payment, analytics, or /_next/static/* requests.
  if (req.mode !== 'navigate' || req.method !== 'GET') {
    return;
  }

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  if (
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/_next/')
  ) {
    return;
  }

  event.respondWith(
    fetch(req).catch(async () => {
      const cache = await caches.open(SHELL_CACHE);
      const offlinePage = await cache.match('/offline.html');
      if (offlinePage) {
        return offlinePage;
      }
      return new Response(
        '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><body style="font-family:sans-serif;text-align:center;padding:40px"><h1>لا يوجد اتصال بالإنترنت</h1><p>تحقق من الاتصال ثم أعد المحاولة.</p></body></html>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
      );
    })
  );
});

self.addEventListener('push', (event) => {
  let payload = {};
  if (event.data) {
    try {
      payload = event.data.json();
    } catch {
      payload = { body: event.data.text() };
    }
  }

  const merchant = payload.app === 'merchant' || isMerchantOrigin();
  const title =
    typeof payload.title === 'string' && payload.title.trim()
      ? payload.title.trim()
      : merchant
        ? 'تقدير للأعمال'
        : 'تقدير ليبيا';
  const body = typeof payload.body === 'string' ? payload.body : '';
  const url = sanitizeTargetUrl(payload.url);
  const tag =
    typeof payload.tag === 'string' && payload.tag.trim()
      ? payload.tag.trim()
      : typeof payload.type === 'string' && payload.type.trim()
        ? payload.type.trim()
        : 'tagdeer-alert';

  const options = {
    body,
    icon: merchant ? '/icons/merchant-icon-192.png' : '/icons/icon-192.png',
    badge: '/icons/badge-96.png',
    dir: 'rtl',
    lang: 'ar',
    tag,
    renotify: true,
    data: {
      url,
      type: payload.type || null,
    },
  };

  event.waitUntil(
    self.registration.showNotification(title, options).then(() => {
      if (
        typeof payload.unreadCount === 'number' &&
        self.navigator &&
        typeof self.navigator.setAppBadge === 'function'
      ) {
        return self.navigator.setAppBadge(payload.unreadCount).catch(() => {});
      }
    })
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizeTargetUrl(event.notification?.data?.url);

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then(async (windowClients) => {
        for (const client of windowClients) {
          try {
            const clientUrl = new URL(client.url);
            if (clientUrl.origin === self.location.origin) {
              if (typeof client.navigate === 'function') {
                await client.navigate(targetUrl).catch(() => {});
              }
              return client.focus();
            }
          } catch {
            // Ignore malformed client URLs and continue scanning
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});

self.addEventListener('pushsubscriptionchange', (event) => {
  const resubscribe = async () => {
    const oldSub = event.oldSubscription;
    const options =
      oldSub && oldSub.options && oldSub.options.applicationServerKey
        ? {
            userVisibleOnly: true,
            applicationServerKey: oldSub.options.applicationServerKey,
          }
        : null;

    let newSub = event.newSubscription || null;
    if (!newSub && options) {
      newSub = await self.registration.pushManager.subscribe(options);
    }
    if (!newSub) return;

    const jsonSub = typeof newSub.toJSON === 'function' ? newSub.toJSON() : null;
    if (!jsonSub || !jsonSub.endpoint || !jsonSub.keys?.p256dh || !jsonSub.keys?.auth) {
      return;
    }

    const app = isMerchantOrigin() ? 'merchant' : 'public';
    const message = {
      type: 'TAGDEER_PUSH_SUBSCRIPTION_CHANGED',
      app,
      oldEndpoint: oldSub?.endpoint || null,
      subscription: {
        endpoint: jsonSub.endpoint,
        p256dh: jsonSub.keys.p256dh,
        auth: jsonSub.keys.auth,
      },
    };

    // Attempt server-side renewal first (uses same-origin session cookies when available)
    try {
      await fetch('/api/push/resubscribe', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app,
          oldEndpoint: message.oldEndpoint,
          endpoint: message.subscription.endpoint,
          p256dh: message.subscription.p256dh,
          auth: message.subscription.auth,
        }),
      });
    } catch {
      // Ignore offline/cookie-less failures; notify any open client tabs below
    }

    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clients) {
      client.postMessage(message);
    }
  };

  event.waitUntil(resubscribe().catch(() => {}));
});
