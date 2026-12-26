  /* ---------- BÜRO CARİ HESABIM (yönetici ve muhasebe linki, büronun onayladığı firmalar; İK görmez) ----------
     Açılış cevabı yalnız "cari: true" söyler. Bakiye ve hareketler sekme açılınca sunucudan canlı alınır,
     cihaza yazılmaz; büro ekstreyi düzeltince eski rakam kalmaz. */
  var CARI = depo('evrakCari_' + ANAHTAR) === '1', cariSira = 0;
  function cariDurum(v) { CARI = v; depo('evrakCari_' + ANAHTAR, v ? '1' : ''); if (!v) cariTemizle(); }
  /* "Muhasebe borç ekstreniz yüklendi" bildirimine dokununca (telefonda ya da çanda) bu sekme açılır */
  var CARI_BILDIRIM = 'Muhasebe borç ekstreniz yüklendi', CARI_CEVAP_BILDIRIM = 'Cari sorunuza cevap geldi';
  function cariBildirimi(b) { return b === CARI_BILDIRIM || b === CARI_CEVAP_BILDIRIM; }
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
  /* ---------- Ödeme dekontu: yüklenir, sunucuda okunur; şartlar tutarsa borç ve ekstre o an düşer ---------- */
  var cariMesaj = null;   // son yüklemenin kart içi mesajı: { ok, bas, yazi }
  function cariDekontSec(dgm) {
    var g = document.createElement('input'); g.type = 'file'; g.accept = 'image/*,application/pdf'; g.id = 'cariDekontGir'; g.style.display = 'none';
    var eski = $('cariDekontGir'); if (eski) eski.remove();
    document.body.appendChild(g);
    g.onchange = function () { var f = g.files && g.files[0]; g.remove(); if (f) cariDekontGonder(f, dgm); };
    g.click();
  }
  function cariDekontGonder(f, dgm) {
    var yazi = dgm.textContent; dgm.disabled = true; dgm.textContent = 'Dekontunuz okunuyor…'; cariSira++;
    dosyaOku(f, 2200).then(function (d) { return api({ islem: 'cariDekont', anahtar: ANAHTAR, dosya: d }); }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
      cariSira++;
      cariMesaj = c.sonuc === 'zaten' ? { ok: true, bas: 'Dekontunuz daha önce işlenmiş', yazi: c.mesaj } : null;
      if (c.cari) cariCiz(c.cari); else cariYukle();
      if (c.sonuc === 'dustu') cariTesekkur(c.tutar, c.kalan);
    }).catch(function (e) {
      dgm.disabled = false; dgm.textContent = yazi;
      var m = String(e && e.message || ''); if (!m || /fetch|Load failed|network|JSON|Unexpected/i.test(m)) m = 'Gönderilemedi, internetinizi kontrol edip tekrar deneyin.';
      var h = $('cariHata'); if (h) { h.textContent = m; h.style.display = 'block'; }
    });
  }
  function cariTesekkur(tutar, kalan) {
    var k = document.createElement('div'); k.className = 'crTsk';
    k.innerHTML = '<div class="ic"><div class="tk">✓</div><div class="m1">Ödemeniz bize ulaştı, kesenize bereket.</div><div class="m2">Rabbim daha çok versin inşallah.</div>' +
      '<div class="tb"><div><span>Ödemeniz</span><b></b></div><div><span></span><b></b></div></div></div>';
    var b = k.querySelectorAll('.tb b'), s = k.querySelectorAll('.tb span');
    b[0].textContent = tl(tutar); s[1].textContent = kalan < 0 ? 'Alacağınız' : 'Kalan borcunuz'; b[1].textContent = tl(Math.abs(kalan));
    function kapat() { k.remove(); }
    k.querySelector('.ic').appendChild(dugme('Tamam', 'btn ana', kapat));
    k.onclick = function (e) { if (e.target === k) kapat(); };
    document.body.appendChild(k); window.scrollTo(0, 0);
  }
  /* ---------- Bilinmeyen kalemi büroya sorma ---------- */
  function cariSorAc(h) {
    var ar = document.createElement('div'); ar.className = 'puTak crSorP';
    ar.innerHTML = '<div class="ic"><div class="bas"><button type="button" aria-label="Kapat">✕</button>Bu kalemi büroya sorun</div><div class="crKal"><div><b></b><small></small></div><b></b></div>' +
      '<textarea maxlength="500"></textarea><div class="ipucu" style="margin:6px 0 12px">Hazır yazıyı olduğu gibi gönderebilir ya da değiştirebilirsiniz.</div></div>';
    var ic = ar.querySelector('.ic'), b = ar.querySelectorAll('.crKal b'), ta = ar.querySelector('textarea'), nt = ar.querySelector('.ipucu');
    b[0].textContent = h.a; ar.querySelector('.crKal small').textContent = h.t; b[1].textContent = tl(h.x);
    ta.value = 'Bu kalem hakkında bilgi alabilir miyim?';
    function kapat() { ar.remove(); }
    ar.querySelector('.bas button').onclick = kapat;
    ar.onclick = function (e) { if (e.target === ar) kapat(); };
    ic.appendChild(dugme('Büroya gönder', 'btn ana', function () {
      var d = this; if (!ta.value.trim()) { nt.textContent = 'Sorunuzu yazın.'; return; }
      d.disabled = true; d.textContent = 'Gönderiliyor…'; cariSira++;
      api({ islem: 'cariSor', anahtar: ANAHTAR, t: h.t, a: h.a, x: h.x, n: h.n, soru: ta.value.trim() }).then(function (c) {
        if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
        cariSira++; kapat(); if (c.cari) cariCiz(c.cari); else cariYukle();
      }).catch(function (e) {
        d.disabled = false; d.textContent = 'Büroya gönder';
        var m = String(e && e.message || ''); nt.textContent = !m || /fetch|Load failed|network|JSON|Unexpected/i.test(m) ? 'Gönderilemedi, internetinizi kontrol edip tekrar deneyin.' : m; nt.style.color = '#b91c1c';
      });
    }));
    document.body.appendChild(ar);
  }
  function cariCiz(v) {
    var ic = $('cariIc'); ic.textContent = '';
    function el(ust, et, sinif, yazi) { var x = document.createElement(et); if (sinif) x.className = sinif; if (yazi !== undefined) x.textContent = yazi; ust.appendChild(x); return x; }
    function durum(b) { return b > 0 ? 'Borç ' + tl(b) : b < 0 ? 'Alacak ' + tl(-b) : 'Borç yok'; }
    var k = el(ic, 'div', 'kart'), b = Number(v.bakiye) || 0;
    el(k, 'p', 'baslik', b > 0 ? 'Büroya borcunuz' : b < 0 ? 'Bürodaki alacağınız' : 'Büroya borcunuz yok');
    el(k, 'div', 'crTop', tl(Math.abs(b)));
    el(k, 'div', 'ipucu', v.tarih + ' tarihli ekstrenize göre');
    var dk = v.dekontlar || [], kutu = function (sinif, bas, yazi) { var x = el(k, 'div', sinif); el(x, 'b', '', bas); el(x, 'span', '', yazi); };
    if (cariMesaj) { kutu('crOk', cariMesaj.bas, cariMesaj.yazi); cariMesaj = null; }
    dk.forEach(function (d) {
      if (d.durum === 'dustu') kutu('crOk', '✓ ' + tl(d.tutar) + ' borcunuzdan düşüldü', 'Kesenize bereket.');
      else if (d.durum === 'olmadi') kutu('crBek', 'Dekontunuz borcunuzdan düşülemedi', 'Bilgi için büromuzu arayabilirsiniz.');
    });
    var bk = dk.filter(function (d) { return d.durum === 'bekliyor'; });
    if (bk.length) kutu('crBek', '⏳ ' + (bk.length > 1 ? bk.length + ' dekontunuz' : 'Dekontunuz') + ' büro onayında', 'Dekontunuz bize ulaştı, kesenize bereket. ' + (bk[bk.length - 1].tutarsiz ? 'Tutarı net okunamadı, büro bakıp borcunuzdan düşecek.' : 'Büro bakıp borcunuzdan düşecek.'));
    var var_ = dk.some(function (d) { return d.durum !== 'olmadi'; });
    k.appendChild(dugme(var_ ? '+ Başka dekont yükle' : '📤 Ödeme dekontu yükle', var_ ? 'crIki' : 'btn ana crYuk', function () { cariDekontSec(this); }));
    var hk0 = el(k, 'div', 'crHata'); hk0.id = 'cariHata';
    if (v.hareket && v.hareket.length) {
      k = el(ic, 'div', 'kart'); el(k, 'p', 'baslik', 'Hareketler').style.marginBottom = '2px'; el(k, 'div', 'ipucu', 'Bilmediğiniz kalemin yanındaki ? ile büroya sorun.').style.margin = '0 0 4px';
      var hk = el(k, 'div'), hepsi = el(k, 'div');
      v.hareket.forEach(function (h, i) {
        var yer = i < 10 ? hk : hepsi, s = el(yer, 'div', 'crSat' + (h.d ? ' yeniS' : '')), l = el(s, 'div'), r = el(s, 'div', 'sag');
        el(l, 'b', '', h.a); el(l, 'small', '', h.t);
        el(r, 'b', h.x < 0 ? 'odeme' : '', tl(h.x)); el(r, 'small', '', h.k < 0 ? 'Alacak ' + tl(-h.k) : 'Bakiye ' + tl(h.k));
        var bek = h.s && !h.s.cevap, sb = dugme('?', 'crSor' + (bek ? ' on' : ''), function () { if (!bek) cariSorAc(h); }); sb.setAttribute('aria-label', h.a + ' kalemini büroya sor'); s.appendChild(sb);
        if (h.s) {
          var c = el(yer, 'div', 'crCev ' + (h.s.cevap ? 'ok' : 'bek')); el(c, 'small', '', h.s.cevap ? '✓ Büronun cevabı' : '⏳ Sorunuz büroya iletildi'); el(c, 'span', '', h.s.cevap || h.s.soru);
        }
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

