/*
 * Snacktic service worker: a helper that runs in the background of the phone's browser.
 * It saves the app's files on the phone so Snacktic opens instantly, opens with no internet, and
 * can be installed like an app.
 *
 * Rules that keep it safe:
 *  - It NEVER touches the database or sign-in calls (points, accounts, gifts, orders must always
 *    be live, never a stale copy).
 *  - App files and fonts are kept and refreshed quietly in the background.
 *  - Pictures from storage are kept (up to a limit) so they load fast and use less data.
 *  - Changing VERSION below discards all saved files on the next visit.
 */
const VERSION = 'v39';
const SHELL = `snacktic-shell-${VERSION}`;
const RUNTIME = `snacktic-runtime-${VERSION}`;
const IMAGES = `snacktic-images-${VERSION}`;
const KEEP = [SHELL, RUNTIME, IMAGES];
const MAX_IMAGES = 80;

const SHELL_FILES = ['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon-512.png', '/images/logo-mark.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(SHELL).then((cache) => cache.addAll(SHELL_FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => !KEEP.includes(name)).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});

async function networkFirstShell(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(SHELL);
      cache.put('/index.html', response.clone());
    }
    return response;
  } catch {
    // Offline: every page of the app is the same HTML, so serve the saved copy.
    return (await caches.match('/index.html')) || (await caches.match('/')) || Response.error();
  }
}

// A missing script or style file can come back as the app's HTML page (status 200). Saving that as if it were the file
// would break the app until the saved files are cleared, so a web page is never kept in place of a script, style, font or picture.
function isWrongKind(request, response) {
  const type = response && response.headers ? response.headers.get('content-type') || '' : '';
  return ['script', 'style', 'font', 'image'].includes(request.destination) && type.includes('text/html');
}

async function staleWhileRevalidate(cacheName, request) {
  const cache = await caches.open(cacheName);
  let saved = await cache.match(request);
  if (saved && isWrongKind(request, saved)) {
    await cache.delete(request);
    saved = undefined;
  }
  const refresh = fetch(request)
    .then((response) => {
      if (response && (response.status === 200 || response.type === 'opaque') && !isWrongKind(request, response)) cache.put(request, response.clone());
      return response;
    })
    .catch(() => undefined);
  return saved || (await refresh) || Response.error();
}

async function cacheFirstLimited(cacheName, request, max) {
  const cache = await caches.open(cacheName);
  const saved = await cache.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response && response.status === 200) {
    await cache.put(request, response.clone());
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]); // drop the oldest
  }
  return response;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Never handle the service worker itself.
  if (url.origin === self.location.origin && url.pathname === '/sw.js') return;

  // Database and sign-in traffic: always live. Only public pictures may be kept.
  if (url.hostname.endsWith('.supabase.co')) {
    if (url.pathname.startsWith('/storage/v1/object/public/')) {
      event.respondWith(cacheFirstLimited(IMAGES, request, MAX_IMAGES));
    }
    return;
  }

  if (url.origin === self.location.origin) {
    if (request.mode === 'navigate' && !url.pathname.startsWith('/games/') && !url.pathname.startsWith('/banners/')) {
      event.respondWith(networkFirstShell(request));
    } else {
      event.respondWith(staleWhileRevalidate(RUNTIME, request));
    }
    return;
  }

  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    event.respondWith(staleWhileRevalidate(RUNTIME, request));
  }
  // Anything else (maps, other sites) is left alone.
});

// ---- Phone notifications (Web Push) ----------------------------------------
// A message sent by our server arrives here even when Snacktic is closed.
self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: 'Snacktic', body: event.data ? event.data.text() : '' };
  }
  const title = data.title || 'Snacktic';
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || '',
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      data: { link: typeof data.link === 'string' && (data.link.startsWith('/') || /^https:\/\//.test(data.link)) ? data.link : '/' },
    }),
  );
});

// Tapping the notification opens Snacktic on the right screen (the app uses # addresses).
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const link = (event.notification.data && event.notification.data.link) || '/';
  // A full https address (the school prayer link) opens that website; anything else is a screen inside the app.
  if (/^https:\/\//.test(link)) {
    event.waitUntil(self.clients.openWindow(link));
    return;
  }
  const target = new URL(`/#${link}`, self.location.origin).href;
  // Tell the app a notification was tapped (counted in the daily summary). A cold start carries ?from=push instead.
  const coldTarget = new URL(`/?from=push#${link}`, self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      for (const client of windows) {
        if ('focus' in client) {
          client.postMessage({ type: 'snacktic-notif-tap' });
          client.navigate(target).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(coldTarget);
    }),
  );
});
