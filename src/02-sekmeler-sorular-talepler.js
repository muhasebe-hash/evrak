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

