/* Koçak Evrak - servis çalışanı: anında açılış ve çevrimdışı çalışma */
var SURUM = 'kocak-evrak-v12';
var CEKIRDEK = ['./', './index.html', './app.js?v=11', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
var OPENCV = 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0-release.1/dist/opencv.js';

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SURUM).then(function (c) { return c.addAll(CEKIRDEK); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== SURUM; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET') return;                       // gönderimler (POST) asla önbelleğe alınmaz
  var url = new URL(r.url);
  if (r.url === OPENCV) {                               // köşe bulma kütüphanesi: bir kez indir, sakla
    e.respondWith(caches.open(SURUM).then(function (c) {
      return c.match(r).then(function (m) { return m || fetch(r).then(function (y) { if (y.ok) c.put(r, y.clone()); return y; }); });
    }));
    return;
  }
  if (url.origin !== self.location.origin) return;
  // Uygulama dosyaları: önce internetten en güncel sürüm (2,5 sn), gelmezse telefondaki kopya
  e.respondWith(caches.open(SURUM).then(function (c) {
    var anahtar = (url.pathname.endsWith('/') || url.pathname.endsWith('index.html')) ? './' : r;
    var ag = fetch(r, { cache: 'no-store' }).then(function (y) { if (y.ok) c.put(anahtar, y.clone()); return y; });
    var zaman = new Promise(function (ok) { setTimeout(ok, 2500); });
    return Promise.race([ag, zaman.then(function () { return c.match(anahtar); })])
      .then(function (y) { return y || ag; })
      .catch(function () { return c.match(anahtar, { ignoreSearch: true }); });
  }));
});
