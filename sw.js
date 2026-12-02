/*
 * Offline support.
 * - App files (HTML/JS/CSS/cities) are network-first: when online the newest
 *   version always loads; offline (or on a very slow network) the cached copy is used.
 * - Fonts, libraries and icons are cache-first.
 * Bump VERSION on every release (keep it equal to APP_VERSION in app.js).
 */
const VERSION = '6';
const CACHE = 'sabt-vahed-v' + VERSION;
const NETWORK_TIMEOUT = 4000;

const SHELL = [
  './index.html',
  './styles.css',
  './app.js',
  './export.js',
  './cities.js',
  './manifest.webmanifest',
];
const STATIC = [
  './vendor/xlsx.full.min.js',
  './vendor/jspdf.umd.min.js',
  './fonts/Vazirmatn-Variable.woff2',
  './fonts/Estedad-Variable.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png',
];

const scopeUrl = (path) => new URL(path, self.registration.scope).href;
const isShell = (url) => SHELL.some((p) => scopeUrl(p) === url.origin + url.pathname);

// Download with a version query so no CDN / browser cache can hand back an old copy,
// then store it under the plain URL.
async function precache(cache, path) {
  const res = await fetch(`${scopeUrl(path)}?v=${VERSION}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  await cache.put(scopeUrl(path), res);
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all([...SHELL, ...STATIC].map((p) => precache(cache, p)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys()).filter((k) => k.startsWith('sabt-vahed-') && k !== CACHE);
    await Promise.all(old.map((k) => caches.delete(k)));
    await self.clients.claim();
    const wins = await self.clients.matchAll({ type: 'window' });
    // v1/v2 pages were served cache-first and cannot refresh themselves: reload them.
    // Newer pages decide for themselves (they never reload over a half-filled form).
    const legacy = old.some((k) => k === 'sabt-vahed-v1' || k === 'sabt-vahed-v2');
    wins.forEach((w) => {
      if (legacy) { try { w.navigate(w.url); } catch (e) { /* ignore */ } }
      else w.postMessage({ type: 'sw-activated', version: VERSION });
    });
  })());
});

function networkFirst(fetchUrl, cacheKey) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (res) => { if (!done && res) { done = true; resolve(res); } };
    const fromCache = () => caches.match(cacheKey, { ignoreSearch: true });

    const timer = setTimeout(() => fromCache().then(finish), NETWORK_TIMEOUT);
    fetch(fetchUrl, { cache: 'no-cache' })
      .then((res) => {
        clearTimeout(timer);
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(cacheKey, copy));
        }
        finish(res);
      })
      .catch(() => {
        clearTimeout(timer);
        fromCache().then((cached) => finish(cached || Response.error()));
      });
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    const index = scopeUrl('./index.html');
    event.respondWith(networkFirst(index, index));
    return;
  }

  if (isShell(url)) {
    event.respondWith(networkFirst(req.url, url.origin + url.pathname));
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((cached) => cached || fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy));
      }
      return res;
    }))
  );
});
