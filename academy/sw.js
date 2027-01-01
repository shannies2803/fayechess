/* Offline cache for the Academy: the page, its modules, data banks and the Stockfish engine.
   Bump VERSION whenever any of these files change so iPads pick up the new build. */
const VERSION = 'academy-v1';
const FILES = ['./', 'index.html', 'rules.js', 'core.js', 'trainers.js', 'analysis.js', 'program.js', 'data/bank.js', 'data/openings.js', 'engine/stockfish-19-lite-single.js', 'engine/stockfish-19-lite-single.wasm', 'manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return; // Chess.com / Lichess / fonts go straight to the network
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
