  /* ---------- Personel bildirimi (işe giriş / işten çıkış) ---------- */
  var personelListe = [], pTur = 'GIRIS', pEkler = [];
  try { personelListe = JSON.parse(depo('evrakPersonel_' + ANAHTAR) || '[]'); } catch (e) {}
  function bildirimleriCiz() {
    var k = $('bildirimler'); k.innerHTML = '';
    personelListe.forEach(function (b) {
      var d = document.createElement('div'); d.className = 'bld';
      var u = document.createElement('div'); u.innerHTML = '<b></b>'; u.firstChild.textContent = b.ad;
      u.appendChild(document.createTextNode(' · ' + (b.tur === 'İŞE GİRİŞ' ? 'İşe giriş' : 'İşten çıkış') + ' · ' + b.tarih));
      d.appendChild(u);
      var t = document.createElement('div'); t.className = 'ipucu'; t.style.margin = '2px 0 0';
      t.textContent = b.no + ' · gönderildi: ' + b.zaman; d.appendChild(t);
      var du = document.createElement('div'); du.className = 'dur durum ' + (b.durum === 'İşlendi' ? 'ok' : 'bekle');
      du.style.position = 'static'; du.style.background = 'none'; du.style.padding = '0'; du.style.textAlign = 'left';
      du.textContent = b.durum === 'İşlendi' ? '✓ SGK\'ya bildirildi' : '⏳ Büroya ulaştı, işleniyor';
      d.appendChild(du);
      if (b.bildirge) d.appendChild(dugme('📄 Bildirgeyi indir', 'btn ana', function () { bildirgeIndir(b.no, this); }));
      k.appendChild(d);
    });
  }
  function bildirgeIndir(no, btn, islem) {
    var eski = btn.textContent; btn.textContent = 'İndiriliyor…'; btn.disabled = true;
    api({ islem: islem || 'bildirge', anahtar: ANAHTAR, no: no }).then(function (c) {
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
  function pFormAc(tur) {
    pTur = tur; pEkler = [];
    ['pAd', 'pTc', 'pTarih', 'pGorev', 'pUcret', 'pNot'].forEach(function (id) { $(id).value = ''; });
    $('pNeden').value = ''; $('pEkler').innerHTML = ''; $('pHata').style.display = 'none';
    var g = tur === 'GIRIS';
    $('pBaslik').textContent = g ? 'İşe giriş bildirimi' : 'İşten çıkış bildirimi';
    $('pTarihYazi').textContent = g ? 'İşe başlama tarihi *' : 'Son çalışma günü *';
    $('pGirisAlan').style.display = g ? '' : 'none'; $('pCikisAlan').style.display = g ? 'none' : '';
    $('pEkYazi').textContent = g ? 'Kimlik fotoğrafı (ön ve arka)' : 'İstifa dilekçesi / fesih yazısı (varsa)';
    $('pGonder').style.display = ''; $('pGonder').disabled = false; $('pGonder').textContent = 'Bildirimi Gönder';
    var mk = document.querySelector('#pForm .makbuz'); if (mk) mk.remove();
    $('pForm').classList.add('acik');
  }
  $('girisBtn').onclick = function () { pFormAc('GIRIS'); };
  $('cikisBtn').onclick = function () { pFormAc('CIKIS'); };
  $('pKapat').onclick = function () { $('pForm').classList.remove('acik'); };
  $('pEkKamera').onclick = function () { $('pEkK').click(); };
  $('pEkGaleri').onclick = function () { $('pEkG').click(); };
  $('pEkK').onchange = $('pEkG').onchange = function (e) { pEkAl(e.target.files); e.target.value = ''; };
  function pEkAl(files) {
    Array.prototype.slice.call(files).forEach(function (f) {
      if (pEkler.length >= 6) return;
      var bt = belgeTipi(f);
      if (bt && bt.yasak) { alert(YASAK_MESAJ); return; }
      if (bt) {
        var r = new FileReader(); r.onload = function () { pEkler.push({ veri: String(r.result).split(',')[1], tip: bt.tip, ad: f.name }); pEkCiz(bt.etiket); }; r.readAsDataURL(f); return;
      }
      var img = new Image();
      img.onload = function () {
        var o = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * o); c.height = Math.round(img.naturalHeight * o);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        var u = c.toDataURL('image/jpeg', 0.88); pEkler.push({ veri: u.split(',')[1], tip: 'image/jpeg' }); pEkCiz(u);
      };
      img.src = URL.createObjectURL(f);
    });
  }
  function pEkCiz(onizleme) {
    var d = document.createElement('div'); d.className = 'k';
    if (/^data:/.test(onizleme)) { var im = document.createElement('img'); im.src = onizleme; d.appendChild(im); } else d.textContent = onizleme;
    $('pEkler').appendChild(d);
  }
  $('pGonder').onclick = function () {
    var h = $('pHata'); h.style.display = 'none';
    var ad = $('pAd').value.trim(), tc = $('pTc').value.replace(/\D/g, ''), tarih = $('pTarih').value, neden = $('pNeden').value;
    var hata = ad.length < 3 ? 'Ad soyad yazın.' : tc.length !== 11 ? 'TC Kimlik No 11 haneli olmalı.' : !tarih ? 'Tarih seçin.'
      : (pTur === 'CIKIS' && !neden) ? 'Çıkış nedenini seçin.' : '';
    if (hata) { h.textContent = hata; h.style.display = 'block'; return; }
    if (!navigator.onLine) { h.textContent = 'İnternet bağlantısı yok. Bildirim için internet gerekli.'; h.style.display = 'block'; return; }
    var b = $('pGonder'); b.disabled = true; b.textContent = 'Gönderiliyor…';
    api({ islem: 'personel', anahtar: ANAHTAR, tur: pTur, ad: ad, tc: tc, tarih: tarih, gorev: $('pGorev').value.trim(),
      ucret: $('pUcret').value.trim(), neden: neden, not: $('pNot').value.trim(), ekler: pEkler })
      .then(function (c) {
        if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
        b.style.display = 'none';
        var m = document.createElement('div'); m.className = 'makbuz';
        m.innerHTML = '✓ Bildiriminiz <b></b>\'de büroya ulaştı.<br>Bildirim no: <b></b>';
        m.getElementsByTagName('b')[0].textContent = c.zaman; m.getElementsByTagName('b')[1].textContent = c.no;
        b.parentNode.appendChild(m);
        personelListe.unshift({ no: c.no, tur: pTur === 'GIRIS' ? 'İŞE GİRİŞ' : 'İŞTEN ÇIKIŞ', ad: ad, tarih: tarih.split('-').reverse().join('.'), zaman: c.zaman, durum: 'Bekliyor', bildirge: false });
        depo('evrakPersonel_' + ANAHTAR, JSON.stringify(personelListe)); bildirimleriCiz();
      })
      .catch(function (e) { h.textContent = e.message || 'Gönderilemedi, tekrar deneyin.'; h.style.display = 'block'; b.disabled = false; b.textContent = 'Bildirimi Gönder'; });
  };
  bildirimleriCiz();

