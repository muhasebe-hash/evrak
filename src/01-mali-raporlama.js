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

