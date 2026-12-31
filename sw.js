// Fonctionnement hors ligne : réseau d'abord pour le code, cache d'abord pour les sons et polices.
const CACHE = 'lexo-36';
const HEAVY = 'lexo-ecoute-1'; // l'écoute précise : 55 Mo, et la lecture des partitions : 10 Mo, chargées à la première demande et gardés d'une version à l'autre
const CORE = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'assets/fonts/figtree.woff2', 'assets/fonts/bravura-subset.woff2', 'assets/fonts/gabarito.woff2', 'assets/fonts/bodoni.woff2', 'assets/icon-180.png', 'assets/ear.bin', 'assets/airs.bin',
  ...['airs', 'airs-worker', 'app', 'audio', 'beauty', 'catalog', 'catalog-format', 'chat', 'coach', 'course', 'cover', 'dsp', 'ear', 'ear-worker', 'engine', 'feedback', 'find', 'fingers', 'gym', 'inputs', 'lesson', 'lesson-art', 'lessons', 'level', 'listen', 'merge', 'midi-file', 'musicxml', 'prof', 'prof-level', 'profile', 'recording', 'rhythm', 'scan', 'scan-eye', 'scan-pages', 'scan-worker', 'session', 'song', 'store', 'tracks', 'transcribe', 'transcribe-fine', 'transcribe-worker', 'view', 'voice'].map((f) => `js/${f}.js`),
  ...Array.from({ length: 30 }, (_, i) => `assets/samples/${21 + i * 3}.mp3`)];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('lexo-') && k !== CACHE && k !== HEAVY).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  const keep = (r) => { if (r.ok) { const c = r.clone(); caches.open(/\/assets\/(ecoute|scan)\//.test(e.request.url) ? HEAVY : CACHE).then((x) => x.put(e.request, c)).catch(() => {}); } return r; };
  const fixed = /\/assets\//.test(e.request.url);
  // on redemande toujours si le fichier a changé : une mise à jour n'arrive jamais à moitié
  // réseau lent : au bout de trois secondes, la version gardée prend le relais
  const old = () => caches.match(e.request, { ignoreSearch: true }), live = () => fetch(e.request.mode === 'navigate' ? e.request.url : e.request, { cache: 'no-cache' }).then(keep);
  const soon = () => { const net = live(); return Promise.race([net, new Promise((ok) => setTimeout(ok, 3000)).then(old).then((r) => r || net)]).catch(old); };
  e.respondWith(fixed ? caches.match(e.request).then((r) => r || fetch(e.request).then(keep)) : soon());
});
