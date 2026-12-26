  /* ---------- BÜRO CARİ HESABIM (yönetici ve muhasebe linki, büronun onayladığı firmalar; İK görmez) ----------
     Açılış cevabı yalnız "cari: true" söyler. Bakiye ve hareketler sekme açılınca sunucudan canlı alınır,
     cihaza yazılmaz; büro ekstreyi düzeltince eski rakam kalmaz. */
  var CARI = depo('evrakCari_' + ANAHTAR) === '1', cariSira = 0;
  function cariDurum(v) { CARI = v; depo('evrakCari_' + ANAHTAR, v ? '1' : ''); if (!v) cariTemizle(); }
  /* "Muhasebe borç ekstreniz yüklendi" bildirimine dokununca (telefonda ya da çanda) bu sekme açılır */
  var CARI_BILDIRIM = 'Muhasebe borç ekstreniz yüklendi';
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
  function cariCiz(v) {
    var ic = $('cariIc'); ic.textContent = '';
    function el(ust, et, sinif, yazi) { var x = document.createElement(et); if (sinif) x.className = sinif; if (yazi !== undefined) x.textContent = yazi; ust.appendChild(x); return x; }
    function durum(b) { return b > 0 ? 'Borç ' + tl(b) : b < 0 ? 'Alacak ' + tl(-b) : 'Borç yok'; }
    var k = el(ic, 'div', 'kart'), b = Number(v.bakiye) || 0;
    el(k, 'p', 'baslik', b > 0 ? 'Büroya borcunuz' : b < 0 ? 'Bürodaki alacağınız' : 'Büroya borcunuz yok');
    el(k, 'div', 'crTop', tl(Math.abs(b)));
    el(k, 'div', 'ipucu', v.tarih + ' tarihli ekstrenize göre');
    if (v.hareket && v.hareket.length) {
      k = el(ic, 'div', 'kart'); el(k, 'p', 'baslik', 'Hareketler');
      var hk = el(k, 'div'), hepsi = el(k, 'div');
      v.hareket.forEach(function (h, i) {
        var s = el(i < 10 ? hk : hepsi, 'div', 'crSat'), l = el(s, 'div'), r = el(s, 'div', 'sag');
        el(l, 'b', '', h.a); el(l, 'small', '', h.t);
        el(r, 'b', h.x < 0 ? 'odeme' : '', tl(h.x)); el(r, 'small', '', h.k < 0 ? 'Alacak ' + tl(-h.k) : 'Bakiye ' + tl(h.k));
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

