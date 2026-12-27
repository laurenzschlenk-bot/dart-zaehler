// Macht die Seite ohne Netz nutzbar. Programm: erst Netz, dann Speicher. Sprachmodell: einmal laden, dann immer aus dem Speicher.
const C = 'dart-app';
const FILES = ["./", "app.js", "engine.js", "voice.js", "style.css", "ohr.js", "pcm.js", "caller.js", "filter.js", "stats.js", "gruppe.js", "caller.json", "caller.bin", "fonts.css", "manifest.webmanifest", "icon-192.png", "icon-512.png", "vendor/vosk.wasm", "vendor/vosk.wasm.js", "vendor/vosk.worker.js", "model/grammar.json", "fonts/barlow-condensed-latin-600-normal.woff2", "fonts/barlow-condensed-latin-700-normal.woff2", "fonts/barlow-condensed-latin-800-normal.woff2", "fonts/barlow-latin-500-normal.woff2", "fonts/barlow-latin-600-normal.woff2", "fonts/barlow-latin-700-normal.woff2"];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  if (u.pathname.endsWith('/model/de.tar.gz')) return e.respondWith(caches.open('dart-modell').then(c => c.match(u.href)).then(r => r || fetch(e.request)));
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(u.pathname, k))); } return r; }).catch(() => caches.match(u.pathname, { ignoreSearch: true }).then(r => r || Response.error())));
});
