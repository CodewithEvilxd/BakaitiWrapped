// BakaitiWrapped service worker: offline support and the Android share target.
// Bump VERSION on every deploy that changes files (npm run release does it for you).
const VERSION = 'bakaitiwrapped-202612182116';
const SHELL = [
  './', 'index.html', 'privacy.html', 'terms.html', '404.html', 'manifest.webmanifest',
  'css/site.css',
  'js/app.js', 'js/config.js', 'js/parser.js', 'js/lang.js', 'js/analyze.js', 'js/cards.js', 'js/sample.js', 'js/exporter.js',
  'js/roasts.js', 'js/mascots.js', 'js/video.js', 'js/music.js', 'js/highlights.js',
  'vendor/html2canvas-1.4.1.min.js', 'vendor/fflate-0.8.2.min.js', 'vendor/mp4-muxer-5.2.2.js',
  'fonts/unbounded-latin-700-normal.woff2', 'fonts/unbounded-latin-800-normal.woff2',
  'fonts/space-mono-latin-400-normal.woff2', 'fonts/space-mono-latin-700-normal.woff2', 'fonts/caveat-latin-700-normal.woff2',
  'fonts/figtree-latin-400-normal.woff2', 'fonts/figtree-latin-600-normal.woff2', 'fonts/figtree-latin-700-normal.woff2', 'fonts/figtree-latin-800-normal.woff2',
  'img/favicon.svg', 'img/icon-192.png',
  'js/region.js', 'img/mark.svg', 'img/codewithevilxd.webp',
  'js/places.js', 'js/globe.js', 'js/globe-points.js', 'js/globe-land.js',
  'js/sticker-data.js', 'js/stickers.js', 'js/symbiote.js', 'img/stickers/heart-fire.svg',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== 'bakaitiwrapped-share').map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);

  // Android: WhatsApp > Export chat > BakaitiWrapped. Keep the file on the device and open the app.
  if (req.method === 'POST' && url.pathname.endsWith('/share-target')) {
    e.respondWith((async () => {
      try {
        const form = await req.formData();
        const file = form.get('chat');
        if (file && typeof file !== 'string') {
          const c = await caches.open('bakaitiwrapped-share');
          await c.put('shared-file', new Response(file, { headers: { 'x-name': encodeURIComponent(file.name || 'chat.txt') } }));
        }
      } catch (err) { /* fall through to the page */ }
      return Response.redirect('./?shared=1#make', 303);
    })());
    return;
  }

  if (req.method !== 'GET' || url.origin !== location.origin) return;

  // Pages: fresh from the network when online, cached copy when offline.
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(res => {
      const copy = res.clone();
      caches.open(VERSION).then(c => c.put(req, copy));
      return res;
    }).catch(async () => (await caches.match(req)) || (await caches.match('index.html')) || (await caches.match('./'))));
    return;
  }

  // Code (CSS, JS, JSON): fresh from the network when online, so it always matches the page
  // it was deployed with; the cached copy is only for offline.
  if (/\.(css|js|mjs|json|webmanifest)$/.test(url.pathname)) {
    e.respondWith(fetch(req, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req)));
    return;
  }

  // Everything else (images, fonts, vendor files): cache first, then network (and keep a copy).
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
    if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  })));
});
