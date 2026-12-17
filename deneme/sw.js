/* Deneme uygulaması kaldırıldı (18.12.2026): bu servis çalışanı kendi önbelleğini siler, kendini kaldırır
   ve açık deneme sayfalarını asıl uygulamaya geçirir. Asıl uygulamanın önbelleğine dokunmaz. */
self.addEventListener('install', function () { self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('kocak-deneme') === 0; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.registration.unregister(); })
    .then(function () { return self.clients.matchAll({ type: 'window' }); })
    .then(function (cs) {
      cs.forEach(function (c) {
        try { var u = new URL(c.url); var k = u.searchParams.get('f'); c.navigate(u.origin + u.pathname.replace(/deneme\/.*$/, '') + (k ? '?f=' + encodeURIComponent(k) : '')); } catch (x) {}
      });
    }));
});
