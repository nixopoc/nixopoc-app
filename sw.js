/* ني خوروس — تخزين واجهة التطبيق فقط. المحتوى بييجي من قاعدة البيانات بعد الدخول
   وبيتحمّل من الشبكة كل مرة، مش بيتخزن هنا. */
var CACHE = 'nikhoros-v15';
var FILES = [
  './', 'index.html', 'styles.css', 'fonts.css', 'app.js', 'config.js', 'vendor/supabase.js', 'manifest.json',
  'icons/icon-192.png', 'icons/icon-512.png',
  'audio/placeholder-1.mp3', 'audio/placeholder-2.mp3', 'audio/placeholder-3.mp3'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(FILES.map(function (f) { return c.add(new Request(f, { cache: 'reload' })).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var u;
  try { u = new URL(e.request.url); } catch (err) { return; }
  if (u.origin !== self.location.origin) return;
  e.respondWith(caches.match(e.request).then(function (hit) {
    return hit || fetch(e.request).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
      return res;
    }).catch(function () { return caches.match('index.html'); });
  }));
});
