  /* ---------- Fatura talebi (mükellef → büro: "şu faturayı kesin") ---------- */
  var faturaVeri = { liste: [], alicilar: [] }, fEkler = [], fAraSon = '';
  try { faturaVeri = JSON.parse(depo('evrakFatura_' + ANAHTAR) || 'null') || faturaVeri; } catch (e) {}
  function tutarOku(x) { var s = String(x || '').replace(/[^\d.,]/g, ''); if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.'); else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, ''); return Number(s); }
  function faturalariCiz() {
    var k = $('faturalar'); k.innerHTML = '';
    (faturaVeri.liste || []).forEach(function (f) {
      var d = document.createElement('div'); d.className = 'bld';
      var u = document.createElement('div'); u.innerHTML = '<b></b>'; u.firstChild.textContent = f.ad || f.vkn;
      u.appendChild(document.createTextNode(' · ' + tl(f.tutar) + ' (' + (f.dahil ? 'KDV dahil' : 'KDV hariç') + ')'));
      d.appendChild(u);
      var t = document.createElement('div'); t.className = 'ipucu'; t.style.margin = '2px 0 0';
      t.textContent = f.no + ' · gönderildi: ' + f.zaman; d.appendChild(t);
      var du = document.createElement('div'); du.className = 'dur durum ' + (f.durum === 'Kesildi' ? 'ok' : 'bekle');
      du.style.position = 'static'; du.style.background = 'none'; du.style.padding = '0'; du.style.textAlign = 'left';
      du.textContent = f.durum === 'Kesildi' ? '✓ Fatura kesildi' : '⏳ Büroya ulaştı, bekliyor';
      d.appendChild(du);
      if (f.pdf) d.appendChild(dugme('📄 Faturayı indir', 'btn ana', function () { faturaIndir(f.no, this); }));
      k.appendChild(d);
    });
  }
  function faturaIndir(no, btn) {
    var eski = btn.textContent; btn.textContent = 'İndiriliyor…'; btn.disabled = true;
    api({ islem: 'faturaPdf', anahtar: ANAHTAR, no: no }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'İndirilemedi');
      var bin = atob(c.veri), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var url = URL.createObjectURL(new Blob([arr], { type: c.tip || 'application/pdf' }));
      var a = document.createElement('a'); a.href = url; a.download = c.ad || (no + '.pdf'); a.target = '_blank';
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }).catch(function (e) { alert(e.message || 'İndirilemedi, internetinizi kontrol edin.'); })
      .then(function () { btn.textContent = eski; btn.disabled = false; });
  }
  function fFormAc() {
    fEkler = []; fAraSon = '';
    ['fVkn', 'fAd', 'fTutar'].forEach(function (id) { $(id).value = ''; });
    $('fDahil').checked = false; $('fEkler').innerHTML = ''; $('fHata').style.display = 'none'; $('fAlici').textContent = '';
    $('fGonder').style.display = ''; $('fGonder').disabled = false; $('fGonder').textContent = 'Talebi Gönder';
    var mk = document.querySelector('#fForm .makbuz'); if (mk) mk.remove();
    $('fForm').classList.add('acik');
  }
  $('faturaBtn').onclick = fFormAc;
  $('fKapat').onclick = function () { $('fForm').classList.remove('acik'); };
  $('fVkn').oninput = function () {
    var v = this.value.replace(/\D/g, ''); if (v !== this.value) this.value = v;
    if (v.length < 10) { $('fAlici').textContent = ''; return; }
    if (v === fAraSon) return; fAraSon = v;
    var bil = (faturaVeri.alicilar || []).filter(function (a) { return a.vkn === v; })[0];
    if (bil) { $('fAd').value = bil.ad; $('fAlici').textContent = '✓ ' + bil.ad; return; }
    if (!navigator.onLine) return;
    api({ islem: 'aliciBul', anahtar: ANAHTAR, vkn: v }).then(function (c) {
      if ($('fVkn').value !== v || !c || !c.ok || !c.ad) return;
      if (!$('fAd').value.trim()) $('fAd').value = c.ad;
      $('fAlici').textContent = '✓ ' + c.ad;
    }).catch(function () {});
  };
  $('fEkKamera').onclick = function () { $('fEkK').click(); };
  $('fEkGaleri').onclick = function () { $('fEkG').click(); };
  $('fEkK').onchange = $('fEkG').onchange = function (e) { fEkAl(e.target.files); e.target.value = ''; };
  function fEkAl(files) {
    Array.prototype.slice.call(files).forEach(function (f) {
      if (fEkler.length >= 4) return;
      var bt = belgeTipi(f);
      if (bt && bt.yasak) { alert(YASAK_MESAJ); return; }
      if (bt) {
        var r = new FileReader(); r.onload = function () { fEkler.push({ veri: String(r.result).split(',')[1], tip: bt.tip, ad: f.name }); fEkCiz(bt.etiket); }; r.readAsDataURL(f); return;
      }
      var img = new Image();
      img.onload = function () {
        var o = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * o); c.height = Math.round(img.naturalHeight * o);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        var u = c.toDataURL('image/jpeg', 0.88); fEkler.push({ veri: u.split(',')[1], tip: 'image/jpeg' }); fEkCiz(u);
      };
      img.src = URL.createObjectURL(f);
    });
  }
  function fEkCiz(onizleme) {
    var d = document.createElement('div'); d.className = 'k';
    if (/^data:/.test(onizleme)) { var im = document.createElement('img'); im.src = onizleme; d.appendChild(im); } else d.textContent = onizleme;
    $('fEkler').appendChild(d);
  }
  $('fGonder').onclick = function () {
    var h = $('fHata'); h.style.display = 'none';
    var vkn = $('fVkn').value.replace(/\D/g, ''), ad = $('fAd').value.trim(), tutar = tutarOku($('fTutar').value), dahil = $('fDahil').checked;
    var hata = !(vkn.length === 10 || vkn.length === 11) ? 'Alıcının vergi no (10 hane) veya TC kimlik no (11 hane) yazın.' : !(tutar > 0) ? 'Fatura tutarını yazın.' : '';
    if (hata) { h.textContent = hata; h.style.display = 'block'; return; }
    if (!navigator.onLine) { h.textContent = 'İnternet bağlantısı yok. Talep için internet gerekli.'; h.style.display = 'block'; return; }
    var b = $('fGonder'); b.disabled = true; b.textContent = 'Gönderiliyor…';
    api({ islem: 'faturaTalep', anahtar: ANAHTAR, vkn: vkn, ad: ad, tutar: tutar, dahil: dahil, ekler: fEkler })
      .then(function (c) {
        if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
        b.style.display = 'none';
        var m = document.createElement('div'); m.className = 'makbuz';
        m.innerHTML = '✓ Fatura talebiniz <b></b>\'de büroya ulaştı.<br>Talep no: <b></b><br><b></b>';
        var bb = m.getElementsByTagName('b'); bb[0].textContent = c.zaman; bb[1].textContent = c.no; bb[2].textContent = tl(c.tutar) + ' · ' + (dahil ? 'KDV dahil' : 'KDV hariç');
        b.parentNode.appendChild(m);
        faturaVeri.liste = [{ no: c.no, vkn: vkn, ad: ad, tutar: c.tutar, dahil: dahil, zaman: c.zaman, durum: 'Bekliyor', pdf: false }].concat(faturaVeri.liste || []);
        if (ad && !(faturaVeri.alicilar || []).some(function (a) { return a.vkn === vkn; })) (faturaVeri.alicilar = faturaVeri.alicilar || []).push({ vkn: vkn, ad: ad });
        depo('evrakFatura_' + ANAHTAR, JSON.stringify(faturaVeri)); faturalariCiz();
      })
      .catch(function (e) { h.textContent = e.message || 'Gönderilemedi, tekrar deneyin.'; h.style.display = 'block'; b.disabled = false; b.textContent = 'Talebi Gönder'; });
  };
  faturalariCiz();

