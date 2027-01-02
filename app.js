/* Bu dosya src/ klasöründeki parçalardan araclar/birlestir.js ile üretilir; doğrudan düzenlemeyin. */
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
  /* ---------- Mali durum (Hattat borçları + mizan KDV) ---------- */
  /* MALİYE BORÇ: en güncel Hattat borç sorgusu (Mali Özet C); ayrıntısı m.vergi ("Vergi Borçları" sayfası, yalnız Yönetici linki), sorgu günü m.hattat.
     DEVREDEN KDV (29.12.2026): Hattat'taki son KDV beyannamesi, m.devreden = { d:'yyyy-MM', t } | { yok:1 } (kayıt yok; 0 gerçek değerdir).
     ÖDENECEK KDV: 391 − 191 − 190 (Rapor Özet JSON: kdvNet / kdvOdenecek). Eksi çıkarsa kutu MEVCUT DEVREDEN KDV olur, tutar artı yazılır (kullanıcı, 29.12.2026).
     İki kutu ayrı dönemdir, birlikte dolu olabilir. */
  var KDV_AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  var maliVeri = null;
  function maliGoster(m) {
    maliVeri = m || null; vergiTumu = sgkTumu = false;
    var k = $('maliKart');
    if (!m) { sgkAcik = vergiAcik = vergiTumu = false; k.style.display = 'none'; sekmeDurumu(); return; }
    $('maliMaliye').textContent = m.maliye == null ? '–' : tl(m.maliye); $('maliKdv').textContent = tl(m.kdv);   // rapor gelince maliEkGoster net KDV'ye göre düzeltir
    maliEkGoster();
    k.style.display = 'block';
    sekmeDurumu();
  }
  function maliEkGoster() {
    var r = raporVeri || {}, m = maliVeri || {};
    var dv = m.devreden || null;   // yoksa: bu alan eklenmeden önce saklanmış eski cevap, devreden eskisi gibi mizandan gösterilir
    var net = Number(r.kdvNet) || 0, mevcut = !!dv && net < 0;   // dv yoksa birinci kutu zaten bu tutarı gösterir
    $('kdvAd2').textContent = mevcut ? 'MEVCUT DEVREDEN KDV' : 'ÖDENECEK KDV';
    if (r.kdvNet != null) {
      $('maliOdenecek').textContent = tl(mevcut ? -net : Math.max(0, net));
      if (!dv) $('maliKdv').textContent = tl(Math.max(0, -net));
    } else {
      $('maliOdenecek').textContent = r.kdvOdenecek != null ? tl(Math.max(0, Number(r.kdvOdenecek) || 0)) : '–';
    }
    if (dv) $('maliKdv').textContent = dv.yok ? '–' : tl(dv.t);
    /* İşletme defterli firmalarda mizan yok: ÖDENECEK KDV kutusu çıkmaz, DEVREDEN beyannameden geldiği için çıkar */
    var kdvYok = r.kdvNet == null && r.kdvOdenecek == null && !m.tarih;
    $('kdvKutu1').style.display = kdvYok && !dv ? 'none' : '';
    $('kdvKutu2').style.display = kdvYok ? 'none' : '';
    var a1 = $('kdvAlt1'), a2 = $('kdvAlt2');
    a1.className = 'kdvAlt' + (dv && dv.yok ? ' yok' : '');
    a1.textContent = !dv ? '' : dv.yok ? 'Kayıt yok' : (KDV_AY[+dv.d.slice(5) - 1] || '') + ' ' + dv.d.slice(0, 4) + ' beyannamesi';
    /* kdvNet KDV Durum Raporu'ndan yazıldıysa (Rapor Özet JSON: kdvRapor = { d:'yyyy-MM', net }) alt yazı raporun ayını söyler.
       net, kdvNet ile aynı değilse rakam sonradan mizandan yenilenmiştir: yazı kendiliğinden mizana döner (kullanıcı, 02.01.2027). */
    var kr = r.kdvRapor, rapordan = !!kr && r.kdvNet != null && /^\d{4}-\d\d$/.test(kr.d) && Math.abs(Number(kr.net) - net) < 0.005;
    a2.textContent = !dv ? '' : rapordan ? KDV_AY[+kr.d.slice(5) - 1] + ' ' + kr.d.slice(0, 4) + ' KDV raporu' : m.tarih ? m.tarih + ' mizanı' : mevcut && r.kdvTarih ? String(r.kdvTarih) : '';
    vergiGoster(m);
    var sg = sgkGoster(m.sgk), n = 1 + (sg ? 1 : 0) + (kdvYok && !dv ? 0 : 1) + (kdvYok ? 0 : 1);
    /* Üç kutu yan yana: tutarlar uzunsa telefonda taşmasın, MALİYE BORÇ üst sırayı tek başına alır */
    var uzun = !sg && n === 3 && (mevcut || ['maliMaliye', 'maliKdv', 'maliOdenecek'].reduce(function (x, id) { return x + $(id).textContent.length; }, 0) > 30);
    document.querySelector('.mali3').style.gridTemplateColumns = n === 1 ? '1fr' : n === 2 || uzun ? '1fr 1fr' : '';
    $('maliMaliye').parentNode.style.gridColumn = uzun ? '1 / -1' : '';
    $('kdvKutu1').style.gridColumn = sg && n === 3 ? '1 / -1' : '';
    document.querySelector('.mali3').classList.toggle('dort', !!sg);
    document.querySelector('.mali3').classList.toggle('kdvVar', !!r.kdvPdf);
    var t = [], alt = $('maliTarih'), sgT = sg && sg.sorgu ? sgkGun(sg.sorgu) : '', eski = sgT && sgkGunFark(sg.sorgu) > 7;
    var vgT = (m.vergi && m.vergi.sorgu ? sgkGun(m.vergi.sorgu) : '') || m.hattat || r.hattatTarih || '';   // borcun gerçek sorgu günü; r.hattatTarih yalnız eski cevaplarda
    if (vgT) t.push((sgT === vgT && !eski ? 'Maliye ve SGK borç' : 'Maliye borç') + ': Hattat ' + vgT);
    if (sg && (sgT !== vgT || eski)) t.push(sg.yok ? 'SGK borç: Hattat\'ta kayıt yok' : sgT ? 'SGK borç: Hattat ' + sgT + (eski ? ' (eski sorgu)' : '') : '');
    if (m.tarih && !dv) t.push('KDV: ' + m.tarih + ' mizanı');
    t = t.filter(function (x) { return x; });
    if (!sg) { alt.textContent = t.join(' · '); return; }
    alt.textContent = '';
    t.forEach(function (x) { var d = document.createElement(/eski sorgu/.test(x) ? 'b' : 'div'); if (d.tagName === 'B') d.style.display = 'block'; d.textContent = x; alt.appendChild(d); });
  }

  /* SGK BORÇ kutusu (29.12.2026): Hattat'taki işyeri primi, dönem dönem; sunucu yalnız Yönetici linkine gönderir.
     Kutuda TOPLAM borç yazar (vadesi gelmemiş prim dahil); altında ve ayrıntıda vadesi geçen / vadesi gelmemiş ayrı durur (kullanıcı, 29.12.2026).
     m.sgk: { sorgu:'yyyy-MM-dd', l:[{d,b,g,son,gecmis,yer}] } | { yok:1 } (Hattat'ta kayıt yok) | yok → kutu görünmez. */
  var sgkAcik = false, vergiAcik = false, vergiTumu = false, sgkTumu = false;
  function borcEk(ana, sinif, yazi, tag) { var d = document.createElement(tag || 'div'); if (sinif) d.className = sinif; if (yazi != null) d.textContent = yazi; ana.appendChild(d); return d; }
  function borcSatir(ana, ad, tutar, alt) { var t = borcEk(ana, 'th'), u = borcEk(t, 'ust'); borcEk(u, '', ad, 'span'); borcEk(u, '', tl(tutar), 'b'); borcEk(t, 'alt', alt); }
  /* MALİYE BORÇ ayrıntısı (29.12.2026): m.vergi = { sorgu, l:[{t,d,v,a,g,gecmis}] }. Kutudaki tutar hepsinin toplamıdır (vadesi gelmeyen dahil).
     Kalemi olmayan ama borcu görünen firmada "Ayrıntı" yerine sorgu günü yazar. Uzun listede önce ilk 10 kalem görünür. */
  function vergiGoster(m) {
    var vg = m.vergi, l = (vg && vg.l) || [], kutu = $('maliKutu'), lk = $('maliLink'), det = $('maliAyrinti'), acik = vergiAcik && l.length;
    lk.className = l.length ? '' : 'gun';
    lk.textContent = l.length ? (acik ? 'Kapat' : 'Ayrıntı ›') : m.maliye > 0 && m.hattat ? 'Sorgu ' + m.hattat : '';
    kutu.className = (l.length ? 'tik' : '') + (acik ? ' acik' : '');
    kutu.onclick = l.length ? function () { vergiAcik = !vergiAcik; sgkAcik = false; vergiGoster(m); sgkGoster(m.sgk); } : null;
    det.style.display = acik ? 'block' : 'none'; det.textContent = '';
    if (!acik) return;
    var gec = l.filter(function (x) { return x.gecmis; }), ay = l.filter(function (x) { return !x.gecmis; }), kalan = vergiTumu ? 1e9 : l.length > 12 ? 10 : 12;
    var topla = function (a) { return a.reduce(function (s, x) { return s + x.a + x.g; }, 0); };
    borcEk(det, 'sgB', 'Vergi borcu');
    [[gec, 'Vadesi geçen'], [ay, 'Vadesi gelmemiş']].forEach(function (b) {
      if (!b[0].length) return;
      var bas = borcEk(det, 'thAy vgB'); borcEk(bas, '', b[1], 'span'); borcEk(bas, '', tl(topla(b[0])), 'span');
      b[0].slice(0, kalan).forEach(function (x) {
        var vade = !x.v ? '' : x.gecmis ? 'Vade ' + sgkGun(x.v) : sgkGunFark(x.v) > 0 ? 'Son gün ' + sgkGun(x.v) + ' geçti · ödediyseniz yeni sorguda düşer' : 'Son gün ' + sgkGun(x.v) + ' · vadesi gelmedi';
        borcSatir(det, x.t + (x.d ? ' · ' + x.d : ''), x.a + x.g, [vade, x.g ? 'Asıl ' + tl(x.a) + ' · Gecikme ' + tl(x.g) : ''].filter(Boolean).join(' · '));
      });
      kalan = Math.max(0, kalan - b[0].length);
    });
    if (!vergiTumu && l.length > 12) { var d = borcEk(det, 'tumu', 'Kalan ' + (l.length - 10) + ' kalemi göster', 'button'); d.type = 'button'; d.onclick = function () { vergiTumu = true; vergiGoster(m); }; }
    var tp = borcEk(det, 'sgT'); borcEk(tp, '', 'Toplam', 'span'); borcEk(tp, '', tl(topla(l)), 'b');
    borcEk(det, 'ipucu', 'Tutarlar sorgu gününe aittir. Ödemeden önce güncel tutarı bürodan öğrenin.');
  }
  function sgkGun(x) { return String(x).split('-').reverse().join('.'); }
  function sgkGunFark(x) { var p = String(x).split('-'), b = new Date(); return Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()) - new Date(+p[0], p[1] - 1, +p[2])) / 864e5); }
  function sgkGoster(s) {
    var kutu = $('sgkKutu'), det = $('sgkAyrinti'), lk = $('sgkLink');
    var var_ = !!s && typeof s === 'object' && (s.yok || Array.isArray(s.l));   // eski kayıtta burada mizan rakamı (sayı) olabilir
    kutu.style.display = var_ ? '' : 'none';
    if (!var_) { det.style.display = 'none'; return null; }
    var l = s.l || [], gec = l.filter(function (x) { return x.gecmis; }), ay = l.filter(function (x) { return !x.gecmis; });
    var topla = function (a) { return a.reduce(function (t, x) { return t + x.b + x.g; }, 0); }, acik = sgkAcik && l.length;
    $('maliSgk').textContent = s.yok ? '–' : tl(topla(l));
    $('sgkOzet').textContent = gec.length && ay.length ? ('Vadesi geçen ' + tl(topla(gec)) + '\nVadesi gelmemiş ' + tl(topla(ay))).replace(/ ₺/g, '') : !l.length ? '' : gec.length ? 'Vadesi geçti' : 'Vadesi gelmedi';
    lk.className = s.yok ? 'yok' : ''; lk.textContent = s.yok ? 'Kayıt yok' : l.length ? (acik ? 'Kapat' : 'Ayrıntı ›') : '';
    kutu.className = (l.length ? 'tik' : '') + (acik ? ' acik' : '');
    kutu.onclick = l.length ? function () { sgkAcik = !sgkAcik; vergiAcik = false; vergiGoster(maliVeri || {}); sgkGoster(s); } : null;
    det.style.display = acik ? 'block' : 'none'; det.textContent = '';
    if (!acik) return s;
    var ek = borcEk, satir = function (x, alt) { borcSatir(det, x.d + (x.yer ? ' · ' + x.yer : ''), x.b + x.g, alt); };
    ek(det, 'sgB', 'SGK işyeri primi');
    var bolum = function (ad, a) { var b = ek(det, 'thAy vgB'); ek(b, '', ad, 'span'); ek(b, '', tl(topla(a)), 'span'); };
    if (gec.length) {
      bolum('Vadesi geçen', gec);
      var cok = !sgkTumu && gec.length > 12;   // yıllara yayılan borçta önce en yeni 10 dönem
      if (cok) { var d = ek(det, 'tumu', 'Daha eski ' + (gec.length - 10) + ' dönemi de göster', 'button'); d.type = 'button'; d.onclick = function () { sgkTumu = true; sgkGoster(s); }; }
      (cok ? gec.slice(-10) : gec).forEach(function (x) { satir(x, 'Prim ' + tl(x.b) + (x.g ? ' · Gecikme ' + tl(x.g) : '')); });
    }
    if (ay.length) {
      bolum('Vadesi gelmemiş', ay);
      ay.forEach(function (x) { satir(x, 'Son gün ' + sgkGun(x.son) + (sgkGunFark(x.son) > 0 ? ' geçti · ödediyseniz yeni sorguda düşer' : ' · vadesi gelmedi') + (x.g ? ' · Gecikme ' + tl(x.g) : '')); });
    }
    var tp = ek(det, 'sgT'); ek(tp, '', 'Toplam', 'span'); ek(tp, '', tl(topla(l)), 'b');
    ek(det, 'ipucu', 'Tutarlar sorgu gününe aittir. Ödemeden önce güncel tutarı bürodan öğrenin.');
    return s;
  }

  /* ---------- Raporlama: çatı raporu (haftalık, büro günceller) ---------- */
  var raporVeri = null;
  function mn(x) { return (Number(x) || 0).toFixed(2).replace('.', ','); }
  function hucre(etiket, deger, alt) {
    var d = document.createElement('div'), s = document.createElement('span'), b = document.createElement('b');
    s.textContent = etiket; b.textContent = deger; d.appendChild(s); d.appendChild(b);
    if (alt) { var m = document.createElement('small'); m.textContent = alt; d.appendChild(m); }
    return d;
  }
  // Kârlılık: oran mükellef ekranda değiştirilebilir, yalnız tahmini hesaptır, hiçbir yere kaydedilmez.
  // Firma bazlı ayar (büro "Kâr Ayarları" sayfasından JSON'a yazar):
  //   firmaTuru 'Hizmet' → oran yok, kâr = gerçek gelir − gerçek gider; stok kontrolü yok
  //   firmaTuru 'İhracat' (ya da yontem 'Gerçek') → oran yok, kâr = satış − mal alışı − gider; stok tutulmaz
  //   yontem 'Otomatik' → oranı sistem belirler: stoğu eksiye düşürmeyen en düşük oran
  //   kalemler [{ad, satis, oran, stoklu, eldeki?, yontem?}] → her kalemin kendi oranı;
  //     eldeki (mn) verilirse o kalemin stoğu ayrı hesaplanır (ör. kama: alış + demir çelik + 720 + 730)
  //   Stok kontrolü yalnız stoklu (mal) satışlara uygulanır: kalan stok eksiye düşerse uyarı + en düşük oran.
  var karVeri = null;
  function oranOku(inp) {
    var o = parseFloat(String(inp.value).replace(',', '.'));
    if (isNaN(o) || o < 0) o = 0; if (o > 100) o = 100; return o;
  }
  function kucuk(x) { return String(x || '').toLocaleLowerCase('tr-TR'); }
  function karHizmet(k) { return kucuk(k.firmaTuru) === 'hizmet'; }
  function karGercek(k) { return karHizmet(k) || kucuk(k.firmaTuru) === 'ihracat' || kucuk(k.yontem) === 'gerçek'; }
  function karOto(x) { return kucuk(x && x.yontem) === 'otomatik'; }
  function enAzOran(eldeki, satis) { // stoğu tam sıfırlayan oran (satış üzerinden kâr payı)
    if (!(satis > 0)) return 0;
    var o = Math.ceil((1 - eldeki / satis) * 1000 - 1e-6) / 10;
    return o < 0 ? 0 : (o > 100 ? 100 : o);
  }
  function yuzde(o) { return '%' + String(o).replace('.', ','); }
  function karHesapla() {
    var k = karVeri; if (!k) return;
    var st = Number(k.satis) || 0, al = Number(k.alis) || 0, gF = Number(k.giderFat) || 0, gS = Number(k.giderFatsiz) || 0;
    var gider = gF + gS, hizmet = karHizmet(k), gercek = karGercek(k), brut = 0, smm = 0, stokSatis = 0, stokAd = [];
    var bas = (k.stokBas != null && k.stokBas !== '') ? Number(k.stokBas) : null, genelEldeki = bas == null ? null : bas + (al - gF);
    var gruplar = [], ins = document.querySelectorAll('#karOranlar input');
    if (hizmet) {
      brut = st;
    } else if (gercek) {
      brut = st - (al - gF);
    } else if (k.kalemler && k.kalemler.length) {
      k.kalemler.forEach(function (x, i) {
        var s = Number(x.satis) || 0, ayri = x.stoklu && x.eldeki != null && x.eldeki !== '', o;
        if (karOto(x)) {
          var el = ayri ? Number(x.eldeki) : genelEldeki;
          o = el == null ? (Number(x.oran) || 0) : enAzOran(el, s);
          if (ins[i]) ins[i].value = el == null ? '' : o;
        } else o = ins[i] ? oranOku(ins[i]) : (Number(x.oran) || 0);
        var b = s * o / 100; brut += b;
        if (!x.stoklu) return;
        if (ayri) gruplar.push({ ad: kucuk(x.ad), eldeki: Number(x.eldeki), smm: s - b, satis: s });
        else { smm += s - b; stokSatis += s; stokAd.push(kucuk(x.ad)); }
      });
    } else {
      var i0 = ins[0], o0;
      if (karOto(k)) { o0 = genelEldeki == null ? (Number(k.oran) || 0) : enAzOran(genelEldeki, st); if (i0) i0.value = genelEldeki == null ? '' : o0; }
      else o0 = i0 ? oranOku(i0) : (Number(k.oran) || 0);
      brut = st * o0 / 100; smm = st - brut; stokSatis = st;
    }
    var kar = brut - gider;
    $('karEt').textContent = gercek ? 'Kâr' : 'Tahmini kâr';
    $('karDeger').textContent = (kar >= 0 ? '+' : '−') + mn(Math.abs(kar)) + ' mn';
    $('karDeger').className = kar >= 0 ? 'art' : 'eks';
    $('karAlt').textContent = (k.tarih ? k.tarih + ' itibarıyla · ' : '') +
      (hizmet ? 'gelir ' + mn(st) + ' − gider ' + mn(gider)
        : gercek ? 'satış ' + mn(st) + ' − mal alışı ' + mn(al - gF) + ' − gider ' + mn(gider)
        : 'brüt kâr ' + mn(brut) + ' − gider ' + mn(gider));
    if (k.vergiOran != null && k.vergiOran !== '') {
      var vo = Number(k.vergiOran) || 0, pes = Number(k.pesinVergi) || 0;
      var kk = Number(k.kkeg) || 0, fo = k.finOran != null ? Number(k.finOran) : 10, fin = (Number(k.finGider) || 0) * fo / 100;
      var matrah = kar * 1e6 + kk + fin;
      var hv = matrah > 0 ? matrah * vo / 100 : 0, kalan = hv - pes;
      var tl = function (x) { return Math.round(x).toLocaleString('tr-TR') + ' TL'; };
      $('vHesapEt').textContent = 'Hesaplanan vergi (' + (k.tur ? k.tur + ' %' : '%') + vo + ')';
      $('vHesap').textContent = tl(hv);
      $('vKkegSat').style.display = kk ? '' : 'none'; $('vKkeg').textContent = tl(kk);
      $('vFinSat').style.display = fin ? '' : 'none'; $('vFin').textContent = tl(fin); $('vFinEt').textContent = '+ Finansman gideri %' + fo + ' (780)';
      $('vMatrah').textContent = (matrah < 0 ? '−' : '') + tl(Math.abs(matrah)) + (matrah < 0 ? ' (zarar)' : '');
      $('vPesin').textContent = tl(pes);
      if (kalan >= 0) { $('vSonEt').textContent = 'Ödenecek tahmini vergi'; $('vSon').textContent = tl(kalan); $('vSon').className = ''; }
      else { $('vSonEt').textContent = 'Ödenecek tahmini vergi 0 · mahsup edilecek'; $('vSon').textContent = tl(-kalan); $('vSon').className = 'mah'; }
      $('raporVergi').style.display = '';
    } else { $('raporVergi').style.display = 'none'; }
    var uy = $('stokUyari'); uy.style.display = 'none';
    if (!$('stokDeger')) return;
    if (gercek) {
      $('stokDeger').textContent = '—';
      $('stokAlt').textContent = hizmet ? 'hizmet firması' : 'stok tutulmaz';
      return;
    }
    // Stok grupları: ayrı hesaplanan kalemler + kalan stoklu satışlar (genel stok)
    if (stokSatis > 0 && genelEldeki != null) gruplar.unshift({ ad: stokAd.length === 1 ? stokAd[0] : (stokAd.length ? 'mal satışı' : ''), eldeki: genelEldeki, smm: smm, satis: stokSatis });
    if (!gruplar.length) {
      $('stokDeger').textContent = '—';
      $('stokAlt').textContent = 'dönem başı stok girilince';
      return;
    }
    var top = 0, uyarilar = [];
    gruplar.forEach(function (g) {
      var kal = g.eldeki - g.smm; top += kal;
      if (kal < -0.0005 && g.satis > 0) uyarilar.push((g.ad ? g.ad + ' kâr oranı' : 'kâr oranı') + ' en az ' + yuzde(enAzOran(g.eldeki, g.satis)));
    });
    $('stokDeger').textContent = (top >= 0 ? '' : '−') + mn(Math.abs(top)) + ' mn';
    $('stokAlt').textContent = gruplar.length > 1 ? gruplar.map(function (g) { var v = g.eldeki - g.smm; return g.ad + ' ' + (v < 0 ? '−' : '') + mn(Math.abs(v)); }).join(' · ')
      : 'başı + mal alışı − satılan malın maliyeti';
    if (uyarilar.length) {
      uy.innerHTML = '⚠️ Stok kurtarmıyor, kârlılığı yükseltin.<small></small>';
      uy.querySelector('small').textContent = 'Stoğun eksiye düşmemesi için ' + uyarilar.join(', ') + ' olmalı.';
      uy.style.display = '';
    }
  }
  function karGoster(k) {
    karVeri = k || null;
    $('raporKar').style.display = k ? '' : 'none';
    if (!k) { $('raporVergi').style.display = 'none'; $('stokUyari').style.display = 'none'; return; }
    var kut = $('karOranlar'); kut.innerHTML = '';
    var girdi = function (ad, oran, oto) {
      var l = document.createElement('label'); l.appendChild(document.createTextNode(ad + (oto ? ' (stoğa göre)' : '') + ' '));
      var i = document.createElement('input'); i.type = 'number'; i.inputMode = 'decimal'; i.min = '0'; i.max = '100'; i.step = '0.5';
      i.value = oran != null ? oran : '';
      if (oto) { i.disabled = true; i.title = 'Stoğu eksiye düşürmeyen en düşük oran, sistem hesaplar'; }
      else i.addEventListener('input', karHesapla);
      l.appendChild(i); l.appendChild(document.createTextNode(' %')); kut.appendChild(l);
    };
    if (karGercek(k)) { /* hizmet / ihracat: oran sunulmaz, gerçek veri */ }
    else if (k.kalemler && k.kalemler.length) k.kalemler.forEach(function (x) { girdi(x.ad || 'Kalem', x.oran, karOto(x)); });
    else girdi('Kâr oranı', k.oran, karOto(k));
    karHesapla();
  }
  function raporGoster(r) {
    raporVeri = r || null;
    if (maliVeri) maliEkGoster();
    var k = $('raporKart');
    if (!r) { k.style.display = 'none'; sekmeDurumu(); return; }
    $('raporAlt').textContent = [r.baslik, r.donem, 'KDV hariç'].filter(Boolean).join(' · ');
    var kp = $('raporKpi'); kp.innerHTML = '';
    var al = Number(r.alis) || 0, st = Number(r.satis) || 0, ayS = (r.aylar || []).length || 12;
    var f = (r.fark != null && r.fark !== '') ? Number(r.fark) : st - al;
    var oran = r.oran || (al ? Math.round(st / al * 100) : 0);
    kp.appendChild(hucre('Alış', mn(al) + ' mn', (r.alisFat ? r.alisFat + ' fatura · ' : '') + 'aylık ort. ' + mn(al / ayS) + ' mn'));
    kp.appendChild(hucre('Satış', mn(st) + ' mn', (r.satisFat ? r.satisFat + ' fatura · ' : '') + 'aylık ort. ' + mn(st / ayS) + ' mn'));
    if (r.kar) {
      var kg = r.kar, gT = (Number(kg.giderFat) || 0) + (Number(kg.giderFatsiz) || 0);
      var gk = hucre('Giderler', mn(gT) + ' mn', 'faturalı ' + mn(kg.giderFat) + ' · faturasız ' + mn(kg.giderFatsiz) + (kg.tarih ? ' · ' + kg.tarih : ''));
      gk.className = 'gider'; kp.appendChild(gk);
      if (!karGercek(kg)) {
        var sk = hucre('Dönem sonu stok', '—', 'dönem başı stok girilince'); sk.className = 'stok';
        sk.querySelector('b').id = 'stokDeger'; sk.querySelector('small').id = 'stokAlt'; kp.appendChild(sk);
      }
    } else {
      var fk = hucre('Satış − alış', (f >= 0 ? '+' : '−') + mn(Math.abs(f)) + ' mn', f >= 0 ? 'satış alımı aştı' : 'alım satışı aştı');
      if (f < 0) fk.className = 'neg';
      kp.appendChild(fk);
      kp.appendChild(hucre('Satış / alış', '%' + oran, '100 TL alışa ' + oran + ' TL satış'));
    }
    karGoster(r.kar);
    var RENK = ['#c0392b', '#e67e22', '#d4a017', '#8b6914', '#8e44ad', '#7b241c', '#16a085', '#2e86c1', '#27ae60', '#cb4335'];
    var g = $('raporGrup'); g.innerHTML = '';
    var gl = r.gruplar || [], enB = 0;
    gl.forEach(function (x) { enB = Math.max(enB, Number(x.a) || 0, Number(x.s) || 0); });
    gl.forEach(function (x, i) {
      var a = Number(x.a) || 0, s2 = Number(x.s) || 0, o = a ? Math.round(s2 / a * 100) : 0, fr = s2 - a, renk = RENK[i % RENK.length];
      var dur = o >= 120 ? ['satış güçlü', 'g'] : (o < 85 ? ['alım fazla', 'f'] : ['dengeli', 'd']);
      var d = document.createElement('div'); d.className = 'rGrup';
      var ust = document.createElement('div'); ust.className = 'ust';
      var n = document.createElement('span'); n.className = 'nokta'; n.style.background = renk;
      var ad = document.createElement('span'); ad.className = 'ad'; ad.textContent = x.ad;
      var rz = document.createElement('span'); rz.className = 'rozet ' + dur[1]; rz.textContent = dur[0];
      ust.appendChild(n); ust.appendChild(ad); ust.appendChild(rz); d.appendChild(ust);
      [[a, '#c5ccd6'], [s2, renk]].forEach(function (c) {
        var cb = document.createElement('div'), ic = document.createElement('i'); cb.className = 'cubuk';
        ic.style.width = (enB ? Math.max(c[0] / enB * 100, c[0] > 0 ? 1 : 0) : 0) + '%'; ic.style.background = c[1];
        cb.appendChild(ic); d.appendChild(cb);
      });
      var rk = document.createElement('div'); rk.className = 'rakam';
      rk.appendChild(document.createTextNode('alış ' + mn(a) + ' · satış ' + mn(s2) + ' mn · '));
      var fb = document.createElement('b'); fb.className = fr >= 0 ? 'art' : 'eks'; fb.textContent = (fr >= 0 ? '+' : '−') + mn(Math.abs(fr));
      rk.appendChild(fb); rk.appendChild(document.createTextNode(' · %' + o));
      d.appendChild(rk); g.appendChild(d);
    });
    $('raporNot').textContent = [r.not, r.tarih ? 'Rapor tarihi: ' + r.tarih : ''].filter(Boolean).join(' ');
    $('raporPdf').style.display = r.pdf ? 'block' : 'none';
    k.style.display = 'block';
    sekmeDurumu();
  }
  /* Ofis firma seçici: yalnız AA- OFİS yönetici linkinde sunucu "ornekler" gönderir. Seçilen firma adına
     bütün işlemler (evrak, fatura talebi, puantaj, personel, belge...) yapılır; sunucu başka hiçbir anahtara izin vermez. */
  var ORNEK = depo('evrakOrnek_' + ANAHTAR) || '';
  function ornekleriCiz(liste) {
    var sel = $('ornekSec'), kart = $('ofisKart');
    if (!liste || !liste.length) { kart.style.display = 'none'; return; }
    sel.innerHTML = '';
    liste.forEach(function (o) {
      var op = document.createElement('option'); op.value = o.ad || ''; op.textContent = o.baslik || o.ad || 'AA- OFİS (kendi ofisim)';
      if ((o.ad || '') === ORNEK) op.selected = true; sel.appendChild(op);
    });
    kart.style.display = 'block';
    $('ofisNot').style.display = ORNEK ? 'block' : 'none';
    kart.style.borderColor = ORNEK ? '#c0392b' : '#1f3a5f';
  }
  $('ornekSec').onchange = function () {
    ORNEK = this.value; depo('evrakOrnek_' + ANAHTAR, ORNEK);
    $('ofisNot').style.display = ORNEK ? 'block' : 'none';
    $('ofisKart').style.borderColor = ORNEK ? '#c0392b' : '#1f3a5f';
    var sel = this; sel.disabled = true;
    PU = null; depo('evrakPu_' + ANAHTAR, 'null'); puKartCiz();   // eski firmanın personeline yeni firma adına giriş yapılmasın
    $('puForm').classList.remove('acik');   // açık puantaj formu eski firmanın personeliyle kalmasın
    // Yeni firmanın verisi gelene kadar eski firmanın bilgileri (belgeler, mali, talepler...) ekranda kalmasın
    $('firmaAdi').textContent = (ORNEK || 'AA- OFİS') + ' · yükleniyor…';
    try {
      belgeVeri = { liste: [], istekler: [] }; belgeOnbellek = {}; $('dolap').classList.remove('acik'); dolapDugmesi();
      maliGoster(null); raporGoster(null); blYaz(null); cariDurum(false); sekmeDurumu();
      talepler = []; talepleriCiz(); soruVeri = { donem: '', sorular: [] }; sorulariCiz();
      personelListe = []; bildirimleriCiz(); kazaListe = []; kazalariCiz(); $('kForm').classList.remove('acik'); faturaVeri = { liste: [], alicilar: [] }; faturalariCiz();
    } catch (e) {}
    (tazeleniyor || Promise.resolve()).then(function () { return tazele(true); })
      .then(function () {
        sel.disabled = false;
        if (/yükleniyor/.test($('firmaAdi').textContent)) $('firmaAdi').textContent = (ORNEK || 'AA- OFİS') + ' · bağlantı yok, ↻ ile tekrar deneyin';
      }, function () { sel.disabled = false; });
  };
  $('raporPdf').onclick = function () { pdfIndir(this, '', 'Cati_Raporu.pdf'); };
  /* DEVREDEN / ÖDENECEK KDV kutusu: KDV Durum Raporu PDF'i (Rapor Özet G sütunu) */
  var kdvMesgul = false;
  [$('kdvKutu1'), $('kdvKutu2')].forEach(function (el) {
    el.onclick = function () {
      if (!raporVeri || !raporVeri.kdvPdf || kdvMesgul) return;
      var lk = el.querySelector('.kdvLink');
      pdfIndir(lk, 'kdv', 'KDV_Durum_Raporu.pdf');
    };
  });
  function pdfIndir(btn, tur, varsayilan) {
    var eski = btn.textContent; btn.textContent = 'Açılıyor…'; btn.disabled = true; kdvMesgul = true;
    api({ islem: 'raporPdf', anahtar: ANAHTAR, tur: tur, ornek: ORNEK }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'Açılamadı');
      var bin = atob(c.veri), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: c.tip || 'application/pdf' }));
      var a = document.createElement('a'); a.href = url; a.download = c.ad || varsayilan; a.target = '_blank';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }).catch(function (e) { alert(e.message || 'Açılamadı, internetinizi kontrol edin.'); })
      .then(function () { btn.textContent = eski; btn.disabled = false; kdvMesgul = false; });
  }

  /* ---------- Sekmeler: MUHASEBE | TAHAKKUK | İK | CARİ | RAPORLAMA ---------- */
  /* Üç link: muhasebe (MUHASEBE + TAHAKKUK + İK), İK (yalnız İK), yönetici (hepsi; RAPORLAMA yalnız onda) */
  var ROL = depo('evrakRol_' + ANAHTAR) || 'muhasebe', TAH = null, aktifSekme = '';
  try { TAH = JSON.parse(depo('evrakTah_' + ANAHTAR) || 'null'); } catch (e) {}
  var SEKMELER = ['sMuhasebe', 'sTahakkuk', 'sIK', 'sCari', 'sRaporlama'];
  var sekmeBtn = $('sekmeler').querySelectorAll('button');
  function gorunurSekmeler() {
    if (ROL === 'ik') return ['sIK'];
    var l = ['sMuhasebe'];
    if (TAH) l.push('sTahakkuk');
    l.push('sIK');
    if (CARI) l.push('sCari');   // yönetici + muhasebe (İK yukarıda ayrıldı)
    if ($('maliKart').style.display === 'block' || $('raporKart').style.display === 'block') l.push('sRaporlama');
    return l;
  }
  function sekmeSec(id) {
    var g = gorunurSekmeler(); if (g.indexOf(id) < 0) id = g[0];
    aktifSekme = id;
    SEKMELER.forEach(function (s) { $(s).style.display = s === id ? 'block' : 'none'; });
    for (var i = 0; i < sekmeBtn.length; i++) sekmeBtn[i].classList.toggle('secili', sekmeBtn[i].getAttribute('data-s') === id);
  }
  for (var si = 0; si < sekmeBtn.length; si++) sekmeBtn[si].onclick = function () { sekmeSec(this.getAttribute('data-s')); window.scrollTo(0, 0); if (aktifSekme === 'sCari') cariYukle(); };
  function sekmeDurumu() {
    var g = gorunurSekmeler();
    for (var i = 0; i < sekmeBtn.length; i++) sekmeBtn[i].style.display = g.indexOf(sekmeBtn[i].getAttribute('data-s')) >= 0 ? '' : 'none';
    $('sekmeler').style.display = g.length > 1 ? 'flex' : 'none'; $('sekmeler').classList.toggle('bes', g.length > 4);
    sekmeSec(aktifSekme || g[0]);
  }
  try { maliGoster(JSON.parse(depo('evrakMali_' + ANAHTAR) || 'null')); } catch (e) {}
  try { raporGoster(JSON.parse(depo('evrakRapor_' + ANAHTAR) || 'null')); } catch (e) {}

  /* ---------- Önceki ay soruları (kira, banka/kart, araç) ---------- */
  var soruVeri = { donem: '', sorular: [] }, aktifSoru = null;
  try { soruVeri = JSON.parse(depo('evrakSoru_' + ANAHTAR) || 'null') || soruVeri; } catch (e) {}
  function tamamAnahtar(k) { return 'evrakSoruTamam_' + ANAHTAR + '_' + soruVeri.donem + '_' + k; }
  function sorulariCiz() {
    var kart = $('soruKart'), kap = $('sorular'); kap.innerHTML = '';
    var g = (soruVeri.sorular || []).filter(function (q) { return !depo(tamamAnahtar(q.kod)); });
    kart.style.display = g.length ? 'block' : 'none';
    $('soruBaslik').textContent = '3. ' + (soruVeri.donem || 'Önceki ay');
    g.forEach(function (q) {
      var d = document.createElement('div'); d.className = 'soru';
      var p = document.createElement('div'); p.className = 'soruMetin'; p.textContent = q.soru; d.appendChild(p);
      var b = document.createElement('div'); b.className = 'btnler';
      if (q.durum === 'sor') {
        b.appendChild(dugme('Evet', 'btn yesil', function () { cevapla(q, 'Evet'); }));
        b.appendChild(dugme('Hayır', 'btn ikincil', function () { cevapla(q, 'Hayır'); }));
        d.appendChild(b);
      } else {
        var a = document.createElement('div'); a.className = 'ipucu'; a.style.marginTop = '0';
        a.textContent = q.evrak + (q.evrakSayisi ? ' · ✓ ' + q.evrakSayisi + ' evrak eklendi' : ''); d.appendChild(a);
        b.style.marginTop = '8px';
        b.appendChild(dugme('📷 Fotoğraf Çek', 'btn ikincil', function () { aktifTalep = null; aktifSoru = q; canliAc(); }));
        b.appendChild(dugme('🖼️ Galeriden', 'btn ikincil', function () { aktifTalep = null; aktifSoru = q; $('dosya').click(); }));
        d.appendChild(b);
        if (q.evrakSayisi) {
          var t = dugme('✓ Tamam, hepsini gönderdim', 'btn ana', function () { depo(tamamAnahtar(q.kod), '1'); sorulariCiz(); });
          t.style.marginTop = '8px'; t.style.width = '100%'; d.appendChild(t);
        }
      }
      kap.appendChild(d);
    });
  }
  function cevapla(q, cevap) {
    q.durum = cevap === 'Evet' ? 'evet' : 'hayir';
    if (cevap === 'Hayır') soruVeri.sorular = soruVeri.sorular.filter(function (x) { return x !== q; });
    depo('evrakSoru_' + ANAHTAR, JSON.stringify(soruVeri)); sorulariCiz();
    api({ islem: 'cevap', anahtar: ANAHTAR, kod: q.kod, cevap: cevap }).catch(function () {
      // internet yoksa cevabı sonra tekrar dene
      var b = JSON.parse(depo('evrakCevapBekleyen') || '[]'); b.push({ kod: q.kod, cevap: cevap }); depo('evrakCevapBekleyen', JSON.stringify(b));
    });
  }
  function bekleyenCevaplar() {
    var b = []; try { b = JSON.parse(depo('evrakCevapBekleyen') || '[]'); } catch (e) {}
    if (!b.length || !navigator.onLine) return;
    depo('evrakCevapBekleyen', '[]');
    b.forEach(function (x) { api({ islem: 'cevap', anahtar: ANAHTAR, kod: x.kod, cevap: x.cevap }).catch(function () {}); });
  }
  window.addEventListener('online', bekleyenCevaplar); setTimeout(bekleyenCevaplar, 2000);
  function soruEvrakEklendi(kod) {
    (soruVeri.sorular || []).forEach(function (q) { if (q.kod === kod) { q.durum = 'evet'; q.evrakSayisi = (q.evrakSayisi || 0) + 1; } });
    depo('evrakSoru_' + ANAHTAR, JSON.stringify(soruVeri)); sorulariCiz();
  }
  function soruTuru() {
    D.talep = aktifTalep ? aktifTalep.id : ''; D.talepYazi = aktifTalep ? aktifTalep.talep : '';
    D.soru = aktifSoru ? aktifSoru.kod : '';
    if (aktifSoru) D.tur = aktifSoru.tur;
    $('turSec').style.display = aktifSoru ? 'none' : '';
    $('turBaslikYazi').textContent = aktifSoru ? 'Bu evrak: ' + aktifSoru.tur : 'Bu evrakın türü:';
  }
  sorulariCiz();

  /* ---------- Büro talepleri ---------- */
  var talepler = [], aktifTalep = null;
  try { talepler = JSON.parse(depo('evrakTalep_' + ANAHTAR) || '[]'); } catch (e) {}
  function bugunYmd() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  // Bugün evrak eklendiyse ya da evrak hâlâ telefonda sıradaysa istek gösterilmez. Büroya hiç ulaşmadıysa (istek açık kaldıysa) ertesi gün yeniden çıkar.
  var talepEklenen = {};   // depo kapalıysa da bu açılışta hatırlansın
  function talepGitti(id) { return !!talepEklenen[id] || depo('evrakTalepGitti_' + id) === bugunYmd() || (liste || []).some(function (o) { return o.talep === id && o.durum !== 'tamam'; }); }
  function talepleriCiz() {
    var kap = $('talepler'); kap.innerHTML = '';
    var g = talepler.filter(function (t) { return !talepGitti(t.id); });
    $('talepKart').style.display = g.length ? 'block' : 'none';
    g.forEach(function (t) {
      var d = document.createElement('div'); d.className = 'soru';
      var p = document.createElement('div'); p.className = 'soruMetin'; p.textContent = t.talep; d.appendChild(p);
      if (t.sonTarih) { var s2 = document.createElement('div'); s2.className = 'ipucu'; s2.style.margin = '-6px 0 8px'; s2.textContent = 'Son tarih: ' + t.sonTarih; d.appendChild(s2); }
      var b = document.createElement('div'); b.className = 'btnler';
      b.appendChild(dugme('📷 Fotoğraf Çek', 'btn ikincil', function () { aktifSoru = null; aktifTalep = t; canliAc(); }));
      b.appendChild(dugme('🖼️ Galeriden', 'btn ikincil', function () { aktifSoru = null; aktifTalep = t; $('dosya').click(); }));
      d.appendChild(b); kap.appendChild(d);
    });
    tkKontrol();   // açılıştaki tam ekran istek (11-acilis-istegi)
  }
  function talepEvrakEklendi(id) { talepEklenen[id] = 1; depo('evrakTalepGitti_' + id, bugunYmd()); talepleriCiz(); ozet('ok', '✓ İstenen evrak eklendi, büroya gönderiliyor.'); }
  talepleriCiz();

  /* ---------- Personel bildirimi (işe giriş / işten çıkış) ---------- */
  var personelListe = [], pTur = 'GIRIS', pEkler = [], pElle = {}, pOtoKaynak = {}, pOkunan = 0, pUyariOnay = '';
  try { personelListe = JSON.parse(depo('evrakPersonel_' + ANAHTAR) || '[]'); } catch (e) {}
  function bildirimleriCiz() {
    var k = $('bildirimler'); k.innerHTML = '';
    personelListe.forEach(function (b) {
      var d = document.createElement('div'); d.className = 'bld';
      var u = document.createElement('div'); u.innerHTML = '<b></b>'; u.firstChild.textContent = b.ad;
      u.appendChild(document.createTextNode(' · ' + (b.tur === 'İŞE GİRİŞ' ? 'İşe giriş' : 'İşten çıkış') + ' · ' + b.tarih));
      d.appendChild(u);
      var t = document.createElement('div'); t.className = 'ipucu'; t.style.margin = '2px 0 0';
      t.textContent = b.no + ' · gönderildi: ' + b.zaman; d.appendChild(t);
      var du = document.createElement('div'); du.className = 'dur durum ' + (b.durum === 'İşlendi' ? 'ok' : 'bekle');
      du.style.position = 'static'; du.style.background = 'none'; du.style.padding = '0'; du.style.textAlign = 'left';
      du.textContent = b.durum === 'İşlendi' ? '✓ Yapıldı · SGK\'ya bildirildi' : '⏳ Büroya ulaştı, işleniyor';
      d.appendChild(du);
      if (b.bildirge) {
        d.appendChild(dugme('📄 Bildirgeyi indir', 'btn ana', function () { bildirgeIndir(b.no, this); }));
        var pd = document.createElement('div'); pd.className = 'ipucu'; pd.style.margin = '4px 0 0'; pd.textContent = 'Personel dosyasına koymanız için.'; d.appendChild(pd);
      }
      k.appendChild(d);
    });
  }
  function bildirgeIndir(no, btn, islem) {
    var eski = btn.textContent; btn.textContent = 'İndiriliyor…'; btn.disabled = true;
    api({ islem: islem || 'bildirge', anahtar: ANAHTAR, no: no }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'İndirilemedi');
      var bin = atob(c.veri), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: c.tip || 'application/pdf' }));
      var a = document.createElement('a'); a.href = url; a.download = c.ad || (no + '.pdf'); a.target = '_blank';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }).catch(function (e) { alert(e.message || 'İndirilemedi, internetinizi kontrol edin.'); })
      .then(function () { btn.textContent = eski; btn.disabled = false; });
  }
  function pFormAc(tur) {
    pTur = tur; pEkler = []; pElle = {}; pOtoKaynak = {}; pOkunan = 0; pUyariOnay = '';
    ['pAd', 'pTc', 'pTarih', 'pDogum', 'pGorev', 'pUcret', 'pNot'].forEach(function (id) { $(id).value = ''; });
    $('pOkuma').style.display = 'none';
    $('pNeden').value = ''; $('pEkler').innerHTML = ''; $('pHata').style.display = 'none';
    var g = tur === 'GIRIS';
    $('pBaslik').textContent = g ? 'İşe giriş bildirimi' : 'İşten çıkış bildirimi';
    $('pTarihYazi').textContent = g ? 'İşe başlama tarihi *' : 'Son çalışma günü *';
    $('pGirisAlan').style.display = g ? '' : 'none'; $('pCikisAlan').style.display = g ? 'none' : '';
    $('pDogumAlan').style.display = g ? '' : 'none';
    $('pEkYazi').textContent = g ? 'Kimlik fotoğrafı (ön ve arka) · çekince ad, TC ve doğum tarihi kendiliğinden yazılır' : 'İstifa dilekçesi / fesih yazısı (varsa)';
    $('pGonder').style.display = ''; $('pGonder').disabled = false; $('pGonder').textContent = 'Bildirimi Gönder';
    var mk = document.querySelector('#pForm .makbuz'); if (mk) mk.remove();
    $('pForm').classList.add('acik');
  }
  $('girisBtn').onclick = function () { pFormAc('GIRIS'); };
  $('cikisBtn').onclick = function () { pFormAc('CIKIS'); };
  $('pKapat').onclick = function () { $('pForm').classList.remove('acik'); };
  $('pEkKamera').onclick = function () { $('pEkK').click(); };
  $('pEkGaleri').onclick = function () { $('pEkG').click(); };
  $('pEkK').onchange = $('pEkG').onchange = function (e) { pEkAl(e.target.files); e.target.value = ''; };
  function pEkAl(files) {
    Array.prototype.slice.call(files).forEach(function (f) {
      if (pEkler.length >= 6) return;
      var bt = belgeTipi(f);
      if (bt && bt.yasak) { alert(YASAK_MESAJ); return; }
      if (bt) {
        var r = new FileReader(); r.onload = function () { var v = String(r.result).split(',')[1]; pEkler.push({ veri: v, tip: bt.tip, ad: f.name }); pEkCiz(bt.etiket); if (bt.tip === 'application/pdf') kimlikOku(v, bt.tip); }; r.readAsDataURL(f); return;
      }
      var img = new Image();
      img.onload = function () {
        var o = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * o); c.height = Math.round(img.naturalHeight * o);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        var u = c.toDataURL('image/jpeg', 0.88); pEkler.push({ veri: u.split(',')[1], tip: 'image/jpeg' }); pEkCiz(u);
        kimlikOku(u.split(',')[1], 'image/jpeg');
      };
      img.src = URL.createObjectURL(f);
    });
  }
  /* Kimlikten okuma: işe girişte eklenen fotoğraftan ad soyad, TC ve doğum tarihi doldurulur.
     Elle yazılan alana dokunulmaz; alanlar her zaman düzeltilebilir. */
  ['pAd', 'pTc', 'pDogum'].forEach(function (id) { $(id).addEventListener('input', function () { pElle[id] = true; }); });
  function pOkumaYaz(m, renk) { var o = $('pOkuma'); o.textContent = m; o.style.color = renk || ''; o.style.display = m ? 'block' : 'none'; }
  function pDoldur(id, deger, kaynak) {
    if (!deger || pElle[id]) return false;
    var el = $(id);
    if (el.value && !(pOtoKaynak[id] === 'mrz' && kaynak === 'etiket')) return false;
    el.value = deger; pOtoKaynak[id] = kaynak || 'etiket'; return true;
  }
  function kimlikOku(veri, tip) {
    if (pTur !== 'GIRIS' || !navigator.onLine) return;
    var tur = pTur; pOkunan++;
    pOkumaYaz('🔎 Kimlik okunuyor…', '#555');
    api({ islem: 'kimlikOku', anahtar: ANAHTAR, veri: veri, tip: tip }).then(function (c) {
      if (tur !== pTur || !$('pForm').classList.contains('acik')) return;
      pOkunan--;
      var ad = c && c.ok ? [c.ad, c.soyad].filter(Boolean).join(' ') : '';
      var n = 0;
      if (c && c.ok) {
        if (pDoldur('pAd', ad, c.kaynak)) n++;
        if (pDoldur('pTc', c.tc, 'etiket')) n++;
        if (pDoldur('pDogum', c.dogum, 'etiket')) n++;
      }
      var dolu = $('pAd').value && $('pTc').value && $('pDogum').value;
      if (n || (dolu && pOtoKaynak.pAd)) pOkumaYaz('✓ Kimlikten okundu, lütfen kontrol edin. Yanlışsa düzeltebilirsiniz.', '#1b7a1b');
      else if (!pOkunan) pOkumaYaz('Kimlik okunamadı, bilgileri elle yazın.', '#a35b00');
    }).catch(function () {
      pOkunan--; if (!pOkunan && !pOtoKaynak.pAd) pOkumaYaz('Kimlik okunamadı, bilgileri elle yazın.', '#a35b00');
    });
  }
  function pTarihUyarisi(tarih, dogum) {
    if (pTur !== 'GIRIS' || !tarih) return '';
    var gun = function (s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5; };
    var bugun = new Date(), b = Date.UTC(bugun.getFullYear(), bugun.getMonth(), bugun.getDate()) / 864e5;
    var t = gun(tarih), gy = tarih.split('-').reverse().join('.');
    if (dogum && tarih === dogum) return 'İşe başlama tarihi (' + gy + ') doğum tarihiyle aynı.';
    if (dogum && t - gun(dogum) < 14 * 365) return 'İşe başlama tarihi (' + gy + ') doğum tarihine çok yakın.';
    if (b - t > 30) return 'İşe başlama tarihi (' + gy + ') bugünden ' + Math.round(b - t) + ' gün önce.';
    if (t - b > 60) return 'İşe başlama tarihi (' + gy + ') çok ileri bir tarih.';
    return '';
  }
  function pEkCiz(onizleme) {
    var d = document.createElement('div'); d.className = 'k';
    if (/^data:/.test(onizleme)) { var im = document.createElement('img'); im.src = onizleme; d.appendChild(im); } else d.textContent = onizleme;
    $('pEkler').appendChild(d);
  }
  $('pGonder').onclick = function () {
    var h = $('pHata'); h.style.display = 'none';
    var ad = $('pAd').value.trim(), tc = $('pTc').value.replace(/\D/g, ''), tarih = $('pTarih').value, neden = $('pNeden').value;
    var hata = ad.length < 3 ? 'Ad soyad yazın.' : tc.length !== 11 ? 'TC Kimlik No 11 haneli olmalı.' : !tarih ? 'Tarih seçin.'
      : (pTur === 'CIKIS' && !neden) ? 'Çıkış nedenini seçin.' : '';
    if (hata) { h.textContent = hata; h.style.display = 'block'; return; }
    var dogum = pTur === 'GIRIS' ? $('pDogum').value : '';
    var uyari = pTarihUyarisi(tarih, dogum);
    if (uyari && pUyariOnay !== tarih + '|' + dogum) {
      pUyariOnay = tarih + '|' + dogum;
      h.textContent = '⚠️ ' + uyari + ' Lütfen kontrol edin; doğruysa tekrar "Bildirimi Gönder"e basın.'; h.style.display = 'block'; return;
    }
    if (!navigator.onLine) { h.textContent = 'İnternet bağlantısı yok. Bildirim için internet gerekli.'; h.style.display = 'block'; return; }
    var b = $('pGonder'); b.disabled = true; b.textContent = 'Gönderiliyor…';
    api({ islem: 'personel', anahtar: ANAHTAR, tur: pTur, ad: ad, tc: tc, tarih: tarih, dogum: dogum, gorev: $('pGorev').value.trim(),
      ucret: $('pUcret').value.trim(), neden: neden, not: $('pNot').value.trim(), ekler: pEkler })
      .then(function (c) {
        if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
        b.style.display = 'none';
        var m = document.createElement('div'); m.className = 'makbuz';
        m.innerHTML = '✓ Bildiriminiz <b></b>\'de büroya ulaştı.<br>Bildirim no: <b></b>';
        m.getElementsByTagName('b')[0].textContent = c.zaman; m.getElementsByTagName('b')[1].textContent = c.no;
        b.parentNode.appendChild(m);
        personelListe.unshift({ no: c.no, tur: pTur === 'GIRIS' ? 'İŞE GİRİŞ' : 'İŞTEN ÇIKIŞ', ad: ad, tarih: tarih.split('-').reverse().join('.'), zaman: c.zaman, durum: 'Bekliyor', bildirge: false });
        depo('evrakPersonel_' + ANAHTAR, JSON.stringify(personelListe)); bildirimleriCiz();
      })
      .catch(function (e) { h.textContent = e.message || 'Gönderilemedi, tekrar deneyin.'; h.style.display = 'block'; b.disabled = false; b.textContent = 'Bildirimi Gönder'; });
  };
  bildirimleriCiz();

  /* ---------- İş kazası (mükellef bildirir, büro SGK'ya bildirir) ---------- */
  var kazaListe = [], kEkler = [], kTaniklar = [];
  var ISYERI = null; try { ISYERI = JSON.parse(depo('evrakIsyeri_' + ANAHTAR) || 'null'); } catch (e) {}
  function isyeriSatiri() { if (!ISYERI || !ISYERI.unvan) return ''; return 'İşveren: ' + ISYERI.unvan + (ISYERI.sicil ? ' · SGK işyeri sicil no: ' + ISYERI.sicil : ''); }
  try { kazaListe = JSON.parse(depo('evrakKaza_' + ANAHTAR) || '[]'); } catch (e) {}
  function kazalariCiz() {
    var k = $('kazalar'); if (!k) return; k.innerHTML = '';
    kazaListe.forEach(function (b) {
      var d = document.createElement('div'); d.className = 'bld';
      var u = document.createElement('div'); u.innerHTML = '<b></b>'; u.firstChild.textContent = b.ad;
      u.appendChild(document.createTextNode(' · ' + b.tarih + (b.saat ? ' ' + b.saat : ''))); d.appendChild(u);
      var t = document.createElement('div'); t.className = 'ipucu'; t.style.margin = '2px 0 0';
      t.textContent = b.no + (b.hattat ? ' · SGK kayıtlarından eklendi' : ' · gönderildi: ' + b.zaman); d.appendChild(t);
      var ok = b.durum === 'Bildirildi';
      var du = document.createElement('div'); du.className = 'dur durum ' + (ok ? 'ok' : 'bekle');
      du.style.position = 'static'; du.style.background = 'none'; du.style.padding = '0'; du.style.textAlign = 'left';
      du.textContent = ok ? '✓ SGK\'ya bildirildi' : '⏳ Büroya ulaştı · SGK son günü ' + b.sonGun;
      d.appendChild(du);
      if (b.bildirge) d.appendChild(dugme('📄 Bildirgeyi indir', 'btn ana', function () { bildirgeIndir(b.no, this, 'kazaBildirge'); }));
      var tu = document.createElement('div'); tu.className = 'ipucu'; tu.style.margin = '6px 0 2px';
      tu.textContent = b.tutanak ? '✓ İmzalı tutanak büroya ulaştı' + (b.tutanakZaman ? ': ' + b.tutanakZaman : '') : 'Tespit tutanağını indirip imzalatın, imzalı halini yükleyin.';
      if (b.tutanak) tu.style.color = '#1a7f37';
      d.appendChild(tu);
      d.appendChild(dugme('📄 Tutanak PDF indir', 'btn ikincil', function () { kazaTutanakIndir(b, this); }));
      d.appendChild(dugme(b.tutanak ? '📎 Tutanağı yeniden yükle' : '📎 İmzalı tutanağı yükle', 'btn ' + (b.tutanak ? 'ikincil' : 'ana'), function () { kazaTutanakYukle(b, this); }));
      k.appendChild(d);
    });
  }
  /* İş kazası tespit tutanağı (devamsızlık tutanağı düzeninde; T.C. kimlik no yazılmaz) */
  function kazaPersonel(ad) { var r = null; ((PU && PU.liste) || []).forEach(function (p) { if (!r && p.ad === ad) r = p; }); return r || {}; }
  function kazaTutanakTanim(b) {
    var C = '#1f3a5f', bos = ' ', p = kazaPersonel(b.ad);
    var cizgi = { hLineWidth: function () { return 0.6; }, vLineWidth: function () { return 0.6; }, hLineColor: function () { return '#8a99ab'; }, vLineColor: function () { return '#8a99ab'; } };
    function bolum(baslik, satirlar) {
      var body = [[{ text: baslik, colSpan: 2, bold: true, color: '#fff', fillColor: C, fontSize: 10.5, margin: [2, 3, 0, 3] }, {}]];
      satirlar.forEach(function (r) {
        body.push([{ text: r[0], fontSize: 10, color: '#333', margin: [2, 3, 0, 3] },
          { text: r[1] === '' || r[1] == null ? bos : String(r[1]), fontSize: 10.5, bold: !!r[2], margin: [2, 3, 0, 3], fillColor: r[2] ? '#eef3f9' : null }]);
      });
      return { table: { widths: [165, '*'], body: body }, layout: cizgi, margin: [0, 0, 0, 8] };
    }
    function kutu(baslik, satirlar, yuk) {
      return { table: { widths: ['*'], heights: [18, yuk || 46], body: [[{ text: baslik, bold: true, fontSize: 10, color: '#fff', fillColor: C, margin: [2, 3, 0, 3] }], [{ stack: satirlar, margin: [4, 6, 4, 4] }]] }, layout: cizgi };
    }
    function imza(baslik, ad, alt) { return kutu(baslik, [{ text: 'Adı soyadı: ' + (ad || ''), fontSize: 10 }, { text: alt || 'İmza:', fontSize: 10, margin: [0, 14, 0, 0] }]); }
    var firma = (ISYERI && ISYERI.unvan) || ($('firmaAdi').textContent || '').replace(/\s·.*$/, ''), sicil = (ISYERI && ISYERI.sicil) || '';
    var hst = b.hastane === 'Evet' ? 'Evet' + (b.hadi ? ' · ' + b.hadi : '') : (b.hastane || '');
    var kz = [['Kaza tarihi', b.tarih, true], ['Kaza saati', b.saat], ['Kazanın olduğu yer', b.yer], ['Kazanın nasıl olduğu', b.nasil],
      ['Yaralanan yer (vücut)', b.uzuv], ['Sevk edildiği hastane', hst]];
    if (b.rapor) kz.push(['İstirahat raporu', b.rapor + ' gün']);
    var taniklar = String(b.tanik || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
    var icerik = [
      { columns: [
        { width: '*', stack: [{ text: firma, bold: true, fontSize: 12 }, { text: 'SGK işyeri sicil no: ' + (sicil || '..........................................'), fontSize: 9.5, color: '#444', margin: [0, 4, 0, 0] }] },
        { width: 170, table: { widths: [60, '*'], body: [[{ text: 'Kaza no', fontSize: 9.5, color: '#444' }, { text: b.no, fontSize: 9.5, bold: true }], [{ text: 'Tarih', fontSize: 9.5, color: '#444' }, { text: tarihYaz(new Date()), fontSize: 9.5, bold: true }]] }, layout: cizgi }
      ] },
      { canvas: [{ type: 'line', x1: 0, y1: 8, x2: 483, y2: 8, lineWidth: 1.2, lineColor: C }] },
      { text: 'İŞ KAZASI TESPİT TUTANAĞI', fontSize: 16, bold: true, alignment: 'center', color: C, margin: [0, 12, 0, 2] },
      { text: '5510 sayılı Kanun md. 13 ve 6331 sayılı İş Sağlığı ve Güvenliği Kanunu md. 14', fontSize: 9, alignment: 'center', color: '#555', margin: [0, 0, 0, 12] },
      bolum('KAZALI PERSONEL', [['Adı soyadı', b.ad, true], ['Görevi', p.gorev || ''], ['İşe giriş tarihi', p.giris || '']]),
      bolum('KAZA BİLGİLERİ', kz),
      { text: 'Yukarıda bilgileri yazılı personel, belirtilen tarih ve saatte işyerinde yukarıda anlatıldığı şekilde iş kazası geçirmiştir. Olay yerinde durum tespit edilerek işbu tutanak tanıkların huzurunda birlikte düzenlenmiş ve imza altına alınmıştır.', fontSize: 10.5, margin: [0, 2, 0, 8], lineHeight: 1.2 }
    ];
    if (!taniklar.length) taniklar = ['', ''];
    for (var i = 0; i < taniklar.length; i += 3) {
      var sat = [];
      for (var j = i; j < i + 3; j++) sat.push(j < taniklar.length ? imza('TANIK ' + (j + 1), taniklar[j]) : { text: '' });
      icerik.push({ columns: sat, columnGap: 10, margin: [0, 0, 0, 8], unbreakable: true });
    }
    icerik.push({ columns: [imza('KAZALI PERSONEL', b.ad), imza('İŞVEREN / VEKİLİ', '', 'Kaşe, imza:')], columnGap: 12, margin: [0, 4, 0, 0], unbreakable: true });
    return { pageSize: 'A4', pageMargins: [56, 34, 56, 40], defaultStyle: { fontSize: 10.5, color: '#111' }, content: icerik,
      footer: function () { return { text: 'Bu tutanak iki nüsha düzenlenir; imzalı nüsha büroya yüklenir, bir nüshası personel özlük dosyasında saklanır.', fontSize: 8.5, color: '#666', alignment: 'center', margin: [0, 14, 0, 0] }; } };
  }
  function kazaTutanakIndir(b, btn) {
    var eski = btn ? btn.textContent : ''; if (btn) { btn.disabled = true; btn.textContent = 'Hazırlanıyor…'; }
    pdfMakeYukle().then(function () {
      return new Promise(function (ok) { window.pdfMake.createPdf(kazaTutanakTanim(b)).getBlob(ok); });
    }).then(function (blob) {
      if (btn) { btn.disabled = false; btn.textContent = eski; }
      izinPdfGoster(new File([blob], 'İş Kazası Tespit Tutanağı - ' + b.ad + ' - ' + b.tarih + '.pdf', { type: 'application/pdf' }));
    }).catch(function (e) { if (btn) { btn.disabled = false; btn.textContent = eski; } alert(e.message || 'Tutanak hazırlanamadı.'); });
  }
  function kazaTutanakYukle(b, btn) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.style.display = 'none'; document.body.appendChild(inp);
    inp.onchange = function () {
      var f = inp.files && inp.files[0]; inp.remove(); if (!f) return;
      if (!navigator.onLine) { alert('İnternet bağlantısı yok. Yükleme için internet gerekli.'); return; }
      var eski = btn.textContent; btn.disabled = true; btn.textContent = 'Gönderiliyor…';
      dosyaOku(f).then(function (d) { return api({ islem: 'kazaTutanak', anahtar: ANAHTAR, no: b.no, dosya: d }); })
        .then(function (c) {
          if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
          kazaListe.forEach(function (x) { if (x.no === b.no) { x.tutanak = true; x.tutanakZaman = c.zaman; } });
          depo('evrakKaza_' + ANAHTAR, JSON.stringify(kazaListe)); kazalariCiz();
        }).catch(function (e) { btn.disabled = false; btn.textContent = eski; alert(e.message || 'Gönderilemedi, tekrar deneyin.'); });
    };
    inp.click();
  }
  function kBugun() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function kazaFormAc() {
    kEkler = [];
    ['kAd', 'kSaat', 'kYer', 'kNasil', 'kHadi', 'kRapor', 'kTanikAd'].forEach(function (id) { $(id).value = ''; });
    $('kUzuv').value = ''; $('kHastane').value = ''; $('kHadiAlan').style.display = 'none';
    $('kTarih').value = kBugun(); $('kTarih').max = kBugun();
    var ki = isyeriSatiri(); $('kIsyeri').textContent = ki; $('kIsyeri').style.display = ki ? '' : 'none';
    var sel = $('kKisi'); sel.innerHTML = '';
    var o0 = document.createElement('option'); o0.value = ''; o0.textContent = 'Seçin'; sel.appendChild(o0);
    ((PU && PU.liste) || []).forEach(function (p) {
      if (p.cikis) return;
      var o = document.createElement('option'); o.value = p.ad; o.textContent = p.ad; sel.appendChild(o);
    });
    var oy = document.createElement('option'); oy.value = '__yeni'; oy.textContent = '➕ Listede olmayan personel'; sel.appendChild(oy);
    $('kAdAlan').style.display = sel.options.length === 2 ? '' : 'none';
    if (sel.options.length === 2) sel.value = '__yeni';
    kTaniklar = []; kTanikSecCiz();
    $('kEkler').innerHTML = ''; $('kHata').style.display = 'none';
    $('kGonder').style.display = ''; $('kGonder').disabled = false; $('kGonder').textContent = 'Bildir';
    var mk = document.querySelector('#kForm .makbuz'); if (mk) mk.remove();
    $('kForm').classList.add('acik');
  }
  $('kazaBtn').onclick = kazaFormAc;
  $('kKapat').onclick = function () { $('kForm').classList.remove('acik'); };
  $('kKisi').onchange = function () { $('kAdAlan').style.display = this.value === '__yeni' ? '' : 'none'; kTanikSecCiz(); };
  function kKazali() { var v = $('kKisi').value; return v === '__yeni' ? '' : v; }
  function kTanikSecCiz() {   // tanık seçici: personel listesi, kazalı ve eklenenler hariç
    var sel = $('kTanikSec'), kz = kKazali(); sel.innerHTML = '';
    var o0 = document.createElement('option'); o0.value = ''; o0.textContent = 'Personelden seçin'; sel.appendChild(o0);
    ((PU && PU.liste) || []).forEach(function (p) {
      if (p.cikis || p.ad === kz || kTaniklar.indexOf(p.ad) >= 0) return;
      var o = document.createElement('option'); o.value = p.ad; o.textContent = p.ad; sel.appendChild(o);
    });
    var oy = document.createElement('option'); oy.value = '__yeni'; oy.textContent = '➕ Listede olmayan kişi'; sel.appendChild(oy);
    $('kTanikAd').style.display = 'none'; $('kTanikAd').value = '';
    if (kz && kTaniklar.indexOf(kz) >= 0) { kTaniklar = kTaniklar.filter(function (x) { return x !== kz; }); }
    kTaniklariCiz();
  }
  function kTaniklariCiz() {
    var k = $('kTaniklar'); k.innerHTML = '';
    kTaniklar.forEach(function (ad, i) {
      var d = document.createElement('div'); d.className = 'kTn';
      var s = document.createElement('span'); s.textContent = (i + 1) + '. ' + ad; d.appendChild(s);
      d.appendChild(dugme('Çıkar', '', function () { kTaniklar.splice(i, 1); kTanikSecCiz(); }));
      k.appendChild(d);
    });
  }
  $('kTanikSec').onchange = function () { var y = this.value === '__yeni'; $('kTanikAd').style.display = y ? '' : 'none'; if (y) $('kTanikAd').focus(); };
  $('kTanikEkle').onclick = function () {
    var v = $('kTanikSec').value, ad = v === '__yeni' ? $('kTanikAd').value.trim().replace(/\s+/g, ' ') : v;
    if (!v) { $('kTanikSec').focus(); return; }
    if (ad.length < 3) { $('kTanikAd').focus(); return; }
    if (ad === kKazali()) { alert('Kazalı personel tanık olarak eklenemez.'); return; }
    if (kTaniklar.indexOf(ad) < 0 && kTaniklar.length < 10) kTaniklar.push(ad);
    kTanikSecCiz();
  };
  $('kHastane').onchange = function () { $('kHadiAlan').style.display = this.value === 'Evet' ? '' : 'none'; };
  $('kEkKamera').onclick = function () { $('kEkK').click(); };
  $('kEkGaleri').onclick = function () { $('kEkG').click(); };
  $('kEkK').onchange = $('kEkG').onchange = function (e) { kEkAl(e.target.files); e.target.value = ''; };
  function kEkCiz(onizleme) {
    var d = document.createElement('div'); d.className = 'k';
    if (/^data:/.test(onizleme)) { var im = document.createElement('img'); im.src = onizleme; d.appendChild(im); } else d.textContent = onizleme;
    $('kEkler').appendChild(d);
  }
  function kEkAl(files) {
    Array.prototype.slice.call(files).forEach(function (f) {
      if (kEkler.length >= 8) return;
      var bt = belgeTipi(f);
      if (bt && bt.yasak) { alert(YASAK_MESAJ); return; }
      if (bt) {
        var r = new FileReader(); r.onload = function () { kEkler.push({ veri: String(r.result).split(',')[1], tip: bt.tip, ad: f.name }); kEkCiz(bt.etiket); }; r.readAsDataURL(f); return;
      }
      var img = new Image();
      img.onload = function () {
        var o = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * o); c.height = Math.round(img.naturalHeight * o);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        var u = c.toDataURL('image/jpeg', 0.88); kEkler.push({ veri: u.split(',')[1], tip: 'image/jpeg' }); kEkCiz(u);
      };
      img.src = URL.createObjectURL(f);
    });
  }
  $('kGonder').onclick = function () {
    var h = $('kHata'); h.style.display = 'none';
    if ($('kTanikSec').value && ($('kTanikSec').value !== '__yeni' || $('kTanikAd').value.trim().length >= 3)) $('kTanikEkle').onclick();   // seçilip Ekle'ye basılmamış tanık
    var kisi = $('kKisi').value, ad = kisi === '__yeni' ? $('kAd').value.trim() : kisi;
    var g = { islem: 'isKazasi', anahtar: ANAHTAR, ad: ad, tarih: $('kTarih').value, saat: $('kSaat').value, yer: $('kYer').value.trim(),
      nasil: $('kNasil').value.trim(), uzuv: $('kUzuv').value, hastane: $('kHastane').value, hastaneAdi: $('kHadi').value.trim(),
      rapor: $('kRapor').value.replace(/\D/g, ''), tanik: kTaniklar.join(', '), ekler: kEkler };
    var hata = !kisi ? 'Personeli seçin.' : ad.length < 3 ? 'Ad soyad yazın.' : !g.tarih ? 'Kaza tarihini seçin.' : g.tarih > kBugun() ? 'Kaza tarihi bugünden ileri olamaz.'
      : !g.saat ? 'Kaza saatini yazın.' : g.yer.length < 2 ? 'Kazanın olduğu yeri yazın.' : g.nasil.length < 5 ? 'Kazanın nasıl olduğunu yazın.'
      : !g.uzuv ? 'Yaralanan yeri seçin.' : !g.hastane ? 'Hastaneye gidip gitmediğini seçin.' : '';
    if (hata) { h.textContent = hata; h.style.display = 'block'; return; }
    if (!navigator.onLine) { h.textContent = 'İnternet bağlantısı yok. Bildirim için internet gerekli.'; h.style.display = 'block'; return; }
    var b = $('kGonder'); b.disabled = true; b.textContent = 'Gönderiliyor…';
    api(g).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
      b.style.display = 'none';
      var m = document.createElement('div'); m.className = 'makbuz';
      m.innerHTML = '✓ Bildiriminiz <b></b>\'de büroya ulaştı.<br>Kaza no: <b></b><br>SGK son günü: <b></b><br>Tespit tutanağını imzalatıp kaza kaydından yükleyin.';
      var bb = m.getElementsByTagName('b'); bb[0].textContent = c.zaman; bb[1].textContent = c.no; bb[2].textContent = c.sonGun;
      var yk = { no: c.no, ad: ad, tarih: g.tarih.split('-').reverse().join('.'), saat: g.saat, zaman: c.zaman, sonGun: c.sonGun, durum: 'Bekliyor', bildirge: false,
        yer: g.yer, nasil: g.nasil, uzuv: g.uzuv, hastane: g.hastane, hadi: g.hastaneAdi, rapor: g.rapor, tanik: g.tanik, tutanak: false };
      m.appendChild(dugme('📄 Tutanak PDF indir', 'btn ana', function () { kazaTutanakIndir(yk, this); }));
      b.parentNode.appendChild(m);
      kazaListe.unshift(yk);
      depo('evrakKaza_' + ANAHTAR, JSON.stringify(kazaListe)); kazalariCiz();
      kazaTutanakIndir(yk);
    }).catch(function (e) { h.textContent = e.message || 'Gönderilemedi, tekrar deneyin.'; h.style.display = 'block'; b.disabled = false; b.textContent = 'Bildir'; });
  };
  kazalariCiz();

  /* ---------- Fatura talebi (mükellef → büro: "şu faturayı kesin") ---------- */
  var faturaVeri = { liste: [], alicilar: [] }, fEkler = [], fAraSon = '';
  try { faturaVeri = JSON.parse(depo('evrakFatura_' + ANAHTAR) || 'null') || faturaVeri; } catch (e) {}
  function tutarOku(x) { var s = String(x || '').replace(/[^\d.,]/g, ''); if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return Number(s); }
  function faturalariCiz() {
    var k = $('faturalar'); k.innerHTML = '';
    (faturaVeri.liste || []).forEach(function (f) {
      var d = document.createElement('div'); d.className = 'bld';
      var u = document.createElement('div'); u.innerHTML = '<b></b>'; u.firstChild.textContent = f.ad || f.vkn;
      u.appendChild(document.createTextNode(' · ' + tl(f.tutar) + ' (' + (f.dahil ? 'KDV dahil' : 'KDV hariç') + ')'));
      d.appendChild(u);
      var t = document.createElement('div'); t.className = 'ipucu'; t.style.margin = '2px 0 0';
      t.textContent = f.no + ' · gönderildi: ' + f.zaman; d.appendChild(t);
      var du = document.createElement('div'); du.className = 'dur durum ' + (f.durum === 'Kesildi' ? 'ok' : 'bekle');
      du.style.position = 'static'; du.style.background = 'none'; du.style.padding = '0'; du.style.textAlign = 'left';
      du.textContent = f.durum === 'Kesildi' ? '✓ Fatura kesildi' : '⏳ Büroya ulaştı, bekliyor';
      d.appendChild(du);
      if (f.pdf) d.appendChild(dugme('📄 Faturayı indir', 'btn ana', function () { faturaIndir(f.no, this); }));
      k.appendChild(d);
    });
  }
  function faturaIndir(no, btn) {
    var eski = btn.textContent; btn.textContent = 'İndiriliyor…'; btn.disabled = true;
    api({ islem: 'faturaPdf', anahtar: ANAHTAR, no: no }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'İndirilemedi');
      var bin = atob(c.veri), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: c.tip || 'application/pdf' }));
      var a = document.createElement('a'); a.href = url; a.download = c.ad || (no + '.pdf'); a.target = '_blank';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }).catch(function (e) { alert(e.message || 'İndirilemedi, internetinizi kontrol edin.'); })
      .then(function () { btn.textContent = eski; btn.disabled = false; });
  }
  function fFormAc() {
    fEkler = []; fAraSon = '';
    ['fVkn', 'fAd', 'fTutar'].forEach(function (id) { $(id).value = ''; });
    $('fDahil').checked = false; $('fEkler').innerHTML = ''; $('fHata').style.display = 'none'; $('fAlici').textContent = '';
    $('fGonder').style.display = ''; $('fGonder').disabled = false; $('fGonder').textContent = 'Talebi Gönder';
    var mk = document.querySelector('#fForm .makbuz'); if (mk) mk.remove();
    $('fForm').classList.add('acik');
  }
  $('faturaBtn').onclick = fFormAc;
  $('fKapat').onclick = function () { $('fForm').classList.remove('acik'); };
  $('fVkn').oninput = function () {
    var v = this.value.replace(/\D/g, ''); if (v !== this.value) this.value = v;
    if (v.length < 10) { $('fAlici').textContent = ''; return; }
    if (v === fAraSon) return; fAraSon = v;
    var bil = (faturaVeri.alicilar || []).filter(function (a) { return a.vkn === v; })[0];
    if (bil) { $('fAd').value = bil.ad; $('fAlici').textContent = '✓ ' + bil.ad; return; }
    if (!navigator.onLine) return;
    api({ islem: 'aliciBul', anahtar: ANAHTAR, vkn: v }).then(function (c) {
      if ($('fVkn').value !== v || !c || !c.ok || !c.ad) return;
      if (!$('fAd').value.trim()) $('fAd').value = c.ad;
      $('fAlici').textContent = '✓ ' + c.ad;
    }).catch(function () {});
  };
  $('fEkKamera').onclick = function () { $('fEkK').click(); };
  $('fEkGaleri').onclick = function () { $('fEkG').click(); };
  $('fEkK').onchange = $('fEkG').onchange = function (e) { fEkAl(e.target.files); e.target.value = ''; };
  function fEkAl(files) {
    Array.prototype.slice.call(files).forEach(function (f) {
      if (fEkler.length >= 4) return;
      var bt = belgeTipi(f);
      if (bt && bt.yasak) { alert(YASAK_MESAJ); return; }
      if (bt) {
        var r = new FileReader(); r.onload = function () { fEkler.push({ veri: String(r.result).split(',')[1], tip: bt.tip, ad: f.name }); fEkCiz(bt.etiket); }; r.readAsDataURL(f); return;
      }
      var img = new Image();
      img.onload = function () {
        var o = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * o); c.height = Math.round(img.naturalHeight * o);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        var u = c.toDataURL('image/jpeg', 0.88); fEkler.push({ veri: u.split(',')[1], tip: 'image/jpeg' }); fEkCiz(u);
      };
      img.src = URL.createObjectURL(f);
    });
  }
  function fEkCiz(onizleme) {
    var d = document.createElement('div'); d.className = 'k';
    if (/^data:/.test(onizleme)) { var im = document.createElement('img'); im.src = onizleme; d.appendChild(im); } else d.textContent = onizleme;
    $('fEkler').appendChild(d);
  }
  $('fGonder').onclick = function () {
    var h = $('fHata'); h.style.display = 'none';
    var vkn = $('fVkn').value.replace(/\D/g, ''), ad = $('fAd').value.trim(), tutar = tutarOku($('fTutar').value), dahil = $('fDahil').checked;
    var hata = !(vkn.length === 10 || vkn.length === 11) ? 'Alıcının vergi no (10 hane) veya TC kimlik no (11 hane) yazın.' : !(tutar > 0) ? 'Fatura tutarını yazın.' : '';
    if (hata) { h.textContent = hata; h.style.display = 'block'; return; }
    if (!navigator.onLine) { h.textContent = 'İnternet bağlantısı yok. Talep için internet gerekli.'; h.style.display = 'block'; return; }
    var b = $('fGonder'); b.disabled = true; b.textContent = 'Gönderiliyor…';
    api({ islem: 'faturaTalep', anahtar: ANAHTAR, vkn: vkn, ad: ad, tutar: tutar, dahil: dahil, ekler: fEkler })
      .then(function (c) {
        if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
        b.style.display = 'none';
        var m = document.createElement('div'); m.className = 'makbuz';
        m.innerHTML = '✓ Fatura talebiniz <b></b>\'de büroya ulaştı.<br>Talep no: <b></b><br><b></b>';
        var bb = m.getElementsByTagName('b'); bb[0].textContent = c.zaman; bb[1].textContent = c.no; bb[2].textContent = tl(c.tutar) + ' · ' + (dahil ? 'KDV dahil' : 'KDV hariç');
        b.parentNode.appendChild(m);
        faturaVeri.liste = [{ no: c.no, vkn: vkn, ad: ad, tutar: c.tutar, dahil: dahil, zaman: c.zaman, durum: 'Bekliyor', pdf: false }].concat(faturaVeri.liste || []);
        if (ad && !(faturaVeri.alicilar || []).some(function (a) { return a.vkn === vkn; })) (faturaVeri.alicilar = faturaVeri.alicilar || []).push({ vkn: vkn, ad: ad });
        depo('evrakFatura_' + ANAHTAR, JSON.stringify(faturaVeri)); faturalariCiz();
      })
      .catch(function (e) { h.textContent = e.message || 'Gönderilemedi, tekrar deneyin.'; h.style.display = 'block'; b.disabled = false; b.textContent = 'Talebi Gönder'; });
  };
  faturalariCiz();

  /* ---------- İade / tecil takibi (salt okunur) ----------
     Büro panelindeki İade Takibi kayıtları; firmanın kendi iadeleri, aşamalar ve tarihleri.
     Kayıt yoksa kart görünmez. İK linkine sunucu veri göndermez. */
  var iadeVeri = [];
  try { iadeVeri = JSON.parse(depo('evrakIade_' + ANAHTAR) || '[]') || []; } catch (e) {}
  var IADE_TUR_AD = { 'İade': 'KDV iadesi', 'Tecil': 'Tecil-terkin', 'Tecil + İade': 'Tecil-terkin + KDV iadesi' };
  var IADE_AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  function iadeDonemAd(d) { var p = String(d || '').split('-'); return p.length === 2 ? IADE_AYLAR[Number(p[1]) - 1] + ' ' + p[0] : String(d || ''); }
  function iadeleriCiz() {
    var kart = $('iadeKart'), k = $('iadeler'); if (!kart || !k) return;
    k.innerHTML = '';
    kart.style.display = iadeVeri && iadeVeri.length ? 'block' : 'none';
    (iadeVeri || []).forEach(function (r) {
      var d = document.createElement('div'); d.className = 'bld';
      var u = document.createElement('div'); u.innerHTML = '<b></b>';
      u.firstChild.textContent = iadeDonemAd(r.donem) + ' dönemi';
      u.appendChild(document.createTextNode(' · ' + (IADE_TUR_AD[r.tur] || 'Süreç başladı')));
      d.appendChild(u);
      var yapilan = (r.asamalar || []).filter(function (a) { return a.tarih; }).length, top = (r.asamalar || []).length;
      var du = document.createElement('div'); du.className = 'dur durum ' + (r.durum === 'Tamamlandı' ? 'ok' : 'bekle');
      du.style.position = 'static'; du.style.background = 'none'; du.style.padding = '0'; du.style.textAlign = 'left';
      du.textContent = r.durum === 'Tamamlandı' ? '✓ Tamamlandı' : '⏳ Devam ediyor' + (r.tur ? ' · ' + yapilan + '/' + top + ' aşama' : '');
      d.appendChild(du);
      [['İade tutarı', r.iadeTutar], ['Tecil-terkin tutarı', r.tecilTutar]].forEach(function (x) {
        if (!x[1]) return;
        var t = document.createElement('div'); t.className = 'iaTutar';
        t.innerHTML = '<span></span><b></b>'; t.firstChild.textContent = x[0]; t.lastChild.textContent = x[1] + ' ₺';
        d.appendChild(t);
      });
      var l = document.createElement('div'); l.className = 'iaListe';
      (r.asamalar || []).forEach(function (a) {
        var s = document.createElement('div'); s.className = 'iaSt' + (a.tarih ? ' ok' : '');
        s.innerHTML = '<span><i></i></span><small></small>';
        s.firstChild.firstChild.textContent = a.tarih ? '✓' : '';
        s.firstChild.appendChild(document.createTextNode(a.ad));
        s.lastChild.textContent = a.tarih || 'bekliyor';
        l.appendChild(s);
        var ds = r.dosyalar || {};
        if (a.k === 'gumruk') {
          (ds.gumruk || []).forEach(function (x) { l.appendChild(iadeDosyaSatir(r, x, '✓ ')); });
          if (r.durum !== 'Tamamlandı' && r.no) {
            var b = dugme('📎 Gümrük beyannamesi yükle', 'btn ikincil iaYukBtn', function () { iadeBelgeSec(r, this); });
            l.appendChild(b);
          }
        }
        if (a.k === 'eksik' && a.tarih && r.sure && r.sure.son) l.appendChild(iadeSureSatir(r.sure));
        if (a.k === 'makbuz') (ds.makbuz || []).forEach(function (x) { l.appendChild(iadeDosyaSatir(r, x, '🧾 ')); });
      });
      if (!r.tur) {
        var n = document.createElement('div'); n.className = 'ipucu'; n.style.margin = '4px 0 0';
        n.textContent = 'Büro süreci başlattı; aşamalar belli olunca burada görünür.'; l.appendChild(n);
      }
      d.appendChild(l);
      k.appendChild(d);
    });
  }
  /* Eksik yazıya cevap süresi: "Yazıya cevap verildi" tiki atılana kadar geri sayım (sunucu yalnız o zaman gönderir) */
  function iadeSureSatir(su) {
    var p = String(su.son).split('-'), son = new Date(+p[0], +p[1] - 1, +p[2]), b = new Date();
    b = new Date(b.getFullYear(), b.getMonth(), b.getDate());
    var k = Math.round((son - b) / 864e5);
    var d = document.createElement('div');
    d.style.cssText = 'margin:2px 0 6px 26px;font-size:13px;font-weight:600;color:' + (k <= 3 ? '#c62828' : (k <= 7 ? '#e65100' : '#1f3a5f'));
    d.textContent = '⏳ ' + (k > 0 ? 'Cevap için ' + k + ' gün kaldı' : (k === 0 ? 'Cevap için bugün son gün' : 'Cevap süresi geçti')) +
      ' · son gün ' + ('0' + son.getDate()).slice(-2) + '.' + ('0' + (son.getMonth() + 1)).slice(-2) + '.' + son.getFullYear();
    return d;
  }
  function iadeDosyaSatir(r, x, on) {
    var d = document.createElement('button'); d.type = 'button'; d.className = 'iaDosya';
    d.textContent = on + (x.ad || 'Dosya') + (x.z ? ' · ' + x.z.slice(0, 10) : '');
    d.onclick = function () { iadeDosyaIndir(r, x, d); };
    return d;
  }
  function iadeDosyaIndir(r, x, btn) {
    var eski = btn.textContent; btn.disabled = true; btn.textContent = 'İndiriliyor…';
    api({ islem: 'iadeDosya', anahtar: ANAHTAR, no: r.no, id: x.id }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'İndirilemedi');
      var bin = atob(c.veri), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      izinPdfGoster(new File([arr], c.ad || x.ad || 'dosya', { type: c.tip || 'application/octet-stream' }));
    }).catch(function (e) { alert(e.message || 'İndirilemedi, internetinizi kontrol edin.'); })
      .then(function () { btn.textContent = eski; btn.disabled = false; });
  }
  /* Gümrük beyannamesi yalnız belge olarak (kamera yok): PDF, Excel, Word, XML, ZIP */
  function iadeBelgeSec(r, btn) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.style.display = 'none';
    inp.accept = '.pdf,.xls,.xlsx,.csv,.doc,.docx,.xml,.zip,.rar,application/pdf';
    document.body.appendChild(inp);
    inp.onchange = function () {
      var fs = [].slice.call(inp.files || []); inp.remove(); if (!fs.length) return;
      if (!navigator.onLine) { alert('İnternet bağlantısı yok. Yükleme için internet gerekli.'); return; }
      var eski = btn.textContent, n = 0; btn.disabled = true;
      (function sonraki() {
        if (!fs.length) { btn.disabled = false; btn.textContent = eski; depo('evrakIade_' + ANAHTAR, JSON.stringify(iadeVeri)); iadeleriCiz(); return; }
        var f = fs.shift(); n++; btn.textContent = 'Gönderiliyor… (' + n + ')';
        dosyaOku(f).then(function (d) { return api({ islem: 'iadeBelge', anahtar: ANAHTAR, no: r.no, dosya: d }); })
          .then(function (c) {
            if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
            r.dosyalar = r.dosyalar || {}; (r.dosyalar.gumruk = r.dosyalar.gumruk || []).push(c.dosya);
            sonraki();
          }).catch(function (e) { alert((e.message || 'Gönderilemedi') + ' (' + f.name + ')'); fs = []; sonraki(); });
      })();
    };
    inp.click();
  }
  iadeleriCiz();
  /* ---------- BÜRO CARİ HESABIM (yönetici ve muhasebe linki, büronun onayladığı firmalar; İK görmez) ----------
     Açılış cevabı yalnız "cari: true" söyler. Bakiye ve hareketler sekme açılınca sunucudan canlı alınır,
     cihaza yazılmaz; büro ekstreyi düzeltince eski rakam kalmaz. */
  var CARI = depo('evrakCari_' + ANAHTAR) === '1', cariSira = 0;
  function cariDurum(v) { CARI = v; depo('evrakCari_' + ANAHTAR, v ? '1' : ''); if (!v) cariTemizle(); }
  /* "Muhasebe borç ekstreniz yüklendi" bildirimine dokununca (telefonda ya da çanda) bu sekme açılır */
  var CARI_BILDIRIM = 'Muhasebe borç ekstreniz yüklendi', CARI_CEVAP_BILDIRIM = 'Cari sorunuza cevap geldi';
  function cariBildirimi(b) { return b === CARI_BILDIRIM || b === CARI_CEVAP_BILDIRIM; }
  function cariAc() {   // sekme bu linkte açık değilse hiçbir şey yapmaz
    if (gorunurSekmeler().indexOf('sCari') < 0) return false;
    sekmeSec('sCari'); window.scrollTo(0, 0); cariYukle(); return true;
  }
  function cariTemizle() { cariSira++; $('cariIc').textContent = ''; cariNot(''); }
  function cariNot(m) { $('cariNot').textContent = m; $('cariNot').style.display = m ? 'block' : 'none'; }
  function cariYukle() {
    var sira = ++cariSira;
    if (!$('cariIc').firstChild) cariNot('Yükleniyor…');
    api({ islem: 'cari', anahtar: ANAHTAR }).then(function (c) {
      if (sira !== cariSira) return;
      if (!c || !c.ok) throw new Error((c && c.hata) || '');
      if (!c.cari) { $('cariIc').textContent = ''; cariNot('Şu an görüntülenecek ekstre yok.'); return; }
      cariNot(''); cariCiz(c.cari);
    }).catch(function () { if (sira === cariSira) { $('cariIc').textContent = ''; cariNot('Hesap bilgisi alınamadı. İnternetinizi kontrol edip ↻ ile yenileyin.'); } });
  }
  /* ---------- Ödeme dekontu: yüklenir, sunucuda okunur; şartlar tutarsa borç ve ekstre o an düşer ---------- */
  var cariMesaj = null;   // son yüklemenin kart içi mesajı: { ok, bas, yazi }
  function cariDekontSec(dgm) {
    var g = document.createElement('input'); g.type = 'file'; g.accept = 'image/*,application/pdf'; g.id = 'cariDekontGir'; g.style.display = 'none';
    var eski = $('cariDekontGir'); if (eski) eski.remove();
    document.body.appendChild(g);
    g.onchange = function () { var f = g.files && g.files[0]; g.remove(); if (f) cariDekontGonder(f, dgm); };
    g.click();
  }
  function cariDekontGonder(f, dgm) {
    var yazi = dgm.textContent; dgm.disabled = true; dgm.textContent = 'Dekontunuz okunuyor…'; cariSira++;
    dosyaOku(f, 2200).then(function (d) { return api({ islem: 'cariDekont', anahtar: ANAHTAR, dosya: d }); }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
      cariSira++;
      cariMesaj = c.sonuc === 'zaten' ? { ok: true, bas: 'Dekontunuz daha önce işlenmiş', yazi: c.mesaj } : null;
      if (c.cari) cariCiz(c.cari); else cariYukle();
      if (c.sonuc === 'dustu') cariTesekkur(c.tutar, c.kalan);
    }).catch(function (e) {
      dgm.disabled = false; dgm.textContent = yazi;
      var m = String(e && e.message || ''); if (!m || /fetch|Load failed|network|JSON|Unexpected/i.test(m)) m = 'Gönderilemedi, internetinizi kontrol edip tekrar deneyin.';
      var h = $('cariHata'); if (h) { h.textContent = m; h.style.display = 'block'; }
    });
  }
  function cariTesekkur(tutar, kalan) {
    var k = document.createElement('div'); k.className = 'crTsk';
    k.innerHTML = '<div class="ic"><div class="tk">✓</div><div class="m1">Ödemeniz bize ulaştı, kesenize bereket.</div><div class="m2">Rabbim daha çok versin inşallah.</div>' +
      '<div class="tb"><div><span>Ödemeniz</span><b></b></div><div><span></span><b></b></div></div></div>';
    var b = k.querySelectorAll('.tb b'), s = k.querySelectorAll('.tb span');
    b[0].textContent = tl(tutar); s[1].textContent = kalan < 0 ? 'Alacağınız' : 'Kalan borcunuz'; b[1].textContent = tl(Math.abs(kalan));
    function kapat() { k.remove(); }
    k.querySelector('.ic').appendChild(dugme('Tamam', 'btn ana', kapat));
    k.onclick = function (e) { if (e.target === k) kapat(); };
    document.body.appendChild(k); window.scrollTo(0, 0);
  }
  /* ---------- Bilinmeyen kalemi büroya sorma ---------- */
  function cariSorAc(h) {
    var ar = document.createElement('div'); ar.className = 'puTak crSorP';
    ar.innerHTML = '<div class="ic"><div class="bas"><button type="button" aria-label="Kapat">✕</button>Bu kalemi büroya sorun</div><div class="crKal"><div><b></b><small></small></div><b></b></div>' +
      '<textarea maxlength="500"></textarea><div class="ipucu" style="margin:6px 0 12px">Hazır yazıyı olduğu gibi gönderebilir ya da değiştirebilirsiniz.</div></div>';
    var ic = ar.querySelector('.ic'), b = ar.querySelectorAll('.crKal b'), ta = ar.querySelector('textarea'), nt = ar.querySelector('.ipucu');
    b[0].textContent = h.a; ar.querySelector('.crKal small').textContent = h.t; b[1].textContent = tl(h.x);
    ta.value = 'Bu kalem hakkında bilgi alabilir miyim?';
    function kapat() { ar.remove(); }
    ar.querySelector('.bas button').onclick = kapat;
    ar.onclick = function (e) { if (e.target === ar) kapat(); };
    ic.appendChild(dugme('Büroya gönder', 'btn ana', function () {
      var d = this; if (!ta.value.trim()) { nt.textContent = 'Sorunuzu yazın.'; return; }
      d.disabled = true; d.textContent = 'Gönderiliyor…'; cariSira++;
      api({ islem: 'cariSor', anahtar: ANAHTAR, t: h.t, a: h.a, x: h.x, n: h.n, soru: ta.value.trim() }).then(function (c) {
        if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
        cariSira++; kapat(); if (c.cari) cariCiz(c.cari); else cariYukle();
      }).catch(function (e) {
        d.disabled = false; d.textContent = 'Büroya gönder';
        var m = String(e && e.message || ''); nt.textContent = !m || /fetch|Load failed|network|JSON|Unexpected/i.test(m) ? 'Gönderilemedi, internetinizi kontrol edip tekrar deneyin.' : m; nt.style.color = '#b91c1c';
      });
    }));
    document.body.appendChild(ar);
  }
  function cariCiz(v) {
    var ic = $('cariIc'); ic.textContent = '';
    function el(ust, et, sinif, yazi) { var x = document.createElement(et); if (sinif) x.className = sinif; if (yazi !== undefined) x.textContent = yazi; ust.appendChild(x); return x; }
    function durum(b) { return b > 0 ? 'Borç ' + tl(b) : b < 0 ? 'Alacak ' + tl(-b) : 'Borç yok'; }
    var k = el(ic, 'div', 'kart'), b = Number(v.bakiye) || 0;
    el(k, 'p', 'baslik', b > 0 ? 'Büroya borcunuz' : b < 0 ? 'Bürodaki alacağınız' : 'Büroya borcunuz yok');
    el(k, 'div', 'crTop', tl(Math.abs(b)));
    el(k, 'div', 'ipucu', v.tarih + ' tarihli ekstrenize göre');
    var dk = v.dekontlar || [], kutu = function (sinif, bas, yazi) { var x = el(k, 'div', sinif); el(x, 'b', '', bas); el(x, 'span', '', yazi); };
    if (cariMesaj) { kutu('crOk', cariMesaj.bas, cariMesaj.yazi); cariMesaj = null; }
    dk.forEach(function (d) {
      if (d.durum === 'dustu') kutu('crOk', '✓ ' + tl(d.tutar) + ' borcunuzdan düşüldü', 'Kesenize bereket.');
      else if (d.durum === 'olmadi') kutu('crBek', 'Dekontunuz borcunuzdan düşülemedi', 'Bilgi için büromuzu arayabilirsiniz.');
    });
    var bk = dk.filter(function (d) { return d.durum === 'bekliyor'; });
    if (bk.length) kutu('crBek', '⏳ ' + (bk.length > 1 ? bk.length + ' dekontunuz' : 'Dekontunuz') + ' büro onayında', 'Dekontunuz bize ulaştı, kesenize bereket. ' + (bk[bk.length - 1].tutarsiz ? 'Tutarı net okunamadı, büro bakıp borcunuzdan düşecek.' : 'Büro bakıp borcunuzdan düşecek.'));
    var var_ = dk.some(function (d) { return d.durum !== 'olmadi'; });
    k.appendChild(dugme(var_ ? '+ Başka dekont yükle' : '📤 Ödeme dekontu yükle', var_ ? 'crIki' : 'btn ana crYuk', function () { cariDekontSec(this); }));
    var hk0 = el(k, 'div', 'crHata'); hk0.id = 'cariHata';
    if (v.hareket && v.hareket.length) {
      k = el(ic, 'div', 'kart'); el(k, 'p', 'baslik', 'Hareketler').style.marginBottom = '2px'; el(k, 'div', 'ipucu', 'Bilmediğiniz kalemin yanındaki ? ile büroya sorun.').style.margin = '0 0 4px';
      var hk = el(k, 'div'), hepsi = el(k, 'div');
      v.hareket.forEach(function (h, i) {
        var yer = i < 10 ? hk : hepsi, s = el(yer, 'div', 'crSat' + (h.d ? ' yeniS' : '')), l = el(s, 'div'), r = el(s, 'div', 'sag');
        el(l, 'b', '', h.a); el(l, 'small', '', h.t);
        el(r, 'b', h.x < 0 ? 'odeme' : '', tl(h.x)); el(r, 'small', '', h.k < 0 ? 'Alacak ' + tl(-h.k) : 'Bakiye ' + tl(h.k));
        var bek = h.s && !h.s.cevap, sb = dugme('?', 'crSor' + (bek ? ' on' : ''), function () { if (!bek) cariSorAc(h); }); sb.setAttribute('aria-label', h.a + ' kalemini büroya sor'); s.appendChild(sb);
        if (h.s) {
          var c = el(yer, 'div', 'crCev ' + (h.s.cevap ? 'ok' : 'bek')); el(c, 'small', '', h.s.cevap ? '✓ Büronun cevabı' : '⏳ Sorunuz büroya iletildi'); el(c, 'span', '', h.s.cevap || h.s.soru);
        }
      });
      if (v.hareket.length > 10) {
        hepsi.style.display = 'none';
        k.appendChild(dugme('Tüm hareketler (' + v.hareket.length + ')', 'btn ikincil', function () { hepsi.style.display = 'block'; this.style.display = 'none'; }));
      }
    }
    k = el(ic, 'div', 'kart'); el(k, 'p', 'baslik', 'Ekstreler');
    v.ekstre.forEach(function (e) {
      var s = el(k, 'div', 'blg'), a = el(s, 'div', 'bAd', e.tarih + ' ekstresi'); el(a, 'small', '', durum(Number(e.bakiye) || 0));
      s.appendChild(dugme('📄 PDF aç', '', function () {
        var d = this, eski = d.textContent; d.disabled = true; d.textContent = 'Açılıyor…';
        api({ islem: 'cariPdf', anahtar: ANAHTAR, no: e.no }).then(function (c) {
          if (!c || !c.ok) throw new Error((c && c.hata) || 'Açılamadı');
          var bin = atob(c.veri), arr = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          izinPdfGoster(new File([arr], c.ad || 'Hesap Ekstresi.pdf', { type: 'application/pdf' }));
        }).catch(function (x) { alert(x.message || 'Açılamadı, internetinizi kontrol edin.'); }).then(function () { d.disabled = false; d.textContent = eski; });
      }));
    });
  }

  /* ---------- TAHAKKUK (yalnız yönetici linki): ayın ödemeleri, tahakkuk PDF, dekont yükle ---------- */
  var AY_AD = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  var dekontNo = '', dekontGidiyor = false;
  var VADE_NOTU = 'Vadesi geçti, ödeme yapmadan önce güncel tutarı öğreniniz.';
  function b64Indir(c, varsayilan) {
    var bin = atob(c.veri), arr = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    var url = URL.createObjectURL(new Blob([arr], { type: c.tip || 'application/pdf' }));
    var a = document.createElement('a'); a.href = url; a.download = c.ad || varsayilan; a.target = '_blank';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  /* "Bürodan bilgi" kartı: e-haciz (yalnız yönetici linkine gelir), karşıt inceleme, yoklama. Büro "Tamam" diyene kadar durur. */
  var BB_AD = { haciz: '🔒 E-haciz', karsit: '🔍 Karşıt inceleme', yoklama: '📋 Yoklama' }, BB_BILDIRIM = 'Bürodan önemli bilgi';
  function buroBilgileri() { return (TAH || []).filter(function (t) { return BB_AD[t.sinif]; }); }
  function buroBilgiCiz() {
    var l = buroBilgileri(), k = $('blgListe'), yeni = l.filter(function (t) { return t.durum === 'Bekliyor'; }).length; k.textContent = '';
    $('blgKart').style.display = l.length ? 'block' : 'none'; $('blgKart').classList.toggle('yeni', yeni > 0);
    $('blgBaslik').textContent = '📨 Bürodan bilgi' + (yeni ? ' (' + yeni + ')' : '');
    l.sort(function (a, b) { return (a.durum === 'Bekliyor' ? 0 : 1) - (b.durum === 'Bekliyor' ? 0 : 1); }).forEach(function (t) {
      var d = document.createElement('div'); d.className = 'bbS';
      function el(sinif, yazi, ust) { var x = document.createElement('div'); x.className = sinif; x.textContent = yazi || ''; (ust || d).appendChild(x); return x; }
      var u = el('ust'), b = document.createElement('b'), z = document.createElement('span'); b.textContent = BB_AD[t.sinif]; z.textContent = t.gonderildi || ''; u.appendChild(b); u.appendChild(z);
      el('mt', t.aciklama);
      if (t.durum !== 'Bekliyor') el('ok', '✓ Okundu · ' + (t.dekontZaman || 'büroya iletildi'));
      else {
        if (t.sonGun && t.kalan !== null) el('sg', 'Son gün ' + t.sonGun + (t.kalan < 0 ? ' · geçti' : t.kalan === 0 ? ' · bugün' : ' · ' + t.kalan + ' gün kaldı'));
        d.appendChild(dugme('✓ Okudum', 'btn ana', function () { tebligatOkudum(t.no, this); }));
      }
      k.appendChild(d);
    });
  }
  function buroBilgiAc() {   // telefon bildirimi ya da çan: Tahakkuk sekmesindeki karta iner
    if (!buroBilgileri().length || gorunurSekmeler().indexOf('sTahakkuk') < 0) return false;
    sekmeSec('sTahakkuk'); window.scrollTo(0, 0); return true;
  }
  /* Dokununca bölüm açan bildirimler: başlığa göre açan işlev, yoksa null */
  function bildirimBolumu(b) { return cariBildirimi(b) ? cariAc : b === BB_BILDIRIM ? buroBilgiAc : b === DEKONT_BILDIRIM ? tahakkukAc : b === TK_BILDIRIM ? tkBildirimAc : null; }
  /* Son günü geçip dekontu gelmeyen tahakkuk hatırlatması (sunucu: dosya 25, aynı başlık) */
  var DEKONT_BILDIRIM = '📎 Ödeme dekontunuzu bekliyoruz';
  function tahakkukAc() {
    if (gorunurSekmeler().indexOf('sTahakkuk') < 0) return false;
    sekmeSec('sTahakkuk'); window.scrollTo(0, 0); return true;
  }
  function tahakkukCiz() {
    var k = $('tahListe'); k.innerHTML = ''; buroBilgiCiz();
    if (!TAH) { sekmeDurumu(); return; }
    var liste = TAH.filter(function (t) { return !BB_AD[t.sinif]; });
    if (!liste.length) { var b = document.createElement('div'); b.className = 'ipucu'; b.textContent = 'Şu an bekleyen tahakkuk yok. Büro tahakkukları ekleyince burada görünür.'; k.appendChild(b); }
    var ay = -1, bekleyen = 0;
    liste.forEach(function (t) {
      if (t.ay && t.ay !== ay) { ay = t.ay; var h = document.createElement('div'); h.className = 'thAy'; h.textContent = AY_AD[ay - 1] + ' ödemeleriniz'; k.appendChild(h); }
      var bilgi = !!t.bilgi, odendi = t.durum === 'Ödendi' || t.durum === 'Okundu'; if (!odendi) bekleyen++;
      var d = document.createElement('div'); d.className = 'th';
      var u = document.createElement('div'); u.className = 'ust';
      var sol = document.createElement('span'); sol.textContent = (bilgi ? '📨 ' : '') + t.tur + (t.donem ? ' · ' + t.donem : '');
      var sag = document.createElement('b'); sag.textContent = bilgi ? 'Bilgi' : tl(t.tutar);
      u.appendChild(sol); u.appendChild(sag); d.appendChild(u);
      var a = document.createElement('div'), kal = t.kalan;
      if (odendi) { a.className = 'alt odendi'; a.textContent = bilgi ? '✓ Okundu · ' + (t.dekontZaman || 'onaylandı') : '✓ Ödendi · dekont ' + (t.dekontZaman || 'yüklendi'); }
      else if (bilgi) { a.className = 'alt'; a.textContent = 'Bilgilendirme amaçlı tebligat. Ödeme gerekmez.'; }
      else {
        a.className = 'alt' + (kal !== null && kal < 0 ? ' gecti' : kal !== null && kal <= 3 ? ' yakin' : '');
        a.textContent = 'Son gün ' + t.sonGun + (kal === null ? '' : kal < 0 ? ' · ' + (-kal) + ' gün geçti' : kal === 0 ? ' · bugün' : ' · ' + kal + ' gün kaldı');
      }
      d.appendChild(a);
      if (t.aciklama && !odendi) { var ac = document.createElement('div'); ac.className = 'not'; ac.textContent = t.aciklama; d.appendChild(ac); }
      if (!odendi && !bilgi && kal !== null && kal < 0) { var vn = document.createElement('div'); vn.className = 'not'; vn.textContent = VADE_NOTU; d.appendChild(vn); }
      var dg = document.createElement('div'); dg.className = 'dg';
      if (t.pdf) dg.appendChild(dugme('📄 Tahakkuk', 'btn ikincil', function () { tahakkukIndir(t.no, this); }));
      if (!odendi && bilgi) dg.appendChild(dugme('✓ Okudum, tebellüğ ettim', 'btn ana', function () { tebligatOkudum(t.no, this); }));
      else if (!odendi) dg.appendChild(dugme('📤 Dekont yükle', 'btn ana', function () { dekontNo = t.no; $('dekontSec').click(); }));
      if (dg.childNodes.length) { if (dg.childNodes.length === 1) dg.style.gridTemplateColumns = '1fr'; d.appendChild(dg); }
      k.appendChild(d);
    });
    $('tahBaslik').textContent = bekleyen ? 'Ödemeleriniz (' + bekleyen + ' bekliyor)' : 'Ödemeleriniz';
    sekmeDurumu();
  }
  function tebligatOkudum(no, btn) {
    if (!navigator.onLine) { alert('İnternet bağlantısı yok.'); return; }
    var eski = btn.textContent; btn.textContent = 'Gönderiliyor…'; btn.disabled = true;
    api({ islem: 'tebligatOkudum', anahtar: ANAHTAR, no: no }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
      (TAH || []).forEach(function (t) { if (t.no === no) { t.durum = 'Okundu'; t.dekontZaman = c.zaman; } });
      depo('evrakTah_' + ANAHTAR, JSON.stringify(TAH)); tahakkukCiz();
      ozet('ok', '✓ Okuduğunuz ' + c.zaman + '\'de büroya iletildi.');
    }).catch(function (e) { alert(e.message || 'Gönderilemedi, tekrar deneyin.'); btn.textContent = eski; btn.disabled = false; });
  }
  function tahakkukIndir(no, btn) {
    var eski = btn.textContent; btn.textContent = 'Açılıyor…'; btn.disabled = true;
    api({ islem: 'tahakkukPdf', anahtar: ANAHTAR, no: no }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'Açılamadı');
      b64Indir(c, no + '.pdf');
    }).catch(function (e) { alert(e.message || 'Açılamadı, internetinizi kontrol edin.'); })
      .then(function () { btn.textContent = eski; btn.disabled = false; });
  }
  /* PDF ve Excel (xlsx, xls, csv) olduğu gibi gönderilir; resim değilse { tip, etiket } döner */
  // Resim (jpeg/png/heic/heif/webp) → null: küçültülüp JPEG gider. Program dosyası → {yasak}. Diğer her dosya olduğu gibi gider.
  var YASAK_UZ = /^(exe|apk|bat|cmd|msi|sh|js|scr|com|vbs|ps1|jar|dll)$/;
  var YASAK_MESAJ = 'Program dosyaları (exe, apk vb.) gönderilemez.';
  function belgeTipi(f) {
    var n = String(f.name || '').toLowerCase(), t = String(f.type || '').toLowerCase();
    var uz = (n.match(/\.([a-z0-9]{1,8})$/) || [])[1] || '';
    if (YASAK_UZ.test(uz)) return { yasak: true };
    if (/^image\/(jpeg|png|heic|heif|webp)$/.test(t) || /^(jpe?g|png|heic|heif|webp)$/.test(uz)) return null;
    if (uz === 'csv') return { tip: 'text/csv', etiket: '📊 Excel', excel: true };
    if (uz === 'xlsx' || /spreadsheetml/.test(t)) return { tip: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', etiket: '📊 Excel', excel: true };
    if (uz === 'xls' || /ms-excel/.test(t)) return { tip: 'application/vnd.ms-excel', etiket: '📊 Excel', excel: true };
    if (/csv/.test(t)) return { tip: 'text/csv', etiket: '📊 Excel', excel: true };
    if (t === 'application/pdf' || uz === 'pdf') return { tip: 'application/pdf', etiket: '📄 PDF' };
    if (!uz && /^image\//.test(t)) return null;
    return { tip: t || 'application/octet-stream', etiket: '📎 ' + (uz ? uz.toUpperCase() : 'Dosya'), diger: true };
  }
  $('dekontSec').onchange = function (e) {
    var f = e.target.files && e.target.files[0], no = dekontNo; e.target.value = '';
    if (!f || !no) return;
    if (!navigator.onLine) { alert('İnternet bağlantısı yok. Dekont için internet gerekli.'); return; }
    dekontGidiyor = true; ozet('bekle', 'Dekont gönderiliyor…');
    dosyaOku(f).then(function (d) { return api({ islem: 'dekontYukle', anahtar: ANAHTAR, no: no, dosya: d }); })
      .then(function (c) {
        if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
        (TAH || []).forEach(function (t) { if (t.no === no) { t.durum = 'Ödendi'; t.dekont = true; t.dekontZaman = c.zaman; } });
        depo('evrakTah_' + ANAHTAR, JSON.stringify(TAH)); tahakkukCiz();
        ozet('ok', '✓ Dekont ' + c.zaman + '\'de büroya ulaştı.');
        api({ islem: 'dekontOkut', anahtar: ANAHTAR, no: no }).catch(function () {});   // büro için arkadan okunur (banka, tarih, tutar); mükellef beklemez
      })
      .catch(function (er) { ozet('hata', er.message || 'Dekont gönderilemedi, tekrar deneyin.'); })
      .then(function () { dekontGidiyor = false; });
  };
  tahakkukCiz();

  /* ---------- MUHASEBEYE ÖDENECEKLER (Tahakkuk sekmesinde açılır bölüm) ----------
     Kilitli: önceki dönemden kalan, muhasebe ücreti, makbuz KDV. İsteğe bağlı (tik): tahakkuklar, Bağkur.
     Gönderilen tutar en eski borçtan düşülür; kalan sonraki aya devreder. */
  // 26.12.2026: büro isteğiyle bu bölüm hiçbir linkte gösterilmiyor (kayıtlar ve büro paneli duruyor). Geri açmak için MUH_GORUNUR = true.
  var MUH_GORUNUR = false;
  var MUH = null, muhSecT = {}, muhSecB = {}, muhDosya = null, muhVeri = null, muhOkunan = null, muhOkuyor = false, muhGidiyor = false;
  // Gönderilen tutar mükellef tarafından yazılmaz: dekont eklenince sunucu dekonttan okur, alan kilitli kalır.
  // muhOkunan: null = dekont yok, 0 = okunamadı (yine de gönderilebilir, tutarı büro girer), >0 = okunan tutar.
  try { MUH = JSON.parse(depo('evrakMuh_' + ANAHTAR) || 'null'); } catch (e) {}
  function muhToplami() {
    var t = 0; if (!MUH) return 0;
    (MUH.kilitli || []).forEach(function (k) { t += Number(k.tutar) || 0; });
    (MUH.tahakkuk || []).forEach(function (k) { if (muhSecT[k.no]) t += Number(k.tutar) || 0; });
    (MUH.bagkur || []).forEach(function (k) { if (muhSecB[k.id]) t += Number(k.tutar) || 0; });
    return Math.round(t * 100) / 100;
  }
  function muhSatir(ad, alt, tutar, kilit, secili, fn, gecti) {
    var d = document.createElement('label'); d.className = 'mk' + (tutar < 0 ? ' eksi' : '');
    if (kilit) { var k = document.createElement('span'); k.className = 'kilit'; k.textContent = '🔒'; d.appendChild(k); }
    else { var c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!secili; c.onchange = function () { fn(c.checked); muhHesapla(); }; d.appendChild(c); }
    var a = document.createElement('span'); a.className = 'ad'; a.textContent = ad;
    if (alt) { var s = document.createElement('small'); if (gecti) s.className = 'gecti'; s.textContent = alt; a.appendChild(s); }
    var b = document.createElement('b'); b.textContent = tl(tutar);
    d.appendChild(a); d.appendChild(b); return d;
  }
  function muhHesapla() {
    var top = muhToplami(), g = muhOkunan || 0, k = $('muhKalan');
    $('muhToplam').textContent = tl(top); $('muhOzet').textContent = tl(top);
    if (muhOkuyor) { k.className = ''; k.textContent = 'Dekont okunuyor…'; return; }
    if (muhOkunan === 0) { k.className = 'var'; k.textContent = 'Dekonttaki tutar okunamadı. Yine de gönderebilirsiniz, tutarı büro dekonttan girer.'; return; }
    if (!(g > 0)) { k.className = ''; k.textContent = 'Dekontu ekleyin, gönderdiğiniz tutar dekonttan okunur.'; return; }
    var fark = Math.round((top - g) * 100) / 100;
    if (fark > 0) { k.className = 'var'; k.textContent = 'Kalan ' + tl(fark) + ' · sonraki aya "önceki dönemden kalan" olarak devreder.'; }
    else if (fark < 0) { k.className = ''; k.textContent = 'Fazla ' + tl(-fark) + ' · sonraki borcunuzdan düşülür.'; }
    else { k.className = ''; k.textContent = 'Tamamı ödeniyor.'; }
  }
  function muhCiz() {
    var kart = $('muhKart');
    if (!MUH_GORUNUR || !MUH) { kart.style.display = 'none'; return; }
    kart.style.display = 'block';
    var l = $('muhListe'); l.innerHTML = '';
    (MUH.kilitli || []).forEach(function (k) { l.appendChild(muhSatir(k.ad, '', Number(k.tutar) || 0, true)); });
    (MUH.tahakkuk || []).forEach(function (k) {
      var gecti = k.kalan !== null && k.kalan !== undefined && k.kalan < 0;
      l.appendChild(muhSatir(k.ad, gecti ? VADE_NOTU : (k.sonGun ? 'Son gün ' + k.sonGun : ''), Number(k.tutar) || 0, false, muhSecT[k.no], function (v) { muhSecT[k.no] = v; }, gecti));
    });
    (MUH.bagkur || []).forEach(function (k) { l.appendChild(muhSatir(k.ad, '', Number(k.tutar) || 0, false, muhSecB[k.id], function (v) { muhSecB[k.id] = v; })); });
    if (!l.childNodes.length) { var b = document.createElement('div'); b.className = 'ipucu'; b.textContent = 'Şu an ödenecek bir tutar yok.'; l.appendChild(b); }
    var gc = $('muhGecmis'); gc.innerHTML = '';
    if ((MUH.odemeler || []).length) {
      var t = document.createElement('div'); t.style.fontWeight = '600'; t.textContent = 'Son gönderimleriniz'; gc.appendChild(t);
      MUH.odemeler.forEach(function (o) { var x = document.createElement('div'); x.textContent = o.zaman + ' · ' + tl(o.tutar); gc.appendChild(x); });
    }
    muhHesapla();
  }
  function muhTutarYaz() { $('muhTutar').value = muhOkuyor ? 'Okunuyor…' : muhOkunan > 0 ? tl(muhOkunan) : muhOkunan === 0 ? 'Okunamadı' : ''; }
  $('muhDekontBtn').onclick = function () { if (!muhGidiyor) $('muhDekontSec').click(); };
  $('muhDekontSec').onchange = function (e) {
    var f = e.target.files && e.target.files[0]; e.target.value = '';
    if (!f) return;
    if (belgeTipi(f) && belgeTipi(f).yasak) { alert(YASAK_MESAJ); return; }
    if (!navigator.onLine) { alert('İnternet bağlantısı yok. Dekontun okunması için internet gerekli.'); return; }
    var sira = {}; muhDosya = sira; muhVeri = null; muhOkunan = null; muhOkuyor = true;
    $('muhDekontBtn').textContent = '📎 ' + (f.name || 'Dekont') + ' (değiştir)'; muhTutarYaz(); muhHesapla();
    dosyaOku(f).then(function (d) {
      if (muhDosya !== sira) return null;
      muhVeri = d; return api({ islem: 'dekontOku', anahtar: ANAHTAR, dosya: d });
    }).then(function (c) {
      if (muhDosya !== sira || c === null) return;
      if (!c || !c.ok) throw new Error((c && c.hata) || 'okunamadı');
      muhOkunan = Number(c.tutar) > 0 ? Number(c.tutar) : 0;
    }).catch(function () { if (muhDosya === sira) muhOkunan = muhVeri ? 0 : null; if (!muhVeri) { muhDosya = null; $('muhDekontBtn').textContent = '📎 Dekont ekle'; } })
      .then(function () { if (muhDosya === sira || !muhDosya) { muhOkuyor = false; muhTutarYaz(); muhHesapla(); } });
  };
  $('muhGonder').onclick = function () {
    var h = $('muhHata'), b = this;
    h.style.display = 'none';
    if (muhGidiyor) return;
    if (!muhDosya || !muhVeri) { h.textContent = muhOkuyor ? 'Dekont okunuyor, birkaç saniye bekleyin.' : 'Dekontu ekleyin.'; h.style.display = 'block'; return; }
    if (muhOkuyor) { h.textContent = 'Dekont okunuyor, birkaç saniye bekleyin.'; h.style.display = 'block'; return; }
    if (!navigator.onLine) { h.textContent = 'İnternet bağlantısı yok.'; h.style.display = 'block'; return; }
    var secT = Object.keys(muhSecT).filter(function (k) { return muhSecT[k]; }), secB = Object.keys(muhSecB).filter(function (k) { return muhSecB[k]; });
    muhGidiyor = true; b.disabled = true; b.textContent = 'Gönderiliyor…';
    api({ islem: 'muhOdeme', anahtar: ANAHTAR, tahakkuklar: secT, bagkur: secB, dosya: muhVeri })
      .then(function (c) {
        if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
        (TAH || []).forEach(function (t) { if (secT.indexOf(t.no) >= 0) { t.durum = 'Ödendi'; t.dekont = true; t.dekontZaman = c.zaman; } });
        depo('evrakTah_' + ANAHTAR, JSON.stringify(TAH)); tahakkukCiz();
        MUH = c.muh || MUH; depo('evrakMuh_' + ANAHTAR, JSON.stringify(MUH));
        muhSecT = {}; muhSecB = {}; muhDosya = null; muhVeri = null; muhOkunan = null; muhTutarYaz(); $('muhDekontBtn').textContent = '📎 Dekont ekle';
        muhCiz();
        ozet('ok', c.okundu === false ? '✓ Dekontunuz ' + c.zaman + '\'de büroya ulaştı. Tutarı büro dekonttan girecek.'
          : '✓ ' + tl(c.tutar) + ' ödemeniz ' + c.zaman + '\'de büroya ulaştı.' + (c.kalan > 0 ? ' Kalan ' + tl(c.kalan) + ' sonraki aya devreder.' : ''));
      })
      .catch(function (e) { h.textContent = e.message || 'Gönderilemedi, tekrar deneyin.'; h.style.display = 'block'; })
      .then(function () { muhGidiyor = false; b.disabled = false; b.textContent = 'Gönder'; });
  };
  muhCiz();

  /* ---------- PUANTAJ (İK bölümü) ---------- */
  var PU = null, puSatir = [], puBelgeHedef = null;
  try { PU = JSON.parse(depo('evrakPu_' + ANAHTAR) || 'null'); } catch (e) {}
  /* Raporlu personel: büronun SGK kaydından puantaja işaretlediği rapor günleri (kalem kimliği "hat" ile başlar) */
  function raporluCiz() {
    var k = $('rapListe'), n = 0; k.textContent = '';
    ((PU && PU.liste) || []).forEach(function (p) {
      var r = p.kayit, g = {};
      ((r && r.kalemler) || []).forEach(function (x) { if (x.t === 'Rapor' && /^hat/.test(String(x.id || ''))) (x.g || []).forEach(function (y) { g[y] = 1; }); });
      var l = Object.keys(g).map(Number).sort(function (a, b) { return a - b; }); if (!l.length) return;
      n++;
      var d = document.createElement('div'), b = document.createElement('b'), s = document.createElement('small'), z = document.createElement('small');
      d.className = 'rpS'; b.textContent = p.ad; s.textContent = puGunKisa(l) + ' ' + puAyAd() + ' · ' + l.length + ' gün raporlu';
      var gitti = !!PU.gonderim && !r.taslak; if (gitti) z.className = 'ok';
      z.textContent = gitti ? '✓ Puantajda' : 'Puantajda işaretli, puantajı gönderince büroya gider.';
      d.appendChild(b); d.appendChild(s); d.appendChild(z); k.appendChild(d);
    });
    $('rapKart').style.display = n ? 'block' : 'none';
  }
  function puKartCiz() {
    raporluCiz();
    $('puKart').style.display = PU ? 'block' : 'none';
    if (!PU) return;
    $('puBaslik').textContent = '🗓️ ' + PU.ad + ' puantajı';
    var d = $('puDurum'), bekleyen = (PU.liste || []).filter(function (p) { return p.kayit && p.kayit.taslak; }).length;
    if (PU.gonderim && bekleyen) {
      d.className = 'puDurum bekle'; d.textContent = PU.gonderim + '\'de gönderildi. Sonradan ' + bekleyen + ' personelde yapılan giriş kayıtlı ama büroya gitmedi, yeniden gönderin.'; $('puAc').textContent = 'Puantajı düzenle, gönder';
    }
    else if (PU.gonderim) { d.className = 'puDurum ok'; d.textContent = '✓ ' + PU.gonderim + '\'de gönderildi. Değişiklik varsa yeniden gönderebilirsiniz.'; $('puAc').textContent = 'Puantajı düzenle'; }
    else {
      d.className = 'puDurum bekle';
      d.textContent = 'Son gün ' + PU.sonGun + (PU.kalan < 0 ? ' · ' + (-PU.kalan) + ' gün geçti' : PU.kalan === 0 ? ' · bugün' : ' · ' + PU.kalan + ' gün kaldı') + (bekleyen ? ' · ' + bekleyen + ' personelde giriş kayıtlı, henüz büroya gönderilmedi' : '');
      $('puAc').textContent = bekleyen ? 'Puantaja devam et' : 'Puantajı doldur';
    }
  }
  function puBos(x) { return x === '' || x == null ? '' : String(x); }
  function puSatirYap(p) {
      var r = p.kayit || {}, s = { k: p.k, ad: p.ad, tc: p.tc, giris: p.giris, cikis: p.cikis, bolum: p.bolum || '', gorev: p.gorev || '', yillikOnce: +p.yillikOnce || 0, gecmis: p.gecmis || null, elle: !!p.elle, belgeVar: !!r.belge, belgeler: [],
        kalemler: puKalemOku(r), not: puBos(r.not), taslak: !!r.taslak, gonderildi: !!p.kayit && (!r.taslak || !!r.gonderildi), dz: false, yeni: puYeniBos(), hata: '' };
      s.iz = puIz(s); return s;
  }
  /* Form açılınca en güncel kayıtlar Google'dan alınır (hazır kopya birkaç dakika geride olabilir): başka cihazdan az önce
     girilenler görünsün, "Puantajı Gönder" onların üstüne yazmasın. Bu formda dokunulmuş kişiler değişmez. */
  function puFormTazele() {
    var o = puOrnek, d = PU.donem;
    return api({ islem: 'firma', anahtar: ANAHTAR, ornek: o, puantaj: true }).then(function (c) {
      if (!c || !c.ok || !c.puantaj || ORNEK !== o || c.puantaj.donem !== d || !$('puForm').classList.contains('acik') || $('puForm').querySelector('.makbuz')) return;
      PU = puTasUygula(c.puantaj, false); depo('evrakPu_' + ANAHTAR, JSON.stringify(PU));
      (PU.liste || []).forEach(function (p) {
        var i = -1; puSatir.forEach(function (s, n) { if (p.k ? s.k === p.k : s.elle && (s.ad || '').trim() === p.ad) i = n; });
        if (i < 0) puSatir.push(puSatirYap(p));
        else if (!puSatir[i].dz && !puSatir[i].belgeler.length && puSatir[i].iz === puIz(puSatir[i])) puSatir[i] = puSatirYap(p);
      });
      if (!puSatir.some(function (s) { return s.dz; })) puCiz();
    }).catch(function () {});
  }
  function puFormAc() {
    if (!PU) return;
    puOrnek = ORNEK; puKayitYaz('');
    puSatir = (PU.liste || []).map(puSatirYap);
    $('puFormBaslik').textContent = '🗓️ ' + PU.ad + ' puantajı';
    $('puFormAlt').textContent = (puSatir.length ? puSatir.length + ' personel. ' : '') + 'Herkes tam ay sayılır. Rapor, gelmediği gün, izin veya mesai varsa o personelde "Ekle"ye basın, türü ve günleri seçip ekleyin; bitince "Bitir". Girilenler kendiliğinden kaydedilir, büroya "Puantajı Gönder" ile gider. Son gün ' + PU.sonGun + '.';
    $('puHata').style.display = 'none'; $('puGonder').style.display = ''; $('puGonder').disabled = false; $('puGonder').textContent = 'Puantajı Gönder';
    var mk = document.querySelector('#puForm .makbuz'); if (mk) mk.remove();
    puCiz(); $('puForm').classList.add('acik'); puTazeleme = puFormTazele();
  }
  function puAlan(et, s, a, tip, ph) {
    var l = document.createElement('label'); l.textContent = et;
    var i = document.createElement('input'); i.value = s[a]; if (ph) i.placeholder = ph;
    if (tip === 'sayi') i.inputMode = 'decimal';
    i.oninput = function () { s[a] = this.value; }; l.appendChild(i); return l;
  }
  /* ---------- Girilenleri kaydetme ----------
     Ekle / Bitir / ✕ ile yapılan her değişiklik hemen telefona yazılır ve sunucuya ("Puantaj Taslak") gönderilir; uygulama
     kapatılınca kaybolmaz, kalan izinden düşer, firmanın diğer cihazlarında da görünür. Büroya "Puantajı Gönder" ile gider.
     İnternet yoksa telefonda bekler, uygulama açılınca ya da internet gelince gönderilir.
     Bekleyen kayıt: {o: ofis firma seçimi, d: dönem, k: personel anahtarı, ad, kalemler, not, sil, z: giriş anı, onay: sunucunun aldığı an} */
  var puOrnek = '', puTasGiden = null, puTazeleme = null;
  function puIz(s) { return JSON.stringify([s.kalemler.map(function (k) { return [k.t, k.g, String(k.s || ''), String(k.a || ''), +k.n || 0]; }), String(s.not || '').trim()]); }
  function puTasOku() { try { return JSON.parse(depo('evrakPuT_' + ANAHTAR) || '[]') || []; } catch (e) { return []; } }
  function puTasYaz(l) { depo('evrakPuT_' + ANAHTAR, JSON.stringify(l)); }
  function puKayitYaz(t, hata) { var e = $('puKayit'); if (!e) return; e.textContent = t; e.className = 'puKayit' + (hata ? ' hata' : ''); }
  function puFarkKaydet() {
    puSakla(puSatir.filter(function (s) { return s.elle && !s.k ? !s.dz && (s.ad || '').trim().length >= 3 && !s.iz : s.iz !== puIz(s); }), false);
  }
  function puSakla(satirlar, sil) {
    if (!PU || !satirlar.length) return;
    var l = puTasOku(), z = Date.now();
    satirlar.forEach(function (s) {
      var ad = (s.ad || '').trim();
      l = l.filter(function (t) { return !(t.o === puOrnek && t.d === PU.donem && (s.k ? t.k === s.k : !t.k && t.ad === ad)); });
      l.push({ o: puOrnek, d: PU.donem, k: s.k || '', ad: ad, elle: !!s.elle, not: String(s.not || '').trim(), sil: !!sil, z: z, onay: 0, taslak: true,
        kalemler: s.kalemler.map(puKopya) });
      s.iz = puIz(s); s.taslak = true;
    });
    puTasYaz(l); puTasUygula(PU, true); depo('evrakPu_' + ANAHTAR, JSON.stringify(PU));
    if ($('puForm').classList.contains('acik')) puCiz();
    puTasGonder();
  }
  /* Bekleyen girişleri sunucudan gelen puantajın üstüne koy. d1: hazır kopyadan geldi, birkaç dakika geride olabilir */
  function puTasUygula(p, d1) {
    if (!p) return p;
    var l = puTasOku(), kalan = l.filter(function (t) { return t.onay ? (d1 ? Date.now() - t.onay < 600000 : t.onay >= sonTazele) : Date.now() - t.z < 40 * 864e5; });
    if (kalan.length !== l.length) puTasYaz(kalan);
    p.liste = p.liste || [];
    kalan.forEach(function (t) {
      if (t.o !== ORNEK || t.d !== p.donem) return;
      var i = -1; p.liste.forEach(function (x, n) { if (t.k ? x.k === t.k : x.elle && x.ad === t.ad) i = n; });
      if (t.sil) { if (i >= 0) p.liste.splice(i, 1); return; }
      if (i < 0) { if (!t.elle) return; p.liste.push({ k: t.k, ad: t.ad, tc: '', giris: '', cikis: '', elle: true, gorev: '', yillikOnce: 0, gecmis: null, kayit: null }); i = p.liste.length - 1; }
      var e = p.liste[i].kayit;
      p.liste[i].kayit = { kalemler: t.kalemler, not: t.not, belge: !!(e && e.belge), taslak: t.taslak, gonderildi: !!e && (!e.taslak || !!e.gonderildi) };
    });
    return p;
  }
  function puTasGonder() {
    if (puTasGiden) return puTasGiden;
    var bek = puTasOku().filter(function (t) { return !t.onay; });
    if (!bek.length) return Promise.resolve();
    if (!navigator.onLine) { puKayitYaz('Girilenler telefonda kayıtlı, internet gelince büroya iletilecek.'); return Promise.resolve(); }
    var o = bek[0].o, d = bek[0].d, grup = bek.filter(function (t) { return t.o === o && t.d === d; }), tamam = false;
    puKayitYaz('Kaydediliyor…');
    puTasGiden = api({ islem: 'puantajTaslak', anahtar: ANAHTAR, ornek: o, donem: d, satirlar: grup.map(function (t) { return { k: t.k, ad: t.ad, kalemler: t.kalemler, not: t.not, sil: t.sil }; }) }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || '');
      var simdi = Date.now(), l = puTasOku();
      grup.forEach(function (g, i) {
        var y = (c.sonuc || [])[i] || {};
        l.forEach(function (t) {
          if (t.o !== o || t.d !== d || (g.k ? t.k !== g.k : t.k || t.ad !== g.ad)) return;
          if (!t.k && y.k) t.k = y.k;                       // elle eklenen personelin anahtarı
          if (t.z === g.z) { t.onay = simdi; t.taslak = !!y.taslak; }
        });
        if (PU && PU.donem === d && ORNEK === o) (PU.liste || []).forEach(function (p) { if (!g.k && !p.k && p.ad === g.ad && y.k) p.k = y.k; });
        if (puOrnek === o) puSatir.forEach(function (s) { if (g.k ? s.k !== g.k : s.k || (s.ad || '').trim() !== g.ad) return; if (!s.k && y.k) s.k = y.k; if (s.iz === puIz(g)) s.taslak = !!y.taslak; });
      });
      puTasYaz(l); tamam = true;
      if (PU) { puTasUygula(PU, true); depo('evrakPu_' + ANAHTAR, JSON.stringify(PU)); puKartCiz(); }
      puKayitYaz('✓ Girilenler kaydedildi. Büroya "Puantajı Gönder" ile gider.');
      if ($('puForm').classList.contains('acik') && !puSatir.some(function (s) { return s.dz; })) puCiz();
    }).catch(function (e) {
      puKayitYaz(e && e.message && !/fetch|load|network/i.test(e.message) ? 'Kaydedilemedi: ' + e.message : 'Girilenler telefonda kayıtlı, bağlantı gelince yeniden denenecek.', true);
    }).then(function () {
      puTasGiden = null;
      if (tamam && puTasOku().some(function (t) { return !t.onay; })) return puTasGonder();
    });
    return puTasGiden;
  }
  window.addEventListener('online', function () { puTasGonder(); });
  /* Kayıt türleri: eksik gün sayılanlar (ücret kesilir), ücretli izinler (eksik gün sayılmaz), mesai (saat) */
  var PU_AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  var PU_IZIN = { 'Yıllık izin': ['yillik', 'yillikTarih'], 'Mazeret izni': ['mazeret', 'mazeretAck'], 'Doğum izni': ['dogum', 'dogumTarih'] };
  var PU_MESAI = { 'Fazla mesai': 'fm', 'Bayram mesaisi': 'bayram', 'Resmi tatil mesaisi': 'resmi', 'Eksik saat': 'eksikSaat' };
  function puEksikTur() { return (PU && PU.nedenler) || ['Rapor', 'Ücretsiz izin', 'Devamsızlık', 'Kısmi çalışma', 'Diğer']; }
  function puMesai(t) { return !!PU_MESAI[t]; }
  function puAckIster(t) { return t === 'Mazeret izni' || t === 'Diğer'; }
  function puYeniBos() { return { t: '', g: {}, s: '', a: '', id: 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5) }; }   // id: işlemin kimliği (imzalı form bununla bağlanır)
  function puKopya(k) { return { t: k.t, g: (k.g || []).slice(), s: puBos(k.s), a: puBos(k.a), n: +k.n || 0, id: k.id || 'x' + puRenk(k.t)[0] + ((k.g || [])[0] || 0), z: puBos(k.z), b: +k.b || 0 }; }   // z: giriş günü, b: büroya giden belge sayısı
  function puAyBilgi() {
    var m = /^(\d{4})-(\d{2})/.exec((PU && PU.donem) || ''), y, a;
    if (m) { y = +m[1]; a = +m[2]; } else { var t = new Date(); y = t.getFullYear(); a = t.getMonth() + 1; }
    return { y: y, a: a, son: new Date(y, a, 0).getDate() };
  }
  function puGunCoz(txt, son) {
    var g = {}; if (!txt) return g;
    String(txt).replace(/(\d{1,2})\s*[-–]\s*(\d{1,2})|(\d{1,2})/g, function (_, a, b, c) {
      var x = +(a || c), z = +(b || c);
      if (x >= 1 && z <= son && x <= z) for (var i = x; i <= z; i++) g[i] = 1;
      return _;
    });
    return g;
  }
  function puGunListe(g) { return Object.keys(g).map(Number).sort(function (x, y) { return x - y; }); }
  function puGunKisa(l) {
    var p = [], i = 0;
    while (i < l.length) { var j = i; while (j + 1 < l.length && l[j + 1] === l[j] + 1) j++; p.push(j > i ? l[i] + ' - ' + l[j] : String(l[i])); i = j + 1; }
    return p.join(', ');
  }
  function puAyAd() { return PU_AY[puAyBilgi().a - 1]; }
  /* Eski kayıtlarda (kalem listesi yoksa) sütunlardan kalem çıkar */
  function puKalemOku(r) {
    if (Array.isArray(r.kalemler)) return r.kalemler.map(puKopya);
    var l = [], son = puAyBilgi().son;
    function gl(t) { return puGunListe(puGunCoz(t, son)); }
    if (+r.eksikGun) String(r.neden || 'Diğer').split(/\s*,\s*/).forEach(function (n, i, h) { l.push({ t: n, g: h.length === 1 ? gl(r.eksikTarih) : [], s: '', a: '', n: h.length === 1 ? +r.eksikGun : 0 }); });
    Object.keys(PU_IZIN).forEach(function (t) { var f = PU_IZIN[t]; if (+r[f[0]]) l.push({ t: t, g: gl(r[f[1]]), s: '', a: t === 'Mazeret izni' ? puBos(r.mazeretAck) : '', n: +r[f[0]] }); });
    Object.keys(PU_MESAI).forEach(function (t) { var f = PU_MESAI[t]; if (+r[f]) l.push({ t: t, g: [], s: puBos(r[f]), a: '', n: 0 }); });
    return l.map(puKopya);
  }
  function puKalemGun(k) { return k.g.length || k.n || 0; }
  function puKalemYazi(k) {
    var p = [k.t];
    if (puMesai(k.t)) p.push(k.s + ' saat');
    else p.push(puKalemGun(k) + ' gün');
    if (k.g.length) p.push(puGunKisa(k.g) + ' ' + puAyAd());
    if (k.a) p.push(k.a);
    return p.join(' · ');
  }
  /* Kalemleri sunucunun sütunlarına topla */
  function puTopla(s) {
    var o = { eksikGun: '', neden: '', eksikTarih: '', fm: '', bayram: '', resmi: '', eksikSaat: '', yillik: '', yillikTarih: '', mazeret: '', mazeretAck: '', dogum: '', dogumTarih: '' };
    var et = [], nd = [], eg = 0, ay = ' ' + puAyAd();
    s.kalemler.forEach(function (k) {
      if (puMesai(k.t)) { var f = PU_MESAI[k.t]; o[f] = String(Math.round(((tutarOku(o[f]) || 0) + (tutarOku(k.s) || 0)) * 100) / 100); return; }
      var gn = puKalemGun(k), tar = k.g.length ? puGunKisa(k.g) : '';
      if (PU_IZIN[k.t]) {
        var z = PU_IZIN[k.t]; o[z[0]] = String((+o[z[0]] || 0) + gn);
        var parca = [k.t === 'Mazeret izni' ? k.a : '', tar ? tar + ay : ''].filter(Boolean).join(', ');
        if (parca) o[z[1]] = o[z[1]] ? o[z[1]] + '; ' + parca : parca;
        return;
      }
      eg += gn; if (nd.indexOf(k.t) < 0) nd.push(k.t);
      et.push({ t: k.t, z: tar, a: k.a });
    });
    if (eg) {
      o.eksikGun = String(eg); o.neden = nd.join(', ');
      var tekTur = nd.length === 1 && et.length === 1;
      o.eksikTarih = et.map(function (e) { return (tekTur ? '' : e.t + (e.z ? ': ' : '')) + (e.z ? e.z + ay : '') + (e.a ? ' (' + e.a + ')' : ''); }).filter(Boolean).join('; ');
    }
    return o;
  }
  /* Çoklu gün seçmeli takvim */
  /* Her türün kendi rengi var (takvim, kayıt listesi ve renk açıklaması aynı renkleri kullanır; renkler index.html .pr-*).
     İzin ve eksik gün: gün kutusu boyanır + kısa ad. Mesai türleri: günün altında renkli nokta (aynı güne izinle birlikte girilebilir). */
  var PU_RENK = { 'Yıllık izin': ['yi', 'Yıllık'], 'Mazeret izni': ['mi', 'Mazeret'], 'Doğum izni': ['di', 'Doğum'], 'Rapor': ['ra', 'Rapor'], 'Ücretsiz izin': ['ui', 'Ücretsiz'], 'Devamsızlık': ['de', 'Gelmedi'], 'Kısmi çalışma': ['ki', 'Kısmi'], 'Diğer': ['dg', 'Diğer'],
    'Fazla mesai': ['fm', 'Mesai'], 'Bayram mesaisi': ['bm', 'Bayram'], 'Resmi tatil mesaisi': ['rt', 'Resmi tatil'], 'Eksik saat': ['es', 'Eksik saat'] };
  function puRenk(t) { return PU_RENK[t] || PU_RENK['Diğer']; }
  function puTakvim(baslik, alt, secili, dolu, cb, aralik, kalemler) {
    var gunTur = {}, gunMesai = {};
    (kalemler || []).forEach(function (k) { k.g.forEach(function (g) { if (!puMesai(k.t)) gunTur[g] = k.t; else { gunMesai[g] = gunMesai[g] || []; if (gunMesai[g].indexOf(k.t) < 0) gunMesai[g].push(k.t); } }); });
    var ay = puAyBilgi(), sec = {}; secili.forEach(function (g) { sec[g] = 1; });
    var arka = document.createElement('div'); arka.className = 'puTak';
    var kt = document.createElement('div'); kt.className = 'ic'; arka.appendChild(kt);
    var bs = document.createElement('div'); bs.className = 'bas'; bs.textContent = baslik + ' · ' + PU_AY[ay.a - 1] + ' ' + ay.y; kt.appendChild(bs);
    var al = document.createElement('div'); al.className = 'alt'; al.textContent = alt; kt.appendChild(al);
    var iz = document.createElement('div'); iz.className = 'izgara';
    ['Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct', 'Pz'].forEach(function (h) { var e = document.createElement('div'); e.className = 'gb'; e.textContent = h; iz.appendChild(e); });
    var bos = (new Date(ay.y, ay.a - 1, 1).getDay() + 6) % 7;
    for (var b = 0; b < bos; b++) iz.appendChild(document.createElement('div'));
    var say = document.createElement('div'); say.className = 'say';
    function sayYaz() { var l = puGunListe(sec); say.textContent = l.length ? l.length + ' gün: ' + puGunKisa(l) + ' ' + PU_AY[ay.a - 1] : 'Henüz gün seçilmedi'; }
    // Aralık seçimi: ilk güne, sonra son güne dokunulunca aradaki günler de seçilir (7 ve 11 → 7 - 11)
    var tus = {}, bas = null;
    function boya() { Object.keys(tus).forEach(function (d) { tus[d].classList.toggle('s', !!sec[d]); }); }
    for (var gn = 1; gn <= ay.son; gn++) (function (gn) {
      var e = document.createElement('button'); e.type = 'button'; e.textContent = gn; tus[gn] = e;
      e.className = 'g' + ((bos + gn - 1) % 7 >= 5 ? ' hs' : '') + (sec[gn] ? ' s' : '') + (gunTur[gn] ? ' v pr-' + puRenk(gunTur[gn])[0] : '');
      if (gunTur[gn]) { var kis = document.createElement('small'); kis.textContent = puRenk(gunTur[gn])[1]; e.appendChild(kis); }
      if (gunMesai[gn]) { var nk = document.createElement('span'); nk.className = 'nokta'; gunMesai[gn].forEach(function (t) { var n = document.createElement('i'); n.className = 'pr-' + puRenk(t)[0]; nk.appendChild(n); }); e.appendChild(nk); }
      if (gunTur[gn] || gunMesai[gn]) e.title = [gunTur[gn]].concat(gunMesai[gn] || []).filter(Boolean).join(', ');
      if (dolu[gn]) e.disabled = true;
      e.onclick = function () {
        if (sec[gn]) { delete sec[gn]; bas = null; }
        else if (aralik && bas !== null && bas !== gn) { for (var i = Math.min(bas, gn); i <= Math.max(bas, gn); i++) if (!dolu[i]) sec[i] = 1; bas = null; }
        else { sec[gn] = 1; bas = gn; }
        boya(); sayYaz();
      };
      iz.appendChild(e);
    })(gn);
    kt.appendChild(iz); sayYaz(); kt.appendChild(say);
    var ac = document.createElement('div'); ac.className = 'renkler';
    puEksikTur().concat(Object.keys(PU_IZIN), Object.keys(PU_MESAI)).forEach(function (t) {
      var x = document.createElement('span'), n = document.createElement('i'); n.className = 'pr-' + puRenk(t)[0] + (puMesai(t) ? ' yuv' : ''); x.appendChild(n); x.appendChild(document.createTextNode(t)); ac.appendChild(x);
    });
    kt.appendChild(ac);
    if (kalemler && kalemler.length) {
      var gr = document.createElement('div'); gr.className = 'aylik';
      var gb = document.createElement('b'); gb.textContent = 'Bu ay girilenler'; gr.appendChild(gb);
      kalemler.forEach(function (k) { var x = document.createElement('div'); x.className = 'pr-' + puRenk(k.t)[0]; x.textContent = puKalemYazi(k); gr.appendChild(x); });
      kt.appendChild(gr);
    }
    var dg = document.createElement('div'); dg.className = 'dug';
    function kapat() { arka.remove(); }
    dg.appendChild(dugme('Temizle', 'btn ikincil', function () { sec = {}; bas = null; var l = iz.querySelectorAll('.g.s'); for (var i = 0; i < l.length; i++) l[i].classList.remove('s'); sayYaz(); }));
    dg.appendChild(dugme('Tamam', 'btn ana', function () { kapat(); cb(sec); }));
    kt.appendChild(dg);
    arka.onclick = function (e) { if (e.target === arka) kapat(); };
    document.body.appendChild(arka);
  }
  function puDolu(s) {
    var d = {};
    s.kalemler.forEach(function (k) { if (!puMesai(k.t)) k.g.forEach(function (g) { d[g] = k.t; }); });
    return d;
  }
  function puYeniEkle(s) {
    var y = s.yeni, gl = puGunListe(y.g);
    if (!y.t) return 'Türü seçin.';
    if (puMesai(y.t)) { if (!(tutarOku(y.s) > 0)) return y.t + ' için saati yazın.'; }
    else if (!gl.length) return 'Takvimden günleri seçin.';
    // Aynı güne iki kayıt olmasın (gün başka işlemde varsa: ör. mesai seçilip sonra izne çevrildi)
    if (!puMesai(y.t)) { var dl = puDolu(s), ck = gl.filter(function (g) { return dl[g]; }); if (ck.length) return puGunKisa(ck) + ' ' + puAyAd() + ' zaten girilmiş (' + dl[ck[0]] + '). Takvimden başka gün seçin.'; }
    // Her "Ekle" ayrı işlemdir: kendi günleri, kendi formu, kendi imzalı belgesi. Sıra giriş sırasıdır (izin formundaki "önce kullanılan" buna göre).
    s.kalemler.push({ t: y.t, g: gl, s: puMesai(y.t) ? String(tutarOku(y.s)) : '', a: puAckIster(y.t) || y.t === 'Kısmi çalışma' ? (y.a || '').trim() : '', n: 0, id: y.id, z: tarihYaz(new Date()), b: 0 });
    s.yeni = puYeniBos(); return '';
  }
  /* İzin formu (yıllık, mazeret, doğum): puantaj kaleminden dolu PDF, imza yerleri boş */
  var IZIN_FORM = {
    'Yıllık izin': { b: 'YILLIK ÜCRETLİ İZİN FORMU', c: 'yıllık ücretli iznimi', hak: true },
    'Mazeret izni': { b: 'MAZERET İZNİ FORMU', c: 'mazeret iznimi' },
    'Doğum izni': { b: 'DOĞUM İZNİ FORMU', c: 'doğum iznimi' },
    'Ücretsiz izin': { b: 'ÜCRETSİZ İZİN TALEP FORMU', c: 'kendi isteğimle ücretsiz izin', ucretsiz: true, dugme: '📄 İzin formu', dosya: 'Ücretsiz İzin Formu' },
    'Devamsızlık': { b: 'DEVAMSIZLIK TUTANAĞI', tutanak: true, dugme: '📄 Tutanak', dosya: 'Devamsızlık Tutanağı' }
  };
  /* o: {firma, sicil, formNo, tarih, ad, tc, bolum, gorev, giris, kidem, tur, yil, hak, once, bu, kalan, ilk, son, gunler, donus, aciklama} */
  function izinFormTanim(o) {
    var f = IZIN_FORM[o.tur] || IZIN_FORM['Yıllık izin'], C = '#1f3a5f', bos = ' ';
    function bolum(baslik, satirlar) {
      var body = [[{ text: baslik, colSpan: 2, bold: true, color: '#fff', fillColor: C, fontSize: 10.5, margin: [2, 3, 0, 3] }, {}]];
      satirlar.forEach(function (r) {
        body.push([{ text: r[0], fontSize: 10, color: '#333', margin: [2, 4, 0, 4] },
          { text: r[1] === '' || r[1] == null ? bos : String(r[1]), fontSize: 10.5, bold: !!r[2], margin: [2, 4, 0, 4], fillColor: r[2] ? '#eef3f9' : null }]);
      });
      return { table: { widths: [165, '*'], body: body }, layout: { hLineWidth: function () { return 0.6; }, vLineWidth: function () { return 0.6; }, hLineColor: function () { return '#8a99ab'; }, vLineColor: function () { return '#8a99ab'; } }, margin: [0, 0, 0, 12] };
    }
    var icerik = [
      { columns: [
        { width: '*', stack: [{ text: o.firma, bold: true, fontSize: 12 }, { text: 'SGK işyeri sicil no: ' + (o.sicil || '..........................................'), fontSize: 9.5, color: '#444', margin: [0, 4, 0, 0] }] },
        { width: 170, table: { widths: [60, '*'], body: [[{ text: 'Form no', fontSize: 9.5, color: '#444' }, { text: o.formNo, fontSize: 9.5, bold: true }], [{ text: 'Tarih', fontSize: 9.5, color: '#444' }, { text: o.tarih, fontSize: 9.5, bold: true }]] }, layout: { hLineWidth: function () { return 0.6; }, vLineWidth: function () { return 0.6; }, hLineColor: function () { return '#8a99ab'; }, vLineColor: function () { return '#8a99ab'; } } }
      ] },
      { canvas: [{ type: 'line', x1: 0, y1: 8, x2: 483, y2: 8, lineWidth: 1.2, lineColor: C }] },
      { text: f.b, fontSize: 16, bold: true, alignment: 'center', color: C, margin: [0, 14, 0, 2] },
      { text: f.tutanak ? '4857 sayılı İş Kanunu md. 25/II-g' : f.ucretsiz ? 'Personelin yazılı talebi üzerine verilen ücretsiz izin' : '4857 sayılı İş Kanunu md. ' + (f.hak ? '53–60' : o.tur === 'Doğum izni' ? '74' : 'Ek md. 2'), fontSize: 9, alignment: 'center', color: '#555', margin: [0, 0, 0, 14] },
      bolum('PERSONEL BİLGİLERİ', [['Adı soyadı', o.ad, true], ['T.C. kimlik no', o.tc], ['Görevi', o.gorev], ['İşe giriş tarihi', o.giris], ['Kıdem', o.kidem]])
    ];
    function kutu(baslik, satirlar, yuk) {
      return { table: { widths: ['*'], heights: [18, yuk || 88], body: [[{ text: baslik, bold: true, fontSize: 10, color: '#fff', fillColor: C, margin: [2, 3, 0, 3] }], [{ stack: satirlar, margin: [4, 6, 4, 4] }]] }, layout: { hLineWidth: function () { return 0.6; }, vLineWidth: function () { return 0.6; }, hLineColor: function () { return '#8a99ab'; }, vLineColor: function () { return '#8a99ab'; } } };
    }
    function ayak(t) { return function () { return { text: t, fontSize: 8.5, color: '#666', alignment: 'center', margin: [0, 14, 0, 0] }; }; }
    var belge = { pageSize: 'A4', pageMargins: [56, 40, 56, 46], defaultStyle: { fontSize: 10.5, color: '#111' }, content: icerik };
    if (f.tutanak) {
      var dv = [['Devamsızlık başlangıcı', o.ilk], ['Devamsızlık bitişi', o.son]];
      if (o.gunler) dv.push(['Gelmediği günler', o.gunler]);
      dv.push(['Toplam', o.bu + ' gün', true]);
      icerik.push(bolum('DEVAMSIZLIK BİLGİLERİ', dv));
      icerik.push({ text: 'Yukarıda kimlik bilgileri yazılı personel, belirtilen ' + (o.bu > 1 ? 'günlerde' : 'günde') + ' işyerine mazeretsiz ve habersiz olarak gelmemiştir. Durum tespit edilerek işbu tutanak tarafımızca birlikte düzenlenmiş ve imza altına alınmıştır.', fontSize: 10.5, margin: [0, 4, 0, 12], lineHeight: 1.25 });
      icerik.push(kutu('PERSONELİN SAVUNMASI', [{ text: ' ', fontSize: 10 }, { text: 'Tarih:                                        İmza:', fontSize: 10, margin: [0, 66, 0, 0] }], 96));
      icerik.push({ text: ' ', margin: [0, 6, 0, 0] });
      var imza = function (b) { return kutu(b, [{ text: 'Adı soyadı:', fontSize: 10 }, { text: 'İmza:', fontSize: 10, margin: [0, 22, 0, 0] }], 64); }
      icerik.push({ columns: [imza('DÜZENLEYEN AMİR'), imza('TANIK'), imza('TANIK')], columnGap: 10 });
      belge.footer = ayak('Bu tutanak iki nüsha düzenlenir, bir nüshası personel özlük dosyasında saklanır.');
      return belge;
    }
    if (f.hak) icerik.push(bolum(o.toplam ? 'İZİN HAKKI (işe girişten bu yana)' : 'İZİN HAKKI (' + o.yil + ')', [[o.toplam ? 'Toplam hak edilen izin' : 'Hak edilen izin', o.hak], ['Daha önce kullanılan', o.once], ['Bu izinde kullanılan', o.bu + ' gün'], ['Kalan izin', o.kalan, true]]));
    var donem = [['İzin türü', o.tur], ['İzne başlama tarihi', o.ilk], ['İzin bitiş tarihi', o.son]];
    if (o.gunler) donem.push(['İzin günleri', o.gunler]);
    if (!f.hak) donem.push(['İzin süresi', o.bu + ' gün']);
    if (o.aciklama) donem.push(['Mazeret / açıklama', o.aciklama]);
    donem.push(['İşe dönüş tarihi', o.donus, true], ['İzinde bulunacağı adres / telefon', '']);
    icerik.push(bolum('İZİN DÖNEMİ', donem));
    icerik.push({ text: 'Yukarıda belirtilen tarihler arasında ' + f.c + ' kullanmak istiyorum.' + (f.ucretsiz ? ' Bu süre içinde tarafıma ücret ödenmeyeceğini ve bu günler için SGK primi yatırılmayacağını biliyorum.' : '') + ' Gereğini arz ederim.', fontSize: 10.5, margin: [0, 4, 0, 16], lineHeight: 1.25 });
    icerik.push({ columns: [
      kutu('TALEP EDEN PERSONEL', [{ text: 'Adı soyadı: ' + (o.ad || ''), fontSize: 10 }, { text: 'İmza:', fontSize: 10, margin: [0, 26, 0, 0] }]),
      kutu('İŞVEREN / YETKİLİ', [{ text: 'Uygundur.', fontSize: 10, bold: true }, { text: 'Adı soyadı:', fontSize: 10, margin: [0, 8, 0, 0] }, { text: 'Kaşe, imza:', fontSize: 10, margin: [0, 18, 0, 0] }])
    ], columnGap: 16 });
    belge.footer = ayak('Bu form iki nüsha düzenlenir, bir nüshası personel özlük dosyasında saklanır.');
    return belge;
  }
  var pdfYukleniyor = null;
  function tarihYaz(d) { function i(n) { return (n < 10 ? '0' : '') + n; } return i(d.getDate()) + '.' + i(d.getMonth() + 1) + '.' + d.getFullYear(); }
  function trTarih(t) { var m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(t || ''); return m ? new Date(+m[3], +m[2] - 1, +m[1]) : null; }
  /* Kıdem, yıllık izin hakkı ve kalan izin: gun tarihindeki durum. ayOnce: bu ay kullanılan yıllık izin günü.
     İzin formu ve personel kartındaki sayı aynı hesabı kullanır. kalan: gün sayısı, hesaplanamıyorsa null (eksiye düşebilir, yazarken 0 gösterilir). */
  function izinHesap(s, gun, yillik, ayOnce) {
    // 4857 md. 53: 1-5 yıl dahil 14, 6-14 yıl 20, 15+ yıl 26 gün
    function hakYil(n) { return n <= 5 ? 14 : n < 15 ? 20 : 26; }
    var gc = yillik && s.gecmis ? s.gecmis : null, farkli = false;   // büronun eski izin tablosu (İzin Geçmişi)
    // İşe giriş Luca'dan (Personel). Tablodaki giriş Luca'dakinden bir aydan fazla farklıysa
    // yeni bir işe giriş sayılır: eski dönemin hakkı ve kullanılanı taşınmaz, yıllık hesap yapılır.
    var giris = s.giris || (gc && gc.giris) || '';
    if (gc && s.giris && gc.giris) {
      var gl = trTarih(s.giris), gtb = trTarih(gc.giris);
      if (gl && gtb && Math.abs(gl - gtb) > 31 * 864e5) { gc = null; farkli = true; }
    }
    var gr = trTarih(giris), kidem = '', hak = '', hakSayi = null, yl = 0;
    if (gr && gr <= gun) {
      var aySay = (gun.getFullYear() - gr.getFullYear()) * 12 + gun.getMonth() - gr.getMonth() - (gun.getDate() < gr.getDate() ? 1 : 0), am = aySay % 12;
      yl = Math.floor(aySay / 12);
      kidem = (yl ? yl + ' yıl ' : '') + (am ? am + ' ay' : (yl ? '' : '1 aydan az'));
      if (yl < 1) hak = '1 yıllık çalışma dolmadı';
      else { hakSayi = hakYil(yl); hak = hakSayi + ' gün'; }
    }
    var once, kalan;
    if (gc) {
      // Tablo tarihindeki toplam hak / kullanılan / kalan + sonra dolan yıllar - sonra kullanılanlar
      var gt = trTarih(gc.tarih) || new Date(0), ek = 0;
      if (gr) for (var n = 1; n < 80; n++) {
        var yd = new Date(gr.getFullYear() + n, gr.getMonth(), gr.getDate());
        if (yd > gun) break;
        if (yd > gt) ek += hakYil(n);
      }
      hakSayi = gc.hak + ek; hak = hakSayi + ' gün';
      once = gc.kul + gc.sonra + ayOnce;
      kalan = gc.kalan + ek - gc.sonra - ayOnce;
    } else {
      // Daha önce kullanılan: bu yılın önceki aylarındaki ve bu ay daha önce girilen yıllık izinler
      once = (+s.yillikOnce || 0) + ayOnce;
      kalan = hakSayi != null ? hakSayi - once : null;
    }
    return { gc: gc, farkli: farkli, giris: giris, gr: gr, yl: yl, kidem: kidem, hak: hak, hakSayi: hakSayi, once: once, kalan: kalan };
  }
  /* Personel kartında adın sağındaki kalan yıllık izin: bugünkü durum (ay kapandıysa ayın son günü; ileri tarihli izin girildiyse o gün) */
  function puKalanIzin(s) {
    var ay = puAyBilgi(), t = new Date(), gun = new Date(t.getFullYear(), t.getMonth(), t.getDate()), son = new Date(ay.y, ay.a - 1, ay.son), ayOnce = 0;
    if (gun > son) gun = son;
    s.kalemler.forEach(function (k) {
      if (k.t !== 'Yıllık izin') return; ayOnce += puKalemGun(k);
      if (k.g.length) { var i = new Date(ay.y, ay.a - 1, k.g[0]); if (i > gun) gun = i; }
    });
    var h = izinHesap(s, gun, true, ayOnce);
    if (!h.gr) return { r: 'bos', n: '–', y: 'giriş tarihi yok' };
    if (h.farkli) return { r: 'bos', n: '–', y: 'giriş tarihi farklı' };   // Luca ile izin tablosu ayrı tarih veriyor: sayı uydurulmaz
    if (h.yl < 1 && !(h.gc && h.hakSayi > 0)) return { r: 'bos', n: '–', y: '1 yıl dolmadı' };
    var n = Math.max(0, h.kalan);
    return { r: n === 0 ? 'yok' : n <= 5 ? 'az' : 'ok', n: String(n), y: 'gün izin', not: h.gc ? '' : 'geçmiş izin girilmedi' };
  }
  function puIzinKutu(s) {
    var o = puKalanIzin(s), d = document.createElement('div'), k = document.createElement('div'), b = document.createElement('b'), y = document.createElement('span');
    d.className = 'kalan'; k.className = 'kz ' + o.r; b.textContent = o.n; y.textContent = o.y; k.appendChild(b); k.appendChild(y); d.appendChild(k);
    if (o.not) { var n = document.createElement('small'); n.textContent = o.not; d.appendChild(n); }
    return d;
  }
  function izinFormVeri(s, k) {
    // Form yalnız bu işlemin günlerini gösterir. Bu ay bundan ÖNCE girilmiş aynı tür izinler "önce kullanılan"a girer;
    // sonradan girilenler bu formu değiştirmez (imzalatılmış çıktı ile aynı kalır).
    var ay = puAyBilgi(), g = k.g.slice(), sira = s.kalemler.indexOf(k), ayOnce = 0;
    s.kalemler.forEach(function (x, i) { if (x.t === k.t && i < sira) ayOnce += puKalemGun(x); });
    var ilk = new Date(ay.y, ay.a - 1, g[0]), son = new Date(ay.y, ay.a - 1, g[g.length - 1]);
    var donus = new Date(son.getTime()); do { donus.setDate(donus.getDate() + 1); } while (donus.getDay() === 0);
    var bitisik = g[g.length - 1] - g[0] + 1 === g.length;
    var h = izinHesap(s, ilk, k.t === 'Yıllık izin', ayOnce);
    var bu = g.length, once = h.once + ' gün', kalan = h.kalan == null ? '' : Math.max(0, h.kalan - bu) + ' gün';   // bu izin her zaman kalandan düşer
    var harf = (s.ad || '').trim().split(/\s+/).map(function (w) { return w.charAt(0); }).join('').toLocaleUpperCase('tr').slice(0, 3);
    function iki(n) { return (n < 10 ? '0' : '') + n; }
    return { firma: (ISYERI && ISYERI.unvan) || ($('firmaAdi').textContent || '').replace(/\s·.*$/, ''), sicil: (ISYERI && ISYERI.sicil) || '', formNo: ay.y + '/' + iki(ay.a) + iki(g[0]) + (harf ? '-' + harf : ''), tarih: k.z || tarihYaz(new Date()),
      ad: (s.ad || '').trim(), tc: /^\d{11}$/.test(s.tc || '') ? s.tc : '', bolum: s.bolum || '', gorev: s.gorev || '', giris: h.giris, kidem: h.kidem, toplam: !!h.gc,
      tur: k.t, yil: ay.y, hak: h.hak, once: once, bu: bu, kalan: kalan,
      ilk: tarihYaz(ilk), son: tarihYaz(son), gunler: bitisik ? '' : puGunKisa(g) + ' ' + puAyAd() + ' ' + ay.y,
      donus: tarihYaz(donus), aciklama: k.t === 'Mazeret izni' ? (k.a || '') : '' };
  }
  /* PDF'i aç: bilgisayar ve Android'de doğrudan iner; iPhone/iPad'de (ana ekran uygulaması indirme yapamaz)
     PDF uygulama içinde açılır, "Dosyalara kaydet" ile iPhone'a kaydedilir */
  function izinFormu(s, k, btn) {
    if (!k.g.length) { alert('Önce takvimden günleri seçin.'); return; }
    var eski = btn.dataset.eski || btn.textContent; btn.dataset.eski = eski;
    btn.disabled = true; btn.textContent = 'Hazırlanıyor…';
    var o = izinFormVeri(s, k);
    pdfMakeYukle().then(function () {
      return new Promise(function (ok) { window.pdfMake.createPdf(izinFormTanim(o)).getBlob(ok); });
    }).then(function (blob) {
      var fd = IZIN_FORM[o.tur] || {};
      var tur = fd.dosya || ({ 'Yıllık izin': 'Yıllık İzin', 'Mazeret izni': 'Mazeret İzni', 'Doğum izni': 'Doğum İzni' }[o.tur] || 'İzin') + ' Formu';
      var ad = tur + ' - ' + (o.ad || 'Personel') + ' - ' + o.ilk + '.pdf';
      var f = new File([blob], ad, { type: 'application/pdf' }); btn.disabled = false; btn.textContent = eski;
      izinPdfGoster(f);
    }).catch(function (e) { btn.disabled = false; btn.textContent = eski; alert(e.message || 'Form hazırlanamadı.'); });
  }
  function puBelgeSay(s, kid) { return s.belgeler.filter(function (e) { return e.kid === kid; }).length; }
  /* İşlem silinince günleri kalan izne geri döner; sonraki yıllık izinlerin formu yeniden hesaplanır, önce sorulur */
  function puKalemSil(s, ki) {
    var k = s.kalemler[ki], u = [];
    if (k.t === 'Yıllık izin' && s.kalemler.some(function (x, i) { return i > ki && x.t === k.t; })) u.push('Bundan sonra girilen yıllık izinlerin formunda "önce kullanılan" ve "kalan" değişir; çıktısını aldıysanız yeniden yazdırın.');
    if (k.b) u.push('Bu işlemin imzalı belgesi büroya gönderilmişti.');
    if (u.length && !confirm(puKalemYazi(k) + ' silinsin mi?\n\n' + u.join('\n'))) return;
    s.kalemler.splice(ki, 1); s.belgeler = s.belgeler.filter(function (e) { return e.kid !== k.id; });
    puCiz(); puFarkKaydet();
  }
  function puIki(a, b) { var d = document.createElement('div'); d.className = 'iki'; d.appendChild(a); d.appendChild(b); return d; }
  function puCiz() {
    var k = $('puSatirlar'); k.innerHTML = '';
    if (!puSatir.length) { var b = document.createElement('div'); b.className = 'ipucu'; b.style.marginBottom = '10px'; b.textContent = 'Personel listeniz boş görünüyor. Çalışanları "Listede olmayan personel" ile ekleyin; büro listeyi güncelleyecek.'; k.appendChild(b); }
    puSatir.forEach(function (s, ix) {
      var d = document.createElement('div'); d.className = 'puK' + (s.dz ? ' eksik' : ' tamam');
      if (s.elle && !s.k) d.appendChild(puAlan('Ad soyad *', s, 'ad', '', 'Personelin adı soyadı'));
      else { var ad = document.createElement('div'); ad.className = 'ad'; ad.textContent = s.ad; var sm = document.createElement('small'); sm.textContent = [s.tc, s.giris ? 'giriş ' + s.giris : '', s.cikis ? 'çıkış ' + s.cikis : ''].filter(Boolean).join(' · '); ad.appendChild(sm); var us = document.createElement('div'); us.className = 'ust'; us.appendChild(ad); us.appendChild(puIzinKutu(s)); d.appendChild(us); }
      var eg = puTopla(s).eksikGun;
      if (!s.dz) {
        var du = document.createElement('div'); du.className = 'durum';
        du.textContent = s.kalemler.length ? '✓ Tamam · ' + (eg ? eg + ' gün eksik' : 'eksik gün yok') : '✓ Tam ay';
        if (s.taslak) { var gt = document.createElement('small'); gt.textContent = ' · büroya henüz gönderilmedi'; du.appendChild(gt); }
        d.appendChild(du);
      }
      if (s.kalemler.length) {
        var ls = document.createElement('div'); ls.className = 'kl';
        s.kalemler.forEach(function (kl, ki) {
          var r = document.createElement('div'); r.className = 'r pr-' + puRenk(kl.t)[0];
          var y = document.createElement('span'); y.textContent = puKalemYazi(kl); r.appendChild(y);
          if (kl.t === 'Yıllık izin' && kl.g.length) { var kz = izinFormVeri(s, kl).kalan; if (kz) y.textContent += ' · kalan ' + kz; }
          if (s.dz) r.appendChild(dugme('✕', 'sil', function () { puKalemSil(s, ki); }));
          var frm = IZIN_FORM[kl.t] && kl.g.length;
          if (frm || (kl.t === 'Rapor' && !s.dz)) {
            var al = document.createElement('div'); al.className = 'isl';
            if (frm) al.appendChild(dugme(IZIN_FORM[kl.t].dugme || '📄 İzin formu', 'sil', function () { izinFormu(s, kl, this); }));
            if (!s.dz) {
              al.appendChild(dugme(kl.t === 'Rapor' ? '📎 Rapor ekle' : '📎 İmzalısını ekle', 'sil', function () { puBelgeHedef = { s: s, kid: kl.id }; $('puBelgeSec').click(); }));
              var bk = puBelgeSay(s, kl.id);
              if (bk || kl.b) { var bd = document.createElement('small'); bd.textContent = bk ? bk + ' belge eklendi, puantajla gider' : '✓ belge büroda'; al.appendChild(bd); }
            }
            r.appendChild(al);
          }
          ls.appendChild(r);
        });
        d.appendChild(ls);
        if (s.dz) { var tp = document.createElement('div'); tp.className = 'ipucu'; tp.textContent = 'Eksik gün toplamı: ' + (eg || 0) + ' (izinler eksik gün sayılmaz)'; d.appendChild(tp); }
        if (!s.dz && s.belgeVar && !s.kalemler.some(function (x) { return x.b; })) { var ib = document.createElement('div'); ib.className = 'bel'; ib.textContent = 'Belge daha önce gönderildi'; d.appendChild(ib); }
      }
      if (!s.dz) {
        d.appendChild(dugme(s.kalemler.length ? '✏️ Düzenle / ekle' : '➕ Ekle (rapor, gelmediği gün, izin, mesai)', 'ac', function () { s.dz = true; s.hata = ''; puCiz(); }));
      } else {
        var kut = document.createElement('div'); kut.className = 'ekle';
        var tl = document.createElement('label'); tl.textContent = 'Ne oldu?';
        var ts = document.createElement('select'), h = '<option value="">Seçin</option>';
        h += '<optgroup label="Eksik gün (ücret kesilir)">' + puEksikTur().map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</optgroup>';
        h += '<optgroup label="İzin (eksik gün sayılmaz)">' + Object.keys(PU_IZIN).map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</optgroup>';
        h += '<optgroup label="Mesai (saat)">' + Object.keys(PU_MESAI).map(function (t) { return '<option>' + t + '</option>'; }).join('') + '</optgroup>';
        ts.innerHTML = h; ts.value = s.yeni.t;
        ts.onchange = function () { var ilk = !s.yeni.t; s.yeni.t = this.value; s.hata = ''; puCiz(); if (ilk && this.value && !puMesai(this.value) && !puGunListe(s.yeni.g).length) puTakvimAc(s); };
        tl.appendChild(ts); kut.appendChild(tl);
        if (s.yeni.t) {
          var gl = puGunListe(s.yeni.g);
          var tb = document.createElement('label'); tb.textContent = puMesai(s.yeni.t) ? 'Günleri (isteğe bağlı)' : 'Günleri *';
          var tbb = document.createElement('button'); tbb.type = 'button'; tbb.className = 'puTarih' + (gl.length ? '' : ' bos');
          tbb.textContent = gl.length ? '📅 ' + gl.length + ' gün: ' + puGunKisa(gl) + ' ' + puAyAd() : '📅 Takvimden seçin';
          tbb.onclick = function () { puTakvimAc(s); }; tb.appendChild(tbb); kut.appendChild(tb);
          if (puMesai(s.yeni.t)) kut.appendChild(puAlan('Toplam saat *', s.yeni, 's', 'sayi', 'Örn: 6'));
          if (puAckIster(s.yeni.t) || s.yeni.t === 'Kısmi çalışma') kut.appendChild(puAlan('Açıklama', s.yeni, 'a', '', s.yeni.t === 'Mazeret izni' ? 'Örn: evlilik, cenaze' : 'Kısa açıklama'));
          if (s.yeni.t === 'Rapor') {
            var bl = document.createElement('div'); bl.className = 'bel';
            bl.appendChild(dugme('📎 Rapor ekle', '', function () { puBelgeHedef = { s: s, kid: s.yeni.id }; $('puBelgeSec').click(); }));
            bl.appendChild(document.createTextNode(puBelgeSay(s, s.yeni.id) ? puBelgeSay(s, s.yeni.id) + ' belge eklendi' : 'İsteğe bağlı'));
            kut.appendChild(bl);
          }
        }
        if (s.hata) { var he = document.createElement('div'); he.className = 'hataK'; he.textContent = s.hata; kut.appendChild(he); }
        var dg = document.createElement('div'); dg.className = 'dug';
        dg.appendChild(dugme('➕ Ekle', 'btn ikincil', function () { s.hata = puYeniEkle(s); puCiz(); puFarkKaydet(); }));
        dg.appendChild(dugme('✓ Bitir', 'btn ana', function () {
          if (s.yeni.t) { var e = puYeniEkle(s); if (e) { s.hata = e; puCiz(); return; } }
          if (s.elle && !s.k && (s.ad || '').trim().length < 3) { s.hata = 'Personelin adını soyadını yazın.'; puCiz(); return; }
          s.dz = false; s.hata = ''; puCiz(); puFarkKaydet();
        }));
        kut.appendChild(dg);
        kut.appendChild(puAlan('Not (isteğe bağlı)', s, 'not'));
        d.appendChild(kut);
      }
      if (s.elle && !s.gonderildi) d.appendChild(dugme('Bu satırı sil', 'btn ikincil', function () { puSatir.splice(ix, 1); if (s.iz) puSakla([s], true); puCiz(); }));
      k.appendChild(d);
    });
  }
  function puTakvimAc(s) {
    var t = s.yeni.t, dolu = puMesai(t) ? {} : puDolu(s);
    var aralik = !!PU_IZIN[t] || t === 'Rapor' || t === 'Ücretsiz izin';
    puTakvim(t, (s.ad || 'Personel') + (aralik ? ' · ilk ve son güne dokunun, aradaki günler de seçilir' : ' · günlere dokunarak işaretleyin'), puGunListe(s.yeni.g), dolu, function (sec) { s.yeni.g = sec; s.hata = ''; puCiz(); }, aralik, s.kalemler);
  }
  $('puAc').onclick = puFormAc;
  $('puKapat').onclick = function () {
    var yarim = puSatir.filter(function (s) { return s.dz && s.yeni.t && (puMesai(s.yeni.t) ? tutarOku(s.yeni.s) > 0 : puGunListe(s.yeni.g).length); });
    if (yarim.length && confirm(yarim.map(function (s) { return ((s.ad || '').trim() || 'Personel') + ': ' + s.yeni.t; }).join(', ') + ' seçildi ama eklenmedi. Kaydedilsin mi?') && yarim.filter(function (s) { s.hata = puYeniEkle(s); return s.hata; }).length) { puCiz(); return; }
    if (puSatir.some(function (s) { return s.kalemler.some(function (k) { return puBelgeSay(s, k.id); }); }) && $('puGonder').style.display !== 'none' && !confirm('Eklediğiniz belge yalnız "Puantajı Gönder" ile gider. Göndermeden kapatılsın mı?')) { puCiz(); return; }
    if ($('puGonder').style.display !== 'none') puFarkKaydet();
    $('puForm').classList.remove('acik'); puKartCiz();
  };
  $('puTamAy').onclick = function () {
    if (puSatir.some(function (s) { return s.kalemler.length; }) && !confirm('Girilen rapor, izin ve mesai kayıtları silinsin, herkes tam ay olsun mu?')) return;
    puSatir.forEach(function (s) { s.kalemler = []; s.dz = false; s.yeni = puYeniBos(); s.hata = ''; }); puCiz(); puFarkKaydet();
  };
  $('puEkle').onclick = function () {
    puSatir.push({ k: '', ad: '', tc: '', elle: true, belgeler: [], kalemler: [], not: '', dz: true, yeni: puYeniBos(), hata: '' });
    puCiz(); var l = $('puSatirlar').lastChild; if (l) l.scrollIntoView({ behavior: 'smooth' });
  };
  $('puBelgeSec').onchange = function (e) {
    var h = puBelgeHedef, fl = Array.prototype.slice.call(e.target.files || []); e.target.value = '';
    if (!h) return;
    Promise.all(fl.slice(0, 3 - puBelgeSay(h.s, h.kid)).map(function (f) { return dosyaOku(f, 1800); }))
      .then(function (l) { l.forEach(function (e) { e.kid = h.kid; }); h.s.belgeler = h.s.belgeler.concat(l); puCiz(); }).catch(function (e) { alert(e && e.message === YASAK_MESAJ ? YASAK_MESAJ : 'Belge okunamadı.'); });
  };
  $('puGonder').onclick = function () {
    var h = $('puHata'); h.style.display = 'none';
    var hata = '';
    puSatir.forEach(function (s) {
      if (hata) return;
      var ad = (s.ad || '').trim() || 'Personel';
      if (!s.k && ad.length < 3) { hata = 'Eklediğiniz personelin adını yazın.'; return; }
      if (s.dz && s.yeni.t) { var e = puYeniEkle(s); if (e) { s.hata = e; hata = ad + ': ' + e + ' Ya da türü "Seçin"e geri alın.'; return; } }
      s.dz = false;
    });
    if (!puSatir.length) hata = 'Puantajda personel yok. "Listede olmayan personel" ile ekleyin.';
    puCiz();
    if (hata) { h.textContent = hata; h.style.display = 'block'; return; }
    if (!navigator.onLine) { h.textContent = 'İnternet bağlantısı yok. Puantaj için internet gerekli.'; h.style.display = 'block'; return; }
    var b = $('puGonder'); b.disabled = true; b.textContent = 'Gönderiliyor…';
    var satirlariYap = function () { return puSatir.map(function (s) {
      var o = puTopla(s);
      o.k = s.k; o.ad = s.ad; o.not = s.not; o.belgeler = s.belgeler.filter(function (e) { return s.kalemler.some(function (k) { return k.id === e.kid; }); });
      o.kalemler = s.kalemler.map(puKopya);
      return o;
    }); };
    puFarkKaydet();   // gönderim başarısız olsa da girilenler kalsın
    Promise.all([puTasGiden, puTazeleme]).then(function () { return api({ islem: 'puantajKaydet', anahtar: ANAHTAR, ornek: puOrnek, donem: PU.donem, satirlar: satirlariYap() }); }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
      puTasYaz(puTasOku().filter(function (t) { return t.o !== puOrnek || t.d !== PU.donem; }));   // hepsi gönderildi
      (PU.liste || []).forEach(function (p) { if (p.kayit) { p.kayit.taslak = false; p.kayit.gonderildi = true; } });
      puSatir.forEach(function (s) { s.kalemler.forEach(function (k) { k.b += puBelgeSay(s, k.id); }); s.taslak = false; s.gonderildi = true; s.belgeler = []; s.iz = puIz(s); }); puCiz(); puKayitYaz('');
      b.style.display = 'none';
      var m = document.createElement('div'); m.className = 'makbuz';
      m.innerHTML = '✓ <b></b> puantajı <b></b>\'de büroya ulaştı.';
      var bb = m.getElementsByTagName('b'); bb[0].textContent = c.donem; bb[1].textContent = c.zaman;
      b.parentNode.appendChild(m);
      PU.gonderim = c.zaman; depo('evrakPu_' + ANAHTAR, JSON.stringify(PU)); puKartCiz();
      api({ islem: 'firma', anahtar: ANAHTAR, puantaj: true }).then(function (y) { if (y && y.ok && y.puantaj) { PU = puTasUygula(y.puantaj, false); depo('evrakPu_' + ANAHTAR, JSON.stringify(PU)); puKartCiz(); } }).catch(function () {});
    }).catch(function (e) { h.textContent = e.message || 'Gönderilemedi, tekrar deneyin.'; h.style.display = 'block'; b.disabled = false; b.textContent = 'Puantajı Gönder'; });
  };
  puTasUygula(PU, true); puKartCiz();
  setTimeout(puTasGonder, 1500);   // önceki açılıştan bekleyen giriş varsa ilet
  /* ---------- Belge dolabı (büronun yüklediği kalıcı belgeler) ---------- */
  var belgeVeri = { liste: [], istekler: [] }, belgeOnbellek = {};
  try { belgeVeri = JSON.parse(depo('evrakBelge_' + ANAHTAR) || 'null') || belgeVeri; } catch (e) {}
  function dolapDugmesi() {
    var g = belgeVeri.liste.filter(function (b) { return b.guncel; }), y = g.some(function (b) { return b.yeni; });
    var n = g.length + gecmisBelgeler().length;
    var d = $('dolapBtn'); d.textContent = '🗄️ Belgelerim' + (n ? ' (' + n + ')' : '');
    if (y) { var s = document.createElement('span'); s.className = 'yeniEt'; s.textContent = 'YENİ'; d.appendChild(s); }
  }
  function belgeSatiri(b) {
    var d = document.createElement('div'); d.className = 'blg';
    var baslik = b.aciklama && (b.kod === 'DIGER' || b.kod === 'SICIL') ? b.aciklama : b.ad;
    var a = document.createElement('div'); a.className = 'bAd'; a.textContent = baslik + (b.donem ? ' · ' + b.donem : '');
    if (b.yeni) { var y = document.createElement('span'); y.className = 'yeniEt'; y.textContent = 'YENİ'; a.appendChild(y); }
    var s = document.createElement('small');
    s.textContent = (b.aciklama && baslik !== b.aciklama ? b.aciklama + ' · ' : '') + 'Yüklendi: ' + b.tarih;
    if (b.eski) { var e = document.createElement('span'); e.className = 'esk'; e.textContent = ' · ⚠️ eski tarihli, yenisini isteyin'; s.appendChild(e); }
    a.appendChild(s); d.appendChild(a);
    d.appendChild(dugme('İndir', '', function () { belgeAl(b, this, 'indir'); }));
    if (paylasilir()) d.appendChild(dugme('Paylaş', '', function () { belgeAl(b, this, 'paylas'); }));
    return d;
  }
  function dolapCiz() {
    var L = belgeVeri.liste || [], g = L.filter(function (b) { return b.guncel; });
    var banka = g.filter(function (b) { return b.banka; }), diger = g.filter(function (b) { return !b.banka; });
    function doldur(id, arr, bos) {
      var k = $(id); k.innerHTML = '';
      if (!arr.length) { var p = document.createElement('div'); p.className = 'ipucu'; p.textContent = bos; k.appendChild(p); return; }
      arr.forEach(function (b) { k.appendChild(belgeSatiri(b)); });
    }
    // Banka dosyası sabit sıra: vergi levhası (en son hali) → son dönem beyanname → mizan (yoksa yeri boş görünür), sonra diğerleri
    // Üstte yalnız: vergi levhası, son dönem beyannamesi (geçici ya da kurumlar/gelir, hangisi yeniyse sunucu seçer) ve mizanı
    var SIRA = [{ kod: ['VERGI_LEVHASI'], ad: 'Vergi levhası' }, { kod: ['GECICI_BEYAN', 'YILLIK_BEYAN'], ad: 'Son dönem beyannamesi' }, { kod: ['DONEM_MIZAN'], ad: 'Dönem mizanı' }];
    var bk = $('bankaListe'); bk.innerHTML = '';
    SIRA.forEach(function (t) {
      var x = banka.filter(function (b) { return t.kod.indexOf(b.kod) >= 0; })[0];
      if (x) { bk.appendChild(belgeSatiri(x)); return; }
      var d = document.createElement('div'); d.className = 'blg'; d.style.opacity = '.5';
      var a = document.createElement('div'); a.className = 'bAd'; a.textContent = t.ad;
      var sm = document.createElement('small'); sm.textContent = 'Büro tarafından yüklenecek'; a.appendChild(sm); d.appendChild(a); bk.appendChild(d);
    });
    banka.filter(function (b) { return !SIRA.some(function (t) { return t.kod.indexOf(b.kod) >= 0; }); }).forEach(function (b) { bk.appendChild(belgeSatiri(b)); });
    digerSecimCiz(diger);
    // Önceki yıllara ait belgeler (her türün en yenisi yukarıda; eskiler burada, kaybolmasın)
    var gecmis = gecmisBelgeler(), gk = $('gecmisListe'); gk.innerHTML = '';
    gecmis.forEach(function (b) { gk.appendChild(belgeSatiri(b)); });
    $('gecmisKart').style.display = gecmis.length ? '' : 'none';
    $('gecmisBaslik').textContent = '🗂️ Önceki yıllara ait belgeler (' + gecmis.length + ')';
    $('hepsiniPaylas').style.display = banka.length > 1 ? '' : 'none';
    $('hepsiniPaylas').textContent = paylasilir() ? '📤 Hepsini paylaş' : '⬇️ Hepsini indir';
    $('gecmisPaylas').style.display = gecmis.length > 1 ? '' : 'none';
    $('gecmisPaylas').textContent = paylasilir() ? '📤 Hepsini paylaş' : '⬇️ Hepsini indir';
    delete $('gecmisPaylas').dataset.eski;
    var ik = $('istekler'); ik.innerHTML = '';
    (belgeVeri.istekler || []).forEach(function (i) {
      var d = document.createElement('div'); d.className = 'ipucu'; d.style.marginTop = '10px';
      d.textContent = '⏳ İstediniz: ' + i.metin + ' (' + i.zaman + ')'; ik.appendChild(d);
    });
    dolapDugmesi();
  }
  // Önceki yıllar: yukarıda gösterilen belgenin aynı dönemli eski kopyası tekrar çıkmasın (ör. 2025 levhası iki kez yüklenmişse)
  function gecmisBelgeler() {
    var L = belgeVeri.liste || [], ust = {};
    L.forEach(function (b) { if (b.guncel && b.donem) ust[b.kod + '|' + b.donem] = 1; });
    return L.filter(function (b) { return !b.guncel && !(b.donem && ust[b.kod + '|' + b.donem]); });
  }
  var digerSecenek = [];
  function digerSecimCiz(diger) {   // açılır liste: sadece dolapta olan belgeler
    var sec = $('digerSec'), onceki = sec.value; sec.innerHTML = ''; digerSecenek = [];
    function ekle(deger, yazi, veri) { var o = document.createElement('option'); o.value = deger; o.textContent = yazi; sec.appendChild(o); digerSecenek.push({ deger: deger, belge: veri }); }
    ekle('', diger.length ? 'Belge seçin…' : 'Henüz belge yüklenmedi', null);
    diger.forEach(function (b) { ekle(b.id, (b.aciklama || b.ad) + (b.donem ? ' · ' + b.donem : ''), b); });
    ekle('BASKA', 'Başka bir belge…', null);
    sec.value = digerSecenek.some(function (x) { return x.deger === onceki; }) ? onceki : '';
    digerSonucCiz();
  }
  function digerSonucCiz() {
    var v = $('digerSec').value, k = $('digerSonuc'); k.innerHTML = '';
    $('baskaAlan').style.display = v === 'BASKA' ? '' : 'none';
    var s = digerSecenek.filter(function (x) { return x.deger === v; })[0];
    if (s && s.belge) { var r = belgeSatiri(s.belge); r.style.borderTop = 'none'; r.style.marginTop = '6px'; k.appendChild(r); }
  }
  $('digerSec').onchange = digerSonucCiz;
  function belgeDosya(b) {
    if (belgeOnbellek[b.id]) return Promise.resolve(belgeOnbellek[b.id]);
    return api({ islem: 'belge', anahtar: ANAHTAR, id: b.id }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'İndirilemedi');
      var bin = atob(c.veri), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var f = new File([arr], c.ad || (b.ad + '.pdf'), { type: c.tip || 'application/pdf' });
      belgeOnbellek[b.id] = f; b.yeni = false; return f;
    });
  }
  function indir(f) {
    var url = URL.createObjectURL(f), a = document.createElement('a');
    a.href = url; a.download = f.name; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  function paylas(files, btn, eski) {
    // Paylaşım ekranı dokunuşa bağlı açılır; indirme uzun sürdüyse ikinci dokunuş istenir
    return navigator.share({ files: files, title: 'Belgeler' }).then(function () { btn.textContent = eski; })
      .catch(function (e) {
        if (e && e.name === 'AbortError') { btn.textContent = eski; return; }
        btn.textContent = '📤 Hazır, paylaşmak için dokunun';
      });
  }
  function belgeAl(b, btn, ne) {
    var eski = btn.dataset.eski || btn.textContent; btn.dataset.eski = eski;
    var hazir = belgeOnbellek[b.id];
    if (hazir) { if (ne === 'paylas') paylas([hazir], btn, eski); else indir(hazir); return; }
    if (!navigator.onLine) { alert('İnternet bağlantısı yok.'); return; }
    btn.textContent = '…'; btn.disabled = true;
    belgeDosya(b).then(function (f) {
      btn.disabled = false;
      if (ne === 'paylas') return paylas([f], btn, eski);
      btn.textContent = eski; indir(f);
    }).catch(function (e) { btn.disabled = false; btn.textContent = eski; alert(e.message || 'İndirilemedi, internetinizi kontrol edin.'); });
  }
  function topluPaylas(btn, liste) {
    var eski = btn.dataset.eski || btn.textContent; btn.dataset.eski = eski;
    if (!liste.length) return;
    var hepsi = liste.every(function (b) { return belgeOnbellek[b.id]; });
    if (hepsi) {
      var fs = liste.map(function (b) { return belgeOnbellek[b.id]; });
      if (paylasilir()) paylas(fs, btn, eski); else fs.forEach(indir);
      return;
    }
    if (!navigator.onLine) { alert('İnternet bağlantısı yok.'); return; }
    btn.disabled = true; btn.textContent = 'Belgeler hazırlanıyor… (0/' + liste.length + ')';
    var n = 0;
    Promise.all(liste.map(function (b) { return belgeDosya(b).then(function (f) { n++; btn.textContent = 'Belgeler hazırlanıyor… (' + n + '/' + liste.length + ')'; return f; }); }))
      .then(function (fs) {
        btn.disabled = false;
        if (paylasilir()) return paylas(fs, btn, eski);
        btn.textContent = eski; fs.forEach(indir);
      }).catch(function (e) { btn.disabled = false; btn.textContent = eski; alert(e.message || 'Hazırlanamadı, tekrar deneyin.'); });
  }
  $('hepsiniPaylas').onclick = function () { topluPaylas(this, (belgeVeri.liste || []).filter(function (b) { return b.guncel && b.banka; })); };
  $('gecmisPaylas').onclick = function () { topluPaylas(this, gecmisBelgeler()); };
  $('gecmisKart').addEventListener('toggle', function () { $('gecmisOk').textContent = this.open ? '▴ Kapat' : '▾ Aç'; });
  $('dolapBtn').onclick = function () { $('gecmisKart').open = false; dolapCiz(); $('dolap').classList.add('acik'); };
  $('dolapKapat').onclick = function () { $('dolap').classList.remove('acik'); dolapDugmesi(); };
  $('istekGonder').onclick = function () {
    var m = $('istekMetin').value.trim(), b = this;
    if (m.length < 3) { alert('Hangi belgeye ihtiyacınız olduğunu yazın.'); return; }
    if (!navigator.onLine) { alert('İnternet bağlantısı yok.'); return; }
    b.disabled = true; b.textContent = 'Gönderiliyor…';
    api({ islem: 'belgeIste', anahtar: ANAHTAR, metin: m }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
      $('istekMetin').value = '';
      belgeVeri.istekler = (belgeVeri.istekler || []).concat([{ metin: m, zaman: c.zaman }]);
      depo('evrakBelge_' + ANAHTAR, JSON.stringify(belgeVeri)); dolapCiz();
    }).catch(function (e) { alert(e.message || 'Gönderilemedi, tekrar deneyin.'); })
      .then(function () { b.disabled = false; b.textContent = 'Büroya iste'; });
  };
  dolapDugmesi();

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

  /* ---------- Tür seçimi ---------- */
  var sonTur = depo('evrakSonTur') || '';
  function turleriCiz() {
    var k = $('turSec'); k.innerHTML = '';
    turler.forEach(function (t) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'tur2'; b.textContent = t; b.setAttribute('data-tur', t);
      b.onclick = function () { if (D.soru) return; D.tur = sonTur = t; depo('evrakSonTur', t); turGoster(); };
      k.appendChild(b);
    });
    if (window.D) turGoster();
  }
  function turGoster() {
    document.querySelectorAll('.tur2').forEach(function (x) { x.classList.toggle('secili', x.getAttribute('data-tur') === D.tur); });
    var yok = !D.tur;
    $('kirpBtn').disabled = yok; $('aynenBtn').disabled = yok;
    $('kirpBtn').textContent = yok ? 'Önce evrak türünü seçin' : (D.pdf ? '✓ Ekle' : '✓ Kırp ve Ekle');
  }

  $('kameraBtn').onclick = function () { aktifSoru = null; aktifTalep = null; canliAc(); };
  $('dosyaBtn').onclick = function () { aktifSoru = null; aktifTalep = null; $('dosya').click(); };
  $('kamera').onchange = function (e) { kuyrugaAl(e.target.files); e.target.value = ''; };
  $('dosya').onchange = function (e) { kuyrugaAl(e.target.files); e.target.value = ''; };

  /* ---------- Düzenleme kuyruğu ---------- */
  var duzenKuyrugu = [];
  function kuyrugaAl(files) {
    var resimler = [];
    for (var r0 = 0; r0 < files.length; r0++) if (!belgeTipi(files[r0])) resimler.push(files[r0]);
    if (files.length >= 2 && resimler.length === files.length && !aktifSoru && !aktifTalep) { topluAc(resimler); return; }
    if (files.length === 1 && resimler.length === 1 && izOku()[dosyaIz(files[0])] && !confirm('Bu fotoğraf daha önce gönderilmiş. Yine de gönderilsin mi?')) return;
    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var bt0 = belgeTipi(f);
      if (bt0 && bt0.yasak) { ozet('hata', YASAK_MESAJ); continue; }
      if (bt0) { if (f.size > 20 * 1024 * 1024) { ozet('hata', 'Dosya çok büyük (en fazla 20 MB).'); continue; } duzenKuyrugu.push(f); continue; }
      duzenKuyrugu.push(f);
    }
    if (!$('duzen').classList.contains('acik')) siradaki();
  }
  function siradaki() {
    if (!duzenKuyrugu.length) return;
    var f = duzenKuyrugu.shift();
    var bt = belgeTipi(f);
    if (bt) {
      var r = new FileReader();
      r.onload = function () { pdfAc(f.name, String(r.result).split(',')[1], bt); };
      r.onerror = function () { ozet('hata', 'Dosya okunamadı.'); siradaki(); };
      r.readAsDataURL(f); return;
    }
    var img = new Image(), iz = dosyaIz(f);
    img.onload = function () { duzenleyiciAc(img); D.iz = iz; };
    img.onerror = function () { ozet('hata', 'Fotoğraf açılamadı, lütfen tekrar çekin.'); siradaki(); };
    img.src = URL.createObjectURL(f);
  }

  /* ---------- Köşe düzenleyici ---------- */
  var D = window.D = { img: null, olcek: 1, kose: null, tut: -1, tur: '' };
  var cvs = $('duzenCanvas'), ctx = cvs.getContext('2d');

  function pdfAc(ad, veri, bt) {
    bt = bt || { tip: 'application/pdf', etiket: '📄 PDF' };
    D.img = null; D.pdf = veri; D.pdfTip = bt.tip; D.pdfAd = ad; D.tur = sonTur; soruTuru();
    cvs.style.display = 'none'; $('pdfBilgi').style.display = 'block'; $('pdfBilgi').textContent = bt.etiket.split(' ')[0] + ' ' + ad;
    $('duzenBaslik').textContent = bt.excel ? 'Excel dosyası' : (bt.diger ? 'Dosya' : 'PDF dosyası'); $('duzenAlt').textContent = 'Türünü seçip gönderin';
    $('aynenBtn').style.display = 'none';
    $('duzen').classList.add('acik'); turGoster();
  }

  function duzenleyiciAc(img) {
    D.img = img; D.pdf = null; D.tur = sonTur; soruTuru();
    cvs.style.display = ''; $('pdfBilgi').style.display = 'none'; $('aynenBtn').style.display = '';
    $('duzen').classList.add('acik'); turGoster();
    var alan = $('duzenAlan');
    var aw = alan.clientWidth - 16, ah = alan.clientHeight - 16;
    D.olcek = Math.min(aw / img.naturalWidth, ah / img.naturalHeight);
    cvs.width = Math.round(img.naturalWidth * D.olcek);
    cvs.height = Math.round(img.naturalHeight * D.olcek);
    var w = img.naturalWidth, h = img.naturalHeight, p = 0.04;
    D.kose = [[w * p, h * p], [w * (1 - p), h * p], [w * (1 - p), h * (1 - p)], [w * p, h * (1 - p)]];
    D.bulundu = false;
    if (cvHazir) { koseBul(); }
    else {
      $('duzenBaslik').textContent = 'Kenar bulma hazırlanıyor…';
      window._cvBekleyen = function () { window._cvBekleyen = null; if ($('duzen').classList.contains('acik') && !D.bulundu && D.img) { koseBul(); ciz2(); } };
    }
    ciz2();
  }

  // Görüntüde evrakı arar; bulursa kaynak koordinatlarında 4 köşe döner, yoksa null
  function koseHesapla(kaynak, w, h, boy) {
    var tem = [], sonuc = null;
    function T(m) { tem.push(m); return m; }
    try {
      var k = Math.min(1, boy / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext('2d').drawImage(kaynak, 0, 0, c.width, c.height);
      var A = c.width * c.height, P = 10;

      function dortgen(ct) {
        var hull = T(new cv.Mat()); cv.convexHull(ct, hull, false, true);
        var cevre = cv.arcLength(ct, true), q = null;
        var eps = [0.02, 0.03, 0.05, 0.08, 0.12];
        for (var e = 0; e < eps.length && !q; e++) {
          var yak = T(new cv.Mat()); cv.approxPolyDP(hull, yak, eps[e] * cevre, true);
          if (yak.rows === 4) { q = []; for (var j = 0; j < 4; j++) q.push([yak.data32S[j * 2], yak.data32S[j * 2 + 1]]); }
        }
        var ha = cv.contourArea(hull);
        if (q) { var qm = T(cv.matFromArray(4, 1, cv.CV_32SC2, [].concat.apply([], q))); if (ha / Math.max(1, cv.contourArea(qm)) > 1.01) q = null; }
        if (!q) { // evrakın bir kısmı kesiliyorsa: onu tamamen içine alan döndürülmüş dikdörtgen
          var r = cv.minAreaRect(hull), cx = r.center.x, cy = r.center.y, a = r.angle * Math.PI / 180;
          var hw = r.size.width / 2, hh = r.size.height / 2, ca = Math.cos(a), sa = Math.sin(a);
          q = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(function (p) { return [cx + p[0] * ca - p[1] * sa, cy + p[0] * sa + p[1] * ca]; });
        }
        return q;
      }
      function enBuyuk(ikili, mn, mx) {
        var kk = T(new cv.MatVector()), hh = T(new cv.Mat()), enA = mn, en = -1;
        cv.findContours(ikili, kk, hh, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);
        for (var i = 0; i < kk.size(); i++) { var ct = T(kk.get(i)), a = cv.contourArea(ct); if (a > enA && a < mx) { enA = a; en = i; } }
        return en >= 0 ? dortgen(T(kk.get(en))) : null;
      }

      var src = T(cv.imread(c)), bul = T(new cv.Mat());
      cv.GaussianBlur(src, bul, new cv.Size(5, 5), 0);

      // 1) Beyaz/açık renkli kâğıt: düşük renk doygunluğu + yüksek parlaklık
      var rgb = T(new cv.Mat()), hsv = T(new cv.Mat()), kan = T(new cv.MatVector());
      cv.cvtColor(bul, rgb, cv.COLOR_RGBA2RGB); cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV); cv.split(hsv, kan);
      var V = T(kan.get(2)), vt = T(new cv.Mat());
      var vEsik = cv.threshold(V, vt, 0, 255, cv.THRESH_BINARY + cv.THRESH_OTSU);
      var vMin = Math.max(110, (typeof vEsik === 'number' ? vEsik : 128) * 0.9);
      var alt = T(new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [0, 0, vMin, 0]));
      var ust = T(new cv.Mat(hsv.rows, hsv.cols, hsv.type(), [180, 70, 255, 255]));
      var maske = T(new cv.Mat()); cv.inRange(hsv, alt, ust, maske);
      var k15 = T(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(15, 15)));
      var k5 = T(cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(5, 5)));
      cv.morphologyEx(maske, maske, cv.MORPH_CLOSE, k15); cv.morphologyEx(maske, maske, cv.MORPH_OPEN, k5);
      var mp = T(new cv.Mat()); cv.copyMakeBorder(maske, mp, P, P, P, P, cv.BORDER_CONSTANT, new cv.Scalar(0));
      var enIyi = enBuyuk(mp, A * 0.08, A * 0.95);

      // 2) Bulunamazsa: kenar (Canny) yöntemi
      if (!enIyi) {
        var gri = T(new cv.Mat()), gp = T(new cv.Mat()), kenar = T(new cv.Mat());
        cv.cvtColor(bul, gri, cv.COLOR_RGBA2GRAY);
        cv.copyMakeBorder(gri, gp, P, P, P, P, cv.BORDER_REPLICATE);
        cv.Canny(gp, kenar, 50, 150); cv.dilate(kenar, kenar, k5);
        enIyi = enBuyuk(kenar, A * 0.12, A * 0.92);
      }

      if (enIyi) {
        sonuc = sirala(enIyi.map(function (p) {
          return [Math.max(0, Math.min(w, (p[0] - P) / k)), Math.max(0, Math.min(h, (p[1] - P) / k))];
        }));
      }
    } catch (e) { sonuc = null; }
    finally { tem.forEach(function (m) { try { m.delete(); } catch (e) {} }); }
    return sonuc;
  }

  function koseBul() {
    var q = koseHesapla(D.img, D.img.naturalWidth, D.img.naturalHeight, 900);
    if (q) { D.kose = q; D.bulundu = true; $('duzenBaslik').textContent = 'Evrak bulundu ✓'; }
    else { $('duzenBaslik').textContent = 'Kenarlar bulunamadı'; $('duzenAlt').textContent = 'Köşe noktalarını evrakın köşelerine sürükleyin'; }
    kaliteKontrol();
  }

  // Bulanık / karanlık fotoğraf uyarısı (evrak bölgesine bakılır)
  function kaliteKontrol() {
    var u = $('kaliteUyari'); u.style.display = 'none';
    if (!cvHazir || !D.img) return;
    var g = null, l = null, mo = null, sd = null;
    try {
      var xs = D.kose.map(function (p) { return p[0]; }), ys = D.kose.map(function (p) { return p[1]; });
      var x0 = Math.max(0, Math.min.apply(0, xs)), y0 = Math.max(0, Math.min.apply(0, ys));
      var w = Math.min(D.img.naturalWidth, Math.max.apply(0, xs)) - x0, h = Math.min(D.img.naturalHeight, Math.max.apply(0, ys)) - y0;
      if (w < 50 || h < 50) return;
      var k = Math.min(1, 900 / Math.max(w, h));
      var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
      c.getContext('2d').drawImage(D.img, x0, y0, w, h, 0, 0, c.width, c.height);
      var src = cv.imread(c); g = new cv.Mat(); cv.cvtColor(src, g, cv.COLOR_RGBA2GRAY); src.delete();
      l = new cv.Mat(); cv.Laplacian(g, l, cv.CV_64F);
      mo = new cv.Mat(); sd = new cv.Mat(); cv.meanStdDev(l, mo, sd);
      var keskin = Math.pow(sd.data64F[0], 2), parlak = cv.mean(g)[0];
      var bul = keskin < 60, kar = parlak < 80;
      if (bul || kar) {
        u.textContent = '⚠️ Fotoğraf ' + (bul && kar ? 'bulanık ve çok karanlık' : bul ? 'bulanık' : 'çok karanlık') + ' görünüyor. Okunmayabilir, tekrar çekmeniz önerilir.';
        u.style.display = 'block';
      }
    } catch (e) {} finally { [g, l, mo, sd].forEach(function (x) { try { if (x) x.delete(); } catch (e) {} }); }
  }

  // sol üst, sağ üst, sağ alt, sol alt
  function sirala(p) {
    var t = p.slice().sort(function (a, b) { return (a[0] + a[1]) - (b[0] + b[1]); });
    var su = t[0], sa = t[3];
    var ort = [t[1], t[2]].sort(function (a, b) { return (a[1] - a[0]) - (b[1] - b[0]); });
    return [su, ort[0], sa, ort[1]];
  }

  function ciz2() {
    var s = D.olcek;
    ctx.clearRect(0, 0, cvs.width, cvs.height);
    ctx.drawImage(D.img, 0, 0, cvs.width, cvs.height);
    ctx.save();
    ctx.fillStyle = 'rgba(15,23,42,0.45)';
    ctx.beginPath(); ctx.rect(0, 0, cvs.width, cvs.height);
    ctx.moveTo(D.kose[0][0] * s, D.kose[0][1] * s);
    for (var i = 3; i >= 1; i--) ctx.lineTo(D.kose[i][0] * s, D.kose[i][1] * s);
    ctx.closePath(); ctx.fill('evenodd');
    ctx.strokeStyle = '#22c55e'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(D.kose[0][0] * s, D.kose[0][1] * s);
    for (var j = 1; j < 4; j++) ctx.lineTo(D.kose[j][0] * s, D.kose[j][1] * s);
    ctx.closePath(); ctx.stroke();
    D.kose.forEach(function (k, i) {
      ctx.beginPath(); ctx.arc(k[0] * s, k[1] * s, i === D.tut ? 16 : 12, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#22c55e'; ctx.stroke();
    });
    ctx.restore();
  }

  function nokta(e) {
    var r = cvs.getBoundingClientRect();
    var t = e.touches ? e.touches[0] : e;
    return [(t.clientX - r.left) * (cvs.width / r.width) / D.olcek, (t.clientY - r.top) * (cvs.height / r.height) / D.olcek];
  }
  function basla(e) {
    if (!D.img) return;
    var p = nokta(e), en = -1, mes = 45 / D.olcek;
    D.kose.forEach(function (k, i) { var d = Math.hypot(k[0] - p[0], k[1] - p[1]); if (d < mes) { mes = d; en = i; } });
    D.tut = en; if (en >= 0) { e.preventDefault(); ciz2(); }
  }
  function surukle(e) {
    if (D.tut < 0 || !D.img) return; e.preventDefault();
    var p = nokta(e), w = D.img.naturalWidth, h = D.img.naturalHeight;
    D.kose[D.tut] = [Math.max(0, Math.min(w, p[0])), Math.max(0, Math.min(h, p[1]))]; ciz2();
  }
  function birak() { if (D.tut >= 0) { D.tut = -1; ciz2(); } }
  cvs.addEventListener('touchstart', basla, { passive: false });
  cvs.addEventListener('touchmove', surukle, { passive: false });
  cvs.addEventListener('touchend', birak);
  cvs.addEventListener('mousedown', basla);
  window.addEventListener('mousemove', surukle);
  window.addEventListener('mouseup', birak);

  function kapat() {
    $('duzen').classList.remove('acik');
    $('duzenBaslik').textContent = 'Köşeleri kontrol edin'; $('duzenAlt').textContent = 'Gerekirse köşe noktalarını parmağınızla sürükleyin';
    D.img = null; D.pdf = null; D.pdfTip = null; D.pdfAd = null; D.iz = ''; $('kaliteUyari').style.display = 'none';
    siradaki();
    if (!$('duzen').classList.contains('acik')) canliDevam();
  }
  $('iptalBtn').onclick = function () { if (CK.acik && CK.kilit) { CK.kilit = false; CK.kilitKose = null; CK.sayi = Math.max(0, CK.sayi - 1); } kapat(); };

  // Fotoğrafı kırpmadan, aynı kaliteyle (uzun kenar en fazla MAKS) tuvale alır
  function aynenTuval(img) {
    var w = img.naturalWidth, h = img.naturalHeight, o = Math.min(1, MAKS / Math.max(w, h));
    var c = document.createElement('canvas'); c.width = Math.round(w * o); c.height = Math.round(h * o);
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
    return c;
  }
  // 4 köşeye göre düzleştirip kırpar (Kırp ve Ekle ile aynı); hata olursa istisna atar
  function koseKirp(img, k) {
    var src, dst, M, sp, dp;
    try {
      var gen = Math.max(Math.hypot(k[1][0] - k[0][0], k[1][1] - k[0][1]), Math.hypot(k[2][0] - k[3][0], k[2][1] - k[3][1]));
      var yuk = Math.max(Math.hypot(k[3][0] - k[0][0], k[3][1] - k[0][1]), Math.hypot(k[2][0] - k[1][0], k[2][1] - k[1][1]));
      var o = Math.min(1, MAKS / Math.max(gen, yuk));
      var W = Math.max(50, Math.round(gen * o)), H = Math.max(50, Math.round(yuk * o));
      var iw = img.naturalWidth, ih = img.naturalHeight, ko = Math.min(1, 3200 / Math.max(iw, ih));
      var c0 = document.createElement('canvas'); c0.width = Math.round(iw * ko); c0.height = Math.round(ih * ko);
      c0.getContext('2d').drawImage(img, 0, 0, c0.width, c0.height);
      src = cv.imread(c0); dst = new cv.Mat();
      sp = cv.matFromArray(4, 1, cv.CV_32FC2, [k[0][0] * ko, k[0][1] * ko, k[1][0] * ko, k[1][1] * ko, k[2][0] * ko, k[2][1] * ko, k[3][0] * ko, k[3][1] * ko]);
      dp = cv.matFromArray(4, 1, cv.CV_32FC2, [0, 0, W, 0, W, H, 0, H]);
      M = cv.getPerspectiveTransform(sp, dp);
      cv.warpPerspective(src, dst, M, new cv.Size(W, H), cv.INTER_LINEAR, cv.BORDER_REPLICATE, new cv.Scalar());
      var c = document.createElement('canvas'); cv.imshow(c, dst);
      return c;
    } finally {
      [src, dst, M, sp, dp].forEach(function (m) { try { if (m) m.delete(); } catch (e) {} });
    }
  }

  $('aynenBtn').onclick = function () {
    if (!D.tur || !D.img) return;
    resimEkle(aynenTuval(D.img)); kapat();
  };

  $('kirpBtn').onclick = function () {
    if (!D.tur) return;
    if (D.pdf) { evrakEkle({ veri: D.pdf, tip: D.pdfTip || 'application/pdf', ad: D.pdfAd || '', onizleme: null, tur: D.tur, soru: D.soru, talep: D.talep, talepYazi: D.talepYazi }); if (D.soru) soruEvrakEklendi(D.soru); if (D.talep) talepEvrakEklendi(D.talep); kapat(); return; }
    if (!cvHazir) { $('aynenBtn').onclick(); return; }
    var c;
    try { c = koseKirp(D.img, D.kose); } catch (e) { $('aynenBtn').onclick(); return; }
    resimEkle(c); kapat();
  };

  /* ---------- Toplu gönderim: galeriden birden çok fotoğraf (29.12.2026) ----------
   * Tür bir kez seçilir; her fotoğrafta evrakın kenarı bulunursa Kırp ve Ekle'deki gibi kırpılır, bulunamazsa
   * olduğu gibi gider (kalite aynı). Daha önce gönderilen fotoğraf (ad + boyut, 30 gün) yeniden gönderilmez. */
  var IZ_ANAHTAR = 'evrakIzler_' + ANAHTAR;
  function izOku() { try { var o = JSON.parse(depo(IZ_ANAHTAR) || '{}'), s = Date.now() - 30 * 864e5, y = {}; for (var k in o) if (o[k] > s) y[k] = o[k]; return y; } catch (e) { return {}; } }
  function izYaz(iz) { if (!iz) return; var o = izOku(); o[iz] = Date.now(); depo(IZ_ANAHTAR, JSON.stringify(o)); }
  function dosyaIz(f) { return f && f.size ? String(f.name || '') + '|' + f.size : ''; }
  function dortgenAlan(q) { var a = 0; for (var i = 0; i < 4; i++) { var j = (i + 1) % 4; a += q[i][0] * q[j][1] - q[j][0] * q[i][1]; } return Math.abs(a) / 2; }

  var TP = { dosyalar: [], atla: {}, tur: '', url: [] };
  function topluAc(files) {
    TP.dosyalar = files; TP.atla = {}; TP.tur = sonTur;
    var iz = izOku(); files.forEach(function (f, i) { if (iz[dosyaIz(f)]) TP.atla[i] = true; });
    var g = $('tpGrid'); g.innerHTML = ''; TP.url = [];
    files.forEach(function (f, i) {
      if (i >= 12) return;
      var d = document.createElement('div'); d.className = 'tpK' + (TP.atla[i] ? ' gitti' : '');
      var u = URL.createObjectURL(f); TP.url.push(u);
      var im = document.createElement('img'); im.src = u; d.appendChild(im);
      var e = document.createElement('span'); e.textContent = 'gönderildi'; d.appendChild(e);
      d.onclick = function () { if (TP.atla[i]) delete TP.atla[i]; else if (izOku()[dosyaIz(f)]) TP.atla[i] = true; else return; d.classList.toggle('gitti', !!TP.atla[i]); topluCiz(); };
      g.appendChild(d);
    });
    var k = $('tpTurSec'); k.innerHTML = '';
    turler.forEach(function (t) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'tur2'; b.textContent = t; b.setAttribute('data-tur', t);
      b.onclick = function () { TP.tur = sonTur = t; depo('evrakSonTur', t); topluCiz(); };
      k.appendChild(b);
    });
    topluCiz(); $('toplu').classList.add('acik');
  }
  function topluCiz() {
    var n = TP.dosyalar.length, at = Object.keys(TP.atla).length, g = n - at;
    $('tpBaslik').textContent = n + ' fotoğraf seçildi';
    $('tpFazla').textContent = n > 12 ? '+' + (n - 12) + ' fotoğraf daha' : '';
    var u = $('tpUyari'); u.style.display = at ? 'block' : 'none';
    u.textContent = '⚠ ' + at + ' fotoğraf daha önce gönderilmiş, tekrar gönderilmeyecek. Yine de göndermek için fotoğrafa dokunun.';
    document.querySelectorAll('#tpTurSec .tur2').forEach(function (x) { x.classList.toggle('secili', x.getAttribute('data-tur') === TP.tur); });
    var b = $('tpGonder'); b.disabled = !TP.tur || !g;
    b.textContent = !g ? 'Gönderilecek fotoğraf yok' : (!TP.tur ? 'Önce evrak türünü seçin' : '✓ ' + g + ' evrakı gönder');
  }
  function topluKapat() { $('toplu').classList.remove('acik'); TP.url.forEach(function (u) { try { URL.revokeObjectURL(u); } catch (e) {} }); TP.url = []; $('tpGrid').innerHTML = ''; }
  $('tpIptal').onclick = function () { topluKapat(); TP.dosyalar = []; };
  $('tpTek').onclick = function () { var l = TP.dosyalar.filter(function (f, i) { return !TP.atla[i]; }); topluKapat(); TP.dosyalar = []; l.forEach(function (f) { duzenKuyrugu.push(f); }); if (!$('duzen').classList.contains('acik')) siradaki(); };
  $('tpGonder').onclick = function () {
    var l = TP.dosyalar.filter(function (f, i) { return !TP.atla[i]; }), tur = TP.tur, i = 0;
    if (!tur || !l.length) return;
    topluKapat(); TP.dosyalar = [];
    ozet('bekle', '⏳ ' + l.length + ' evrak hazırlanıyor…');
    (function sonraki() {
      if (i >= l.length) return;
      var f = l[i++], u = URL.createObjectURL(f), img = new Image();
      img.onload = function () {
        var c = null;
        try {
          if (cvHazir) {
            var q = koseHesapla(img, img.naturalWidth, img.naturalHeight, 900);
            if (q && dortgenAlan(q) >= img.naturalWidth * img.naturalHeight * 0.25) c = koseKirp(img, q);   // küçük bir parça bulduysa kırpmaz
          }
        } catch (e) { c = null; }
        if (!c) c = aynenTuval(img);
        try { URL.revokeObjectURL(u); } catch (e) {}
        resimEkle(c, { tur: tur, iz: dosyaIz(f) });
        setTimeout(sonraki, 30);
      };
      img.onerror = function () { try { URL.revokeObjectURL(u); } catch (e) {} ozet('hata', 'Bir fotoğraf açılamadı, diğerleri gönderiliyor.'); setTimeout(sonraki, 30); };
      img.src = u;
    })();
  };


  /* ---------- Canlı kamera: yeşil çerçeve kılavuz, çekimi mükellef tuşla yapar ---------- */
  var CK = { akis: null, acik: false, dongu: null, mesgul: false, son: null, sabit: 0, kilit: false, kilitKose: null, bos: 0, sayi: 0 };
  var vid = $('canliVideo'), cciz = $('canliCiz'), cctx = cciz.getContext('2d');

  function canliAc() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('kamera').click(); return; }
    $('canli').classList.add('acik'); canliYazi('Kamera açılıyor…', '');
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } })
      .then(function (akis) {
        CK.akis = akis; CK.acik = true; vid.srcObject = akis;
        return vid.play();
      })
      .then(function () { CK.sayi = 0; canliDevam(); })
      .catch(function () { canliKapat(); $('kamera').click(); });
  }
  function canliKapat() {
    CK.acik = false; clearTimeout(CK.dongu); CK.dongu = null;
    if (CK.akis) CK.akis.getTracks().forEach(function (t) { t.stop(); });
    CK.akis = null; vid.srcObject = null; $('canli').classList.remove('acik');
  }
  function canliDevam() {
    if (!CK.acik) return;
    CK.son = null; CK.sabit = 0; CK.mesgul = false;
    $('canli').classList.remove('dondu');
    canliYazi(CK.sayi ? 'Sıradaki evrakı koyun' : 'Evrakı çerçeveye alın', CK.sayi ? CK.sayi + ' evrak eklendi' : 'Yeşil olunca ortadaki tuşa basın');
    clearTimeout(CK.dongu); CK.dongu = setTimeout(canliBak, 150);
  }
  function canliYazi(ust, alt) { $('canliUst').textContent = ust; $('canliAlt').textContent = alt; }

  function goruntuKutusu() { // videonun ekranda kapladığı alan (object-fit: contain)
    var W = cciz.clientWidth, H = cciz.clientHeight, vw = vid.videoWidth, vh = vid.videoHeight;
    var o = Math.min(W / vw, H / vh);
    return { o: o, x: (W - vw * o) / 2, y: (H - vh * o) / 2 };
  }
  function cerceveCiz(q, renk) {
    var r = window.devicePixelRatio || 1;
    if (cciz.width !== cciz.clientWidth * r) { cciz.width = cciz.clientWidth * r; cciz.height = cciz.clientHeight * r; }
    cctx.setTransform(r, 0, 0, r, 0, 0); cctx.clearRect(0, 0, cciz.clientWidth, cciz.clientHeight);
    if (!q) return;
    var b = goruntuKutusu();
    cctx.beginPath();
    q.forEach(function (p, i) { var x = b.x + p[0] * b.o, y = b.y + p[1] * b.o; if (i) cctx.lineTo(x, y); else cctx.moveTo(x, y); });
    cctx.closePath(); cctx.fillStyle = renk === '#22c55e' ? 'rgba(34,197,94,0.18)' : 'rgba(250,204,21,0.12)'; cctx.fill();
    cctx.lineWidth = 4; cctx.strokeStyle = renk; cctx.stroke();
  }
  function fark(a, b) { // iki köşe dizisi arasındaki en büyük kayma (çapraza oranla)
    var d = Math.hypot(vid.videoWidth, vid.videoHeight), m = 0;
    for (var i = 0; i < 4; i++) m = Math.max(m, Math.hypot(a[i][0] - b[i][0], a[i][1] - b[i][1]) / d);
    return m;
  }
  function alan(q) { var a = 0; for (var i = 0; i < 4; i++) { var j = (i + 1) % 4; a += q[i][0] * q[j][1] - q[j][0] * q[i][1]; } return Math.abs(a) / 2; }

  function canliBak() {
    if (!CK.acik || CK.mesgul || $('duzen').classList.contains('acik')) return;
    if (!cvHazir || !vid.videoWidth) { canliYazi('Kenar bulma hazırlanıyor…', 'Bir saniye'); CK.dongu = setTimeout(canliBak, 300); return; }
    var vw = vid.videoWidth, vh = vid.videoHeight;
    var q = koseHesapla(vid, vw, vh, 480);
    if (q && alan(q) < vw * vh * 0.12) q = null;          // çok küçükse evrak sayma
    if (CK.kilit) {                                         // az önce çekilen evrak hâlâ önünde mi?
      if (!q) { if (++CK.bos >= 2) { CK.kilit = false; CK.kilitKose = null; } }
      else if (fark(q, CK.kilitKose) > 0.12) { CK.kilit = false; CK.kilitKose = null; }
      else CK.bos = 0;
      cerceveCiz(q, '#facc15');
      if (CK.kilit) { CK.dongu = setTimeout(canliBak, 250); return; }
      canliYazi('Evrakı çerçeveye alın', CK.sayi + ' evrak eklendi');
    }
    if (q && CK.son && fark(q, CK.son) < 0.015) CK.sabit++; else CK.sabit = q ? 1 : 0;
    CK.son = q;
    var uzak = q && alan(q) < vw * vh * 0.28;              // evrak ekranın küçük bir kısmındaysa yaklaştır
    var hazir = q && !uzak && CK.sabit >= 2;               // kendiliğinden çekmez; yeşil = tuşa basmaya hazır
    cerceveCiz(q, hazir ? '#22c55e' : '#facc15');
    if (!q) canliYazi('Evrakı çerçeveye alın', CK.sayi ? CK.sayi + ' evrak eklendi' : 'Koyu bir zemin üzerinde daha kolay bulur');
    else if (uzak) canliYazi('Biraz yaklaştırın', 'Evrak ekranı daha çok doldursun');
    else if (hazir) canliYazi('Hazır, ortadaki tuşa basın', CK.sayi ? CK.sayi + ' evrak eklendi' : '');
    else canliYazi('Evrak bulundu, sabit tutun…', '');
    CK.dongu = setTimeout(canliBak, 200);
  }

  function cek(q) {
    if (!vid.videoWidth) return;
    CK.mesgul = true; clearTimeout(CK.dongu);
    var c = document.createElement('canvas'); c.width = vid.videoWidth; c.height = vid.videoHeight;
    c.getContext('2d').drawImage(vid, 0, 0);
    c.naturalWidth = c.width; c.naturalHeight = c.height;   // düzenleyici resim gibi kullanır
    CK.kilit = false; CK.kilitKose = null; CK.bos = 0; CK.sayi++;
    $('canli').classList.add('dondu');
    try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) {}
    tik();
    setTimeout(function () { duzenleyiciAc(c); }, 120);
  }
  var sesK = null;
  function tik() {
    try {
      sesK = sesK || new (window.AudioContext || window.webkitAudioContext)();
      var o = sesK.createOscillator(), g = sesK.createGain();
      o.frequency.value = 1400; g.gain.setValueAtTime(0.25, sesK.currentTime); g.gain.exponentialRampToValueAtTime(0.001, sesK.currentTime + 0.09);
      o.connect(g); g.connect(sesK.destination); o.start(); o.stop(sesK.currentTime + 0.1);
    } catch (e) {}
  }
  $('canliKapat').onclick = canliKapat;
  $('canliCek').onclick = function () { if (CK.acik && !CK.mesgul) { tik(); cek(CK.son); } };
  $('canliGaleri').onclick = function () { canliKapat(); $('dosya').click(); };
  document.addEventListener('visibilitychange', function () { if (document.hidden && CK.acik) canliKapat(); });

  function resimEkle(canvas, tp) {
    var veri = canvas.toDataURL('image/jpeg', KALITE).split(',')[1];
    var t = document.createElement('canvas'), o = 240 / Math.max(canvas.width, canvas.height);
    t.width = Math.round(canvas.width * o); t.height = Math.round(canvas.height * o);
    t.getContext('2d').drawImage(canvas, 0, 0, t.width, t.height);
    if (tp) { izYaz(tp.iz); evrakEkle({ veri: veri, tip: 'image/jpeg', onizleme: t.toDataURL('image/jpeg', 0.7), tur: tp.tur }); return; }
    izYaz(D.iz);
    evrakEkle({ veri: veri, tip: 'image/jpeg', onizleme: t.toDataURL('image/jpeg', 0.7), tur: D.tur, soru: D.soru, talep: D.talep, talepYazi: D.talepYazi });
    if (D.soru) soruEvrakEklendi(D.soru);
    if (D.talep) talepEvrakEklendi(D.talep);
  }

  /* ---------- Gönderim kuyruğu (telefonda kalıcı: IndexedDB) ---------- */
  var db = null, liste = [], sira = 0, aktif = 0, yenidenDene = null;
  function dbAc() {
    return new Promise(function (coz) {
      try {
        var r = indexedDB.open('kocak-evrak', 1);
        r.onupgradeneeded = function () { r.result.createObjectStore('kuyruk', { keyPath: 'id' }); };
        r.onsuccess = function () { db = r.result; coz(); };
        r.onerror = function () { coz(); };
      } catch (e) { coz(); }
    });
  }
  function dbYaz(o) { if (!db) return; try { db.transaction('kuyruk', 'readwrite').objectStore('kuyruk').put(o); } catch (e) {} }
  function dbSil(id) { if (!db) return; try { db.transaction('kuyruk', 'readwrite').objectStore('kuyruk').delete(id); } catch (e) {} }
  function dbHepsi() {
    return new Promise(function (coz) {
      if (!db) return coz([]);
      try { var r = db.transaction('kuyruk').objectStore('kuyruk').getAll(); r.onsuccess = function () { coz(r.result || []); }; r.onerror = function () { coz([]); }; }
      catch (e) { coz([]); }
    });
  }

  function evrakEkle(e) {
    var o = {
      id: Date.now() + '_' + Math.random().toString(36).slice(2, 7),
      anahtar: ANAHTAR, ornek: ORNEK, tur: e.tur, soru: e.soru || '', talep: e.talep || '',
      not: [e.talepYazi ? 'Talep: ' + e.talepYazi : '', $('not').value.trim()].filter(Boolean).join(' | '), veri: e.veri, tip: e.tip, ad: e.ad || '',
      onizleme: e.onizleme, sira: ++sira, durum: 'bekle'
    };
    if (e.cek) { o.cek = e.cek; if (e.arka) o.arka = e.arka; }   // Çek Tara: okunan bilgiler ve arka yüz
    liste.push(o); dbYaz(o); ciz(); pompa();
  }

  function pompa() {
    if (yenidenDene) { clearTimeout(yenidenDene); yenidenDene = null; }
    if (!navigator.onLine) { ciz(); return; }
    liste.forEach(function (o) {
      if (aktif >= AYNI_ANDA || o.durum !== 'bekle') return;
      o.durum = 'gidiyor'; aktif++; ciz();
      if (!o.islemNo) { o.islemNo = islemNoUret(); dbYaz(o); }   // tekrar denemede aynı numara gider: evrak iki kez kaydedilmez
      var govde = { islem: 'yukle', anahtar: o.anahtar, ornek: o.ornek || '', tur: o.tur, soru: o.soru || '', talep: o.talep || '', not: o.not, islemNo: o.islemNo, dosya: { veri: o.veri, tip: o.tip, sira: o.sira, ad: o.ad || '' } };
      if (o.cek) { govde.cek = o.cek; if (o.arka) govde.arka = o.arka; }
      kuyrukApi(govde)
        .then(function (c) {
          if (c && c.ok) { o.durum = 'tamam'; o.veri = null; o.arka = null; dbSil(o.id); gunlukEkle(o.tur); }
          else { o.durum = 'hata'; o.hata = (c && c.hata) || 'Gönderilemedi'; if (/geçersiz/i.test(o.hata)) { dbSil(o.id); } else { o.durum = 'bekle'; planla(); } }
        })
        .catch(function () { o.durum = 'bekle'; planla(); })
        .then(function () { aktif--; ciz(); pompa(); });
    });
  }
  function planla() { if (!yenidenDene) yenidenDene = setTimeout(pompa, 15000); }
  window.addEventListener('online', pompa);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) pompa(); });

  /* ---------- Ekran ---------- */
  function ciz() {
    var k = $('onizleme'); k.innerHTML = '';
    var tamam = 0, bekleyen = 0, hatali = 0;
    liste.slice().reverse().forEach(function (o) {
      var d = document.createElement('div'); d.className = 'k';
      if (o.onizleme) { var im = document.createElement('img'); im.src = o.onizleme; d.appendChild(im); } else { d.appendChild(document.createTextNode(/sheet|excel|csv/i.test(o.tip || '') ? 'Excel' : (/pdf/i.test(o.tip || '') ? 'PDF' : (((o.ad || '').match(/\.([a-z0-9]{1,8})$/i) || [])[1] || 'Dosya').toUpperCase()))); }
      var et = document.createElement('div'); et.className = 'etiket'; et.textContent = o.tur; d.appendChild(et);
      var u = document.createElement('div');
      if (o.durum === 'tamam') { u.className = 'durum ok'; u.textContent = '✓ Kaydedildi'; tamam++; }
      else if (o.durum === 'gidiyor') { u.className = 'durum bekle'; u.textContent = 'Gönderiliyor…'; bekleyen++; }
      else if (o.durum === 'hata') { u.className = 'durum hata'; u.textContent = '✗ ' + (o.hata || 'Hata'); hatali++; }
      else { u.className = 'durum bekle'; u.textContent = navigator.onLine ? 'Sırada…' : 'İnternet bekleniyor'; bekleyen++; }
      d.appendChild(u); k.appendChild(d);
    });
    if (!liste.length) { ozet('', ''); gunlukCiz(); return; }
    if (hatali) ozet('hata', hatali + ' evrak gönderilemedi. ' + (tamam ? tamam + ' evrak kaydedildi.' : ''));
    else if (bekleyen && !navigator.onLine) ozet('bekle', '📶 İnternet yok: ' + bekleyen + ' evrak telefonda bekliyor, bağlantı gelince gönderilecek.' + (tamam ? ' (' + tamam + ' evrak kaydedildi)' : ''));
    else if (bekleyen) {
      var top = tamam + bekleyen, m = $('ozet'); m.className = 'ozet bekle'; m.innerHTML = '';
      var b1 = document.createElement('div'); b1.innerHTML = '<b>' + tamam + ' / ' + top + '</b> evrak büroya ulaştı'; m.appendChild(b1);
      var bar = document.createElement('div'); bar.className = 'ilerle'; var ic = document.createElement('i'); ic.style.width = Math.round(tamam * 100 / top) + '%'; bar.appendChild(ic); m.appendChild(bar);
      var b2 = document.createElement('small'); b2.textContent = 'Uygulamayı kapatırsanız kalanlar bir sonraki açılışta gönderilir.'; m.appendChild(b2);
    }
    else {
      var m2 = $('ozet'); m2.className = 'ozet ok buyuk'; m2.innerHTML = '';
      var sonu = liste[liste.length - 1];
      if (sonu.cek) { ctOzet(m2, sonu, tamam); gunlukCiz(); return; }
      var h = document.createElement('b'); h.textContent = '✓ ' + tamam + ' evrak büroya ulaştı'; m2.appendChild(h);
      var s2 = document.createElement('small'); s2.textContent = 'Tekrar göndermenize gerek yok, teşekkür ederiz.'; m2.appendChild(s2);
    }
    gunlukCiz();
  }

  // Bugün gönderdikleriniz (telefonda tutulur): aynı türden art arda gidenler tek satırda
  var GUN_ANAHTAR = 'evrakGunluk_' + ANAHTAR;
  function bugunKey() { var d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  function gunlukOku() { try { var o = JSON.parse(depo(GUN_ANAHTAR) || '{}'); return o.g === bugunKey() ? o.l || [] : []; } catch (e) { return []; } }
  function gunlukEkle(tur) {
    var l = gunlukOku(), z = Date.now(), s = l[l.length - 1];
    if (s && s.tur === tur && z - s.son < 10 * 60000) { s.n++; s.son = z; } else l.push({ t: z, son: z, tur: tur, n: 1 });
    depo(GUN_ANAHTAR, JSON.stringify({ g: bugunKey(), l: l.slice(-20) }));
  }
  function gunlukCiz() {
    var k = $('bugunKart'), l = gunlukOku(); if (!k) return;
    if (!l.length) { k.style.display = 'none'; return; }
    k.style.display = ''; var y = $('bugunListe'); y.innerHTML = '';
    l.slice().reverse().forEach(function (s) {
      var d = new Date(s.t), r = document.createElement('div');
      r.textContent = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2) + ' · ' + s.n + ' ' + s.tur + ' ✓';
      y.appendChild(r);
    });
  }
  function ozet(tur, metin) { if (tkAcik && tur === 'hata') tkHata(metin); var m = $('ozet'); m.className = 'ozet' + (tur ? ' ' + tur : ''); m.textContent = metin; }

  // Açılışta: önceki oturumdan gönderilemeyenleri yükle ve gönder
  var kuyrukOkundu = dbAc().then(dbHepsi).then(function (eski) {
    eski.filter(function (o) { return o.anahtar === ANAHTAR; }).forEach(function (o) { o.durum = 'bekle'; liste.push(o); sira = Math.max(sira, o.sira || 0); });
    ciz(); pompa();
  });

  /* ---------- Büronun istediği evrak: uygulama açılınca tam ekran (29.12.2026) ----------
     Bekleyen istek varken uygulama önce onu sorar: evrakı yükle ya da "Elimde yok" deyip nedenini yaz.
     Hepsine cevap verilince ekran kapanır. İstek büroda açık kaldıkça her gün ilk açılışta yeniden sorulur.
     Mükellef hiçbir durumda kilitli kalmaz: cevap ve evrak telefonda sıraya girer girmez ekran kapanır (internet gerekmez),
     istek büroda iptal edilirse ilk tazelemede kaybolur, bu bölümde hata olursa ekran gizlenir.
     Yalnız Muhasebe ve Yönetici linkinde; ofis firma seçicisinde başka firma seçiliyken çıkmaz. Kapatmak: TK_ACIK = false. */
  var TK_ACIK = true, TK_BILDIRIM = '📌 Büro sizden evrak istiyor';
  var TK_NEDEN = ['Bankadan istedim, bekliyorum', 'Bu ay böyle bir evrak yok', 'Evrakı bulamıyorum'];
  var tkHazir = false, tkAcik = false, tkListe = [], tkYokId = '', tkBekle = null, tkGidiyor = false;
  function tkYerelCevap(id) { try { return JSON.parse(depo('evrakTalepCevap_' + id) || 'null'); } catch (e) { return null; } }
  function tkCevapli(t) { var y = tkYerelCevap(t.id); return (!!y && y.g === bugunYmd()) || t.cevapGun === bugunYmd(); }
  function tkTamam(t) { return talepGitti(t.id) || tkCevapli(t); }
  function tkMesgul() {   // form, kamera ya da yazı alanı açıkken araya girilmez; bitince sorulur
    var a = document.activeElement;
    return ['duzen', 'canli', 'pForm', 'fForm', 'puForm', 'kForm', 'dolap', 'blPencere', 'toplu'].some(function (id) { return $(id) && $(id).classList.contains('acik'); }) ||
      !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA') && a.type !== 'file' && a.value);
  }
  function tkKontrol() {
    if (!tkHazir) return;
    try {
      if (tkBekle) { clearTimeout(tkBekle); tkBekle = null; }
      if (!TK_ACIK || ROL === 'ik' || ORNEK) { tkKapat(); return; }
      var acik = talepler.filter(function (t) { return !tkTamam(t); });
      if (!acik.length) { tkKapat(); return; }
      if (!tkAcik) {
        if (tkMesgul()) { tkBekle = setTimeout(tkKontrol, 4000); return; }
        tkListe = []; tkYokId = '';
      }
      // ekranda: bu açılışta cevaplananlar (yeşil) + bekleyenler; büronun iptal ettiği istek düşer
      var eski = tkListe.filter(function (t) { return tkTamam(t); }), var1 = {};
      eski.forEach(function (t) { var1[t.id] = 1; });
      tkListe = eski.concat(acik.filter(function (t) { return !var1[t.id]; }));
      var yaziliyor = tkAcik && tkYokId && acik.some(function (t) { return t.id === tkYokId; });
      tkAcik = true; $('tk').classList.add('acik');
      if (!yaziliyor) { tkYokId = ''; tkCiz(); }   // neden yazılırken ekran yeniden çizilmez
    } catch (e) { tkKapat(); }
  }
  function tkKapat() {
    if (tkBekle) { clearTimeout(tkBekle); tkBekle = null; }
    tkAcik = false; tkYokId = ''; tkListe = []; $('tk').classList.remove('acik');
  }
  function tkHata(m) { var h = $('tkHata'); h.textContent = m || ''; h.style.display = m ? 'block' : 'none'; if (m) $('tkIc').scrollTop = 0; }
  function tkEl(ust, sinif, yazi) { var x = document.createElement('div'); x.className = sinif; x.textContent = yazi || ''; ust.appendChild(x); return x; }
  function tkGunYaz(iso) { return /^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? iso.slice(8) + '.' + iso.slice(5, 7) : ''; }
  function tkCiz() {
    var k = $('tkGovde'), n = tkListe.length; k.textContent = ''; tkHata('');
    $('tkGeri').style.display = 'none'; $('tkFirma').style.display = ''; $('tkKaza').style.display = '';
    $('tkFirma').textContent = 'KOÇAK MALİ MÜŞAVİRLİK · ' + $('firmaAdi').textContent;
    $('tkBaslik').textContent = n > 1 ? '📌 Büro sizden ' + n + ' evrak istiyor' : '📌 Büro sizden evrak istiyor';
    tkEl(k, 'tkAcl', n > 1 ? 'Her evrakı yükleyin ya da elinizde yoksa nedenini yazın. Hepsine cevap verince uygulama açılır.' : 'Evrakı yükleyin ya da elinizde yoksa nedenini yazın. Sonra uygulama açılır.');
    tkListe.forEach(function (t) {
      if (tkTamam(t)) {
        var o = tkEl(k, 'tkK ok'); tkEl(o, 'tkM', t.talep);
        tkEl(o, 'tkS', talepGitti(t.id) ? (navigator.onLine ? '✓ Evrak eklendi, büroya gönderiliyor' : '✓ Evrak eklendi, internet gelince gönderilecek') : '✓ Cevabınız alındı');
        return;
      }
      var d = tkEl(k, 'tkK'); tkEl(d, 'tkM' + (String(t.talep).length > 110 ? ' uzun' : ''), t.talep);
      if (t.acilis || t.sonTarih) {
        var z = tkEl(d, 'tkT', t.acilis ? 'İstenme: ' + t.acilis : '');
        if (t.sonTarih) { z.appendChild(document.createTextNode((t.acilis ? ' · ' : '') + 'Son tarih: ')); var b0 = document.createElement('b'); b0.textContent = t.sonTarih; z.appendChild(b0); }
      }
      var y = tkYerelCevap(t.id), once = y && y.m && (!t.cevapGun || y.g >= t.cevapGun) ? y : (t.cevap ? { g: t.cevapGun, m: t.cevap } : null);
      if (once) tkEl(d, 'tkT', 'Önceki cevabınız' + (tkGunYaz(once.g) ? ' (' + tkGunYaz(once.g) + ')' : '') + ': “' + once.m + '”');
      var b = tkEl(d, 'btnler');
      b.appendChild(dugme('📷 Fotoğraf çek', 'btn', function () { tkHata(''); aktifSoru = null; aktifTalep = t; canliAc(); }));
      b.appendChild(dugme('📎 Dosya yükle', 'btn', function () { tkHata(''); aktifSoru = null; aktifTalep = t; $('dosya').click(); }));
      d.appendChild(dugme('Elimde yok', 'btn tkYok', function () { tkYokAc(t); }));
    });
  }
  function tkYokAc(t) {
    tkYokId = t.id;
    var k = $('tkGovde'); k.textContent = ''; tkHata('');
    $('tkGeri').style.display = ''; $('tkFirma').style.display = 'none'; $('tkKaza').style.display = 'none';
    $('tkBaslik').textContent = 'Evrak neden elinizde yok?';
    tkEl(k, 'tkIst', t.talep);
    var nd = tkEl(k, 'tkNd'), ta = document.createElement('textarea'), gb;
    function isaretle() {
      [].forEach.call(nd.children, function (x) { x.classList.toggle('secili', ta.value.indexOf(x.textContent) === 0); });
      gb.disabled = ta.value.trim().length < 3;
    }
    TK_NEDEN.forEach(function (n) {
      nd.appendChild(dugme(n, '', function () {   // hazır neden başa yazılır, mükellefin eklediği yazı korunur
        var v = ta.value; TK_NEDEN.forEach(function (e) { if (v.indexOf(e) === 0) v = v.slice(e.length).replace(/^\s*\.\s*/, ''); });
        ta.value = n + '.' + (v.trim() ? ' ' + v.trim() : ' '); isaretle();
      }));
    });
    var et = document.createElement('label'); et.className = 'tkEt'; et.htmlFor = 'tkNot'; et.textContent = 'Büroya notunuz'; k.appendChild(et);
    ta.id = 'tkNot'; ta.maxLength = 500; ta.placeholder = 'Örn: Bankadan istedim, cuma günü gönderecekler'; k.appendChild(ta);
    tkEl(k, 'ipucu', 'Yazdığınız büroya iletilir. Evrak gelene kadar yarın yine sorulur.');
    gb = dugme('Gönder', 'btn ana', function () { tkYokGonder(t, ta.value); }); gb.id = 'tkGonder'; k.appendChild(gb);
    ta.oninput = isaretle; isaretle(); $('tkIc').scrollTop = 0;
  }
  function tkYokGonder(t, yazi) {
    yazi = String(yazi || '').replace(/\s+/g, ' ').trim(); if (yazi.length < 3) return;
    depo('evrakTalepCevap_' + t.id, JSON.stringify({ g: bugunYmd(), m: yazi }));
    if (!tkCevapli(t)) t.cevapGun = bugunYmd();   // telefon kaydetmeye izin vermese de (dolu ya da kapalı depo) ekran kapansın
    var l = tkSira().filter(function (x) { return x.id !== t.id; }); l.push({ id: t.id, m: yazi, no: islemNoUret(), n: 0 });
    tkSiraYaz(l); tkCevapGonder(l);
    tkYokId = ''; tkKontrol();
    yenileBildir(navigator.onLine ? '✓ Cevabınız büroya iletiliyor' : '✓ Kaydedildi, internet gelince iletilecek');
  }
  /* "Elimde yok" cevapları telefonda sıraya girer, büroya ulaşınca silinir */
  function tkSira() { try { return JSON.parse(depo('evrakTalepCevapSira_' + ANAHTAR) || '[]') || []; } catch (e) { return []; } }
  function tkSiraYaz(l) { depo('evrakTalepCevapSira_' + ANAHTAR, JSON.stringify(l)); }
  function tkCevapGonder(elde) {
    var l = tkSira(); if (!l.length && elde) l = elde;
    if (tkGidiyor || !l.length || !navigator.onLine) return;
    var x = l[0], bitti = false; tkGidiyor = true;
    api({ islem: 'talepCevap', anahtar: ANAHTAR, ornek: '', id: x.id, metin: x.m, islemNo: x.no }).then(function (c) { bitti = !!(c && c.ok); }, function () {}).then(function () {
      tkGidiyor = false;
      var y = tkSira(), i = -1; y.forEach(function (q, j) { if (q.no === x.no) i = j; });
      if (i >= 0) { if (bitti || (y[i].n = (y[i].n || 0) + 1) >= 40) y.splice(i, 1); tkSiraYaz(y); }
      if (y.length) setTimeout(tkCevapGonder, bitti ? 300 : 30000);
    });
  }
  function tkBildirimAc() {   // "Büro sizden evrak istiyor" bildirimine dokununca: istek ekranı; bugün cevaplandıysa Muhasebe'deki kart
    if (!talepler.length || ROL === 'ik') return false;
    tkBasla(); if (!tkAcik) { sekmeSec('sMuhasebe'); window.scrollTo(0, 0); } return true;
  }
  function tkBasla() { if (tkHazir) { tkKontrol(); return; } tkHazir = true; tkKontrol(); tkCevapGonder(); }
  $('tkGeri').onclick = function () { tkYokId = ''; tkCiz(); };
  $('tkKaza').onclick = function () { kazaFormAc(); };
  // Açılış: telefondaki evrak sırası okunsun ve güncel liste gelsin (en çok 1,5 sn beklenir; gelmezse kayıtlı listeyle sorulur)
  Promise.race([Promise.all([kuyrukOkundu, tazeleniyor || Promise.resolve()]), new Promise(function (ok) { setTimeout(ok, 1500); })]).then(tkBasla, tkBasla);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { tkKontrol(); tkCevapGonder(); } });
  window.addEventListener('online', function () { tkCevapGonder(); });
  /* ---------- Bildirim çanı: büronun gönderdiği bildirimler sonradan tekrar okunabilsin ----------
     Liste açılış cevabıyla gelir (sunucu: firmaBildirimleri_; son 7 gün, linkin yetkisine göre).
     Okundu bilgisi yalnız bu cihazda tutulur; büroya gitmez. Metinler hep düz yazı olarak basılır. */
  var BL_SURE = 7 * 864e5;
  var blListe = null;    // null: sunucu bu bilgiyi hiç vermedi → çan gizli
  try { blListe = JSON.parse(depo('evrakBl_' + ANAHTAR) || 'null'); } catch (e) {}
  function blOkunan() { try { return JSON.parse(depo('evrakBlOk_' + ANAHTAR) || '[]') || []; } catch (e) { return []; } }
  function blOkundu(idler) {
    var o = blOkunan(), n = o.length;
    idler.forEach(function (i) { if (i && o.indexOf(i) < 0) o.push(i); });
    if (o.length !== n) depo('evrakBlOk_' + ANAHTAR, JSON.stringify(o.slice(-300)));
  }
  function blGuncel() { var alt = Date.now() - BL_SURE; return (blListe || []).filter(function (b) { return b && b.z > alt; }).sort(function (a, b) { return b.z - a.z; }); }
  function blYaz(l, d1) {
    // Hızlı cevap (D1) bir iki dakika geriden gelebilir: az önce görünen bildirim listeden kaybolmasın
    if (l && d1 && blListe) blListe.forEach(function (b) { if (Date.now() - b.z < 9e5 && !l.some(function (x) { return x.id === b.id; })) l.push(b); });
    blListe = l; depo('evrakBl_' + ANAHTAR, JSON.stringify(l));
    blSayiCiz();
    if (l && $('blPencere').classList.contains('acik')) blCiz(); else if (!l) blKapat();
  }
  function blSayiCiz() {
    var c = $('canBtn'); c.style.display = blListe ? '' : 'none'; if (!blListe) return;
    var o = blOkunan(), n = blGuncel().filter(function (b) { return o.indexOf(b.id) < 0; }).length, s = $('canSayi');
    s.textContent = n > 9 ? '9+' : String(n); s.style.display = n ? 'block' : 'none';
    c.setAttribute('aria-label', n ? 'Bildirimler, ' + n + ' okunmamış' : 'Bildirimler');
  }
  function blZaman(z) {
    var d = new Date(z), g = new Date(), i = function (x) { return ('0' + x).slice(-2); }, saat = i(d.getHours()) + ':' + i(d.getMinutes());
    var gun = Math.round((new Date(g.getFullYear(), g.getMonth(), g.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 864e5);
    if (gun === 0) return 'Bugün ' + saat;
    if (gun === 1) return 'Dün ' + saat;
    return d.getDate() + ' ' + ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'][d.getMonth()] + ' ' + saat;
  }
  var blAcik = {}, blYeni = {};   // liste açıkken: açılmış bildirimler ve "yeni" noktası duranlar
  function blCiz() {
    var l = blGuncel(), o = blOkunan(), kap = $('blListe'); kap.textContent = '';
    l.forEach(function (b) { if (o.indexOf(b.id) < 0) blYeni[b.id] = 1; });
    $('blBos').style.display = l.length ? 'none' : 'block';
    $('blNot').style.display = l.length ? 'block' : 'none';
    var tamGorunen = [];
    l.forEach(function (b) {
      var d = document.createElement('div'); d.className = 'bl' + (blYeni[b.id] ? ' yeni' : '') + (blAcik[b.id] ? ' acik' : '');
      function ek(sinif, yazi) { var x = document.createElement('span'); x.className = sinif; x.textContent = yazi; d.appendChild(x); return x; }
      ek('blZ', blZaman(b.z));
      ek('blB', b.b || 'Koçak Mali Müşavirlik');
      var m = ek('blM', b.m || '');
      if (cariBildirimi(b.b) && gorunurSekmeler().indexOf('sCari') >= 0) d.appendChild(dugme(b.b === CARI_CEVAP_BILDIRIM ? 'Kalemi aç' : 'Ekstreyi aç', 'blD', function (e) { e.stopPropagation(); blOkundu([b.id]); blSayiCiz(); blKapat(); cariAc(); }));
      if (b.b === BB_BILDIRIM && buroBilgileri().length) d.appendChild(dugme('Bilgiyi aç', 'blD', function (e) { e.stopPropagation(); blOkundu([b.id]); blSayiCiz(); blKapat(); buroBilgiAc(); }));
      if (b.b === DEKONT_BILDIRIM && gorunurSekmeler().indexOf('sTahakkuk') >= 0) d.appendChild(dugme('Tahakkuku aç', 'blD', function (e) { e.stopPropagation(); blOkundu([b.id]); blSayiCiz(); blKapat(); tahakkukAc(); }));
      kap.appendChild(d);
      var uzun = m.scrollHeight > m.clientHeight + 2 || !!blAcik[b.id];
      if (!uzun) { tamGorunen.push(b.id); return; }
      var dv = dugme(blAcik[b.id] ? 'Kapat' : 'Devamını oku', 'blD', null); d.appendChild(dv); d.classList.add('uzun');
      dv.setAttribute('aria-expanded', blAcik[b.id] ? 'true' : 'false');
      d.onclick = function () {   // düğme de kartın kendisi de açar; metin seçilirken kapanmasın
        if (blAcik[b.id] && String(window.getSelection && window.getSelection() || '')) return;
        var ac = !blAcik[b.id]; if (ac) { blAcik[b.id] = 1; blOkundu([b.id]); blSayiCiz(); } else delete blAcik[b.id];
        d.classList.toggle('acik', ac); dv.textContent = ac ? 'Kapat' : 'Devamını oku'; dv.setAttribute('aria-expanded', ac ? 'true' : 'false');
      };
    });
    blOkundu(tamGorunen); blSayiCiz();   // yazısı listede bütünüyle görünen bildirim okunmuş sayılır
  }
  function blKapat() { $('blPencere').classList.remove('acik'); blAcik = {}; blYeni = {}; }
  $('canBtn').onclick = function () { $('blPencere').classList.add('acik'); $('blIc').scrollTop = 0; blCiz(); $('blKapat').focus(); };
  $('blKapat').onclick = function () { blKapat(); $('canBtn').focus(); };
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && $('blPencere').classList.contains('acik')) $('blKapat').onclick(); });
  /* Telefon bildirimine dokunulunca o bildirim okunmuş sayılır; listede henüz yoksa liste Google'dan tazelenir */
  function blDokunuldu(id) {
    if (!id) return;
    blOkundu([id]); blSayiCiz();
    (tazeleniyor || Promise.resolve()).then(function () { if (blListe && !blGuncel().some(function (b) { return b.id === id; })) tazele(false, true); });
  }
  blSayiCiz();

  /* ---------- Çek Tara (31.12.2026) ----------
     Çekin karekodunu (Data Matrix) telefon kendisi okur: banka, çek no, keşidecinin vergi numarası. Çekin üstündeki yazı (keşideci, tutar, vade)
     büronun Drive'ında okunur, mükellef bakıp onaylar. Resim kendiliğinden çekilmez, renkli kalır; evrak yine ÇEK olarak gider.
     ŞİMDİLİK YALNIZ AA- OFİS: düğme, firma AA- OFİS ise (yönetici ya da muhasebe linki) ve cekOku işlemi bu linkte açıksa görünür; sunucu başka anahtarı kabul etmez.
     Okuma kütüphanesi: zxing-wasm 3.1.9 (cek/ klasöründe, dışarıdan yüklenmez; yalnız kamera açılınca iner). */
  var CT_BANKA = { '0010': 'Ziraat Bankası', '0012': 'Halkbank', '0015': 'VakıfBank', '0032': 'TEB', '0046': 'Akbank', '0059': 'Şekerbank', '0062': 'Garanti BBVA', '0064': 'İş Bankası', '0067': 'Yapı Kredi',
    '0091': 'Arap Türk Bankası', '0092': 'Citibank', '0096': 'Turkish Bank', '0099': 'ING', '0103': 'Fibabanka', '0108': 'Turkland Bank', '0109': 'ICBC Turkey', '0111': 'QNB', '0123': 'HSBC', '0124': 'Alternatif Bank', '0125': 'Burgan Bank',
    '0134': 'DenizBank', '0135': 'Anadolubank', '0143': 'Aktif Bank', '0146': 'Odeabank', '0203': 'Albaraka Türk', '0205': 'Kuveyt Türk', '0206': 'Türkiye Finans', '0209': 'Ziraat Katılım', '0210': 'Vakıf Katılım', '0211': 'Emlak Katılım' };
  var CT = { akis: null, acik: false, dongu: null, mesgul: false, son: null, sabit: 0, kk: null, arama: 0, arkaMod: false, sira: 0 }, CF = null;
  var ctVid = $('ctVideo'), ctCiz = $('ctCiz'), ctX = ctCiz.getContext('2d');

  var ctSoruldu = false;
  function ctGoster(v) { depo('evrakCek_' + ANAHTAR, v ? '1' : ''); $('ctYer').style.display = v ? '' : 'none'; if (!v && (CT.acik || CF)) { ctKapat(); ctFormKapat(); } }
  function ctDurum(v) {   // v: ofis linki mi. Düğme ancak sunucu da "Çek Tara açık" derse çıkar (sunucu eskiyse ya da kapatılırsa görünmez).
    if (!v) { ctGoster(false); return; }
    if (ctSoruldu) return; ctSoruldu = true;
    api({ islem: 'cekOku', anahtar: ANAHTAR }).then(function (c) { if (c) ctGoster(c.ok === true); }).catch(function () { ctSoruldu = false; });
  }
  if (depo('evrakCek_' + ANAHTAR) === '1') $('ctYer').style.display = '';
  function ctMesgul() { return $('ctK').classList.contains('acik') || $('ctF').classList.contains('acik'); }

  /* ----- Karekod ----- */
  var ctKutup = null;
  function ctKutuphane() {
    if (ctKutup) return ctKutup;
    ctKutup = new Promise(function (ok, red) {
      if (window.ZXingWASM) { ok(); return; }
      var s = document.createElement('script'); s.src = 'cek/zxing_reader.js?v=3.1.9'; s.onload = ok; s.onerror = function () { red(new Error('okuyucu')); }; document.head.appendChild(s);
    }).then(function () {
      return ZXingWASM.prepareZXingModule({ overrides: { locateFile: function (yol) { return new URL('cek/' + yol + '?v=3.1.9', location.href).href; } }, fireImmediately: true });
    }).catch(function (e) { ctKutup = null; throw e; });
    return ctKutup;
  }
  function ctAyir(metin) {   // "KKB <seri> <çek no> <banka> <şube> <hesap> <VKN/TCKN> <MERSİS> <imza>"; hesap no ve gerisi hiçbir yere gönderilmez
    var m = /^KKB\s+(\S{1,2})\s+(\d{10})\s+(\d{4})\s+(\d{5})\s+(\d{16})\s+(\d{11})(\s|$)/.exec(String(metin || '').trim());
    if (!m) return null;
    var no = m[2].replace(/^0{1,3}/, '');
    return { cekNo: (/^0+$/.test(m[1]) ? '' : m[1] + ' ') + no, bankaKodu: m[3], banka: CT_BANKA[m[3]] || 'Banka kodu ' + m[3], sube: m[4], vkn: /^0/.test(m[6]) ? m[6].slice(1) : m[6] };
  }
  // Görüntünün [x,y,w,h] parçasında karekod arar; en: aranacak tuvalin en uzun kenarı. Döner: {bilgi, p: kaynak koordinatında 4 köşe} ya da null
  function ctAra(kaynak, x, y, w, h, en, bulanik) {
    var o = Math.min(en ? en / Math.max(w, h) : 1, 2), c = document.createElement('canvas');
    c.width = Math.max(8, Math.round(w * o)); c.height = Math.max(8, Math.round(h * o));
    var t = c.getContext('2d', { willReadFrequently: true });
    if (bulanik && 'filter' in t) t.filter = 'blur(' + bulanik + 'px)';
    t.drawImage(kaynak, x, y, w, h, 0, 0, c.width, c.height);
    return ZXingWASM.readBarcodes(t.getImageData(0, 0, c.width, c.height), { formats: ['DataMatrix'], tryHarder: true, tryRotate: true, tryInvert: false, maxNumberOfSymbols: 2 }).then(function (l) {
      for (var i = 0; i < l.length; i++) {
        var b = l[i].isValid !== false && ctAyir(l[i].text), p = l[i].position;
        if (b) return { bilgi: b, p: [p.topLeft, p.topRight, p.bottomRight, p.bottomLeft].map(function (n) { return [x + n.x / o, y + n.y / o]; }) };
      }
      return null;
    });
  }
  function ctKutu(q, w, h) {   // köşelerin çevresi (biraz payla)
    if (!q) return [0, 0, w, h];
    var a = q.map(function (p) { return p[0]; }), b = q.map(function (p) { return p[1]; }), px = w * 0.02, py = h * 0.02;
    var x0 = Math.max(0, Math.min.apply(0, a) - px), y0 = Math.max(0, Math.min.apply(0, b) - py);
    return [x0, y0, Math.min(w, Math.max.apply(0, a) + px) - x0, Math.min(h, Math.max.apply(0, b) + py) - y0];
  }
  function ctDerinAra(kaynak, w, h, q) {   // çekilen karede: önce çekin içinde, sonra büyüterek/yumuşatarak, en son bütün resimde
    var k = ctKutu(q, w, h), hepsi = [0, 0, w, h], dene = [[k, 0], [k, 1600], [k, 0, 1.2], [k, 2600], [k, 2600, 1.6], [k, 1100], [k, 3400, 2.4]], i = 0, t0 = Date.now();
    if (q) dene.push([hepsi, 0], [hepsi, 2000], [hepsi, 0, 1.2]);
    // Karekod çekin sol üst ortasında: orayı büyüterek de ara (dik ya da yan tutulmuş olabilir)
    for (var a = 0; a < 3; a++) for (var b = 0; b < 3; b++) dene.push([[k[0] + k[2] * a / 4, k[1] + k[3] * b / 4, k[2] / 2, k[3] / 2], 1800, a + b === 1 ? 1 : 1.5]);
    function sonraki() {
      if (i >= dene.length || Date.now() - t0 > 4500) return Promise.resolve(null);
      var d = dene[i++]; return ctAra(kaynak, d[0][0], d[0][1], d[0][2], d[0][3], d[1], d[2]).then(function (r) { return r || sonraki(); });
    }
    return sonraki();
  }

  /* ----- Kamera ----- */
  function ctYazi(u, a) { $('ctUst').textContent = u; $('ctAlt').textContent = a; }
  function ctAc(arka) {
    if (!arka) { ctFormKapat(); CT.kk = null; }
    CT.arkaMod = !!arka; $('ctOkundu').style.display = 'none'; $('ctOlmadi').style.display = 'none';
    ctKutuphane().catch(function () {});
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { $('ctResim').click(); return; }
    $('ctK').classList.add('acik'); ctYazi('Kamera açılıyor…', '');
    var sira = ++CT.sira;
    navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } })
      .then(function (akis) {
        if (sira !== CT.sira || !$('ctK').classList.contains('acik')) { akis.getTracks().forEach(function (t) { t.stop(); }); throw new Error('vazgeç'); }
        CT.akis = akis; CT.acik = true; ctVid.srcObject = akis; return ctVid.play();
      }).then(ctDevam)
      .catch(function (e) { if (String(e && e.message) === 'vazgeç') return; ctKapat(); $('ctResim').click(); });
  }
  function ctKapat() {
    CT.sira++; CT.acik = false; clearTimeout(CT.dongu);
    if (CT.akis) CT.akis.getTracks().forEach(function (t) { t.stop(); });
    CT.akis = null; ctVid.srcObject = null; $('ctK').classList.remove('acik', 'dondu');
  }
  function ctDevam() {
    if (!CT.acik) return;
    CT.son = null; CT.sabit = 0; CT.mesgul = false; CT.arama = Date.now(); CT.kare = null;
    $('ctK').classList.remove('dondu'); $('ctOlmadi').style.display = 'none';
    ctYazi(CT.arkaMod ? 'Çekin arkasını çevirin' : 'Çeki çerçeveye alın', 'Koyu bir zemin üzerinde daha kolay bulur');
    clearTimeout(CT.dongu); CT.dongu = setTimeout(ctBak, 150);
  }
  function ctBak() {
    if (!CT.acik || CT.mesgul) return;
    if (!ctVid.videoWidth) { CT.dongu = setTimeout(ctBak, 200); return; }
    var vw = ctVid.videoWidth, vh = ctVid.videoHeight, q = cvHazir ? koseHesapla(ctVid, vw, vh, 480) : null;
    if (q && dortgenAlan(q) < vw * vh * 0.05) q = null;
    var kay = 1;
    if (q && CT.son) { kay = 0; for (var i = 0; i < 4; i++) kay = Math.max(kay, Math.hypot(q[i][0] - CT.son[i][0], q[i][1] - CT.son[i][1]) / Math.hypot(vw, vh)); }
    CT.sabit = q ? (kay < 0.02 ? CT.sabit + 1 : 1) : 0; CT.son = q;
    // Çek uzun bir kâğıt: alanına değil, uzun kenarının ekranı doldurmasına bakılır
    var en = q ? Math.max(Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), Math.hypot(q[2][0] - q[1][0], q[2][1] - q[1][1])) : 0;
    var uzak = q && en < Math.min(vw, vh) * 0.62, hazir = q && !uzak && CT.sabit >= 2;
    var bitti = function (r) {
      if (!CT.acik || CT.mesgul) return;
      if (r) { CT.kare = { p: r.p, t: Date.now() }; ctBulundu(r.bilgi); }
      ctCerceve(q, hazir ? '#22c55e' : '#facc15');
      if (CT.arkaMod) ctYazi(hazir ? 'Hazır, ortadaki tuşa basın' : 'Çekin arkasını çerçeveye alın', 'Ciro kaşesi ve imza görünsün');
      else if (hazir && CT.kk) ctYazi('Hazır, ortadaki tuşa basın', 'Çek çerçevede, karekod okundu');
      else if (CT.kk) ctYazi(uzak ? 'Biraz yaklaştırın' : q ? 'Sabit tutun…' : 'Çeki çerçeveye alın', 'Karekod okundu, şimdi çekin tamamını gösterin');
      else if (Date.now() - CT.arama > 6000) ctYazi('Karekoda biraz yaklaşın', 'Okununca geri çekilip çekin tamamını gösterin');
      else ctYazi(uzak ? 'Biraz yaklaştırın' : 'Çeki çerçeveye alın', q ? 'Karekod aranıyor…' : 'Koyu bir zemin üzerinde daha kolay bulur');
      CT.dongu = setTimeout(ctBak, 160);
    };
    if (CT.arkaMod || !window.ZXingWASM) { bitti(null); return; }
    var k = ctKutu(q, vw, vh); CT.tur = (CT.tur || 0) + 1;
    ctKutuphane().then(function () { return CT.acik && !CT.mesgul ? ctAra(ctVid, k[0], k[1], k[2], k[3], CT.tur % 2 ? Math.min(2200, Math.max(k[2], k[3])) : 1300) : null; }).then(bitti, function () { bitti(null); });
  }
  function ctBulundu(b) {
    if (!CT.kk || CT.kk.cekNo !== b.cekNo || CT.kk.bankaKodu !== b.bankaKodu) { try { if (navigator.vibrate) navigator.vibrate(40); } catch (e) {} }
    CT.kk = b; $('ctOkB').textContent = b.banka; $('ctOkN').textContent = 'Çek no ' + b.cekNo; $('ctOkundu').style.display = 'block';
  }
  function ctCerceve(q, renk) {
    var r = window.devicePixelRatio || 1, W = ctCiz.clientWidth, H = ctCiz.clientHeight, vw = ctVid.videoWidth, vh = ctVid.videoHeight;
    if (ctCiz.width !== Math.round(W * r) || ctCiz.height !== Math.round(H * r)) { ctCiz.width = Math.round(W * r); ctCiz.height = Math.round(H * r); }
    ctX.setTransform(r, 0, 0, r, 0, 0); ctX.clearRect(0, 0, W, H);
    var o = Math.min(W / vw, H / vh), dx = (W - vw * o) / 2, dy = (H - vh * o) / 2;
    function yol(p, cizgi, dolgu, en) {
      ctX.beginPath(); p.forEach(function (n, i) { ctX[i ? 'lineTo' : 'moveTo'](dx + n[0] * o, dy + n[1] * o); }); ctX.closePath();
      ctX.fillStyle = dolgu; ctX.fill(); ctX.lineWidth = en; ctX.strokeStyle = cizgi; ctX.stroke();
    }
    if (q) yol(q, renk, renk === '#22c55e' ? 'rgba(34,197,94,0.14)' : 'rgba(250,204,21,0.10)', 4);
    if (CT.kare && Date.now() - CT.kare.t < 900) yol(CT.kare.p, '#22c55e', 'rgba(34,197,94,0.25)', 3);
  }
  $('ctCek').onclick = function () {
    if (!CT.acik || CT.mesgul || !ctVid.videoWidth) return;
    CT.mesgul = true; clearTimeout(CT.dongu); tik();
    var c = document.createElement('canvas'); c.width = ctVid.videoWidth; c.height = ctVid.videoHeight; c.getContext('2d').drawImage(ctVid, 0, 0);
    c.naturalWidth = c.width; c.naturalHeight = c.height;
    $('ctK').classList.add('dondu'); ctIsle(c);
  };
  $('ctBitir').onclick = function () { ctKapat(); if (CF) $('ctF').classList.add('acik'); };
  $('ctGaleri').onclick = function () { ctKapat(); if (CF) $('ctF').classList.add('acik'); $('ctGaleriSec').click(); };
  $('ctBtn').onclick = function () { ctAc(false); };
  $('ctTekrar').onclick = function () { if (CT.acik) ctDevam(); else ctAc(false); };
  $('ctOyle').onclick = function () { var b = CT.bekleyen; CT.bekleyen = null; if (b) { ctKapat(); ctFormAc(b.c, null); } };
  document.addEventListener('visibilitychange', function () { if (document.hidden && CT.acik) { ctKapat(); if (CF) $('ctF').classList.add('acik'); } });
  ['ctResim', 'ctGaleriSec'].forEach(function (id) {
    $(id).onchange = function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      var u = URL.createObjectURL(f), img = new Image();
      img.onload = function () { CT.kk = null; $('ctOkundu').style.display = 'none'; $('ctOlmadi').style.display = 'none'; $('ctK').classList.add('acik', 'dondu'); ctIsle(img, u); };
      img.onerror = function () { URL.revokeObjectURL(u); alert('Fotoğraf açılamadı, yeniden deneyin.'); };
      img.src = u;
    };
  });

  /* ----- Çekilen kare: kırp, karekodu bir daha oku ----- */
  function ctIsle(img, url) {
    var w = img.naturalWidth, h = img.naturalHeight, sira = ++CT.sira, arka = CT.arkaMod;
    ctYazi(arka ? 'Hazırlanıyor…' : 'Çek okunuyor…', 'Bir saniye');
    setTimeout(function () {
      var q = null, c = null;
      try { if (cvHazir) { q = koseHesapla(img, w, h, 900); if (q && dortgenAlan(q) < w * h * 0.05) q = null; if (q) c = koseKirp(img, q); } } catch (e) { c = null; }
      if (!c) c = aynenTuval(img);
      function son(kk, yon) {
        if (url) URL.revokeObjectURL(url);
        if (sira !== CT.sira) return;
        if (kk) { var a = ctAci(yon); if (a) c = ctCevir(c, a); ctKapat(); ctFormAc(c, kk); return; }
        CT.bekleyen = { c: c }; ctYazi('Çeki tarayın', 'Karekod okunamadı'); $('ctOkundu').style.display = 'none'; $('ctOlmadi').style.display = 'block';
      }
      if (arka) { if (url) URL.revokeObjectURL(url); ctKapat(); ctArkaEkle(c); return; }
      ctKutuphane().then(function () { return ctDerinAra(img, w, h, q); }).catch(function () { return null; })
        .then(function (r) { if (r) son(r.bilgi, r.p); else son(CT.kk, null); });
    }, 60);
  }
  function ctAci(p) { if (!p) return 0; var a = Math.atan2(p[1][1] - p[0][1], p[1][0] - p[0][0]) * 180 / Math.PI; return ((Math.round(-a / 90) * 90) % 360 + 360) % 360; }   // karekod yan ya da ters duruyorsa resmi düzelt
  function ctCevir(c, derece) {
    var y = document.createElement('canvas'), dik = derece % 180 !== 0; y.width = dik ? c.height : c.width; y.height = dik ? c.width : c.height;
    var t = y.getContext('2d'); t.translate(y.width / 2, y.height / 2); t.rotate(derece * Math.PI / 180); t.drawImage(c, -c.width / 2, -c.height / 2); return y;
  }
  function ctJpeg(c, en, kalite) {
    var o = Math.min(1, en / Math.max(c.width, c.height)); if (o === 1) return c.toDataURL('image/jpeg', kalite);
    var t = document.createElement('canvas'); t.width = Math.round(c.width * o); t.height = Math.round(c.height * o); t.getContext('2d').drawImage(c, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', kalite);
  }

  /* ----- Çek bilgileri ekranı ----- */
  function ctSayi(s) {
    s = String(s || '').replace(/[^\d.,]/g, ''); if (!s) return 0;
    var m = /[.,](\d{1,2})$/.exec(s), t = (m ? s.slice(0, m.index) : s).replace(/[.,]/g, '');
    return Math.round(Number(t + (m ? '.' + m[1] : '')) * 100) / 100 || 0;
  }
  function ctPara(n) { return tl(n).replace(/\s?₺$/, ''); }
  function ctFormAc(c, kk) {
    CF = { c: c, kk: kk, arka: null, yon: 'Alınan', yonSecildi: false, dokundu: {}, sira: Math.random(), uyarildi: false };
    $('ctGor').src = ctJpeg(c, 900, 0.85);
    $('ctKkVar').style.display = kk ? '' : 'none'; $('ctKkYok').style.display = kk ? 'none' : '';
    if (kk) { $('ctB').textContent = kk.banka; $('ctN').textContent = kk.cekNo; $('ctV').textContent = kk.vkn; }
    ['ctKes', 'ctTut', 'ctVad'].forEach(function (id) { $(id).value = ''; $(id).classList.remove('bos'); });
    $('ctKes').placeholder = 'Okunuyor…'; $('ctTut').placeholder = 'Okunuyor…';
    $('ctOkBas').textContent = 'Çekin üstü okunuyor, birkaç saniye…'; $('ctHata').textContent = ''; $('ctTekUyari').style.display = 'none';
    $('ctArkaBtn').textContent = '📷 Arkasında ciro var, onu da çek'; ctYon('Alınan'); $('ctF').classList.add('acik'); $('ctIc').scrollTop = 0;
    ctOkut();
  }
  function ctFormKapat() { CF = null; $('ctF').classList.remove('acik'); $('ctGor').removeAttribute('src'); }
  function ctYon(y) { if (!CF) return; CF.yon = y; $('ctAl').classList.toggle('on', y === 'Alınan'); $('ctVe').classList.toggle('on', y === 'Verilen'); }
  $('ctAl').onclick = function () { if (CF) { CF.yonSecildi = true; ctYon('Alınan'); } };
  $('ctVe').onclick = function () { if (CF) { CF.yonSecildi = true; ctYon('Verilen'); } };
  [['ctKes', 'kesideci'], ['ctTut', 'tutar'], ['ctVad', 'vade']].forEach(function (x) { $(x[0]).addEventListener('input', function () { if (CF) CF.dokundu[x[1]] = true; this.classList.remove('bos'); $('ctHata').textContent = ''; }); });
  $('ctTut').addEventListener('blur', function () { var n = ctSayi(this.value); if (n) this.value = ctPara(n); });
  function ctOkut() {
    var F = CF, kk = F.kk || {};
    api({ islem: 'cekOku', anahtar: ANAHTAR, banka: kk.banka || '', cekNo: kk.cekNo || '', vkn: kk.vkn || '', dosya: { veri: ctJpeg(F.c, 2000, 0.88).split(',')[1], tip: 'image/jpeg' } }).then(function (c) {
      if (CF !== F) return;
      if (!c || !c.ok) throw new Error('okunamadı');
      var o = c.okunan || {};
      if (o.kesideci && !F.dokundu.kesideci) $('ctKes').value = o.kesideci;
      if (o.tutar && !F.dokundu.tutar) $('ctTut').value = ctPara(o.tutar);
      if (o.vade && !F.dokundu.vade) $('ctVad').value = o.vade;
      if (c.benim && !F.yonSecildi) ctYon('Verilen');
      if (c.tekrar) { $('ctTekUyari').textContent = '⚠️ Bu çek ' + c.tekrar + ' tarihinde büroya gelmiş. Yeniden göndermeniz gerekmez.'; $('ctTekUyari').style.display = 'block'; }
      ctOkundu(o.kesideci && o.tutar && o.vade ? '👀 Çekin üstünden okundu, lütfen kontrol edin' : o.kesideci || o.tutar || o.vade ? '👀 Bir kısmı okundu; boşları yazın, dolu olanlara bakın' : '✍️ Çekin üstü okunamadı, siz yazın');
    }).catch(function () { if (CF === F) ctOkundu('✍️ Çekin üstü okunamadı, siz yazın'); });
  }
  function ctOkundu(b) { $('ctOkBas').textContent = b; $('ctKes').placeholder = 'Çeki yazan kişi ya da firma'; $('ctTut').placeholder = 'Örn: 185.000'; }
  $('ctArkaBtn').onclick = function () { if (!CF) return; $('ctF').classList.remove('acik'); ctAc(true); };
  function ctArkaEkle(c) {
    CT.arkaMod = false; if (!CF) return;
    CF.arka = { veri: ctJpeg(c, 2000, 0.88).split(',')[1], tip: 'image/jpeg' }; $('ctArkaBtn').textContent = '✓ Arka yüzü eklendi (yeniden çek)'; $('ctF').classList.add('acik');
  }
  $('ctX').onclick = function () { if (confirm('Çek gönderilmedi. Çıkılsın mı?')) ctFormKapat(); };
  $('ctCevirBtn').onclick = function () { if (!CF) return; CF.c = ctCevir(CF.c, 90); $('ctGor').src = ctJpeg(CF.c, 900, 0.85); };
  $('ctGonder').onclick = function () {
    if (!CF) return;
    var tutar = ctSayi($('ctTut').value), vade = $('ctVad').value, kes = $('ctKes').value.trim(), eksik = [];
    if (!tutar) { eksik.push('tutar'); $('ctTut').classList.add('bos'); }
    if (!vade) { eksik.push('vade'); $('ctVad').classList.add('bos'); }
    if (eksik.length && !CF.uyarildi) { CF.uyarildi = true; $('ctHata').textContent = 'Boş kalan: ' + eksik.join(' ve ') + '. Yazın ya da büro tamamlasın diye yeniden basın.'; return; }
    var kk = CF.kk || {}, t = ctJpeg(CF.c, 240, 0.7), e = { veri: ctJpeg(CF.c, MAKS, KALITE).split(',')[1], tip: 'image/jpeg', onizleme: t, tur: 'ÇEK',
      cek: { yon: CF.yon, kesideci: kes, vkn: kk.vkn || '', banka: kk.banka || '', sube: kk.sube || '', cekNo: kk.cekNo || '', tutar: tutar || '', vade: vade, karekod: !!CF.kk } };
    if (CF.arka) e.arka = CF.arka;
    ctFormKapat(); evrakEkle(e); $('ctBtnYazi').textContent = 'Başka çek tara'; window.scrollTo(0, 0);
  };
  // "✓ Çek büroya ulaştı" kutusu (ciz çağırır): son gönderilen evrak çekse ayrıntısıyla yazar
  function ctOzet(m, o, tamam) {
    var c = o.cek, b = document.createElement('b'), yaz = function (y, s) { if (!y) return; var x = document.createElement('small'); x.textContent = y; if (s) x.style.cssText = s; m.appendChild(x); };
    b.textContent = tamam > 1 ? '✓ ' + tamam + ' evrak büroya ulaştı' : '✓ Çek büroya ulaştı'; m.appendChild(b);
    yaz([c.banka, c.cekNo ? 'çek no ' + c.cekNo : ''].filter(Boolean).join(' · '), 'font-size:13.5px');
    yaz([c.tutar ? tl(c.tutar) : '', c.vade ? 'vade ' + c.vade.split('-').reverse().join('.') : ''].filter(Boolean).join(' · '), 'font-size:13.5px');
    yaz('Tekrar göndermenize gerek yok, teşekkür ederiz.');
  }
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
  /* ---------- Şifreli giriş: sayfanın altında kim olarak girildiği ve Çıkış (yalnız GIRIS varken) ---------- */
  function girisYanit(c) {   // açılış/tazeleme cevabı olumsuzsa: oturum kapandıysa giriş ekranı, giriş kapatıldıysa büronun bilgisi
    if (!c || c.ok !== false) return;
    if (c.giris) { location.replace('/giris'); return; }
    if (c.kapali || /geçersiz/i.test(String(c.hata || ''))) { $('ana').style.display = 'none'; $('firmaAdi').textContent = c.kapali ? c.hata : 'Bu giriş şu anda kapalı. Lütfen müşavirlik büronuza yazın.'; }
  }
  function girisCikis() {
    var bekleyen = (liste || []).filter(function (o) { return o.durum === 'bekle' || o.durum === 'gidiyor'; }).length;
    if (!confirm(bekleyen ? bekleyen + ' evrak henüz gönderilmedi. Çıkarsanız bu evraklar silinir. Yine de çıkılsın mı?' : 'Çıkış yapılsın mı? Bu telefona bildirim de gelmez.')) return;
    var b = $('girisCik'); b.disabled = true; b.textContent = 'Çıkılıyor…';
    fetch('/cikis', { method: 'POST' }).then(function (r) { if (!r.ok) throw new Error('cikis'); }).then(function () {
      // Cihazda firmaya ait hiçbir şey kalmasın: bildirim aboneliği, kayıtlı ekran verileri, bekleyen evraklar, önbellek
      var is = [];
      if ('serviceWorker' in navigator) is.push(navigator.serviceWorker.getRegistration().then(function (r) {
        if (!r) return;
        var u = function () { return r.unregister(); };
        return (r.pushManager ? r.pushManager.getSubscription().then(function (s) { return s && s.unsubscribe(); }) : Promise.resolve()).then(u, u);
      }));
      if ('caches' in window) is.push(caches.keys().then(function (l) { return Promise.all(l.map(function (k) { return caches.delete(k); })); }));
      try { localStorage.clear(); } catch (e) {}
      try { if (db) db.close(); indexedDB.deleteDatabase('kocak-evrak'); } catch (e) {}
      var git = function () { location.replace('/giris'); };
      setTimeout(git, 3000); return Promise.all(is).then(git, git);
    }).catch(function () { b.disabled = false; b.textContent = 'Çıkış'; alert('Çıkış yapılamadı, internetinizi kontrol edip yeniden deneyin.'); });
  }
  if (GIRIS) (function () {
    var k = document.createElement('div'); k.id = 'girisKart'; k.className = 'kart';
    k.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px 14px';
    var y = document.createElement('div'); y.style.cssText = 'flex:1;min-width:0;font-size:14px;line-height:1.4;overflow-wrap:anywhere';
    var a = document.createElement('b'); a.textContent = GIRIS.gorunen || ''; y.appendChild(a);
    var r = document.createElement('div'); r.style.color = '#475569'; r.textContent = GIRIS.rol || ''; y.appendChild(r); k.appendChild(y);
    var c = dugme('Çıkış', 'btn ikincil', girisCikis); c.id = 'girisCik'; c.style.cssText = 'width:auto;flex:none;margin:0;padding:10px 18px'; k.appendChild(c);
    var f = $('ana').querySelector('footer'); f.parentNode.insertBefore(k, f);
  })();
})();
