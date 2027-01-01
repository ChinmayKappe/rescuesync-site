// Keeps the app shell available offline. API calls and the live stream always go to the network.
const CACHE = 'rescuesync-v22';
const SHELL = ['./', 'index.html', 'team.html', 'style.css', 'data.js', 'callhandler.js', 'comms.js', 'engine.js', 'app.js', 'map.js', 'results.js', 'results-ui.js', 'race.js', 'sim3d.js', 'sim-fx.js', 'sim-city.js', 'vendor/three.min.js', 'team.js', 'citykit.js', 'traffic.js', 'spread.js', 'cities/list.js', 'cities/pune.js', 'proof.js', 'feeds.js', 'world-ui.js', 'facilities.js', 'india.js', 'drill.js', 'drill-kid.js', 'drill-ui.js', 'report.js', 'provider.js', 'cities/mumbai.js', 'study-core.js', 'study.js', 'lang.js', 'i18n.js', 'login.js', 'cap.js', 'hospital.html', 'hospital.js', 'manifest.webmanifest', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  // network first, so a new version shows up at once; the cache is the fallback when offline
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request)));
});
