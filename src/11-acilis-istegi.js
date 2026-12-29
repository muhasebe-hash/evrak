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
