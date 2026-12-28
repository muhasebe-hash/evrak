  /* ---------- Personel bildirimi (işe giriş / işten çıkış) ---------- */
  var personelListe = [], pTur = 'GIRIS', pEkler = [], pElle = {}, pOtoKaynak = {}, pOkunan = 0, pUyariOnay = '';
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
      du.textContent = b.durum === 'İşlendi' ? '✓ Yapıldı · SGK\'ya bildirildi' : '⏳ Büroya ulaştı, işleniyor';
      d.appendChild(du);
      if (b.bildirge) {
        d.appendChild(dugme('📄 Bildirgeyi indir', 'btn ana', function () { bildirgeIndir(b.no, this); }));
        var pd = document.createElement('div'); pd.className = 'ipucu'; pd.style.margin = '4px 0 0'; pd.textContent = 'Personel dosyasına koymanız için.'; d.appendChild(pd);
      }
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
    pTur = tur; pEkler = []; pElle = {}; pOtoKaynak = {}; pOkunan = 0; pUyariOnay = '';
    ['pAd', 'pTc', 'pTarih', 'pDogum', 'pGorev', 'pUcret', 'pNot'].forEach(function (id) { $(id).value = ''; });
    $('pOkuma').style.display = 'none';
    $('pNeden').value = ''; $('pEkler').innerHTML = ''; $('pHata').style.display = 'none';
    var g = tur === 'GIRIS';
    $('pBaslik').textContent = g ? 'İşe giriş bildirimi' : 'İşten çıkış bildirimi';
    $('pTarihYazi').textContent = g ? 'İşe başlama tarihi *' : 'Son çalışma günü *';
    $('pGirisAlan').style.display = g ? '' : 'none'; $('pCikisAlan').style.display = g ? 'none' : '';
    $('pDogumAlan').style.display = g ? '' : 'none';
    $('pEkYazi').textContent = g ? 'Kimlik fotoğrafı (ön ve arka) · çekince ad, TC ve doğum tarihi kendiliğinden yazılır' : 'İstifa dilekçesi / fesih yazısı (varsa)';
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
        var r = new FileReader(); r.onload = function () { var v = String(r.result).split(',')[1]; pEkler.push({ veri: v, tip: bt.tip, ad: f.name }); pEkCiz(bt.etiket); if (bt.tip === 'application/pdf') kimlikOku(v, bt.tip); }; r.readAsDataURL(f); return;
      }
      var img = new Image();
      img.onload = function () {
        var o = Math.min(1, 2000 / Math.max(img.naturalWidth, img.naturalHeight));
        var c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * o); c.height = Math.round(img.naturalHeight * o);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        var u = c.toDataURL('image/jpeg', 0.88); pEkler.push({ veri: u.split(',')[1], tip: 'image/jpeg' }); pEkCiz(u);
        kimlikOku(u.split(',')[1], 'image/jpeg');
      };
      img.src = URL.createObjectURL(f);
    });
  }
  /* Kimlikten okuma: işe girişte eklenen fotoğraftan ad soyad, TC ve doğum tarihi doldurulur.
     Elle yazılan alana dokunulmaz; alanlar her zaman düzeltilebilir. */
  ['pAd', 'pTc', 'pDogum'].forEach(function (id) { $(id).addEventListener('input', function () { pElle[id] = true; }); });
  function pOkumaYaz(m, renk) { var o = $('pOkuma'); o.textContent = m; o.style.color = renk || ''; o.style.display = m ? 'block' : 'none'; }
  function pDoldur(id, deger, kaynak) {
    if (!deger || pElle[id]) return false;
    var el = $(id);
    if (el.value && !(pOtoKaynak[id] === 'mrz' && kaynak === 'etiket')) return false;
    el.value = deger; pOtoKaynak[id] = kaynak || 'etiket'; return true;
  }
  function kimlikOku(veri, tip) {
    if (pTur !== 'GIRIS' || !navigator.onLine) return;
    var tur = pTur; pOkunan++;
    pOkumaYaz('🔎 Kimlik okunuyor…', '#555');
    api({ islem: 'kimlikOku', anahtar: ANAHTAR, veri: veri, tip: tip }).then(function (c) {
      if (tur !== pTur || !$('pForm').classList.contains('acik')) return;
      pOkunan--;
      var ad = c && c.ok ? [c.ad, c.soyad].filter(Boolean).join(' ') : '';
      var n = 0;
      if (c && c.ok) {
        if (pDoldur('pAd', ad, c.kaynak)) n++;
        if (pDoldur('pTc', c.tc, 'etiket')) n++;
        if (pDoldur('pDogum', c.dogum, 'etiket')) n++;
      }
      var dolu = $('pAd').value && $('pTc').value && $('pDogum').value;
      if (n || (dolu && pOtoKaynak.pAd)) pOkumaYaz('✓ Kimlikten okundu, lütfen kontrol edin. Yanlışsa düzeltebilirsiniz.', '#1b7a1b');
      else if (!pOkunan) pOkumaYaz('Kimlik okunamadı, bilgileri elle yazın.', '#a35b00');
    }).catch(function () {
      pOkunan--; if (!pOkunan && !pOtoKaynak.pAd) pOkumaYaz('Kimlik okunamadı, bilgileri elle yazın.', '#a35b00');
    });
  }
  function pTarihUyarisi(tarih, dogum) {
    if (pTur !== 'GIRIS' || !tarih) return '';
    var gun = function (s) { var p = s.split('-'); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 864e5; };
    var bugun = new Date(), b = Date.UTC(bugun.getFullYear(), bugun.getMonth(), bugun.getDate()) / 864e5;
    var t = gun(tarih), gy = tarih.split('-').reverse().join('.');
    if (dogum && tarih === dogum) return 'İşe başlama tarihi (' + gy + ') doğum tarihiyle aynı.';
    if (dogum && t - gun(dogum) < 14 * 365) return 'İşe başlama tarihi (' + gy + ') doğum tarihine çok yakın.';
    if (b - t > 30) return 'İşe başlama tarihi (' + gy + ') bugünden ' + Math.round(b - t) + ' gün önce.';
    if (t - b > 60) return 'İşe başlama tarihi (' + gy + ') çok ileri bir tarih.';
    return '';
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
    var dogum = pTur === 'GIRIS' ? $('pDogum').value : '';
    var uyari = pTarihUyarisi(tarih, dogum);
    if (uyari && pUyariOnay !== tarih + '|' + dogum) {
      pUyariOnay = tarih + '|' + dogum;
      h.textContent = '⚠️ ' + uyari + ' Lütfen kontrol edin; doğruysa tekrar "Bildirimi Gönder"e basın.'; h.style.display = 'block'; return;
    }
    if (!navigator.onLine) { h.textContent = 'İnternet bağlantısı yok. Bildirim için internet gerekli.'; h.style.display = 'block'; return; }
    var b = $('pGonder'); b.disabled = true; b.textContent = 'Gönderiliyor…';
    api({ islem: 'personel', anahtar: ANAHTAR, tur: pTur, ad: ad, tc: tc, tarih: tarih, dogum: dogum, gorev: $('pGorev').value.trim(),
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

