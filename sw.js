// Service worker minimale: cache solo la shell (per "Aggiungi a Home" su iOS),
// nessuna cache delle immagini dei capitoli o delle chiamate al worker
// MangaWorld (sarebbe facile farle scadere/diventare enormi, fuori scope ora).
const CACHE = 'libreria-otaku-shell-v1';
const SHELL = ['./index.html', './manifest.json', './icon-192.svg'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; // niente proxy/cache per il worker MangaWorld
  e.respondWith(
    caches.match(e.request).then((cached) => cached || fetch(e.request))
  );
});
