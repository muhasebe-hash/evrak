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

