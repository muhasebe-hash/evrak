  /* ---------- Çek Tara (31.12.2026) ----------
     Çekin karekodunu (Data Matrix) telefon kendisi okur: banka, çek no, keşidecinin vergi numarası. Çekin üstündeki yazı (keşideci, tutar, vade)
     büronun Drive'ında okunur, mükellef bakıp onaylar. Resim kendiliğinden çekilmez, renkli kalır; evrak yine ÇEK olarak gider.
     ŞİMDİLİK YALNIZ AA- OFİS: düğme, sunucu "ornekler" (ofis firma seçicisi) gönderirse ve cekOku işlemi bu linkte açıksa görünür; sunucu başka anahtarı kabul etmez.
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
