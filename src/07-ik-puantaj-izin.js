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
