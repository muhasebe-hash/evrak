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

