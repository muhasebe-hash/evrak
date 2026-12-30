/* Koçak Mali Müşavirlik - Evrak Gönder uygulaması */
(function () {
  'use strict';
  // Şifreli giriş (mukellef.kocakmalimusavirlik.com.tr): sayfa oradan açılınca KOCAK_GIRIS gelir. Tarayıcıda anahtar bulunmaz, bütün istekler
  // aynı adrese gider; sunucu oturuma bakıp firmanın ve rolün anahtarını kendisi ekler. Linkle açılan uygulamada GIRIS boştur, hiçbir şey değişmez.
  var GIRIS = window.KOCAK_GIRIS && window.KOCAK_GIRIS.yer ? window.KOCAK_GIRIS : null;
  var API = GIRIS ? location.origin + '/api' : 'https://script.google.com/macros/s/AKfycbwVjPbDeO0KaHjhZ8lTm5enc4v2QafjuJsVRA-454AEM7JGPF8VFbmrvTI5JPgUqt-mOA/exec';
  var VARSAYILAN_TURLER = ['ALIŞ FİŞİ', 'POS SLİBİ', 'Z RAPORU', 'KİRA DEKONTU', 'BANKA EKSTRESİ', 'ÇEK', 'SENET', 'DİĞER'];
  var MAKS = 2600;          // en uzun kenar (netlik öncelikli)
  var KALITE = 0.92;        // JPEG kalitesi
  var AYNI_ANDA = 3;        // aynı anda gönderilen evrak
  // Hızlı gönderim (Cloudflare ara sunucu): evrakı hemen alır, arka planda Apps Script'e iletir.
  // Şimdilik yalnız ofis linklerinde; ara sunucuya ulaşılamazsa doğrudan Apps Script'e gönderilir.
  var HIZLI = 'https://kocak-evrak.muhasebe-790.workers.dev/?i=yukle';
  var hizliAcik = !GIRIS;   // Cloudflare ara sunucu tüm firmalarda açık; hata olursa doğrudan Apps Script'e gider

  function $(id) { return document.getElementById(id); }
  function depo(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } }

  /* ---------- Firma anahtarı ---------- */
  var params = new URLSearchParams(location.search);
  var ANAHTAR = GIRIS ? GIRIS.yer : (params.get('f') || '').trim();
  if (GIRIS) { /* anahtar sunucuda durur */ } else if (ANAHTAR) depo('evrakAnahtar', ANAHTAR); else ANAHTAR = depo('evrakAnahtar') || '';

  // Link yapıştırma (ana ekrandan açılıp anahtar bulunamazsa)
  $('linkKaydet').onclick = function () {
    var v = ($('linkGir').value || '').trim(), m = v.match(/[?&]f=([A-Za-z0-9_-]+)/);
    var k = m ? m[1] : (/^[A-Za-z0-9_-]{10,}$/.test(v) ? v : '');
    if (!k) { alert('Link tanınamadı, lütfen büroya ait linki yapıştırın.'); return; }
    depo('evrakAnahtar', k); location.replace('./?f=' + encodeURIComponent(k));
  };
  if (!ANAHTAR) { $('gecersiz').style.display = 'block'; $('firmaAdi').textContent = 'Evrak Gönderim'; return; }
  $('ana').style.display = 'block';

  var turler = VARSAYILAN_TURLER;
  try { var kt = JSON.parse(depo('evrakTurler_' + ANAHTAR) || 'null'); if (kt && kt.length) turler = kt; } catch (e) {}
  $('firmaAdi').textContent = depo('evrakFirma_' + ANAHTAR) || '…';
  turleriCiz();
  function uyarilariGoster(u) {
    var k = $('uyarilar'); k.innerHTML = '';
    (u || []).forEach(function (t) { var d = document.createElement('div'); d.className = 'uyari'; d.textContent = t; k.appendChild(d); });
  }
  try { uyarilariGoster(JSON.parse(depo('evrakUyari_' + ANAHTAR) || '[]')); } catch (e) {}

  /* ---------- Sunucu ile konuşma (tüm bölümler kullanır) ---------- */
  function ornekEkle(govde) {
    if (ORNEK && govde && govde.anahtar === ANAHTAR && !('ornek' in govde) && govde.islem !== 'abone' && govde.islem !== 'bildirimAl') govde.ornek = ORNEK;
    return govde;
  }
  // Hızlı açılış (Cloudflare D1, 24.12.2026): açılış verisi ('firma') önce D1'deki hazır cevaptan okunur (~0,2 sn).
  // Hazır cevap yoksa, eskiyse, 4 sn'de gelmezse ya da bu cihaz son 3 dk içinde bir kayıt yaptıysa (bildirim aboneliği sayılmaz) Google'a (Apps Script) gidilir.
  // ↻ / aşağı çekme ve bildirim gelince her zaman Google'dan okunur. Kapatmak için: D1_ACIK = false.
  var VERI = GIRIS ? location.origin + '/veri' : 'https://kocak-veri.muhasebe-790.workers.dev/api';
  var D1_ACIK = true;
  var OKUMA_ISLEMLERI = ['firma', 'abone', 'raporPdf', 'belge', 'bildirge', 'faturaPdf', 'tahakkukPdf', 'kazaBildirge', 'iadeDosya', 'dekontOku', 'aliciBul', 'kimlikOku', 'bildirimAl', 'cari', 'cariPdf', 'cekOku'];
  function yazmaIsaretle(govde) { if (govde && OKUMA_ISLEMLERI.indexOf(govde.islem) < 0) depo('evrakSonYazma', String(Date.now())); }
  function googleApi(govde) {
    return fetch(API, { method: 'POST', body: JSON.stringify(govde), redirect: 'follow', keepalive: govde.islem === 'puantajTaslak' && JSON.stringify(govde).length < 30000 })   // keepalive: uygulama hemen kapatılsa da istek tamamlanır
      .then(function (r) { return r.json(); });
  }
  function d1Api(govde) {
    return new Promise(function (ok, red) {
      var bitti = false, t = setTimeout(function () { if (!bitti) { bitti = true; red(new Error('d1 süre')); } }, 4000);
      fetch(VERI, { method: 'POST', body: JSON.stringify(govde) })
        .then(function (r) { return r.json(); })
        .then(function (c) { if (bitti) return; bitti = true; clearTimeout(t); if (c && c.ok === true) { c.d1 = true; ok(c); } else red(new Error('d1 yok')); })
        .catch(function (e) { if (!bitti) { bitti = true; clearTimeout(t); red(e); } });
    });
  }
  function api(govde) {
    ornekEkle(govde);
    yazmaIsaretle(govde);
    if (KUYRUK_ACIK && KUYRUK_BEKLE && KUYRUK_BEKLE.indexOf(govde.islem) >= 0) return kuyrukBekle(govde);
    var sonYazma = +(depo('evrakSonYazma') || 0);
    if (D1_ACIK && govde.islem === 'firma' && govde.fatura && govde.tahakkuk && govde.puantaj && !govde.taze && !govde.google && Date.now() - sonYazma > 180000) {
      return d1Api(govde).catch(function () { return googleApi(govde); });
    }
    var g = govde.google ? Object.assign({}, govde) : govde; if (g.google) delete g.google;
    return googleApi(g);
  }
  // Kayıt kuyruğu (Cloudflare D1): kayıt önce kuyruğa yazılır, hemen "alındı" denir, arka planda E-Tablo'ya işlenir.
  // Her kaydın sabit bir islemNo'su vardır; aynı kayıt iki kez giderse (tekrar basma, bağlantı kopması) bir kez işlenir.
  // Kuyruk kapalıysa, dosya çok büyükse ya da ulaşılamazsa eski yoldan (ara sunucu, o da olmazsa Google) gider. Kapatmak: KUYRUK_ACIK = false.
  var KUYRUK = GIRIS ? location.origin + '/kuyruk' : 'https://kocak-veri.muhasebe-790.workers.dev/kuyruk';
  var KUYRUK_ACIK = true;
  function islemNoUret() { return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10); }
  function kuyrukApi(govde) {
    if (!govde.islemNo) govde.islemNo = islemNoUret();
    ornekEkle(govde);
    yazmaIsaretle(govde);
    if (!KUYRUK_ACIK) return yukleApi(govde);
    var kes = typeof AbortController === 'function' ? new AbortController() : null, sure = setTimeout(function () { if (kes) kes.abort(); }, 12000);
    return fetch(KUYRUK, { method: 'POST', body: JSON.stringify(govde), headers: { 'x-islem': govde.islem, 'x-no': govde.islemNo, 'x-anahtar': govde.anahtar || '' }, signal: kes ? kes.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (c) {
        clearTimeout(sure);
        if (c && c.ok) return c;
        if (c && c.hata && !c.kuyruk) return c;   // ör. link geçersiz: eski yoldan da aynı cevap gelir
        throw new Error('kuyruk');
      })
      .catch(function () { clearTimeout(sure); return yukleApi(govde); });
  }
  // Bekleyen kuyruk (29.12.2026): bu kayıtlar da önce kuyruğa yazılır ama cevap Apps Script'ten aynen beklenir (ekran eskisi gibi davranır).
  // Kazanç: bağlantı koparsa ya da düğmeye iki kez basılırsa kayıt bir kez ve eksiksiz işlenir. Tür tür açılır (D1 _ayar kuyruk_<islem>);
  // kapalıysa, dosya büyükse ya da kuyruğa ulaşılamazsa doğrudan Google'a gider (aynı islemNo ile, ikinci kez yazılmaz).
  var KUYRUK_BEKLE = ['cevap', 'puantajKaydet', 'personel', 'faturaTalep', 'tebligatOkudum', 'dekontYukle', 'belgeIste', 'kazaTutanak', 'cariDekont', 'iadeBelge', 'muhOdeme', 'talepCevap'];
  function simdiYazi() { var d = new Date(), z = function (n) { return ('0' + n).slice(-2); }; return z(d.getDate()) + '.' + z(d.getMonth() + 1) + '.' + d.getFullYear() + ' ' + z(d.getHours()) + ':' + z(d.getMinutes()); }
  function bekle(ms) { return new Promise(function (ok) { setTimeout(ok, ms); }); }
  function kuyrukBekle(govde) {
    if (!govde.islemNo) govde.islemNo = islemNoUret();
    var islemde = function (c) { return c && c.ok === false && /işleniyor/i.test(String(c.hata || '')); };
    // Doğrudan yol: kayıt o an kuyruktan işleniyorsa biraz bekleyip yeniden sorar; hâlâ işleniyorsa kayıt alınmış sayılır.
    var dogrudan = function () {
      return googleApi(govde).then(function (c) {
        if (!islemde(c)) return c;
        return bekle(6000).then(function () { return googleApi(govde); }).then(function (d) { return islemde(d) ? { ok: true, kuyruk: true, zaman: simdiYazi() } : d; });
      });
    };
    var kes = typeof AbortController === 'function' ? new AbortController() : null, sure = setTimeout(function () { if (kes) kes.abort(); }, 60000);
    return fetch(KUYRUK + '?bekle=1', { method: 'POST', body: JSON.stringify(govde), headers: { 'x-islem': govde.islem, 'x-no': govde.islemNo, 'x-anahtar': govde.anahtar || '' }, signal: kes ? kes.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (c) {
        clearTimeout(sure);
        if (c && (c.bekliyor || c.tekrar)) return 'bekliyor';   // tekrar: aynı kayıt az önce gitti; tam cevabı Google'dan (aynı islemNo) al
        if (c && c.ok) return c;
        if (c && c.hata && !c.kuyruk) return c;   // ör. link geçersiz: doğrudan yoldan da aynı cevap gelir
        return null;
      }, function () { clearTimeout(sure); return null; })
      .then(function (c) {
        if (c === 'bekliyor') return bekle(4000).then(dogrudan);   // kuyruk tamamlar; tam cevabı doğrudan sor (ikinci kez yazılmaz)
        return c || dogrudan();
      });
  }
  function yukleApi(govde) {
    ornekEkle(govde);
    yazmaIsaretle(govde);
    if (!hizliAcik) return api(govde);
    return fetch(HIZLI, { method: 'POST', body: JSON.stringify(govde) })
      .then(function (r) { if (!r.ok) throw new Error('ara sunucu ' + r.status); return r.json(); })
      .then(function (c) { if (!c || !c.ok) throw new Error('ara sunucu'); return c; })
      .catch(function () { return api(govde); });
  }

  /* ---------- Ortak yardımcılar (düğme, para biçimi, dosya okuma, PDF) ---------- */
  function tl(x) {
    var n = Number(x) || 0, s = Math.abs(n).toFixed(2).split('.');
    return (n < 0 ? '−' : '') + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + s[1] + ' ₺';
  }
  function dugme(yazi, sinif, fn) { var x = document.createElement('button'); x.type = 'button'; x.className = sinif; x.textContent = yazi; x.onclick = fn; return x; }
  function dosyaOku(f, maks) {   // resim → küçültülmüş JPEG, diğer dosyalar olduğu gibi (base64)
    return new Promise(function (ok, red) {
      var bt = belgeTipi(f);
      if (bt && bt.yasak) { red(new Error(YASAK_MESAJ)); return; }
      if (bt) { var r = new FileReader(); r.onload = function () { ok({ veri: String(r.result).split(',')[1], tip: bt.tip, ad: f.name }); }; r.onerror = red; r.readAsDataURL(f); return; }
      var img = new Image();
      img.onload = function () {
        var o = Math.min(1, (maks || 2000) / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * o); c.height = Math.round(img.naturalHeight * o);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        ok({ veri: c.toDataURL('image/jpeg', 0.88).split(',')[1], tip: 'image/jpeg' });
      };
      img.onerror = function () { red(new Error('Dosya okunamadı')); };
      img.src = URL.createObjectURL(f);
    });
  }
  function paylasilir() {
    try { return !!(navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] })); } catch (e) { return false; }
  }
  function pdfMakeYukle() {
    if (window.pdfMake && window.pdfMake.vfs) return Promise.resolve();
    if (pdfYukleniyor) return pdfYukleniyor;
    function js(u) { return new Promise(function (ok, red) { var e = document.createElement('script'); e.src = u; e.onload = ok; e.onerror = function () { red(new Error('Form hazırlanamadı, internetinizi kontrol edin.')); }; document.head.appendChild(e); }); }
    var k = 'https://cdnjs.cloudflare.com/ajax/libs/pdfmake/0.2.12/';
    pdfYukleniyor = js(k + 'pdfmake.min.js').then(function () { return js(k + 'vfs_fonts.js'); }).catch(function (e) { pdfYukleniyor = null; throw e; });
    return pdfYukleniyor;
  }
  function izinPdfGoster(f) {
    var url = URL.createObjectURL(f);
    var ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!ios) {
      var a = document.createElement('a'); a.href = url; a.download = f.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000); return;
    }
    var ar = document.createElement('div'); ar.className = 'pdfGor';
    var ust = document.createElement('div'); ust.className = 'ust';
    var bs = document.createElement('div'); bs.className = 'ad'; bs.textContent = f.name; ust.appendChild(bs);
    function kapat() { ar.remove(); URL.revokeObjectURL(url); }
    if (paylasilir()) ust.appendChild(dugme('📥 Dosyalara kaydet', 'btn ana', function () {
      var b = this, e = b.textContent; navigator.share({ files: [f] }).catch(function () {}).then(function () { b.textContent = e; });
    }));
    ust.appendChild(dugme('Kapat', 'btn ikincil', kapat));
    ar.appendChild(ust);
    var fr = document.createElement('iframe'); fr.src = url; fr.title = f.name; ar.appendChild(fr);
    document.body.appendChild(ar);
  }
