  /* ---------- Telefona bildirim (Web Push) ---------- */
  var VAPID = 'BLAzzbrYfLjkzqiLtb4wQdBjVkqxNW1K8Rnxc6Dg1Ibm1QOwomr-IUHnMk7z7y4Yy9WHznZ5TT-Qik9Kg3Lb5Zc';
  function b64uBayt(t) { var p = '='.repeat((4 - t.length % 4) % 4), b = atob((t + p).replace(/-/g, '+').replace(/_/g, '/')), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  var iOS = /iPhone|iPad|iPod/.test(navigator.userAgent), anaEkranda = window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches);
  var pushVar = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  function abonelikGonder(sub) {
    var k = sub.endpoint + '|' + ANAHTAR;
    if (depo('evrakAbone2') === k) return Promise.resolve();
    return api({ islem: 'abone', anahtar: ANAHTAR, abonelik: sub.toJSON(), cihaz: navigator.userAgent.slice(0, 120) })
      .then(function (c) { if (c && c.ok) depo('evrakAbone2', k); });
  }
  function bildirimKartiCiz() {
    var kart = $('bildirimKart');
    if (iOS && !anaEkranda) {   // iPhone'da bildirim sadece ana ekrana eklenmiş uygulamada çalışır
      kart.style.display = depo('evrakAnaEkranIpucu') ? 'none' : 'block';
      $('bildirimYazi').textContent = 'Bildirim alabilmek için bu sayfayı ana ekrana ekleyin: alttaki Paylaş (□↑) düğmesi → "Ana Ekrana Ekle". Sonra uygulamayı ana ekrandaki simgeden açın.';
      $('bildirimAc').textContent = 'Tamam'; $('bildirimAc').onclick = function () { depo('evrakAnaEkranIpucu', '1'); kart.style.display = 'none'; };
      return;
    }
    if (!pushVar) { kart.style.display = 'none'; return; }
    if (Notification.permission === 'granted') {
      kart.style.display = 'none';
      navigator.serviceWorker.ready.then(function (r) { return r.pushManager.getSubscription().then(function (s) { return s || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uBayt(VAPID) }); }); })
        .then(abonelikGonder).catch(function () {});
      return;
    }
    kart.style.display = Notification.permission === 'denied' ? 'none' : 'block';
  }
  $('bildirimAc').onclick = function () {
    var b = this; b.disabled = true; b.textContent = 'Açılıyor…';
    Notification.requestPermission().then(function (izin) {
      if (izin !== 'granted') throw new Error('izin');
      return navigator.serviceWorker.ready;
    }).then(function (r) { return r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64uBayt(VAPID) }); })
      .then(function (sub) { depo('evrakAbone2', ''); return abonelikGonder(sub); })
      .then(function () { $('bildirimKart').style.display = 'none'; ozet('ok', '🔔 Bildirimler açıldı. Önemli gelişmelerde telefonunuza haber vereceğiz.'); })
      .catch(function (e) {
        b.disabled = false; b.textContent = '🔔 Bildirimleri Aç';
        if (e && e.message === 'izin') { $('bildirimKart').style.display = 'none'; }
        else alert('Bildirim açılamadı, lütfen tekrar deneyin.');
      });
  };
  bildirimKartiCiz();

  /* ---------- Telefona yükle (Android / Chrome): tarayıcı izin verince düğme çıkar ---------- */
  var yukleOlay = null;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); yukleOlay = e;
    if (!anaEkranda && !depo('evrakYukleKapat')) $('yukleKart').style.display = 'block';
  });
  if (window.__yukleOlay) { yukleOlay = window.__yukleOlay; if (!anaEkranda && !depo('evrakYukleKapat')) $('yukleKart').style.display = 'block'; }
  window.addEventListener('appinstalled', function () { yukleOlay = null; $('yukleKart').style.display = 'none'; });
  $('yukleAc').onclick = function () {
    if (!yukleOlay) { $('yukleKart').style.display = 'none'; return; }
    yukleOlay.prompt();
    yukleOlay.userChoice.then(function () { yukleOlay = null; $('yukleKart').style.display = 'none'; });
  };
  $('yukleKapat').onclick = function () { depo('evrakYukleKapat', '1'); $('yukleKart').style.display = 'none'; };

  /* ---------- Verileri tazele ----------
     Açılışta, ↻ düğmesiyle, sayfayı en üstten aşağı çekince, uygulamaya geri dönünce (30 sn'den eskiyse)
     ve bildirim gelince sunucudan güncel veriler alınır; kapatıp açmaya gerek kalmaz. */
  var tazeleniyor = null, sonTazele = 0;
  function tazele(elle, google) {   // google: bildirim gelince güncel veri doğrudan Google'dan (D1 bir iki dakika geriden gelebilir)
    if (tazeleniyor) return tazeleniyor;
    sonTazele = Date.now();
    var d = $('yenileBtn'); if (d) d.classList.add('donuyor');
    tazeleniyor = api({ islem: 'firma', anahtar: ANAHTAR, ornek: ORNEK, fatura: true, tahakkuk: true, puantaj: true, taze: !!elle, google: !!google }).then(function (c) {
      verileriYaz(c);
      if (elle && c && c.ok) yenileBildir('✓ Güncellendi');
    }).catch(function () { if (elle) yenileBildir('İnternet yok, güncellenemedi'); })
      .then(function () { tazeleniyor = null; if (d) d.classList.remove('donuyor'); });
    return tazeleniyor;
  }
  function yenileBildir(m) {
    var y = $('yenileYazi'); if (!y) return;
    y.textContent = m; y.classList.add('acik');
    clearTimeout(yenileBildir.t); yenileBildir.t = setTimeout(function () { y.classList.remove('acik'); }, 1800);
  }
  function verileriYaz(c) {
    if (c && c.ok) {
      ROL = c.rol || 'muhasebe'; depo('evrakRol_' + ANAHTAR, ROL);
      TAH = c.tahakkuk || null; depo('evrakTah_' + ANAHTAR, JSON.stringify(TAH)); tahakkukCiz();
      if (!muhGidiyor) { MUH = c.muh || null; depo('evrakMuh_' + ANAHTAR, JSON.stringify(MUH)); muhCiz(); }
      if (!$('puForm').classList.contains('acik')) { PU = puTasUygula(c.puantaj || null, !!c.d1); depo('evrakPu_' + ANAHTAR, JSON.stringify(PU)); puKartCiz(); }
      else if (c.puantaj && c.puantaj.liste) {
        // Form açıkken girilenler korunur; yalnız personel bilgileri (görevi, giriş, bölüm, izin geçmişi) tazelenir
        var yeniP = {}; c.puantaj.liste.forEach(function (p) { yeniP[p.k] = p; });
        puSatir.forEach(function (s) { var p = yeniP[s.k]; if (!p) return; s.gorev = p.gorev || ''; s.giris = p.giris; s.cikis = p.cikis; s.bolum = p.bolum || ''; s.gecmis = p.gecmis || null; s.yillikOnce = +p.yillikOnce || 0; });
      }
      $('firmaAdi').textContent = c.firmaAdi; depo('evrakFirma_' + ANAHTAR, c.firmaAdi);
      if (c.turler && c.turler.length) { turler = c.turler; depo('evrakTurler_' + ANAHTAR, JSON.stringify(turler)); turleriCiz(); }
      uyarilariGoster(c.uyarilar || []); depo('evrakUyari_' + ANAHTAR, JSON.stringify(c.uyarilar || []));
      maliGoster(c.mali || null); depo('evrakMali_' + ANAHTAR, JSON.stringify(c.mali || null));
      raporGoster(c.rapor || null); depo('evrakRapor_' + ANAHTAR, JSON.stringify(c.rapor || null));
      ornekleriCiz(c.ornekler || null); ctDurum(!!(c.ornekler && c.ornekler.length) || c.firmaAdi === 'AA- OFİS');   // Çek Tara şimdilik yalnız AA- OFİS linklerinde (yönetici ve muhasebe)
      soruVeri = { donem: c.donem || '', sorular: c.sorular || [] }; depo('evrakSoru_' + ANAHTAR, JSON.stringify(soruVeri)); sorulariCiz();
      talepler = c.talepler || []; depo('evrakTalep_' + ANAHTAR, JSON.stringify(talepler)); talepleriCiz();
      personelListe = c.personel || []; depo('evrakPersonel_' + ANAHTAR, JSON.stringify(personelListe)); bildirimleriCiz();
      kazaListe = c.kazalar || []; depo('evrakKaza_' + ANAHTAR, JSON.stringify(kazaListe)); kazalariCiz();
      ISYERI = c.isyeri || null; depo('evrakIsyeri_' + ANAHTAR, JSON.stringify(ISYERI));
      iadeVeri = c.iadeler || []; depo('evrakIade_' + ANAHTAR, JSON.stringify(iadeVeri)); iadeleriCiz();
      if (c.faturalar) { faturaVeri = c.faturalar; depo('evrakFatura_' + ANAHTAR, JSON.stringify(faturaVeri)); faturalariCiz(); }
      if (c.belgeler) { belgeVeri = c.belgeler; depo('evrakBelge_' + ANAHTAR, JSON.stringify(belgeVeri)); if ($('dolap').classList.contains('acik')) dolapCiz(); else dolapDugmesi(); }
      if (c.bildirimler) blYaz(c.bildirimler, !!c.d1);
      cariDurum(c.cari === true && c.rol !== 'ik');
      sekmeDurumu();
      if (aktifSekme === 'sCari') cariYukle();
    } else if (GIRIS) { girisYanit(c);
    } else if (c && c.ok === false) {
      depo('evrakAnahtar', ''); $('ana').style.display = 'none'; $('gecersiz').style.display = 'block'; $('firmaAdi').textContent = 'Evrak Gönderim';
    }
  }
  tazele(false);   // açılışta arka planda (ekran beklemez; çevrimdışıysa kayıtlı verilerle devam)
  if ($('yenileBtn')) $('yenileBtn').onclick = function () { tazele(true); };
  function kendiliginden() { if (!document.hidden && navigator.onLine && Date.now() - sonTazele > 30000 && !mesgulMu()) tazele(false); }
  document.addEventListener('visibilitychange', kendiliginden);
  window.addEventListener('focus', kendiliginden);
  window.addEventListener('online', kendiliginden);
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (ev) {
    if (ev.data && ev.data.tip === 'tazele' && !mesgulMu()) tazele(false, true);
  });
  /* Sayfa en üstteyken aşağı çekince yenile */
  (function () {
    var bas = null, fark = 0, g = $('cekYenile');
    function ustte() { return (window.scrollY || document.documentElement.scrollTop || 0) <= 0; }
    function engel() { return $('duzen').classList.contains('acik') || $('toplu').classList.contains('acik') || (typeof CK !== 'undefined' && CK && CK.acik) || ctMesgul() || !!$('duyuruKatman') || $('blPencere').classList.contains('acik') || tkAcik; }
    function goster(y) {
      if (!g) return;
      var h = Math.min(y, 110);
      g.style.transform = 'translate(-50%,' + (h - 50) + 'px) rotate(' + (h * 3) + 'deg)';
      g.style.opacity = Math.min(1, h / 70);
      g.classList.toggle('hazir', y > 75);
    }
    function sifirla() { if (g) { g.style.transition = 'transform .2s, opacity .2s'; goster(0); g.style.opacity = 0; setTimeout(function () { g.style.transition = ''; }, 220); } }
    document.addEventListener('touchstart', function (e) {
      bas = (e.touches.length === 1 && ustte() && !engel()) ? e.touches[0].clientY : null; fark = 0;
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (bas === null) return;
      fark = (e.touches[0].clientY - bas) * 0.55;
      if (fark <= 0 || !ustte()) { if (fark < 0) bas = null; goster(0); return; }
      goster(fark);
    }, { passive: true });
    document.addEventListener('touchend', function () {
      if (bas === null) return;
      bas = null;
      if (fark > 75) { tazele(true).then(sifirla); if (g) g.classList.add('donuyor'); setTimeout(function () { if (g) g.classList.remove('donuyor'); }, 600); }
      else sifirla();
      fark = 0;
    }, { passive: true });
  })();

  /* ---------- Servis çalışanı (anında açılış + çevrimdışı) ---------- */
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (r) { r.update(); }).catch(function () {});
    var yenilendi = false;   // yeni sürüm gelince sayfayı bir kez kendiliğinden yenile
    navigator.serviceWorker.addEventListener('controllerchange', function () { if (yenilendi) return; if (mesgulMu()) { yeniSurumBekliyor = true; return; } yenilendi = true; location.reload(); });
  }

  /* ---------- Kendiliğinden güncelleme ----------
     Yeni sürüm yayınlanınca mükellef hiçbir şey yapmadan yeni sürüme geçer:
     açılışta, uygulamaya her geri dönüşte ve açık kaldıkça 15 dakikada bir surum.txt'ye bakılır;
     yazan sürüm bu sayfanınkinden farklıysa (gönderim ya da düzenleme sürmüyorsa) sayfa bir kez yenilenir. */
  var BU_SURUM = (function () { var c = document.currentScript, m = c && /[?&]v=([^&]+)/.exec(c.src); return m ? m[1] : ''; })();
  var yeniSurumBekliyor = false;
  function mesgulMu() {
    var a = document.activeElement;
    return document.getElementById('duzen').classList.contains('acik') || document.getElementById('toplu').classList.contains('acik')
      || !!tkYokId || ['pForm', 'fForm', 'puForm', 'kForm'].some(function (id) { return $(id).classList.contains('acik'); }) || dekontGidiyor || muhGidiyor
      || (liste || []).some(function (o) { return o.durum === 'gidiyor'; })
      || (typeof CK !== 'undefined' && CK && CK.acik) || ctMesgul()
      || !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && a.type !== 'file' && a.value);
  }
  function surumYenile(s) {
    var son = (depo('surumDenendi') || '').split('|');            // aynı sürüm için 5 dakikada bir kereden fazla yenileme (döngü koruması)
    if (son[0] === s && Date.now() - (+son[1] || 0) < 300000) return;
    depo('surumDenendi', s + '|' + Date.now());
    location.reload();
  }
  function guncellemeKontrol() {
    if (document.hidden || !navigator.onLine) return;
    if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); }).catch(function () {});
    if (mesgulMu()) return;
    if (yeniSurumBekliyor) { yeniSurumBekliyor = false; yenilendi = true; location.reload(); return; }
    if (!BU_SURUM) return;
    fetch('surum.txt', { cache: 'no-store' }).then(function (y) { return y.ok ? y.text() : ''; }).then(function (t) {
      t = (t || '').trim();
      if (t && /^[\w.-]{1,20}$/.test(t) && t !== BU_SURUM && !mesgulMu()) surumYenile(t);
    }).catch(function () {});
  }
  setTimeout(guncellemeKontrol, 4000);
  setInterval(guncellemeKontrol, 15 * 60 * 1000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) guncellemeKontrol(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) guncellemeKontrol(); });
  window.addEventListener('online', guncellemeKontrol);

  /* ---------- OpenCV (köşe bulma) arka planda yüklenir ---------- */
  var cvHazir = false;
  function cvTamam() { cvHazir = true; window.__cvHazir = true; if (window._cvBekleyen) window._cvBekleyen(); }
  window.Module = { onRuntimeInitialized: cvTamam };
  setTimeout(function () {
    var s = document.createElement('script'); s.async = true;
    s.src = 'https://cdn.jsdelivr.net/npm/@techstark/opencv-js@4.10.0-release.1/dist/opencv.js';
    s.onload = function () {
      try {
        if (window.cv && typeof cv.then === 'function') { cv.then(function (m) { window.cv = m; cvTamam(); }); }
        else if (window.cv && cv.Mat) cvTamam();
        else if (window.cv) cv.onRuntimeInitialized = cvTamam;
      } catch (e) {}
    };
    document.head.appendChild(s);
  }, 50);

