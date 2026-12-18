/* Koçak Evrak - uygulama kodunu birleştirir ve yayına hazırlar.
 *
 * Kod src/ klasöründe konulara ayrılmış parçalardadır (00-ortak.js ... 11-duyuru.js).
 * Telefonlara giden app.js bu parçaların sırayla birleşimidir; app.js'yi elle düzenlemeyin.
 *
 * Kullanım:
 *   node araclar/birlestir.js          -> yalnız app.js'yi üretir ve denetler
 *   node araclar/birlestir.js 61       -> üretir, denetler ve sürümü 61 yapar
 *                                         (index.html app.js?v, sw.js SURUM + CEKIRDEK, surum.txt)
 *
 * Denetim: sözdizimi hatası ya da aynı adla iki kez tanımlanmış üst düzey fonksiyon/değişken
 * varsa app.js yazılmaz ve hata verilir (bugünkü ad çakışması türü hataları önler).
 */
'use strict';
var fs = require('fs'), path = require('path'), vm = require('vm');
var KOK = path.join(__dirname, '..');
var SRC = path.join(KOK, 'src');
var BASLIK = '/* Bu dosya src/ klasöründeki parçalardan araclar/birlestir.js ile üretilir; doğrudan düzenlemeyin. */\n';

var parcalar = fs.readdirSync(SRC).filter(function (f) { return /^\d\d-.*\.js$/.test(f); }).sort();
if (!parcalar.length) { console.error('src/ içinde parça yok'); process.exit(1); }

// Yinelenen üst düzey ad denetimi: uygulama tek bir (function () { ... })() içinde,
// üst düzey tanımlar 2 boşlukla başlar.
var adlar = {}, hata = [];
parcalar.forEach(function (f) {
  fs.readFileSync(path.join(SRC, f), 'utf8').split('\n').forEach(function (s, i) {
    var m = /^  (?:async )?function\s+([A-Za-z_$][\w$]*)\s*\(/.exec(s) || /^  (?:var|let|const)\s+([A-Za-z_$][\w$]*)/.exec(s);
    if (!m) return;
    var yer = f + ':' + (i + 1);
    if (adlar[m[1]]) hata.push('"' + m[1] + '" iki kez tanımlı: ' + adlar[m[1]] + ' ve ' + yer);
    else adlar[m[1]] = yer;
  });
});

var kod = BASLIK + parcalar.map(function (f) { return fs.readFileSync(path.join(SRC, f), 'utf8'); }).join('');
try { new vm.Script(kod, { filename: 'app.js' }); } catch (e) { hata.push('Sözdizimi hatası: ' + e.message); }

if (hata.length) { console.error('DURDU, app.js yazılmadı:\n- ' + hata.join('\n- ')); process.exit(1); }
fs.writeFileSync(path.join(KOK, 'app.js'), kod);
console.log('app.js üretildi: ' + parcalar.length + ' parça, ' + Object.keys(adlar).length + ' üst düzey ad, ' + kod.length + ' karakter');

var n = process.argv[2];
if (n) {
  if (!/^\d+$/.test(n)) { console.error('Sürüm sayı olmalı'); process.exit(1); }
  var ih = path.join(KOK, 'index.html'), sw = path.join(KOK, 'sw.js');
  var h = fs.readFileSync(ih, 'utf8');
  if (!/app\.js\?v=\d+/.test(h)) { console.error('index.html içinde app.js?v= bulunamadı'); process.exit(1); }
  fs.writeFileSync(ih, h.replace(/app\.js\?v=\d+/, 'app.js?v=' + n));
  var w = fs.readFileSync(sw, 'utf8');
  var eski = /var SURUM = 'kocak-evrak-v(\d+)'/.exec(w);
  if (!eski) { console.error('sw.js SURUM bulunamadı'); process.exit(1); }
  w = w.replace(eski[0], "var SURUM = 'kocak-evrak-v" + (Number(eski[1]) + 1) + "'").replace(/\.\/app\.js\?v=\d+/, './app.js?v=' + n);
  fs.writeFileSync(sw, w);
  fs.writeFileSync(path.join(KOK, 'surum.txt'), n + '\n');
  console.log('Sürüm ' + n + ': index.html, sw.js (kocak-evrak-v' + (Number(eski[1]) + 1) + '), surum.txt güncellendi');
}
