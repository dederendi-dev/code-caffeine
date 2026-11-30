/* Master admin: beranda (semua fitur dalam satu layar) dan panduan lengkap */
(function () {
  'use strict';
  const { esc, rupiah, ikon } = MA;

  const GRUP = [
    { judul: 'Hari jualan', tiles: [
      { id: 'pesanan', ikon: 'pesanan', b: 'Pesanan', s: 'Semua pesanan pembeli. Cari, unduh CSV, pindahkan data uji ke sampah.', badge: 'baru' },
      { id: 'jadwal', ikon: 'jadwal', b: 'Jadwal jualan', s: 'Buka atau tutup pre-order dan atur jam antar.' },
      { id: 'stiker', ikon: 'stiker', b: 'Cetak stiker cup', s: 'Pilih pesanan, lalu unduh PDF A4 siap cetak.' },
      { id: 'poster', ikon: 'poster', b: 'Poster PO', s: 'Poster jadwal dan menu terisi otomatis, tinggal unduh.' }
    ] },
    { judul: 'Keuangan kelompok', tiles: [
      { id: 'keuangan', ikon: 'uang', b: 'Rekap keuangan', s: 'Pengganti Excel: iuran, belanja, penjualan, laba, dan uang ada di siapa.', badge: 'catat' }
    ] },
    { judul: 'Pelanggan', tiles: [
      { id: 'kuis', ikon: 'kuis', b: 'Kuis & umpan balik', s: 'Jawaban kuis QR per orang: benar/salah, cap, nilai rasa, saran.' },
      { id: 'pelanggan', ikon: 'orang', b: 'Pelanggan & kartu stamp', s: 'Jumlah cap, voucher, dan pesanan setiap nomor WhatsApp.' }
    ] },
    { judul: 'Pengaturan web (langsung tampil, tanpa deploy)', tiles: [
      { id: 'menu', ikon: 'menu', b: 'Menu & harga', s: 'Nama, harga S/M/L, foto, habis, menu andalan, urutan.' },
      { id: 'bayar', ikon: 'bayar', b: 'Pembayaran & QRIS', s: 'QRIS, tujuan transfer paket Challenge.' },
      { id: 'kontak', ikon: 'kontak', b: 'Kontak, lokasi & pengumuman', s: 'WhatsApp, Instagram, TikTok, area antar, pengumuman di web.' },
      { id: 'teks', ikon: 'buku', b: 'Teks halaman web', s: 'Judul besar, kalimat pembuka, dan bagian Tentang.' }
    ] },
    { judul: 'Tim', tiles: [
      { id: 'tim', ikon: 'kunci', b: 'Link CC Admin anggota', s: 'Buat link baru, cabut akses, tambah admin.' },
      { id: 'panduan', ikon: 'buku', b: 'Panduan lengkap', s: 'Langkah-langkah untuk semua pekerjaan rutin.' }
    ] }
  ];

  MA.halaman('', {
    judul: 'Master Admin',
    async render(view) {
      const tile = t => `<a class="tile" href="#/${t.id}"><span class="ic">${ikon(t.ikon)}</span><span><b>${esc(t.b)}<span data-badge="${t.badge || ''}"></span></b><span>${esc(t.s)}</span></span><span class="chev" aria-hidden="true">›</span></a>`;
      view.innerHTML = `
        <div class="halo"><h2>Halo, ${esc(MA.admin)}</h2><p>Semua yang bisa kamu atur ada di sini. Pilih salah satu.</p></div>
        <div class="status" data-status>
          <a class="st" href="#/jadwal" data-st-po><span>Pre-order</span><b>…</b></a>
          <a class="st" href="#/pesanan" data-st-baru><span>Belum diproses</span><b>…</b></a>
          <a class="st" href="#/keuangan/uang" data-st-kas><span>Saldo kas</span><b>…</b></a>
          <a class="st" href="#/keuangan/uang" data-st-belum><span>Belum dibayar pembeli</span><b>…</b></a>
        </div>
        ${GRUP.map(g => `<section class="grup"><h3>${esc(g.judul)}</h3><div class="tiles">${g.tiles.map(tile).join('')}</div></section>`).join('')}
        <div class="row"><button class="btn ghost sm" type="button" data-keluar>Keluar dari HP ini</button></div>`;
      view.querySelector('[data-keluar]').addEventListener('click', MA.keluar);
      const set = (sel, b, small, cls) => { const el = view.querySelector(sel); if (!el) return; el.querySelector('b').textContent = b; if (small) el.insertAdjacentHTML('beforeend', `<small>${esc(small)}</small>`); if (cls) el.classList.add(cls); };
      MA.api('katalog').then(d => {
        const s = MA.poStatus(d.config);
        set('[data-st-po]', s.judul, s.ket, s.buka ? 'on' : '');
      }).catch(() => set('[data-st-po]', '–'));
      MA.api('data').then(d => {
        const n = [...d.web.filter(p => !p.dihapus_at && (p.status || 'baru') === 'baru' && !p.pj),
          ...d.challenge.filter(p => !p.dihapus_at && !p.pj && ['cek_admin', 'lunas'].includes(p.status))].length;
        set('[data-st-baru]', String(n), n ? 'Buka CC Admin untuk menerima' : 'Semua sudah ditangani', n ? 'perlu' : '');
        const b = view.querySelector('[data-badge="baru"]'); if (b && n) b.innerHTML = `<span class="badge">${n}</span>`;
      }).catch(() => set('[data-st-baru]', '–'));
      MA.api('keuangan').then(d => {
        set('[data-st-kas]', rupiah(d.hasil.rekap.saldoKas));
        set('[data-st-belum]', rupiah(d.hasil.belumDibayar.total), `${d.hasil.belumDibayar.rows.length} pembeli`, d.hasil.belumDibayar.total ? 'perlu' : '');
        const n = d.pesanan.peringatan.length;
        const b = view.querySelector('[data-badge="catat"]'); if (b && n) b.innerHTML = `<span class="badge" title="Perlu dicek">${n}</span>`;
      }).catch(() => { set('[data-st-kas]', '–'); set('[data-st-belum]', '–'); });
    }
  });

  /* ---------- panduan ---------- */
  const PANDUAN = [
    ['Buka pre-order untuk hari jual baru', ['Buka <b>Jadwal jualan</b>, tekan <b>Tambah hari jual</b>.', 'Isi tanggal jual, kapan PO dibuka dan ditutup, lalu jam antar.', 'Tekan <b>Simpan perubahan</b> di bar bawah. Web berubah sekitar satu menit kemudian.', 'Cek di Beranda: kotak <b>Pre-order</b> tertulis "Buka".']],
    ['Menutup PO lebih cepat atau libur mendadak', ['Buka <b>Jadwal jualan</b>, tekan <b>Tutup PO sekarang</b> pada hari jual itu, lalu simpan. Form pesan di web langsung terkunci.', 'Kalau mau memberi kabar ke pembeli, nyalakan <b>Pengumuman</b> di <b>Kontak, lokasi & pengumuman</b> (misalnya "Stok habis hari ini"). Pengumuman hanya mengganti tulisan status di atas web, tidak menutup PO.']],
    ['Mencatat belanja bahan', ['Buka <b>Rekap keuangan</b> → <b>Pengeluaran</b> → <b>+ Tambah pengeluaran</b>.', 'Isi tanggal, nama barang, kategori, qty, satuan, dan total yang dibayar.', 'Pilih <b>Uang dari</b>: uang siapa yang dipakai (biasanya kas Cia).', 'Simpan. Rekap, laba, dan posisi uang langsung terhitung ulang.']],
    ['Penjualan dari pesanan web (otomatis)', ['Tidak perlu dicatat. Pesanan web masuk <b>Rekap keuangan</b> → <b>Penjualan</b> sendiri begitu ditandai <b>lunas</b> atau <b>selesai</b> di CC Admin (tanda <b>Web</b> di kolom Sumber).', 'Lunas lewat QRIS/transfer: uangnya otomatis tercatat di penerima QRIS (Yusuf). Tunai: di admin yang menandai lunas.', 'Pesanan dibatalkan atau dibuang ke sampah: penjualannya hilang sendiri.', 'Mau mengganti penjual, tanggal, atau uang di siapa: ketuk barisnya. Pesanan uji: ketuk barisnya, lalu <b>Jangan dihitung</b>.', 'Kalau muncul kotak <b>Perlu dicek</b> (misalnya uang tunai diterima anggota yang bukan pemegang uang), tekan tombolnya dan pilih.']],
    ['Mencatat penjualan di luar web (bayar langsung)', ['Hanya untuk pembeli yang tidak pesan lewat web. <b>Rekap keuangan</b> → <b>Penjualan</b> → <b>+ Tambah penjualan</b>.', 'Pilih menu dan ukuran: harga dan HPP terisi otomatis dari tabel Menu & HPP.', 'Isi jumlah cup, penjual, pembeli, dan uangnya ada di siapa (atau <b>Belum dibayar</b>).']],
    ['Pembeli yang tadinya belum bayar sudah membayar', ['Pesanan web: cukup tandai <b>lunas</b> di CC Admin, Rekap ikut berubah sendiri.', 'Penjualan manual: <b>Rekap keuangan</b> → <b>Posisi uang</b> → kotak <b>Belum dibayar pembeli</b>, ketuk namanya, ganti <b>Uang di</b> ke orang yang menerima uangnya.']],
    ['Iuran anggota', ['<b>Rekap keuangan</b> → <b>Iuran</b>.', 'Anggota yang belum bayar dicatat di <b>Belum bayar iuran</b>. Saat dia bayar, tekan <b>Sudah bayar</b>: otomatis pindah ke tabel iuran.', 'Iuran langsung: <b>+ Tambah iuran</b>, pilih untuk <b>Modal</b> (masuk kas) atau <b>Netlify</b> (dana terpisah).']],
    ['Uang diserahkan dari satu orang ke orang lain', ['<b>Rekap keuangan</b> → <b>Posisi uang</b> → <b>Pindah uang</b> → tambah.', 'Contoh: Yusuf menyerahkan Rp100.000 hasil jualan ke Cia untuk belanja: dari Yusuf (Kas) ke Cia (Kas).', 'Saldo kas tidak berubah, yang berubah hanya siapa yang memegang.']],
    ['Mengecek uang nyata', ['Tanya pemegang uang berapa uang kelompok yang dia pegang.', '<b>Posisi uang</b> → <b>+ Hitung uang nyata</b>, isi jumlahnya.', 'Web menampilkan selisihnya dengan catatan. Selisih 0 berarti cocok.']],
    ['Salah input atau ingin membatalkan perubahan', ['Baris yang salah: ketuk barisnya, ubah, lalu simpan. Atau tekan <b>Hapus</b>.', 'Perubahan banyak yang salah: <b>Rekap keuangan</b> → <b>Riwayat</b> → pilih versi sebelum salah → <b>Pulihkan</b>.', 'Semua perubahan tercatat di Riwayat, anggota lain juga bisa melihatnya.']],
    ['Cetak stiker cup', ['Buka <b>Cetak stiker cup</b>, pilih hari jual.', 'Centang pesanan yang mau dicetak. Ukuran stiker mengikuti ukuran cup yang dipesan, nama minuman ikut tercetak.', 'Tekan <b>Unduh PDF A4</b>. Cetak dengan skala 100% (ukuran asli), jangan "Fit to page".']],
    ['Mengganti harga atau menandai menu habis', ['Buka <b>Menu & harga</b>, ubah harganya atau centang <b>Habis</b>.', 'Tekan <b>Simpan perubahan</b>. Pesanan yang sudah masuk tetap memakai harga lama.', 'Kalau harga jual berubah, ubah juga di <b>Rekap keuangan</b> → <b>Menu & HPP</b> supaya penjualan baru memakai harga baru.']],
    ['Memberi akses CC Admin ke anggota', ['Buka <b>Link CC Admin anggota</b>.', 'Anggota baru: tulis namanya, tekan <b>Buat link</b>, kirim link-nya lewat chat pribadi.', 'Link tersebar: tekan <b>Buat link baru</b> untuk orang itu, link lama langsung mati.']],
    ['Yang bisa dilihat anggota', ['Di CC Admin ada menu <b>Rekap Kelompok</b>: semua anggota bisa melihat rekap, posisi uang, penjualan, pengeluaran, iuran, dan riwayat perubahan.', 'Hanya kamu (master admin) yang bisa mengisi dan mengubah data keuangan.']]
  ];
  MA.halaman('panduan', {
    judul: 'Panduan',
    async render(view) {
      view.innerHTML = MA.intro('panduan', 'Langkah-langkah untuk pekerjaan yang paling sering. Setiap halaman juga punya kotak <b>Cara pakai</b> di bagian atas.')
        + PANDUAN.map(([j, l]) => `<section class="card panduan"><h3>${esc(j)}</h3><ol>${l.map(x => `<li>${x}</li>`).join('')}</ol></section>`).join('')
        + `<section class="card panduan"><h3>Yang tidak bisa diubah dari sini</h3><p class="muted" style="margin-top:6px;font-size:14px">Aturan kartu stamp (5 cap = 1 cup Small), voucher Rp1.000, batas skor Caffeine Challenge, dan ukuran cup (12/14/16 oz) sengaja dikunci, karena sudah dijanjikan ke pembeli dan dipakai di kuis. Kalau perlu diubah, minta lewat chat supaya cap yang sudah terkumpul tetap aman.</p></section>`;
    }
  });
})();
