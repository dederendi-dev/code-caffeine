/* Tampilan Rekap Kelompok (pembukuan) untuk CC Admin (lihat saja) dan master admin (bisa ubah).
   Data dan rumus dihitung di server (netlify/functions/lib/keuangan.mjs); file ini hanya menggambar.
   CCRekap.render(el, hasil, { tab, edit, pesanan, onTab, onRow, onAdd, onAksi }) */
(function (root) {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rp = n => (Number(n) < 0 ? '−' : '') + 'Rp' + Math.abs(Math.round(Number(n) || 0)).toLocaleString('id-ID');
  const angka = n => Number(n || 0).toLocaleString('id-ID');
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const tahunIni = String(new Date().getFullYear());
  const tgl = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? `${+m[3]} ${BLN[+m[2] - 1]}${m[1] === tahunIni ? '' : ' ' + m[1]}` : ''; };
  const tglPanjang = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? `${+m[3]} ${BULAN[+m[2] - 1]} ${m[1]}` : ''; };
  const fmtWaktu = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const waktu = iso => iso ? fmtWaktu.format(new Date(iso)) + ' WIB' : '';
  const kelas = n => Number(n) < 0 ? ' neg' : '';

  const TAB = [
    { id: 'rekap', label: 'Rekap' },
    { id: 'uang', label: 'Posisi uang' },
    { id: 'penjualan', label: 'Penjualan' },
    { id: 'pengeluaran', label: 'Pengeluaran' },
    { id: 'iuran', label: 'Iuran' },
    { id: 'menu', label: 'Menu & HPP' },
    { id: 'tanggal', label: 'Per tanggal' },
    { id: 'log', label: 'Riwayat' }
  ];

  /* ---------- potongan tampilan ---------- */
  // tabel ala Excel. cols: [{ h, k | f(row), num, calc, cls }]. rows bisa diketuk kalau edit.
  // totHTML: baris total (isi <td> lengkap) di bawah tabel
  function tabel(cols, rows, { klik, kosong, id, tot } = {}) {
    if (!rows.length) return `<p class="rk-kosong">${esc(kosong || 'Belum ada data.')}</p>`;
    const sel = (c, r) => c.f ? c.f(r) : esc(r[c.k]);
    return `<div class="xl-wrap"${id ? ` data-xl="${id}"` : ''}><table class="xl">
      <thead><tr>${cols.map(c => `<th class="${c.num ? 'n' : ''}${c.calc ? ' calc' : ''}">${esc(c.h)}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(r => `<tr${klik ? ` class="klik" tabindex="0" role="button" data-row="${esc(klik)}" data-id="${esc(r.id)}" aria-label="Ubah baris ${esc(r.no || '')}"` : ''}>${cols.map(c => `<td class="${c.num ? 'n' : ''}${c.calc ? ' calc' : ''}${c.cls ? ' ' + c.cls(r) : ''}">${sel(c, r)}</td>`).join('')}</tr>`).join('')}
      ${tot ? `<tr class="tot">${cols.map((c, i) => `<td class="${c.num ? 'n' : ''}${c.calc ? ' calc' : ''}">${i === 0 ? esc(tot.label || 'Total') : (tot[i] != null ? tot[i] : '')}</td>`).join('')}</tr>` : ''}
      </tbody></table></div>`;
  }
  const kartu = (judul, isi, { ket, aksi, cls } = {}) => `<section class="rk-card${cls ? ' ' + cls : ''}">
      ${judul || aksi ? `<div class="rk-card-h">${judul ? `<h3>${esc(judul)}</h3>` : '<span></span>'}${aksi || ''}</div>` : ''}
      ${ket ? `<p class="rk-ket">${ket}</p>` : ''}${isi}</section>`;
  const angkaBesar = (label, nilai, { rumus, utama, ket } = {}) => `<div class="rk-stat${utama ? ' utama' : ''}">
      <span class="rk-stat-l">${esc(label)}</span><b class="num${kelas(nilai)}">${rp(nilai)}</b>${rumus ? `<span class="rk-rumus">${esc(rumus)}</span>` : ''}${ket ? `<span class="rk-rumus">${ket}</span>` : ''}</div>`;
  const tombolTambah = (edit, tabelId, label) => edit ? `<button class="btn sm" type="button" data-add="${tabelId}">+ ${esc(label)}</button>` : '';
  const legend = '<p class="rk-legend"><span class="calc-box"></span> Kolom berwarna dihitung otomatis dengan rumus yang sama seperti di Excel.</p>';

  /* ---------- tiap bagian ---------- */
  function vRekap(h, o) {
    const r = h.rekap, n = h.netlify;
    const cekOk = h.cek.every(c => c.ok);
    return [
      kartu('Laba usaha', `<div class="rk-grid">
          ${angkaBesar('Pendapatan', r.pendapatan, { rumus: 'Total semua penjualan' })}
          ${angkaBesar('HPP', r.hpp, { rumus: 'Modal bahan dari cup yang terjual' })}
          ${angkaBesar('Laba Kotor', r.labaKotor, { rumus: 'Pendapatan − HPP' })}
          ${angkaBesar('Biaya Operasional', r.biayaOperasional, { rumus: 'Peralatan + Operasional' })}
        </div>
        ${angkaBesar('Laba Bersih', r.labaBersih, { rumus: 'Laba Kotor − Biaya Operasional', utama: true })}`),
      kartu('Kas usaha', `<div class="rk-grid">
          ${angkaBesar('Total Modal', r.modal, { rumus: 'Iuran untuk modal' })}
          ${angkaBesar('Total Penjualan', r.penjualan, { rumus: 'Uang dari penjualan' })}
          ${angkaBesar('Total Pengeluaran', r.pengeluaran, { rumus: 'Semua belanja, tanpa Netlify' })}
          ${r.pindahKas ? angkaBesar('Pindah dana', r.pindahKas, { rumus: r.pindahKas > 0 ? 'Masuk dari dana Netlify' : 'Keluar ke dana Netlify' }) : ''}
        </div>
        ${angkaBesar('Saldo Kas', r.saldoKas, { rumus: `Modal + Penjualan − Pengeluaran${r.pindahKas ? ' + Pindah dana' : ''}`, utama: true, ket: 'Uang ini ada di beberapa orang, lihat <a href="#" data-tab-go="uang">Posisi uang</a>.' })}`),
      kartu('Dana Netlify (terpisah)', `<div class="rk-grid">
          ${angkaBesar('Iuran Netlify masuk', n.masuk)}
          ${angkaBesar('Biaya Netlify', n.biaya, { rumus: 'Pengeluaran kategori Sistem' })}
          ${n.pindah ? angkaBesar('Pindah dana', n.pindah, { rumus: n.pindah < 0 ? 'Keluar ke kas usaha' : 'Masuk dari kas usaha' }) : ''}
          ${angkaBesar('Saldo dana Netlify', n.saldo, { rumus: `Iuran − Biaya${n.pindah ? ' ± Pindah dana' : ''}` })}
        </div>
        ${n.tagihan ? angkaBesar('Setelah semua iuran Netlify lunas', n.setelahLunas, { rumus: `Saldo + iuran belum dibayar ${rp(n.tagihan)}`, utama: true }) : ''}`,
        { ket: 'Biaya Netlify tidak ikut kas, pengeluaran, maupun laba usaha. Angka minus artinya masih ditalangi (nombok) oleh pemegang dananya.' }),
      kartu('Cek otomatis', `<ul class="rk-cek">${h.cek.map(c => `<li class="${c.ok ? 'ok' : 'no'}"><span aria-hidden="true">${c.ok ? '✓' : '!'}</span>${esc(c.nama)}${c.ok ? '' : ' <b>(tidak cocok, periksa data)</b>'}</li>`).join('')}</ul>`,
        { ket: cekOk ? 'Semua angka saling cocok.' : 'Ada angka yang tidak cocok.', cls: cekOk ? '' : 'warn' })
    ].join('');
  }

  function vUang(h, o) {
    const pos = h.posisi.map(p => {
      const c = p.cek;
      const kapan = c && c.dicatat_at ? waktu(c.dicatat_at) : c ? tgl(c.tanggal) : '';
      const cekHTML = c ? `<div class="rk-hitung ${c.selisih === 0 ? 'ok' : 'beda'}">
          <p>Dihitung ${esc(kapan)}: uang nyata <b>${rp(c.nyata)}</b>, ${c.terkunci ? 'catatan saat itu' : 'catatan sampai tanggal itu'} ${rp(c.buku)}</p>
          <p>${c.selisih === 0 ? '<b>Cocok</b>' : `Selisih <b class="${kelas(c.selisih)}">${rp(c.selisih)}</b> (${c.selisih < 0 ? 'uang nyata lebih sedikit dari catatan' : 'uang nyata lebih banyak dari catatan'})`}</p>
          ${c.sejak ? `<p>Sejak dihitung ${c.sejak > 0 ? 'masuk' : 'keluar'} ${rp(Math.abs(c.sejak))} (transaksi baru), jadi sekarang seharusnya <b>${rp(c.sekarang)}</b>.</p>` : ''}
          ${c.catatan ? `<p class="rk-kecil">${esc(c.catatan)}</p>` : ''}</div>` : '<p class="rk-kecil">Belum pernah dihitung uang nyatanya.</p>';
      return `<div class="rk-orang">
        <div class="rk-orang-h"><h4>${esc(p.nama)}</h4><b class="num${kelas(p.total)}">${rp(p.total)}</b></div>
        <p class="rk-kecil">Kas usaha ${rp(p.kas)}${p.netlify ? ` · dana Netlify <span class="${kelas(p.netlify)}">${rp(p.netlify)}</span>` : ''}</p>
        ${p.total < 0 ? `<p class="rk-kecil">Minus = ${esc(p.nama)} masih menalangi ${rp(-p.total)}.</p>` : ''}
        ${cekHTML}${o.edit ? `<div class="row" style="margin-top:10px"><button class="btn ghost sm" type="button" data-aksi="hitung-ulang" data-id="${esc(p.id)}">Hitung uang nyata sekarang</button></div>` : ''}</div>`;
    }).join('');
    const bd = h.belumDibayar;
    const kasSemua = h.posisi.reduce((a, p) => a + p.kas, 0);
    return [
      kartu('Uang ada di siapa', `<div class="rk-orang-list">${pos}</div>
        <div class="rk-sum-line"><span>Kas di semua pemegang ${rp(kasSemua)} + belum dibayar ${rp(bd.total)}</span><b>= ${rp(kasSemua + bd.total)}</b></div>
        <p class="rk-kecil">${kasSemua + bd.total === h.rekap.saldoKas ? `✓ Sama dengan Saldo Kas ${rp(h.rekap.saldoKas)}` : `Tidak sama dengan Saldo Kas ${rp(h.rekap.saldoKas)}, periksa kolom Uang di`}</p>`,
        { ket: 'Dihitung dari kolom "Uang di" di iuran, penjualan, pengeluaran, dan pindah uang. Hitung uang nyata secara berkala untuk mengecek.', aksi: tombolTambah(o.edit, 'hitungKas', 'Hitung uang nyata') }),
      kartu(`Belum dibayar pembeli (${bd.rows.length})`, bd.rows.length ? `<ul class="rk-list">${bd.rows.map(r => `<li${o.edit ? ` class="klik" tabindex="0" role="button" data-row="penjualan" data-id="${esc(r.id)}"` : ''}><span>${esc(r.pembeli || 'Tanpa nama')}<small>${esc(r.jumlah + ' ' + r.menu + ' ' + r.ukuran)} · ${esc(tgl(r.tanggal))}${r.kode ? ' · ' + esc(r.kode) : ''}</small></span><b class="num">${rp(r.total)}</b></li>`).join('')}</ul>
          <div class="rk-sum-line"><span>Total belum dibayar</span><b>${rp(bd.total)}</b></div>` : '<p class="rk-kosong">Semua pembeli sudah membayar.</p>',
        { ket: o.edit ? 'Kalau sudah dibayar, ketuk namanya lalu ganti "Uang di" ke orang yang menerima uangnya.' : '' }),
      kartu('Pindah uang', tabel([
        { h: 'No', k: 'no', num: true }, { h: 'Tanggal', f: r => esc(tgl(r.tanggal)) }, { h: 'Dari', f: r => esc(`${r.dariNama} (${r.dariDana})`) },
        { h: 'Ke', f: r => esc(`${r.keNama} (${r.keDana})`) }, { h: 'Jumlah', f: r => rp(r.jumlah), num: true }, { h: 'Keterangan', k: 'keterangan', cls: () => 'wrap' }
      ], h.pindah.rows, { klik: o.edit && 'pindah', kosong: 'Belum ada uang yang dipindah.' }),
      { ket: 'Catat di sini kalau uang diserahkan dari satu orang ke orang lain, misalnya Yusuf menyerahkan hasil jualan ke Cia untuk belanja.', aksi: tombolTambah(o.edit, 'pindah', 'Pindah uang') }),
      kartu('Hitungan uang nyata', tabel([
        { h: 'Tanggal', f: r => esc(tgl(r.tanggal)) }, { h: 'Uang siapa', k: 'pemegangNama' }, { h: 'Uang nyata', f: r => rp(r.jumlah), num: true }, { h: 'Catatan', k: 'catatan', cls: () => 'wrap' }
      ], h.hitungKas, { klik: o.edit && 'hitungKas', kosong: 'Belum ada hitungan.' }))
    ].join('');
  }

  function filterTanggal(rows, o) {
    const f = o.filter || '';
    return f ? rows.filter(r => f.length === 7 ? r.tanggal.slice(0, 7) === f : r.tanggal === f) : rows;
  }
  function pilihTanggal(h, o, rows) {
    const t = [...new Set(rows.map(r => r.tanggal))].sort().reverse();
    const b = [...new Set(t.map(x => x.slice(0, 7)))];
    if (t.length < 2) return '';
    return `<label class="rk-filter">Tampilkan <select data-filter>
      <option value="">Semua tanggal</option>
      ${b.map(m => `<option value="${m}"${o.filter === m ? ' selected' : ''}>${BULAN[+m.slice(5) - 1]} ${m.slice(0, 4)}</option>`).join('')}
      ${t.map(x => `<option value="${x}"${o.filter === x ? ' selected' : ''}>${esc(tglPanjang(x))}</option>`).join('')}
    </select></label>`;
  }

  function vPenjualan(h, o) {
    const j = h.penjualan, rows = filterTanggal(j.rows, o);
    const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
    const pes = o.pesanan;
    const oto = j.otomatis || [], abaikan = j.diabaikan || [];
    let atas = '';
    if (o.edit && pes && pes.peringatan.length) atas += kartu('Perlu dicek', `<ul class="rk-list">${pes.peringatan.map((w, i) => `<li><span>${esc(w.teks)}</span>${
      w.jenis === 'lunas' ? `<button class="btn sm" type="button" data-aksi="tandai-dibayar" data-i="${i}">Tandai dibayar</button>`
      : w.jenis === 'tunai' ? `<button class="btn sm" type="button" data-aksi="atur" data-kode="${esc(w.kode)}">Pilih</button>` : ''}</li>`).join('')}</ul>`, { cls: 'warn' });
    atas += kartu('Otomatis dari pesanan web', `<p class="rk-ket">${oto.length} pesanan web (${rp(oto.reduce((a, p) => a + (p.salah.length ? 0 : p.total), 0))}) sudah masuk tabel di bawah dengan tanda <span class="tag-web">Web</span>.</p>`,
      { ket: `Pesanan masuk sendiri begitu <b>lunas</b> atau <b>selesai diantar</b> di CC Admin, dan ikut berubah kalau statusnya berubah: lunas → "Uang di" pindah ke penerima uang, batal atau dibuang → hilang dari penjualan. Harga diambil dari pesanan, HPP dari tabel Menu &amp; HPP.${o.edit ? ' Ketuk barisnya untuk mengganti penjual, tanggal, atau uang di siapa.' : ''}${h.pengaturan.catatSejak ? ` Pesanan untuk hari jual sebelum ${esc(tglPanjang(h.pengaturan.catatSejak))} sudah ada di data Excel, jadi tidak dihitung dua kali.` : ''}` })
      + (o.edit && abaikan.length ? `<details class="rk-det"><summary>Pesanan yang tidak dihitung (${abaikan.length})</summary><ul class="rk-list">${abaikan.map(p => `<li><span>${esc(p.nama)}<small>${esc(p.isi)} · ${esc(p.kode)} · ${rp(p.total)}</small></span><button class="btn ghost sm" type="button" data-aksi="batal-abaikan" data-kode="${esc(p.kode)}">Hitung lagi</button></li>`).join('')}</ul></details>` : '');
    return atas + kartu('Ringkasan penjualan', `<div class="rk-grid">
        <div class="rk-stat"><span class="rk-stat-l">Total Cup Terjual</span><b class="num">${angka(j.cup)}</b></div>
        ${angkaBesar('Total Penjualan', j.total)}${angkaBesar('Total HPP', j.hpp)}${angkaBesar('Total Laba Kotor', j.laba)}</div>
      ${tabel([{ h: 'Menu', k: 'menu' }, { h: 'Cup Terjual', k: 'cup', num: true, calc: true }, { h: 'Pendapatan', f: r => rp(r.pendapatan), num: true, calc: true }, { h: 'Laba', f: r => rp(r.laba), num: true, calc: true }], j.perMenu)}`)
      + kartu('Data penjualan', `${pilihTanggal(h, o, j.rows)}${tabel([
        { h: 'No', k: 'no', num: true }, { h: 'Tanggal', f: r => esc(tgl(r.tanggal)) }, { h: 'Menu', k: 'menu' }, { h: 'Ukuran', k: 'ukuran' },
        { h: 'Jumlah', k: 'jumlah', num: true }, { h: 'Harga', f: r => rp(r.harga), num: true }, { h: 'Total', f: r => rp(r.total), num: true, calc: true },
        { h: 'HPP', f: r => rp(r.hpp), num: true, calc: true }, { h: 'Laba', f: r => rp(r.laba), num: true, calc: true }, { h: 'Penjual', k: 'penjual' },
        { h: 'Pembeli', k: 'pembeli' }, { h: 'Uang di', f: r => r.uangDi === BELUM ? '<span class="tag-belum">Belum dibayar</span>' : esc(r.uangDiNama) },
        { h: 'Sumber', f: r => r.otomatis ? `<span class="tag-web">Web ${esc(r.kode)}</span>` : `Manual${r.kode ? ' ' + esc(r.kode) : ''}` }
      ], rows, { klik: o.edit && 'penjualan', kosong: 'Belum ada penjualan.',
        tot: { label: o.filter ? 'Total yang tampil' : 'Total', 4: angka(sum('jumlah')), 6: rp(sum('total')), 7: rp(sum('hpp')), 8: rp(sum('laba')) } })}${legend}`,
        { aksi: tombolTambah(o.edit, 'penjualan', 'Tambah penjualan'), ket: 'Satu baris = satu menu dan ukuran yang terjual. Tanggal = hari minuman diserahkan ke pembeli.' });
  }
  const BELUM = 'belum';

  function vPengeluaran(h, o) {
    const g = h.pengeluaran, rows = filterTanggal(g.rows, o);
    const sum = rows.reduce((a, r) => a + r.total, 0);
    const KET = (o.konst && o.konst.KATEGORI_KET) || {};
    return kartu('Ringkasan pengeluaran', `<div class="rk-grid">
        ${angkaBesar('Total Pengeluaran (semua)', g.total)}${angkaBesar('Tanpa Sistem (masuk kas)', g.tanpaSistem, { rumus: 'Dipakai di Rekap' })}</div>
      ${tabel([{ h: 'Kategori', k: 'kategori' }, { h: 'Total', f: r => rp(r.total), num: true, calc: true }, { h: 'Isinya', f: r => esc(KET[r.kategori] || ''), cls: () => 'wrap muted' }], g.perKategori)}`)
      + kartu('Data pengeluaran', `${pilihTanggal(h, o, g.rows)}${tabel([
        { h: 'No', k: 'no', num: true }, { h: 'Tanggal', f: r => esc(tgl(r.tanggal)) }, { h: 'Item', k: 'item' }, { h: 'Kategori', k: 'kategori' },
        { h: 'Qty', f: r => angka(r.qty), num: true }, { h: 'Satuan', k: 'satuan' }, { h: 'Total', f: r => rp(r.total), num: true }, { h: 'Uang dari', k: 'uangDariNama' }
      ], rows, { klik: o.edit && 'pengeluaran', kosong: 'Belum ada pengeluaran.', tot: { label: o.filter ? 'Total yang tampil' : 'Total', 6: rp(sum) } })}`,
        { aksi: tombolTambah(o.edit, 'pengeluaran', 'Tambah pengeluaran'), ket: 'Total = harga yang benar-benar dibayar (setelah diskon/voucher).' });
  }

  function vIuran(h, o) {
    const iu = h.iuran, tg = h.tagihan;
    return kartu('Ringkasan iuran', `<div class="rk-grid">${angkaBesar('Total Iuran', iu.total)}${angkaBesar('Iuran modal', iu.modal, { rumus: 'Masuk kas usaha' })}${angkaBesar('Iuran Netlify', iu.netlify, { rumus: 'Dana terpisah' })}</div>`)
      + kartu(`Belum bayar iuran (${tg.rows.length})`, tg.rows.length ? `<ul class="rk-list">${tg.rows.map(t => `<li${o.edit ? ` class="klik" tabindex="0" role="button" data-row="tagihan" data-id="${esc(t.id)}"` : ''}><span>${esc(t.nama)}<small>${esc(t.keterangan || '')} · untuk ${esc(t.untuk)}</small></span><span class="rk-pes-a"><b class="num">${rp(t.jumlah)}</b>${o.edit ? `<button class="btn sm" type="button" data-aksi="lunasi" data-id="${esc(t.id)}">Sudah bayar</button>` : ''}</span></li>`).join('')}</ul>
          <div class="rk-sum-line"><span>Total belum dibayar</span><b>${rp(tg.total)}</b></div>` : '<p class="rk-kosong">Semua anggota sudah membayar iuran.</p>',
        { aksi: tombolTambah(o.edit, 'tagihan', 'Tambah'), ket: o.edit ? 'Kalau sudah dibayar, tekan Sudah bayar: otomatis pindah ke tabel iuran.' : '' })
      + kartu('Data iuran', tabel([
        { h: 'No', k: 'no', num: true }, { h: 'Tanggal', f: r => esc(tgl(r.tanggal)) }, { h: 'Nama', k: 'nama' }, { h: 'Keterangan', k: 'keterangan' },
        { h: 'Jumlah', f: r => rp(r.jumlah), num: true }, { h: 'Untuk', k: 'untuk' }, { h: 'Uang di', k: 'uangDiNama' }
      ], iu.rows, { klik: o.edit && 'iuran', kosong: 'Belum ada iuran.', tot: { label: 'Total Iuran', 4: rp(iu.total) } }),
        { aksi: tombolTambah(o.edit, 'iuran', 'Tambah iuran') });
  }

  function vMenu(h, o) {
    const rows = h.menu.rows;
    return kartu('Menu & HPP', tabel([
      { h: 'Menu', k: 'menu' }, { h: 'Ukuran', k: 'ukuran' }, { h: 'Harga', f: r => rp(r.harga), num: true }, { h: 'HPP', f: r => rp(r.hpp), num: true },
      { h: 'Untung', f: r => rp(r.untung), num: true, calc: true }, ...(o.edit ? [{ h: 'Menu di web', f: r => r.webId ? esc((o.webNama && o.webNama[r.webId]) || r.webId) : '<span class="neg">belum</span>' }] : [])
    ], rows, { klik: o.edit && 'menu', kosong: 'Belum ada menu.' }) + legend,
    { aksi: tombolTambah(o.edit, 'menu', 'Tambah menu'), ket: 'HPP = modal bahan dan kemasan untuk satu cup. Harga dan HPP di sini otomatis dipakai saat menambah penjualan. Untung = Harga − HPP.' });
  }

  function vTanggal(h, o) {
    const cols = [{ h: 'Tanggal', f: r => esc(tglPanjang(r.tanggal)) }, { h: 'Cup Terjual', k: 'cup', num: true, calc: true }, { h: 'Pendapatan', f: r => rp(r.pendapatan), num: true, calc: true },
      { h: 'HPP', f: r => rp(r.hpp), num: true, calc: true }, { h: 'Laba Kotor', f: r => rp(r.laba), num: true, calc: true }, { h: 'Belanja', f: r => rp(r.belanja), num: true, calc: true }];
    const t = h.totalTanggal, tot = { label: 'Total', 1: angka(t.cup), 2: rp(t.pendapatan), 3: rp(t.hpp), 4: rp(t.laba), 5: rp(t.belanja) };
    return kartu('Rekap per tanggal', tabel(cols, h.perTanggal, { kosong: 'Belum ada data.', tot }) + legend, { ket: 'Hasil jualan dan belanja setiap tanggal (Netlify tidak ikut). Tanggal baru muncul sendiri saat ada penjualan atau belanja.' })
      + kartu('Per bulan', tabel([{ h: 'Bulan', k: 'nama' }, ...cols.slice(1)], h.perBulan, { tot }));
  }

  function vLog(h, o) {
    return kartu('Riwayat perubahan', h.log.length ? `<ul class="rk-log">${h.log.map(l => `<li><span class="rk-kecil">${esc(waktu(l.t))} · <b>${esc(l.oleh)}</b></span><p>${esc(l.teks)}</p></li>`).join('')}</ul>` : '<p class="rk-kosong">Belum ada perubahan.</p>',
      { ket: 'Setiap perubahan data tercatat di sini, lengkap dengan siapa dan kapan.' + (o.edit ? ' Kalau ada yang salah, versi sebelumnya bisa dipulihkan di bawah.' : '') })
      + (o.edit ? `<div data-versi></div>` : '');
  }

  const VIEW = { rekap: vRekap, uang: vUang, penjualan: vPenjualan, pengeluaran: vPengeluaran, iuran: vIuran, menu: vMenu, tanggal: vTanggal, log: vLog };

  function render(el, h, o) {
    o = o || {};
    const tab = VIEW[o.tab] ? o.tab : 'rekap';
    el.innerHTML = `<nav class="rk-tabs" aria-label="Bagian rekap"><div role="tablist">${TAB.map(t => `<button type="button" role="tab" data-rtab="${t.id}" aria-selected="${t.id === tab}">${t.label}</button>`).join('')}</div></nav>
      <p class="rk-upd">Diperbarui ${esc(waktu(h.diubah_at))}${h.diubah_oleh ? ' oleh ' + esc(h.diubah_oleh) : ''}</p>
      <div class="rk-body">${VIEW[tab](h, o)}</div>`;
    const aktif = el.querySelector('[data-rtab][aria-selected="true"]');
    if (aktif && aktif.scrollIntoView) { const nav = aktif.parentElement; nav.scrollLeft = aktif.offsetLeft - nav.clientWidth / 2 + aktif.clientWidth / 2; }
    el.querySelectorAll('.xl-wrap').forEach(w => { if (w.scrollWidth > w.clientWidth + 4) w.classList.add('geser'); });
    if (!el._rkBound) {
      el._rkBound = true;
      el.addEventListener('click', e => {
        const t = e.target.closest('[data-rtab],[data-tab-go]');
        if (t) { e.preventDefault(); el._rkOpt.onTab && el._rkOpt.onTab(t.dataset.rtab || t.dataset.tabGo); return; }
        const a = e.target.closest('[data-add]'); if (a) { el._rkOpt.onAdd && el._rkOpt.onAdd(a.dataset.add); return; }
        const x = e.target.closest('[data-aksi]'); if (x) { el._rkOpt.onAksi && el._rkOpt.onAksi(x.dataset.aksi, x.dataset); return; }
        const r = e.target.closest('[data-row]'); if (r) { el._rkOpt.onRow && el._rkOpt.onRow(r.dataset.row, r.dataset.id); }
      });
      el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-row]')) { e.preventDefault(); e.target.click(); } });
      el.addEventListener('change', e => { if (e.target.matches('[data-filter]')) el._rkOpt.onFilter && el._rkOpt.onFilter(e.target.value); });
    }
    el._rkOpt = o;
  }

  root.CCRekap = { render, TAB, rp, tgl, tglPanjang, waktu, esc };
})(this);
