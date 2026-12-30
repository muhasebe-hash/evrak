/* Koçak Evrak - servis çalışanı: anında açılış ve çevrimdışı çalışma */
var SURUM = 'kocak-evrak-v102';
var DUYURU_DEPO = 'kocak-duyuru';   // bildirime dokununca açılacak duyuru burada bekler
var CEKIRDEK = ['./', './index.html', './app.js?v=93', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];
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
  if (url.pathname.endsWith('/surum.txt')) return;          // sürüm dosyası her zaman doğrudan internetten okunur
  if (url.pathname.indexOf('/deneme/') !== -1) return;     // deneme sayfası kendi servis çalışanıyla çalışır
  if (url.pathname.indexOf('/panel/') !== -1) return;      // büro paneli ayrı sayfa, uygulama önbelleğine karışmaz
  if (url.pathname.indexOf('/cek/') !== -1) {              // Çek Tara karekod okuyucusu: sürümü adresinde yazılı, bir kez indir, sakla
    e.respondWith(caches.open(SURUM).then(function (c) {
      return c.match(r).then(function (m) { return m || fetch(r).then(function (y) { if (y.ok) c.put(r, y.clone()); return y; }); });
    }));
    return;
  }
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

/* ---------- Telefona bildirim ---------- */
var API = 'https://script.google.com/macros/s/AKfycbwVjPbDeO0KaHjhZ8lTm5enc4v2QafjuJsVRA-454AEM7JGPF8VFbmrvTI5JPgUqt-mOA/exec';
function genelBildirim() { return self.registration.showNotification('Koçak Mali Müşavirlik', { body: 'Yeni bir bildiriminiz var.', icon: 'icon-192.png', badge: 'icon-192.png', tag: 'genel' }); }
self.addEventListener('push', function (e) {
  // Gönderim boş gelir; metni sunucudan alıp gösteririz (her push'ta mutlaka bir bildirim gösterilir)
  e.waitUntil(self.registration.pushManager.getSubscription().then(function (s) {
    return fetch(API, { method: 'POST', body: JSON.stringify({ islem: 'bildirimAl', endpoint: s ? s.endpoint : '' }) }).then(function (r) { return r.json(); });
  }).then(function (c) {
    // Açık uygulama varsa verilerini tazelesin (kesilen fatura, tahakkuk vb. hemen görünsün)
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (cs) { cs.forEach(function (k) { k.postMessage({ tip: 'tazele' }); }); }).catch(function () {});
    var l = (c && c.liste) || [];
    if (!l.length) return genelBildirim();
    return Promise.all(l.map(function (b) {
      return self.registration.showNotification(b.baslik || 'Koçak Mali Müşavirlik', { body: b.metin || '', icon: 'icon-192.png', badge: 'icon-192.png', tag: b.id, data: { id: b.id, baslik: b.baslik || '', metin: b.metin || '' } });
    }));
  }).catch(genelBildirim));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var d = e.notification.data || null;   // duyuru: başlık + metin (genel bildirimde boş)
  var kaydet = (d && d.metin)
    ? caches.open(DUYURU_DEPO).then(function (c) { return c.put(self.registration.scope + '__duyuru', new Response(JSON.stringify({ i: d.id || '', b: d.baslik, m: d.metin, z: Date.now() }), { headers: { 'Content-Type': 'application/json' } })); })
    : Promise.resolve();
  e.waitUntil(kaydet.then(function () {
    return self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  }).then(function (cs) {
    for (var i = 0; i < cs.length; i++) if ('focus' in cs[i]) {
      if (d && d.metin) cs[i].postMessage({ tip: 'duyuruVar' });
      return cs[i].focus();
    }
    return self.clients.openWindow('./');
  }));
});
