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
      });
      if (!r.tur) {
        var n = document.createElement('div'); n.className = 'ipucu'; n.style.margin = '4px 0 0';
        n.textContent = 'Büro süreci başlattı; aşamalar belli olunca burada görünür.'; l.appendChild(n);
      }
      d.appendChild(l);
      k.appendChild(d);
    });
  }
  iadeleriCiz();
