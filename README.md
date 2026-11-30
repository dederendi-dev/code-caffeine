# Code Caffeine

Website pemesanan Code Caffeine, usaha es kopi Kelompok Bytepreneur
(Kewirausahaan Berbasis Program Studi, Teknik Informatika UMP, 2026).

Alamat: https://codecaffeine-ump.netlify.app

## Isi
- Tampilan ikut mode HP: gelap atau terang (prefers-color-scheme).
- Status buka/tutup otomatis mengikuti jadwal (WIB) di `public/assets/js/config.js`: jadwal rutin (`hariJual`)
  atau hari jual khusus (`jadwalKhusus`). Form hanya bisa mengirim saat pre-order dibuka.
- Menu 5 minuman x 3 ukuran (Small 12 oz, Medium 14 oz, Large 16 oz) dengan harga dari Excel keuangan.
- Keranjang dan form pesanan yang mengirim pesan rapi ke WhatsApp. Pembayaran QRIS (nominal otomatis), transfer, atau tunai.
  Setiap pesanan juga masuk ke CC Admin (`/admin/`) dengan kode `Wxxxxx` yang sama dengan di chat WA,
  dan semua admin mendapat notifikasi "Pesanan baru".
- Kartu stamp (beli 5 kali gratis 1 Small) dan voucher Caffeine Challenge bisa ditukar dari form.
- Paket Caffeine Challenge dibayar lewat DANA dan dikonfirmasi admin; game terbuka otomatis setelah lunas.
- Setiap pesanan tercatat di Netlify Forms (form `pesanan`) sebagai data penjualan dan validasi.

## Caffeine Challenge (game di halaman utama)
Mini game buatan Ridho, tampil langsung di bagian **Game** halaman utama (iframe `/main/?embed=web`).
Latihan gratis. Tantangan = paket 1 cup Medium, satu kesempatan per pesanan. Minimal tetap Medium;
skor menentukan bonus (sesuai naskah presentasi dan laporan UTS):

| Skor | Hadiah |
|---|---|
| di bawah 1.800 | Medium + voucher Rp1.000 untuk pesanan berikutnya |
| 1.800 (tamat stage 3) | Medium + 1 cap tambahan di kartu stamp |
| 3.000 (tamat stage 5) | upgrade ke Large |

### Alur pembeli
1. Tekan **TANTANGAN** di game, lalu **PESAN & BAYAR**. Pop-up meminta minuman, nama, WA, cara terima.
2. Pop-up menampilkan nominal dan tujuan transfer (DANA di `config.js` → `pembayaran`) beserta kode pesanan.
3. Pembeli menekan **Saya sudah transfer** → status "Menunggu konfirmasi admin" + tombol WhatsApp admin.
4. Admin menandai lunas → di HP pembeli pop-up "Pembayaran diterima" muncul sendiri, tantangan terbuka.
5. Menekan **MULAI** memakai kesempatan. Hasil dikirim ke server, skor dihitung ulang dari rekaman tap, struk tampil.

Aturan di server: harga diambil dari `config.js`; pesanan tanpa konfirmasi transfer batal sendiri setelah 1 jam;
yang sudah MULAI tapi tidak mengirim hasil dalam 15 menit dihitung skor 0; hasil yang terkirim lebih cepat dari
lama permainannya ditandai "perlu dicek" di halaman admin.

### CC Admin (`/admin/`) untuk semua anggota
Berisi **semua pesanan**: pesanan web biasa (Pesanan baru → Terima pesanan → Tandai lunas → Tandai diantar)
dan paket Challenge (Cek transfer → Tandai lunas → main → Siap diantar). Ada rekap jumlah cup yang perlu dibuat.

- Masuk dengan link pribadi per anggota: `https://codecaffeine-ump.netlify.app/admin/#k=<kunci>`. Tanpa password.
  Kunci disimpan di env Netlify `ADMIN_KEYS` dengan format `Nama:kunci,Nama2:kunci2` (kunci minimal 16 karakter).
  Mengganti atau menghapus kunci seseorang langsung mematikan link lamanya (setelah deploy ulang).
- Tiga kelompok berwarna: Belum diproses (oranye), Diproses (biru), Selesai (hijau). Ketuk nama untuk detail.
- **Satu pesanan, satu penanggung jawab:** "Terima & WA pembeli" membuka WhatsApp pembeli dan menjadikan admin itu
  penanggung jawab. Hanya dia yang bisa membuka WA pembeli, menandai sedang diantar (membuka WA lagi), dan selesai.
  Admin lain bisa "Ambil alih". Lunas boleh ditandai siapa saja. Aturannya di `netlify/functions/lib/alur.mjs`
  dan dicek atomik di server, jadi dua admin yang menekan bersamaan tidak bisa sama-sama berhasil.
- Setiap aksi (termasuk membuka WA) masuk riwayat dengan nama dan jam, dan dikirim sebagai notifikasi ke HP admin lain.
  Halaman yang terbuka langsung memuat ulang saat notifikasi datang. Tombol "Salin daftar antar" untuk pengantar.
- Panduan interaktif (`public/assets/js/tur.js`): di web utama kunjungan pertama ditawari dulu lewat sambutan
  (Tunjukkan cara pesan / Lewati / Cek cap); bisa dibuka lagi lewat "Cara pesan". 8 langkah: jadwal, ukuran, Tambah,
  Pesan, game berhadiah, kartu stamp, cek kartu, QR di cup. CC Admin punya panduan sendiri.
- Pemeriksaan otomatis pesanan web: di luar jadwal PO, total di WA beda dengan hitungan server, cap/voucher belum
  cukup. Pesanan disimpan dulu di HP pembeli dan dikirim ulang kalau koneksi putus.

### Kartu stamp digital & cek pesanan (`/api/poin?wa=`)
Nomor WhatsApp = identitas pelanggan. Bagian **Kartu stamp** (`/#member`) di web utama menampilkan cap, cup gratis,
voucher Challenge, skor terbaik, dan status 10 pesanan terakhir (nama disamarkan, tanpa alamat). Di HP yang pernah
pesan/cek, kartu langsung terisi saat bagian itu terlihat, dan form pesanan terisi nama & nomor serta otomatis memilih
"Sudah pernah beli". Pengecekan dibatasi 60 kali per 10 menit per jaringan. Aturan di `netlify/functions/lib/poin.mjs`:
1 pesanan selesai = 1 cap; Challenge skor 1.800–2.999 = +1 cap; 5 cap = 1 cup Small gratis; Challenge skor
< 1.800 = voucher Rp1.000. Di form pesanan, pilihan tukar cap/voucher otomatis terkunci kalau saldonya belum cukup.

### Pembayaran QRIS (nominal otomatis)
Kode QRIS statis DANA Bisnis ada di `config.js` (`qris`), bisa diganti/dimatikan dari master admin (Pengaturan → QRIS).
Saat pembeli memilih QRIS (pesanan biasa dan paket Challenge), web mengubah QRIS statis menjadi QRIS dinamis berisi
nominal = total (tag 54, CRC dihitung ulang, `public/assets/js/cc-qr.js`). Ada tombol **Simpan gambar QRIS** (untuk
scan dari galeri kalau pesan dari HP yang sama) dan cadangan **QRIS tanpa nominal**. Admin tetap menandai lunas setelah
cek DANA Bisnis.

### Kuis QR di cup (`/k/<token>`)
Setiap stiker cup memuat QR ke `/k/<KODE>-<tanda>`; tanda dibuat server dengan HMAC (env **`KUIS_SECRET`**), jadi QR
tidak bisa ditebak dan halaman kuis tidak bisa dipakai tanpa QR (tidak ditautkan dari web utama). Alur: nomor WA dulu,
lalu 5 soal + 2 pertanyaan umpan balik (nilai rasa 1–5, hal yang perlu ditingkatkan) + saran opsional.

Soal (`lib/kuis.mjs`) sengaja tidak bisa dijawab AI: diambil dari hal yang hanya ada di Code Caffeine dan dihitung
dari pengaturan toko yang berlaku (jadi ikut berubah kalau harga/menu diubah di master admin). Satu sesi = 1 soal
tulisan di stiker cup + 2 pilihan ganda dari web/game (harga, urutan menu sebagai array, aturan kartu stamp, bonus &
stage Caffeine Challenge, oz, menu andalan) + 1 hitungan (harga dalam biner/heksadesimal, total harga) + 1 isian
(nama/jumlah anggota tim, titik ambil, skor minimal bonus). Soal untuk QR + nomor yang sama selalu sama (tidak bisa
dimuat ulang sampai dapat yang gampang); draf jawaban tersimpan di HP. Kunci hanya dihitung di server.
Lolos = benar semua (`LULUS_MIN`) → +1 cap ke nomor WA penjawab. Jatah: 1 jawaban per cup di pesanan, satu nomor
sekali per pesanan; stiker tanpa nama memakai kuis umum (satu nomor sekali). Jawaban (beserta kuncinya) disimpan di
store Blobs `kuis`, rekapnya di tab **Kuis** master admin (unduh CSV untuk laporan).

### Stiker cup (master admin → Cetak stiker cup)
Pilih hari jual, centang pesanan atau cup yang mau dicetak; satu stiker per cup dengan nama pembeli, **nama minuman**,
ukuran, dan QR khusus pesanan itu. Stiker digambar di kanvas dengan ukuran milimeter yang tepat lalu diunduh sebagai
**PDF A4 300 dpi** langsung dari HP/laptop (`public/master/js/stiker.js`). Small 58 × 40 mm (mendatar), Medium 48 × 66 mm,
Large 52 × 76 mm, sudut tajam. Cetak skala 100%; garis kalibrasi 5 cm ada di setiap halaman. `/master/stiker.html` lama
mengarah ke halaman ini.

### Poster PO (master admin → Poster PO)
Poster terisi otomatis dari pengaturan yang berlaku (tanggal & jam PO, jam antar, menu, harga, foto, QR web).
Format Feed 4:5, Story 9:16, dan A4 (PDF siap cetak), plus caption siap salin.

### Rekap Kelompok (pembukuan, pengganti Excel)
Data Excel Data Kewirausahaan dipindah ke web (store Blobs `keuangan`, kunci `buku`): iuran, tagihan iuran, menu & HPP,
pengeluaran, penjualan, pindah uang, hitungan uang nyata. Rumus sama dengan Excel (`netlify/functions/lib/keuangan.mjs`):
Total = Jumlah × Harga, HPP = Jumlah × HPP satuan, Laba Kotor = Pendapatan − HPP, Biaya Operasional = Peralatan + Operasional,
Saldo Kas = Modal + Penjualan − Pengeluaran (tanpa kategori Sistem) ± pindah dana; Netlify (iuran Netlify & kategori Sistem)
dipisah. **Posisi uang** menghitung uang ada di siapa dari kolom "Uang di", plus daftar pembeli yang belum bayar.
- Master admin: tambah/ubah/hapus, catat pesanan web yang sudah selesai dengan sekali ketuk, riwayat perubahan, dan
  pulihkan versi lama (setiap perubahan menyimpan versi sebelumnya di `riwayat/...`). Unduh semua data sebagai CSV.
- CC Admin: menu **Rekap Kelompok**, hanya lihat (`GET /api/admin/keuangan`). Hanya API master yang bisa menulis.
- Data awal dari Excel ada di `lib/keuangan-awal.mjs`, terenkripsi AES-256-GCM dengan kunci turunan `KUIS_SECRET`
  (repo publik). Kalau kunci tidak cocok, buku tidak dibuat (tidak ada buku kosong yang menimpa).

### Link CC Admin tanpa deploy
Tab **Admin** di master admin: buat link baru (link lama langsung mati), cabut akses (notifikasi HP-nya ikut berhenti),
aktifkan lagi, atau tambah admin. Disimpan di Blobs (`pengaturan/admin`, hanya hash), `ADMIN_KEYS` tetap jadi dasar.
- Notifikasi HP (Web Push) saat pembeli menekan "sudah transfer" dan saat hasil masuk. Env: `VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY` (buat dengan `npx web-push generate-vapid-keys`). Di iPhone, halaman admin harus
  ditambahkan ke Layar Utama dulu, lalu notifikasi diaktifkan dari ikon itu.
- Cek rekaman: link "Putar ulang hitungan skor" di riwayat pesanan membuka `/main/#cek=<rekaman>`.

### Master admin (`/master/`), khusus pemilik
Link `https://codecaffeine-ump.netlify.app/master/#k=<kunci>` (env `MASTER_KEYS`, format sama dengan `ADMIN_KEYS`).
Beranda berisi semua fitur sebagai ubin, setiap halaman punya kotak "Cara pakai", dan ada halaman Panduan.
- **Pesanan** (+ Sampah), **Jadwal jualan** (tambah hari jual, Tutup PO sekarang), **Cetak stiker cup**, **Poster PO**.
- **Rekap keuangan** (lihat di atas).
- **Kuis & umpan balik**: per orang (benar/salah tiap soal, jawaban & kunci, cap), ringkasan, saran, CSV.
- **Pelanggan & kartu stamp**: cap, voucher, kuis, dan pesanan per nomor WA.
- **Menu & harga**, **Pembayaran & QRIS**, **Kontak, lokasi & pengumuman**, **Teks halaman web** (judul, kalimat pembuka,
  bagian Tentang, nama & jumlah anggota yang juga dipakai kuis), **Link CC Admin anggota**.
Kode halaman: `public/master/index.html` (kerangka & gaya) dan `public/master/js/*.js` (satu file per bagian).

Perubahan menu/pengaturan disimpan di Netlify Blobs (store `pengaturan`) dan menimpa `config.js`.
`/assets/js/config.js` disajikan fungsi `config` (cache CDN 60 detik, dibersihkan saat disimpan), jadi web dan server
selalu memakai harga yang sama. "Kembalikan ke bawaan" kembali ke isi file.

Penyimpanan Netlify Blobs: `challenge` (paket Challenge), `web` (pesanan web), `pengaturan`, `foto`, `langganan` (notifikasi), `kuis` (jawaban kuis cup), `keuangan` (pembukuan + versi lama).
Env `IMPOR_FORMS` (opsional) berisi pesanan lama dari Netlify Forms yang diimpor sekali ke store `web`.

### Uji lokal
```
npm install
npm run dev          # http://localhost:8888
                     # admin: /admin/#k=kunci-uji-lokal-1234567890  master: /master/#k=kunci-master-lokal-1234567890
```
Data uji tersimpan di `.local-data/` (tidak ikut git); notifikasi dicatat ke `.local-data/push-log.json`.

## Mengubah data
Sehari-hari lewat master admin. Isi bawaannya ada di `public/assets/js/config.js` (nomor WhatsApp, tujuan transfer,
akun Instagram/TikTok, jadwal, harga, menu, pengumuman).

## Struktur
```
public/index.html              halaman utama
public/main/index.html         game Caffeine Challenge
public/main/sim.js             simulasi game (dipakai game dan server untuk menghitung ulang skor)
public/admin/                  CC Admin (semua anggota) + service worker notifikasi
public/master/                 master admin (pemilik)
public/assets/css/style.css    tampilan
public/assets/js/config.js     data yang bisa diubah
public/assets/js/app.js        jadwal, menu, keranjang, pesan WhatsApp, pop-up tantangan
public/assets/img/             logo dan foto minuman
public/assets/fonts/           Inter, Inter Tight, Press Start 2P, Nunito (lisensi OFL)
netlify/functions/challenge.mjs  API pembeli (/api/challenge/*)
netlify/functions/admin.mjs      API CC Admin (/api/admin/*)
netlify/functions/master.mjs     API master admin (/api/master/*)
netlify/functions/order.mjs      pesanan web masuk (/api/order)
netlify/functions/kuis.mjs       kuis QR di cup (/api/kuis/*)
public/kuis/                     halaman kuis (dibuka lewat /k/<token>)
public/master/stiker.html        cetak stiker cup
public/assets/js/qr.js           pembuat QR (qrcode-generator, MIT, Kazuhiko Arase); cc-qr.js: QR SVG + QRIS dinamis
netlify/functions/config.mjs     /assets/js/config.js dinamis
netlify/functions/foto.mjs       foto menu unggahan (/foto/*)
netlify/functions/lib/           penyimpanan, jadwal, aturan pesanan, notifikasi
scripts/dev-server.mjs           server uji lokal
```

## Tahap berikutnya
1. Akun Instagram/TikTok (isi di master admin, tanpa deploy)
