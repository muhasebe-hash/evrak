/* Deneme uygulaması kaldırıldı (18.12.2026): eski bir sayfa bu dosyayı yüklerse aynı anahtarla asıl uygulamaya geçer. */
(function () {
  var k = (new URLSearchParams(location.search).get('f') || '').trim();
  if (!k) { try { k = localStorage.getItem('deneme_evrakAnahtar') || ''; } catch (e) {} }
  location.replace('../' + (k ? '?f=' + encodeURIComponent(k) : ''));
})();
