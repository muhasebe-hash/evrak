  /* ---------- Belge dolabı (büronun yüklediği kalıcı belgeler) ---------- */
  var belgeVeri = { liste: [], istekler: [] }, belgeOnbellek = {};
  try { belgeVeri = JSON.parse(depo('evrakBelge_' + ANAHTAR) || 'null') || belgeVeri; } catch (e) {}
  function dolapDugmesi() {
    var g = belgeVeri.liste.filter(function (b) { return b.guncel; }), y = g.some(function (b) { return b.yeni; });
    var n = g.length + gecmisBelgeler().length;
    var d = $('dolapBtn'); d.textContent = '🗄️ Belgelerim' + (n ? ' (' + n + ')' : '');
    if (y) { var s = document.createElement('span'); s.className = 'yeniEt'; s.textContent = 'YENİ'; d.appendChild(s); }
  }
  function belgeSatiri(b) {
    var d = document.createElement('div'); d.className = 'blg';
    var baslik = b.aciklama && (b.kod === 'DIGER' || b.kod === 'SICIL') ? b.aciklama : b.ad;
    var a = document.createElement('div'); a.className = 'bAd'; a.textContent = baslik + (b.donem ? ' · ' + b.donem : '');
    if (b.yeni) { var y = document.createElement('span'); y.className = 'yeniEt'; y.textContent = 'YENİ'; a.appendChild(y); }
    var s = document.createElement('small');
    s.textContent = (b.aciklama && baslik !== b.aciklama ? b.aciklama + ' · ' : '') + 'Yüklendi: ' + b.tarih;
    if (b.eski) { var e = document.createElement('span'); e.className = 'esk'; e.textContent = ' · ⚠️ eski tarihli, yenisini isteyin'; s.appendChild(e); }
    a.appendChild(s); d.appendChild(a);
    d.appendChild(dugme('İndir', '', function () { belgeAl(b, this, 'indir'); }));
    if (paylasilir()) d.appendChild(dugme('Paylaş', '', function () { belgeAl(b, this, 'paylas'); }));
    return d;
  }
  function dolapCiz() {
    var L = belgeVeri.liste || [], g = L.filter(function (b) { return b.guncel; });
    var banka = g.filter(function (b) { return b.banka; }), diger = g.filter(function (b) { return !b.banka; });
    function doldur(id, arr, bos) {
      var k = $(id); k.innerHTML = '';
      if (!arr.length) { var p = document.createElement('div'); p.className = 'ipucu'; p.textContent = bos; k.appendChild(p); return; }
      arr.forEach(function (b) { k.appendChild(belgeSatiri(b)); });
    }
    // Banka dosyası sabit sıra: vergi levhası (en son hali) → son dönem beyanname → mizan (yoksa yeri boş görünür), sonra diğerleri
    // Üstte yalnız: vergi levhası, son dönem beyannamesi (geçici ya da kurumlar/gelir, hangisi yeniyse sunucu seçer) ve mizanı
    var SIRA = [{ kod: ['VERGI_LEVHASI'], ad: 'Vergi levhası' }, { kod: ['GECICI_BEYAN', 'YILLIK_BEYAN'], ad: 'Son dönem beyannamesi' }, { kod: ['DONEM_MIZAN'], ad: 'Dönem mizanı' }];
    var bk = $('bankaListe'); bk.innerHTML = '';
    SIRA.forEach(function (t) {
      var x = banka.filter(function (b) { return t.kod.indexOf(b.kod) >= 0; })[0];
      if (x) { bk.appendChild(belgeSatiri(x)); return; }
      var d = document.createElement('div'); d.className = 'blg'; d.style.opacity = '.5';
      var a = document.createElement('div'); a.className = 'bAd'; a.textContent = t.ad;
      var sm = document.createElement('small'); sm.textContent = 'Büro tarafından yüklenecek'; a.appendChild(sm); d.appendChild(a); bk.appendChild(d);
    });
    banka.filter(function (b) { return !SIRA.some(function (t) { return t.kod.indexOf(b.kod) >= 0; }); }).forEach(function (b) { bk.appendChild(belgeSatiri(b)); });
    digerSecimCiz(diger);
    // Önceki yıllara ait belgeler (her türün en yenisi yukarıda; eskiler burada, kaybolmasın)
    var gecmis = gecmisBelgeler(), gk = $('gecmisListe'); gk.innerHTML = '';
    gecmis.forEach(function (b) { gk.appendChild(belgeSatiri(b)); });
    $('gecmisKart').style.display = gecmis.length ? '' : 'none';
    $('gecmisBaslik').textContent = '🗂️ Önceki yıllara ait belgeler (' + gecmis.length + ')';
    $('hepsiniPaylas').style.display = banka.length > 1 ? '' : 'none';
    $('hepsiniPaylas').textContent = paylasilir() ? '📤 Hepsini paylaş' : '⬇️ Hepsini indir';
    $('gecmisPaylas').style.display = gecmis.length > 1 ? '' : 'none';
    $('gecmisPaylas').textContent = paylasilir() ? '📤 Hepsini paylaş' : '⬇️ Hepsini indir';
    delete $('gecmisPaylas').dataset.eski;
    var ik = $('istekler'); ik.innerHTML = '';
    (belgeVeri.istekler || []).forEach(function (i) {
      var d = document.createElement('div'); d.className = 'ipucu'; d.style.marginTop = '10px';
      d.textContent = '⏳ İstediniz: ' + i.metin + ' (' + i.zaman + ')'; ik.appendChild(d);
    });
    dolapDugmesi();
  }
  // Önceki yıllar: yukarıda gösterilen belgenin aynı dönemli eski kopyası tekrar çıkmasın (ör. 2025 levhası iki kez yüklenmişse)
  function gecmisBelgeler() {
    var L = belgeVeri.liste || [], ust = {};
    L.forEach(function (b) { if (b.guncel && b.donem) ust[b.kod + '|' + b.donem] = 1; });
    return L.filter(function (b) { return !b.guncel && !(b.donem && ust[b.kod + '|' + b.donem]); });
  }
  var digerSecenek = [];
  function digerSecimCiz(diger) {   // açılır liste: sadece dolapta olan belgeler
    var sec = $('digerSec'), onceki = sec.value; sec.innerHTML = ''; digerSecenek = [];
    function ekle(deger, yazi, veri) { var o = document.createElement('option'); o.value = deger; o.textContent = yazi; sec.appendChild(o); digerSecenek.push({ deger: deger, belge: veri }); }
    ekle('', diger.length ? 'Belge seçin…' : 'Henüz belge yüklenmedi', null);
    diger.forEach(function (b) { ekle(b.id, (b.aciklama || b.ad) + (b.donem ? ' · ' + b.donem : ''), b); });
    ekle('BASKA', 'Başka bir belge…', null);
    sec.value = digerSecenek.some(function (x) { return x.deger === onceki; }) ? onceki : '';
    digerSonucCiz();
  }
  function digerSonucCiz() {
    var v = $('digerSec').value, k = $('digerSonuc'); k.innerHTML = '';
    $('baskaAlan').style.display = v === 'BASKA' ? '' : 'none';
    var s = digerSecenek.filter(function (x) { return x.deger === v; })[0];
    if (s && s.belge) { var r = belgeSatiri(s.belge); r.style.borderTop = 'none'; r.style.marginTop = '6px'; k.appendChild(r); }
  }
  $('digerSec').onchange = digerSonucCiz;
  function belgeDosya(b) {
    if (belgeOnbellek[b.id]) return Promise.resolve(belgeOnbellek[b.id]);
    return api({ islem: 'belge', anahtar: ANAHTAR, id: b.id }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'İndirilemedi');
      var bin = atob(c.veri), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      var f = new File([arr], c.ad || (b.ad + '.pdf'), { type: c.tip || 'application/pdf' });
      belgeOnbellek[b.id] = f; b.yeni = false; return f;
    });
  }
  function indir(f) {
    var url = URL.createObjectURL(f), a = document.createElement('a');
    a.href = url; a.download = f.name; a.target = '_blank'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
  }
  function paylas(files, btn, eski) {
    // Paylaşım ekranı dokunuşa bağlı açılır; indirme uzun sürdüyse ikinci dokunuş istenir
    return navigator.share({ files: files, title: 'Belgeler' }).then(function () { btn.textContent = eski; })
      .catch(function (e) {
        if (e && e.name === 'AbortError') { btn.textContent = eski; return; }
        btn.textContent = '📤 Hazır, paylaşmak için dokunun';
      });
  }
  function belgeAl(b, btn, ne) {
    var eski = btn.dataset.eski || btn.textContent; btn.dataset.eski = eski;
    var hazir = belgeOnbellek[b.id];
    if (hazir) { if (ne === 'paylas') paylas([hazir], btn, eski); else indir(hazir); return; }
    if (!navigator.onLine) { alert('İnternet bağlantısı yok.'); return; }
    btn.textContent = '…'; btn.disabled = true;
    belgeDosya(b).then(function (f) {
      btn.disabled = false;
      if (ne === 'paylas') return paylas([f], btn, eski);
      btn.textContent = eski; indir(f);
    }).catch(function (e) { btn.disabled = false; btn.textContent = eski; alert(e.message || 'İndirilemedi, internetinizi kontrol edin.'); });
  }
  function topluPaylas(btn, liste) {
    var eski = btn.dataset.eski || btn.textContent; btn.dataset.eski = eski;
    if (!liste.length) return;
    var hepsi = liste.every(function (b) { return belgeOnbellek[b.id]; });
    if (hepsi) {
      var fs = liste.map(function (b) { return belgeOnbellek[b.id]; });
      if (paylasilir()) paylas(fs, btn, eski); else fs.forEach(indir);
      return;
    }
    if (!navigator.onLine) { alert('İnternet bağlantısı yok.'); return; }
    btn.disabled = true; btn.textContent = 'Belgeler hazırlanıyor… (0/' + liste.length + ')';
    var n = 0;
    Promise.all(liste.map(function (b) { return belgeDosya(b).then(function (f) { n++; btn.textContent = 'Belgeler hazırlanıyor… (' + n + '/' + liste.length + ')'; return f; }); }))
      .then(function (fs) {
        btn.disabled = false;
        if (paylasilir()) return paylas(fs, btn, eski);
        btn.textContent = eski; fs.forEach(indir);
      }).catch(function (e) { btn.disabled = false; btn.textContent = eski; alert(e.message || 'Hazırlanamadı, tekrar deneyin.'); });
  }
  $('hepsiniPaylas').onclick = function () { topluPaylas(this, (belgeVeri.liste || []).filter(function (b) { return b.guncel && b.banka; })); };
  $('gecmisPaylas').onclick = function () { topluPaylas(this, gecmisBelgeler()); };
  $('gecmisKart').addEventListener('toggle', function () { $('gecmisOk').textContent = this.open ? '▴ Kapat' : '▾ Aç'; });
  $('dolapBtn').onclick = function () { $('gecmisKart').open = false; dolapCiz(); $('dolap').classList.add('acik'); };
  $('dolapKapat').onclick = function () { $('dolap').classList.remove('acik'); dolapDugmesi(); };
  $('istekGonder').onclick = function () {
    var m = $('istekMetin').value.trim(), b = this;
    if (m.length < 3) { alert('Hangi belgeye ihtiyacınız olduğunu yazın.'); return; }
    if (!navigator.onLine) { alert('İnternet bağlantısı yok.'); return; }
    b.disabled = true; b.textContent = 'Gönderiliyor…';
    api({ islem: 'belgeIste', anahtar: ANAHTAR, metin: m }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
      $('istekMetin').value = '';
      belgeVeri.istekler = (belgeVeri.istekler || []).concat([{ metin: m, zaman: c.zaman }]);
      depo('evrakBelge_' + ANAHTAR, JSON.stringify(belgeVeri)); dolapCiz();
    }).catch(function (e) { alert(e.message || 'Gönderilemedi, tekrar deneyin.'); })
      .then(function () { b.disabled = false; b.textContent = 'Büroya iste'; });
  };
  dolapDugmesi();

