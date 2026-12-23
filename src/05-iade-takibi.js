  /* ---------- İade / tecil takibi (salt okunur) ----------
     Büro panelindeki İade Takibi kayıtları; firmanın kendi iadeleri, aşamalar ve tarihleri.
     Kayıt yoksa kart görünmez. İK linkine sunucu veri göndermez. */
  var iadeVeri = [];
  try { iadeVeri = JSON.parse(depo('evrakIade_' + ANAHTAR) || '[]') || []; } catch (e) {}
  var IADE_TUR_AD = { 'İade': 'KDV iadesi', 'Tecil': 'Tecil-terkin', 'Tecil + İade': 'Tecil-terkin + KDV iadesi' };
  var IADE_AYLAR = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  function iadeDonemAd(d) { var p = String(d || '').split('-'); return p.length === 2 ? IADE_AYLAR[Number(p[1]) - 1] + ' ' + p[0] : String(d || ''); }
  function iadeleriCiz() {
    var kart = $('iadeKart'), k = $('iadeler'); if (!kart || !k) return;
    k.innerHTML = '';
    kart.style.display = iadeVeri && iadeVeri.length ? 'block' : 'none';
    (iadeVeri || []).forEach(function (r) {
      var d = document.createElement('div'); d.className = 'bld';
      var u = document.createElement('div'); u.innerHTML = '<b></b>';
      u.firstChild.textContent = iadeDonemAd(r.donem) + ' dönemi';
      u.appendChild(document.createTextNode(' · ' + (IADE_TUR_AD[r.tur] || 'Süreç başladı')));
      d.appendChild(u);
      var yapilan = (r.asamalar || []).filter(function (a) { return a.tarih; }).length, top = (r.asamalar || []).length;
      var du = document.createElement('div'); du.className = 'dur durum ' + (r.durum === 'Tamamlandı' ? 'ok' : 'bekle');
      du.style.position = 'static'; du.style.background = 'none'; du.style.padding = '0'; du.style.textAlign = 'left';
      du.textContent = r.durum === 'Tamamlandı' ? '✓ Tamamlandı' : '⏳ Devam ediyor' + (r.tur ? ' · ' + yapilan + '/' + top + ' aşama' : '');
      d.appendChild(du);
      [['İade tutarı', r.iadeTutar], ['Tecil-terkin tutarı', r.tecilTutar]].forEach(function (x) {
        if (!x[1]) return;
        var t = document.createElement('div'); t.className = 'iaTutar';
        t.innerHTML = '<span></span><b></b>'; t.firstChild.textContent = x[0]; t.lastChild.textContent = x[1] + ' ₺';
        d.appendChild(t);
      });
      var l = document.createElement('div'); l.className = 'iaListe';
      (r.asamalar || []).forEach(function (a) {
        var s = document.createElement('div'); s.className = 'iaSt' + (a.tarih ? ' ok' : '');
        s.innerHTML = '<span><i></i></span><small></small>';
        s.firstChild.firstChild.textContent = a.tarih ? '✓' : '';
        s.firstChild.appendChild(document.createTextNode(a.ad));
        s.lastChild.textContent = a.tarih || 'bekliyor';
        l.appendChild(s);
        var ds = r.dosyalar || {};
        if (a.k === 'gumruk') {
          (ds.gumruk || []).forEach(function (x) { l.appendChild(iadeDosyaSatir(r, x, '✓ ')); });
          if (r.durum !== 'Tamamlandı' && r.no) {
            var b = dugme('📎 Gümrük beyannamesi yükle', 'btn ikincil iaYukBtn', function () { iadeBelgeSec(r, this); });
            l.appendChild(b);
          }
        }
        if (a.k === 'eksik' && a.tarih && r.sure && r.sure.son) l.appendChild(iadeSureSatir(r.sure));
        if (a.k === 'makbuz') (ds.makbuz || []).forEach(function (x) { l.appendChild(iadeDosyaSatir(r, x, '🧾 ')); });
      });
      if (!r.tur) {
        var n = document.createElement('div'); n.className = 'ipucu'; n.style.margin = '4px 0 0';
        n.textContent = 'Büro süreci başlattı; aşamalar belli olunca burada görünür.'; l.appendChild(n);
      }
      d.appendChild(l);
      k.appendChild(d);
    });
  }
  /* Eksik yazıya cevap süresi: "Yazıya cevap verildi" tiki atılana kadar geri sayım (sunucu yalnız o zaman gönderir) */
  function iadeSureSatir(su) {
    var p = String(su.son).split('-'), son = new Date(+p[0], +p[1] - 1, +p[2]), b = new Date();
    b = new Date(b.getFullYear(), b.getMonth(), b.getDate());
    var k = Math.round((son - b) / 864e5);
    var d = document.createElement('div');
    d.style.cssText = 'margin:2px 0 6px 26px;font-size:13px;font-weight:600;color:' + (k <= 3 ? '#c62828' : (k <= 7 ? '#e65100' : '#1f3a5f'));
    d.textContent = '⏳ ' + (k > 0 ? 'Cevap için ' + k + ' gün kaldı' : (k === 0 ? 'Cevap için bugün son gün' : 'Cevap süresi geçti')) +
      ' · son gün ' + ('0' + son.getDate()).slice(-2) + '.' + ('0' + (son.getMonth() + 1)).slice(-2) + '.' + son.getFullYear();
    return d;
  }
  function iadeDosyaSatir(r, x, on) {
    var d = document.createElement('button'); d.type = 'button'; d.className = 'iaDosya';
    d.textContent = on + (x.ad || 'Dosya') + (x.z ? ' · ' + x.z.slice(0, 10) : '');
    d.onclick = function () { iadeDosyaIndir(r, x, d); };
    return d;
  }
  function iadeDosyaIndir(r, x, btn) {
    var eski = btn.textContent; btn.disabled = true; btn.textContent = 'İndiriliyor…';
    api({ islem: 'iadeDosya', anahtar: ANAHTAR, no: r.no, id: x.id }).then(function (c) {
      if (!c || !c.ok) throw new Error((c && c.hata) || 'İndirilemedi');
      var bin = atob(c.veri), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      izinPdfGoster(new File([arr], c.ad || x.ad || 'dosya', { type: c.tip || 'application/octet-stream' }));
    }).catch(function (e) { alert(e.message || 'İndirilemedi, internetinizi kontrol edin.'); })
      .then(function () { btn.textContent = eski; btn.disabled = false; });
  }
  /* Gümrük beyannamesi yalnız belge olarak (kamera yok): PDF, Excel, Word, XML, ZIP */
  function iadeBelgeSec(r, btn) {
    var inp = document.createElement('input'); inp.type = 'file'; inp.multiple = true; inp.style.display = 'none';
    inp.accept = '.pdf,.xls,.xlsx,.csv,.doc,.docx,.xml,.zip,.rar,application/pdf';
    document.body.appendChild(inp);
    inp.onchange = function () {
      var fs = [].slice.call(inp.files || []); inp.remove(); if (!fs.length) return;
      if (!navigator.onLine) { alert('İnternet bağlantısı yok. Yükleme için internet gerekli.'); return; }
      var eski = btn.textContent, n = 0; btn.disabled = true;
      (function sonraki() {
        if (!fs.length) { btn.disabled = false; btn.textContent = eski; depo('evrakIade_' + ANAHTAR, JSON.stringify(iadeVeri)); iadeleriCiz(); return; }
        var f = fs.shift(); n++; btn.textContent = 'Gönderiliyor… (' + n + ')';
        dosyaOku(f).then(function (d) { return api({ islem: 'iadeBelge', anahtar: ANAHTAR, no: r.no, dosya: d }); })
          .then(function (c) {
            if (!c || !c.ok) throw new Error((c && c.hata) || 'Gönderilemedi');
            r.dosyalar = r.dosyalar || {}; (r.dosyalar.gumruk = r.dosyalar.gumruk || []).push(c.dosya);
            sonraki();
          }).catch(function (e) { alert((e.message || 'Gönderilemedi') + ' (' + f.name + ')'); fs = []; sonraki(); });
      })();
    };
    inp.click();
  }
  iadeleriCiz();
