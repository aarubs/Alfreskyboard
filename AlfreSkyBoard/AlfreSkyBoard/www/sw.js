// Caches the app shell so the PWA opens instantly; live flight data is always fetched fresh.
var CACHE = 'alfreskyboard-v1';
var SHELL = ['./', 'index.html', 'css/style.css', 'js/app.js', 'js/aircraft-types.js', 'manifest.json', 'img/icon-192.png'];
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); })); self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); })); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (u.origin !== location.origin) return; // never cache API calls / logos
  e.respondWith(caches.match(e.request).then(function (r) { return r || fetch(e.request); }));
});
