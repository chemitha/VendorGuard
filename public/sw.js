const CACHE_NAME = 'taldra-shell-v1';
const PRECACHE_ASSETS = [
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
  '/taldra-logo-light.png',
  '/taldra-logo-dark.png',
];

const OFFLINE_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Taldra — Offline</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
      background: #111216;
      color: #f4f4f5;
      font-family: ui-sans-serif, system-ui, -apple-system, sans-serif;
    }
    .card {
      width: 100%;
      max-width: 380px;
      padding: 28px;
      border-radius: 20px;
      background: #17181f;
      border: 1px solid #27272a;
      text-align: center;
    }
    img { width: 44px; height: 44px; margin-bottom: 14px; }
    h1 { margin: 0 0 8px; font-size: 18px; font-weight: 600; letter-spacing: -0.01em; }
    p { margin: 0 0 20px; font-size: 13px; line-height: 1.5; color: #a1a1aa; }
    button {
      padding: 10px 20px;
      border-radius: 9999px;
      border: none;
      background: #f4f4f5;
      color: #09090b;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
    }
  </style>
</head>
<body>
  <div class="card">
    <img src="/taldra-logo-dark.png" alt="Taldra" />
    <h1>You are offline</h1>
    <p>Reconnect to the network to sync vendor compliance data and run document extraction.</p>
    <button onclick="window.location.reload()">Try again</button>
  </div>
</body>
</html>`;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(PRECACHE_ASSETS.map((url) => cache.add(url)))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('taldra-shell-') && key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API responses, Next.js build/dev chunks, manifest, or version polling
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/_next/') ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname === '/version.json'
  ) {
    return;
  }

  // Network-first for page navigations with clean offline fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(request).then(
          (cached) =>
            cached ||
            new Response(OFFLINE_HTML, {
              status: 503,
              headers: { 'Content-Type': 'text/html; charset=utf-8' },
            })
        )
      )
    );
    return;
  }

  // Cache-first only for precached brand icons
  if (PRECACHE_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            }
            return response;
          })
      )
    );
  }
});
