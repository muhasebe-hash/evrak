  /* ---------- Şifreli giriş: sayfanın altında kim olarak girildiği ve Çıkış (yalnız GIRIS varken) ---------- */
  function girisYanit(c) {   // açılış/tazeleme cevabı olumsuzsa: oturum kapandıysa giriş ekranı, giriş kapatıldıysa büronun bilgisi
    if (!c || c.ok !== false) return;
    if (c.giris) { location.replace('/giris'); return; }
    if (c.kapali || /geçersiz/i.test(String(c.hata || ''))) { $('ana').style.display = 'none'; $('firmaAdi').textContent = c.kapali ? c.hata : 'Bu giriş şu anda kapalı. Lütfen müşavirlik büronuza yazın.'; }
  }
  function girisCikis() {
    var bekleyen = (liste || []).filter(function (o) { return o.durum === 'bekle' || o.durum === 'gidiyor'; }).length;
    if (!confirm(bekleyen ? bekleyen + ' evrak henüz gönderilmedi. Çıkarsanız bu evraklar silinir. Yine de çıkılsın mı?' : 'Çıkış yapılsın mı? Bu telefona bildirim de gelmez.')) return;
    var b = $('girisCik'); b.disabled = true; b.textContent = 'Çıkılıyor…';
    fetch('/cikis', { method: 'POST' }).then(function (r) { if (!r.ok) throw new Error('cikis'); }).then(function () {
      // Cihazda firmaya ait hiçbir şey kalmasın: bildirim aboneliği, kayıtlı ekran verileri, bekleyen evraklar, önbellek
      var is = [];
      if ('serviceWorker' in navigator) is.push(navigator.serviceWorker.getRegistration().then(function (r) {
        if (!r) return;
        var u = function () { return r.unregister(); };
        return (r.pushManager ? r.pushManager.getSubscription().then(function (s) { return s && s.unsubscribe(); }) : Promise.resolve()).then(u, u);
      }));
      if ('caches' in window) is.push(caches.keys().then(function (l) { return Promise.all(l.map(function (k) { return caches.delete(k); })); }));
      try { localStorage.clear(); } catch (e) {}
      try { if (db) db.close(); indexedDB.deleteDatabase('kocak-evrak'); } catch (e) {}
      var git = function () { location.replace('/giris'); };
      setTimeout(git, 3000); return Promise.all(is).then(git, git);
    }).catch(function () { b.disabled = false; b.textContent = 'Çıkış'; alert('Çıkış yapılamadı, internetinizi kontrol edip yeniden deneyin.'); });
  }
  if (GIRIS) (function () {
    var k = document.createElement('div'); k.id = 'girisKart'; k.className = 'kart';
    k.style.cssText = 'display:flex;align-items:center;gap:12px;padding:10px 14px';
    var y = document.createElement('div'); y.style.cssText = 'flex:1;min-width:0;font-size:14px;line-height:1.4;overflow-wrap:anywhere';
    var a = document.createElement('b'); a.textContent = GIRIS.gorunen || ''; y.appendChild(a);
    var r = document.createElement('div'); r.style.color = '#475569'; r.textContent = GIRIS.rol || ''; y.appendChild(r); k.appendChild(y);
    var c = dugme('Çıkış', 'btn ikincil', girisCikis); c.id = 'girisCik'; c.style.cssText = 'width:auto;flex:none;margin:0;padding:10px 18px'; k.appendChild(c);
    var f = $('ana').querySelector('footer'); f.parentNode.insertBefore(k, f);
  })();
})();
