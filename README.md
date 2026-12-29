# evrak
Koçak Mali Müşavirlik - Evrak Gönder uygulaması

## Kod düzeni
- Uygulama kodu `src/` klasöründe konulara ayrılmıştır (00-ortak, 01-mali-raporlama, 02-sekmeler, 03-personel, 04-is-kazasi, 05-fatura-talebi, 05-iade-takibi, 06-buro-cari, 06-tahakkuk, 07-ik-puantaj-izin, 08-belge-dolabi, 09-telefon, 10-kamera-evrak, 11-bildirim-cani, 11-duyuru, 12-giris).
- Telefonlara giden `app.js` bu parçaların birleşimidir; elle düzenlenmez.
- Değişiklikten sonra: `node araclar/birlestir.js <yeni sürüm>` (app.js'yi üretir, aynı adla iki tanım ya da sözdizimi hatası varsa durur; index.html, sw.js ve surum.txt sürümünü yükseltir).
