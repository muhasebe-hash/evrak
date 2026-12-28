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

