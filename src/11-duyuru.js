  /* ---------- Duyuru penceresi: bildirime dokununca duyuru ekrana gelir, ✕ ile kapanır ---------- */
  function duyuruGoster(baslik, metin) {
    if (!metin) return;
    var eski = $('duyuruKatman'); if (eski) eski.parentNode.removeChild(eski);
    if (!$('duyuruStil')) {
      var st = document.createElement('style'); st.id = 'duyuruStil';
      st.textContent = '#duyuruKatman{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:9999;display:flex;align-items:center;justify-content:center;padding:20px}' +
        '#duyuruKutu{background:#fff;border-radius:18px;max-width:440px;width:100%;max-height:80vh;overflow:auto;box-shadow:0 12px 40px rgba(0,0,0,.25);position:relative}' +
        '#duyuruKutu .ust{background:var(--ana,#1f3a5f);color:#fff;padding:16px 52px 14px 18px;border-radius:18px 18px 0 0}' +
        '#duyuruKutu .ust small{display:block;font-size:11px;letter-spacing:.4px;opacity:.85}#duyuruKutu .ust b{display:block;font-size:18px;margin-top:4px;line-height:1.3}' +
        '#duyuruKutu .govde{padding:16px 18px 20px;font-size:16px;line-height:1.55;color:#1c2530;white-space:pre-wrap}' +
        '#duyuruKapat{position:absolute;top:10px;right:10px;width:36px;height:36px;border:none;border-radius:50%;background:rgba(255,255,255,.18);color:#fff;font-size:20px;line-height:36px;cursor:pointer}';
      document.head.appendChild(st);
    }
    var k = document.createElement('div'); k.id = 'duyuruKatman';
    k.innerHTML = '<div id="duyuruKutu" role="dialog" aria-modal="true"><button id="duyuruKapat" aria-label="Kapat">✕</button>' +
      '<div class="ust"><small>KOÇAK MALİ MÜŞAVİRLİK · DUYURU</small><b></b></div><div class="govde"></div></div>';
    k.querySelector('.ust b').textContent = baslik || 'Duyuru';
    k.querySelector('.govde').textContent = metin;
    function kapat() { if (k.parentNode) k.parentNode.removeChild(k); }
    k.querySelector('#duyuruKapat').onclick = kapat;
    k.onclick = function (ev) { if (ev.target === k) kapat(); };
    document.body.appendChild(k);
  }
  /* Bildirime dokununca servis çalışanı duyuruyu telefona kaydeder; uygulama açılınca/öne gelince bulup gösterir */
  function bekleyenDuyuru() {
    if (!('caches' in window)) return;
    var adres = new URL('__duyuru', location.href.split('#')[0].split('?')[0]).href;
    caches.open('kocak-duyuru').then(function (c) {
      return c.match(adres).then(function (r) {
        if (!r) return;
        return r.json().then(function (d) {
          c.delete(adres);
          if (d && d.m && (!d.z || Date.now() - d.z < 3 * 864e5)) {
            var bolumAc = bildirimBolumu(d.b);
            if (bolumAc) {   // ekstre ya da büro bilgisi: bölüm açık değilse bir kez Google'dan tazele, yine yoksa yalnız metni göster
              blOkundu([d.i]); blSayiCiz();
              if (!bolumAc()) (tazeleniyor || Promise.resolve()).then(function () { return bolumAc() || tazele(false, true).then(function () { if (!bolumAc()) duyuruGoster(d.b, d.m); }); });
              return;
            }
            duyuruGoster(d.b, d.m); blDokunuldu(d.i);
          }
        });
      });
    }).catch(function () {});
  }
  bekleyenDuyuru();
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') bekleyenDuyuru(); });
  window.addEventListener('focus', bekleyenDuyuru);
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (ev) {
    if (ev.data && ev.data.tip === 'duyuruVar') bekleyenDuyuru();
  });
})();
