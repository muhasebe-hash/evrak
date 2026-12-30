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

