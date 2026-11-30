/* Master admin: Rekap keuangan (pengganti Excel). Tampilan tabel dari /assets/js/rekap-ui.js,
   formulir tambah/ubah di sini. Setiap simpan langsung ke server; server menghitung ulang semua rumus. */
(function () {
  'use strict';
  const { esc, rupiah, field, bacaForm, lembar, tanya, api, toast } = MA;
  let D = null, filter = {}, webMenu = null, dimuat = 0;
  const tglTeks = s => CCRekap.tglPanjang(s);

  async function muat() {
    const d = await api('keuangan');
    D = d; dimuat = Date.now();
    return d;
  }
  async function muatWebMenu() {
    if (webMenu) return webMenu;
    try { const k = await api('katalog'); webMenu = k.config.menu.map(m => ({ id: m.id, nama: m.nama })); } catch (e) { webMenu = []; }
    return webMenu;
  }

  // kirim perubahan; rev ikut supaya tidak menimpa perubahan dari perangkat lain
  async function kirim(data) {
    try {
      const r = await api('keuangan', { ...data, rev: D.hasil.rev });
      D.hasil = r.hasil;
      gambar();
      muat().then(gambar).catch(() => {});      // daftar pesanan siap dicatat ikut diperbarui
      return r;
    } catch (err) {
      if (err.status === 409) { await muat(); gambar(); }
      throw err;
    }
  }

  const H = () => D.hasil, K = () => D.konst;
  const pemOpsi = (belum) => [...H().pengaturan.pemegang.map(p => [p.id, p.nama]), ...(belum ? [[K().BELUM, 'Belum dibayar']] : [])];
  const unik = arr => [...new Set(arr.filter(Boolean))];
  const datalist = (id, arr) => `<datalist id="${id}">${unik(arr).map(x => `<option value="${esc(x)}">`).join('')}</datalist>`;
  const cari = (tabel, id) => (H()[tabel] && H()[tabel].rows ? H()[tabel].rows : H()[tabel] || []).find(r => r.id === id);
  const namaDepan = s => String(s || '').trim().split(/\s+/)[0];

  /* ---------- formulir per tabel ---------- */
  function formPenjualan(r) {
    const menuNama = unik(H().menu.rows.map(m => m.menu));
    const penjual = unik([...H().pengaturan.anggota.map(namaDepan), ...H().penjualan.rows.map(x => x.penjual)]);
    const v = r || { tanggal: MA.hariIni(), menu: menuNama[0], ukuran: 'Medium', jumlah: 1, uangDi: H().pengaturan.penerimaQris };
    if (!r) { const m = H().menu.rows.find(x => x.menu === v.menu && x.ukuran === v.ukuran); if (m) { v.harga = m.harga; v.hppSatuan = m.hpp; } }
    return `${r && r.kode ? `<p class="hitungan">Dari pesanan web <b>${esc(r.kode)}</b>${r.catatan ? ' · ' + esc(r.catatan) : ''}</p>` : ''}
      <div class="grid2">${field({ n: 'tanggal', l: 'Tanggal', t: 'date', v: v.tanggal, ket: 'Hari minuman diserahkan' })}${field({ n: 'jumlah', l: 'Jumlah cup', t: 'number', v: v.jumlah })}</div>
      ${field({ n: 'menu', l: 'Menu', t: 'select', o: menuNama.map(m => [m, m]), v: v.menu, attr: 'data-auto' })}
      ${field({ n: 'ukuran', l: 'Ukuran', t: 'radio', o: K().UKURAN.map(u => [u, u]), v: v.ukuran, attr: 'data-auto' })}
      <div class="grid2">${field({ n: 'harga', l: 'Harga satuan', t: 'rp', v: v.harga, ket: 'Otomatis dari Menu & HPP' })}${field({ n: 'hppSatuan', l: 'HPP satuan', t: 'rp', v: v.hppSatuan, ket: 'Otomatis dari Menu & HPP' })}</div>
      <p class="hitungan" data-hit></p>
      <div class="grid2">${field({ n: 'penjual', l: 'Penjual', v: v.penjual, list: 'dl-penjual', max: 40 })}${field({ n: 'pembeli', l: 'Pembeli (opsional)', v: v.pembeli, max: 60 })}</div>
      ${field({ n: 'uangDi', l: 'Uangnya ada di', t: 'select', o: pemOpsi(true), v: v.uangDi, ket: 'Pilih "Belum dibayar" kalau pembeli belum bayar. Ganti nanti saat sudah dibayar.' })}
      ${field({ n: 'catatan', l: 'Catatan (opsional)', v: v.catatan, max: 120 })}
      ${datalist('dl-penjual', penjual)}`;
  }
  function hidupkanPenjualan(el) {
    const hit = () => {
      const f = bacaForm(el), n = Number(f.jumlah) || 0, h = f.harga || 0, p = f.hppSatuan || 0;
      el.querySelector('[data-hit]').innerHTML = `Total = ${n} × ${rupiah(h)} = <b>${rupiah(n * h)}</b><br>HPP = ${n} × ${rupiah(p)} = <b>${rupiah(n * p)}</b> · Laba = <b>${rupiah(n * h - n * p)}</b>`;
    };
    el.addEventListener('change', e => {
      if (e.target.matches('[data-auto]')) {
        const f = bacaForm(el), m = H().menu.rows.find(x => x.menu === f.menu && x.ukuran === f.ukuran);
        if (m) { el.querySelector('[name=harga]').value = m.harga.toLocaleString('id-ID'); el.querySelector('[name=hppSatuan]').value = m.hpp.toLocaleString('id-ID'); }
      }
      hit();
    });
    el.addEventListener('input', hit);
    hit();
  }

  function formPengeluaran(r) {
    const v = r || { tanggal: MA.hariIni(), kategori: 'Bahan Baku', qty: 1, uangDari: H().pengaturan.pemegang[0].id };
    const KET = K().KATEGORI_KET;
    return `<div class="grid2">${field({ n: 'tanggal', l: 'Tanggal', t: 'date', v: v.tanggal })}${field({ n: 'item', l: 'Barang', v: v.item, list: 'dl-item', max: 60, ph: 'Es Batu' })}</div>
      ${field({ n: 'kategori', l: 'Kategori', t: 'select', o: K().KATEGORI.map(k => [k, `${k}: ${KET[k]}`]), v: v.kategori })}
      <div class="grid3">${field({ n: 'qty', l: 'Qty', t: 'number', v: v.qty })}${field({ n: 'satuan', l: 'Satuan', v: v.satuan, list: 'dl-satuan', max: 20, ph: 'Kg' })}${field({ n: 'total', l: 'Total (Rp)', t: 'rp', v: v.total })}</div>
      <p class="muted" style="font-size:13px;margin-top:-6px">Total = jumlah yang benar-benar dibayar untuk semua qty.</p>
      ${field({ n: 'uangDari', l: 'Pakai uang siapa', t: 'select', o: pemOpsi(false), v: v.uangDari, ket: 'Uang kelompok yang dipakai belanja. Kategori Sistem (Netlify) memakai dana Netlify.' })}
      ${datalist('dl-item', H().pengeluaran.rows.map(x => x.item))}${datalist('dl-satuan', ['Pcs', 'Kg', 'Gr', 'Liter', 'Ml', 'Sachet', 'Pak', 'Roll', 'Lembar', 'Bulan', ...H().pengeluaran.rows.map(x => x.satuan)])}`;
  }

  function formIuran(r) {
    const v = r || { tanggal: MA.hariIni(), untuk: 'Modal', uangDi: H().pengaturan.pemegang[0].id };
    return `<div class="grid2">${field({ n: 'tanggal', l: 'Tanggal', t: 'date', v: v.tanggal })}${field({ n: 'jumlah', l: 'Jumlah (Rp)', t: 'rp', v: v.jumlah })}</div>
      ${field({ n: 'nama', l: 'Nama', v: v.nama, list: 'dl-anggota', max: 60 })}
      ${field({ n: 'keterangan', l: 'Keterangan', v: v.keterangan, max: 60, ph: 'Iuran 3' })}
      ${field({ n: 'untuk', l: 'Untuk', t: 'radio', o: [['Modal', 'Modal (kas usaha)'], ['Netlify', 'Netlify (dana terpisah)']], v: v.untuk })}
      ${field({ n: 'uangDi', l: 'Uangnya dipegang', t: 'select', o: pemOpsi(false), v: v.uangDi })}
      ${datalist('dl-anggota', H().pengaturan.anggota)}`;
  }
  function formTagihan(r) {
    const v = r || { untuk: 'Modal' };
    return `${field({ n: 'nama', l: 'Nama yang belum bayar', v: v.nama, list: 'dl-anggota', max: 60 })}
      <div class="grid2">${field({ n: 'keterangan', l: 'Keterangan', v: v.keterangan, max: 60, ph: 'Iuran 2' })}${field({ n: 'jumlah', l: 'Jumlah (Rp)', t: 'rp', v: v.jumlah })}</div>
      ${field({ n: 'untuk', l: 'Untuk', t: 'radio', o: [['Modal', 'Modal'], ['Netlify', 'Netlify']], v: v.untuk })}
      ${datalist('dl-anggota', H().pengaturan.anggota)}`;
  }
  function formPindah(r) {
    const p = H().pengaturan.pemegang;
    const v = r || { tanggal: MA.hariIni(), dari: (p[1] || p[0]).id, ke: p[0].id, dariDana: 'Kas', keDana: 'Kas' };
    return `${field({ n: 'tanggal', l: 'Tanggal', t: 'date', v: v.tanggal })}
      <div class="grid2">${field({ n: 'dari', l: 'Dari', t: 'select', o: pemOpsi(false), v: v.dari })}${field({ n: 'dariDana', l: 'Dana asal', t: 'select', o: [['Kas', 'Kas usaha'], ['Netlify', 'Dana Netlify']], v: v.dariDana })}</div>
      <div class="grid2">${field({ n: 'ke', l: 'Ke', t: 'select', o: pemOpsi(false), v: v.ke })}${field({ n: 'keDana', l: 'Dana tujuan', t: 'select', o: [['Kas', 'Kas usaha'], ['Netlify', 'Dana Netlify']], v: v.keDana })}</div>
      ${field({ n: 'jumlah', l: 'Jumlah (Rp)', t: 'rp', v: v.jumlah })}
      ${field({ n: 'keterangan', l: 'Keterangan', v: v.keterangan, max: 120, ph: 'Hasil jualan untuk belanja Senin' })}
      <p class="muted" style="font-size:13px">Kas ke Kas hanya mengubah siapa yang memegang. Dana Netlify ke Kas (atau sebaliknya) juga mengubah saldo kedua dana.</p>`;
  }
  function formHitung(r) {
    const v = r || { tanggal: MA.hariIni(), pemegang: H().pengaturan.pemegang[0].id };
    return `<div class="grid2">${field({ n: 'tanggal', l: 'Tanggal dihitung', t: 'date', v: v.tanggal })}${field({ n: 'pemegang', l: 'Uang siapa', t: 'select', o: pemOpsi(false), v: v.pemegang })}</div>
      ${field({ n: 'jumlah', l: 'Uang nyata (Rp)', t: 'rp', v: v.jumlah, ket: 'Uang kelompok yang benar-benar dipegang orang itu saat ini, termasuk saldo DANA kalau ada. Uang yang masuk setelah dihitung tidak dianggap selisih.' })}
      ${field({ n: 'catatan', l: 'Catatan (opsional)', v: v.catatan, max: 120 })}`;
  }

  const FORM = {
    penjualan: { judul: 'penjualan', form: formPenjualan, hidup: hidupkanPenjualan },
    pengeluaran: { judul: 'pengeluaran', form: formPengeluaran },
    iuran: { judul: 'iuran', form: formIuran },
    tagihan: { judul: 'tagihan iuran', form: formTagihan },
    pindah: { judul: 'pindah uang', form: formPindah },
    hitungKas: { judul: 'hitungan uang nyata', form: formHitung }
  };
  function bukaForm(tabel, id) {
    if (tabel === 'menu') return bukaMenu(id);
    if (tabel === 'penjualan' && String(id || '').startsWith('auto-')) return bukaOtomatis(String(id).replace(/^auto-/, '').replace(/-\d+$/, ''));
    const F = FORM[tabel]; if (!F) return;
    const r = id ? cari(tabel === 'hitungKas' ? 'hitungKas' : tabel, id) : null;
    if (id && !r) return toast('Baris ini sudah tidak ada. Muat ulang.');
    lembar({
      judul: (r ? 'Ubah ' : 'Tambah ') + F.judul + (r && r.no ? ` (no. ${r.no})` : ''),
      isi: F.form(r),
      saatBuka: F.hidup,
      kiri: r ? [{ label: 'Hapus', cls: 'warn', aksi: async () => {
        const ok = await konfirmasiHapus(F.judul);
        if (!ok) { bukaForm(tabel, id); return false; }
        try { await kirim({ aksi: 'hapus', tabel, id }); toast('Baris dihapus. Bisa dipulihkan dari Riwayat.'); } catch (err) { MA.gagal(err); }
      } }] : [],
      tombol: [{ label: 'Batal', cls: 'ghost' }, { label: r ? 'Simpan' : 'Tambah', proses: 'Menyimpan…', aksi: async el => {
        await kirim({ aksi: r ? 'ubah' : 'tambah', tabel, id: r ? r.id : undefined, data: bacaForm(el) });
        toast(r ? 'Perubahan disimpan.' : 'Baris ditambahkan.');
      } }]
    });
  }
  function konfirmasiHapus(judul) { return tanya('Hapus baris ini?', `Baris ${esc(judul)} ini dihapus dan semua rekap dihitung ulang. Kalau salah hapus, bisa dipulihkan dari <b>Riwayat</b>.`, 'Ya, hapus', 'danger'); }

  /* ---------- menu & HPP (per menu, tiga ukuran sekaligus) ---------- */
  async function bukaMenu(id) {
    const wm = await muatWebMenu();
    const row = id ? H().menu.rows.find(m => m.id === id) : null;
    const nama = row ? row.menu : '';
    const rows = nama ? H().menu.rows.filter(m => m.menu === nama) : [];
    const get = uk => rows.find(m => m.ukuran === uk) || {};
    const webId = rows[0] ? rows[0].webId : '';
    const jualPakai = nama ? H().penjualan.rows.filter(r => r.menu === nama).length : 0;
    const isi = `${field({ n: 'menu', l: 'Nama menu (di pembukuan)', v: nama, max: 40 })}
      ${field({ n: 'webId', l: 'Menu yang sama di web', t: 'select', o: [['', '(tidak dihubungkan)'], ...wm.map(m => [m.id, m.nama])], v: webId, ket: 'Supaya pesanan web bisa dicatat otomatis dengan HPP ini.' })}
      <div class="grid3"><span></span><b style="font-size:13px">Harga</b><b style="font-size:13px">HPP</b></div>
      ${K().UKURAN.map(uk => `<div class="grid3" style="align-items:center"><b>${uk}</b>${field({ n: 'harga_' + uk, l: '', t: 'rp', v: get(uk).harga })}${field({ n: 'hpp_' + uk, l: '', t: 'rp', v: get(uk).hpp })}</div>`).join('')}
      <p class="hitungan" data-untung></p>
      ${nama ? `<label class="cek" data-terapkan hidden><input type="checkbox" name="terapkan"> Perbarui juga baris penjualan lama yang masih memakai harga/HPP lama</label>
      <p class="muted" style="font-size:13px">${jualPakai} baris penjualan memakai menu ini. Kalau nama diganti, namanya ikut berganti di penjualan. Penjualan manual lama tetap memakai harga/HPP lamanya, kecuali kotak di atas dicentang. Penjualan otomatis dari pesanan web selalu memakai HPP terbaru di tabel ini (seperti rumus Excel).</p>` : ''}`;
    lembar({
      judul: nama ? 'Ubah ' + nama : 'Tambah menu & HPP', isi,
      saatBuka: el => {
        const upd = () => {
          const f = bacaForm(el);
          el.querySelector('[data-untung]').innerHTML = 'Untung: ' + K().UKURAN.map(uk => `${uk} <b>${rupiah((f['harga_' + uk] || 0) - (f['hpp_' + uk] || 0))}</b>`).join(' · ');
          const t = el.querySelector('[data-terapkan]');
          if (t) t.hidden = !K().UKURAN.some(uk => f['harga_' + uk] !== get(uk).harga || f['hpp_' + uk] !== get(uk).hpp);
        };
        el.addEventListener('input', upd); upd();
      },
      kiri: nama ? [{ label: 'Hapus menu', cls: 'warn', aksi: async () => {
        if (jualPakai) { toast(`${nama} dipakai di ${jualPakai} baris penjualan, jadi tidak bisa dihapus.`, 5000); return false; }
        const ok = await tanya('Hapus menu ini?', `${esc(nama)} (Small, Medium, Large) dihapus dari tabel Menu & HPP.`, 'Ya, hapus', 'danger');
        if (!ok) { bukaMenu(id); return false; }
        try { await kirim({ aksi: 'menu-hapus', nama }); toast('Menu dihapus.'); } catch (err) { MA.gagal(err); }
      } }] : [],
      tombol: [{ label: 'Batal', cls: 'ghost' }, { label: 'Simpan', proses: 'Menyimpan…', aksi: async el => {
        const f = bacaForm(el);
        const data = { menu: f.menu, webId: f.webId, harga: {}, hpp: {} };
        K().UKURAN.forEach(uk => { data.harga[uk] = f['harga_' + uk]; data.hpp[uk] = f['hpp_' + uk]; });
        await kirim({ aksi: 'menu-simpan', nama: nama || undefined, data, terapkan: !!f.terapkan });
        toast('Menu & HPP disimpan.');
      } }]
    });
  }

  /* ---------- aksi khusus ---------- */
  async function aksi(a, ds) {
    const P = D.pesanan;
    if (a === 'atur') return bukaOtomatis(ds.kode);
    if (a === 'hitung-ulang') {
      const p = H().posisi.find(x => x.id === ds.id); if (!p) return;
      lembar({
        judul: `Hitung uang nyata ${p.nama}`,
        isi: `<p class="hitungan">Menurut catatan, ${esc(p.nama)} sekarang memegang <b>${rupiah(p.total)}</b>. Tanyakan uang nyatanya, lalu tulis di bawah. Kalau sama, langsung simpan.</p>
          ${formHitung({ tanggal: MA.hariIni(), pemegang: p.id, jumlah: p.total, catatan: '' })}`,
        tombol: [{ label: 'Batal', cls: 'ghost' }, { label: 'Simpan', proses: 'Menyimpan…', aksi: async el => { await kirim({ aksi: 'tambah', tabel: 'hitungKas', data: bacaForm(el) }); toast('Hitungan uang nyata disimpan.'); } }]
      });
      return;
    }
    if (a === 'batal-abaikan') {
      try { await kirim({ aksi: 'batal-abaikan', kode: ds.kode }); toast('Pesanan dihitung lagi di penjualan.'); } catch (err) { MA.gagal(err); }
      return;
    }
    if (a === 'tandai-dibayar') {
      const w = P.peringatan[Number(ds.i)]; if (!w) return;
      lembar({
        judul: 'Tandai sudah dibayar', isi: `<p>${esc(w.teks)}</p>${field({ n: 'uangDi', l: 'Uangnya ada di', t: 'select', o: pemOpsi(false), v: H().pengaturan.penerimaQris })}`,
        tombol: [{ label: 'Batal', cls: 'ghost' }, { label: 'Simpan', proses: 'Menyimpan…', aksi: async el => { await kirim({ aksi: 'tandai-dibayar', ids: w.ids, uangDi: bacaForm(el).uangDi }); toast('Ditandai sudah dibayar.'); } }]
      });
      return;
    }
    if (a === 'lunasi') {
      const t = H().tagihan.rows.find(x => x.id === ds.id); if (!t) return;
      lembar({
        judul: `${t.nama} sudah bayar`,
        isi: `<p class="hitungan">${esc(t.keterangan || 'Iuran')} untuk ${esc(t.untuk)}: <b>${rupiah(t.jumlah)}</b></p>
          <div class="grid2">${field({ n: 'tanggal', l: 'Tanggal bayar', t: 'date', v: MA.hariIni() })}${field({ n: 'uangDi', l: 'Uangnya diterima', t: 'select', o: pemOpsi(false), v: t.untuk === 'Netlify' ? (H().pengaturan.pemegang.find(p => /dede/i.test(p.nama)) || H().pengaturan.pemegang[0]).id : H().pengaturan.pemegang[0].id })}</div>
          <p class="muted" style="font-size:13px">Tagihan ini pindah ke tabel iuran.</p>`,
        tombol: [{ label: 'Batal', cls: 'ghost' }, { label: 'Simpan', proses: 'Menyimpan…', aksi: async el => { const f = bacaForm(el); await kirim({ aksi: 'lunasi-tagihan', id: t.id, tanggal: f.tanggal, uangDi: f.uangDi }); toast('Iuran tercatat lunas.'); } }]
      });
    }
  }

  /* ---------- penjualan otomatis dari pesanan web ---------- */
  function bukaOtomatis(kode) {
    const o = (H().penjualan.otomatis || []).find(x => x.kode === kode);
    if (!o) return toast('Pesanan ini sudah tidak masuk penjualan otomatis. Muat ulang.');
    const rows = H().penjualan.rows.filter(r => r.otomatis && r.kode === kode);
    const penjual = unik([...H().pengaturan.anggota.map(namaDepan), ...H().penjualan.rows.map(x => x.penjual)]);
    const status = `${o.lunas ? 'Lunas lewat ' + esc(o.bayar) : '<b>Belum bayar</b>'} · ${o.diantar ? 'selesai diantar' : 'belum diantar'}`;
    lembar({
      judul: `Penjualan ${o.nama}`,
      isi: `<p class="hitungan">${esc(o.isi)} · ${esc(o.kode)}<br>${status}${o.bayar === 'Tunai' && o.penerimaTunai ? ' · uang diterima ' + esc(o.penerimaTunai) : ''}</p>
        ${rows.length ? `<div class="xl-wrap"><table class="xl"><thead><tr><th>Menu</th><th>Ukuran</th><th class="n">Jumlah</th><th class="n">Harga</th><th class="n calc">Total</th><th class="n calc">HPP</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td>${esc(r.menu)}${r.catatan ? `<br><small class="muted">${esc(r.catatan)}</small>` : ''}</td><td>${esc(r.ukuran)}</td><td class="n">${r.jumlah}</td><td class="n">${rupiah(r.harga)}</td><td class="n calc">${rupiah(r.total)}</td><td class="n calc">${rupiah(r.hpp)}</td></tr>`).join('')}
        </tbody></table></div>` : `<p class="galat">${esc(o.salah[0] || 'Belum bisa dihitung.')}</p>`}
        <p class="muted" style="font-size:13px">Menu, jumlah, dan harga mengikuti pesanan. Status lunas dan selesai diubah dari CC Admin.</p>
        <div class="grid2">${field({ n: 'tanggal', l: 'Tanggal penjualan', t: 'date', v: o.tanggal })}${field({ n: 'penjual', l: 'Penjual', v: o.penjual, list: 'dl-penjual', max: 40 })}</div>
        ${o.lunas ? field({ n: 'uangDi', l: 'Uangnya ada di', t: 'select', o: o.tunaiBukanPemegang ? [['', 'Pilih yang memegang uangnya'], ...pemOpsi(false)] : pemOpsi(false), v: o.tunaiBukanPemegang ? '' : o.uangDi, ket: o.bayar === 'Tunai' ? 'Tunai: pilih orang yang sekarang memegang uangnya.' : 'QRIS/transfer otomatis ke penerima QRIS di Pengaturan keuangan.' })
          : '<p class="peringatan">Belum lunas, jadi tercatat "Belum dibayar". Begitu ditandai lunas di CC Admin, uangnya otomatis pindah.</p>'}
        ${datalist('dl-penjual', penjual)}`,
      kiri: [{ label: 'Jangan dihitung', cls: 'warn', aksi: async () => {
        const ok = await tanya('Jangan hitung pesanan ini?', `Pesanan ${esc(o.kode)} (${esc(o.nama)}) dikeluarkan dari penjualan. Pakai untuk pesanan uji atau yang sudah dicatat manual. Bisa dihitung lagi dari bagian "Pesanan yang tidak dihitung".`, 'Ya, jangan hitung');
        if (!ok) { bukaOtomatis(kode); return false; }
        try { await kirim({ aksi: 'abaikan-pesanan', kode }); toast('Pesanan tidak dihitung lagi.'); } catch (err) { MA.gagal(err); }
      } }],
      tombol: [...(Object.keys(o.atur || {}).length ? [{ label: 'Kembalikan otomatis', cls: 'ghost', proses: 'Menyimpan…', aksi: async () => { await kirim({ aksi: 'atur-pesanan', kode, data: {} }); toast('Kembali otomatis penuh.'); } }] : []),
        { label: 'Batal', cls: 'ghost' }, { label: 'Simpan', proses: 'Menyimpan…', aksi: async el => {
          const f = bacaForm(el), data = { ...(o.atur || {}) };
          if (o.tunaiBukanPemegang && !f.uangDi) throw new Error('Pilih dulu uangnya ada di siapa.');
          if (f.tanggal !== o.tanggal) data.tanggal = f.tanggal;
          if (f.penjual !== o.penjual) data.penjual = f.penjual;
          if (o.lunas && f.uangDi && f.uangDi !== o.uangDi) data.uangDi = f.uangDi;
          if (o.tunaiBukanPemegang && f.uangDi) data.uangDi = f.uangDi;
          await kirim({ aksi: 'atur-pesanan', kode, data }); toast('Disimpan.');
        } }]
    });
  }

  /* ---------- pengaturan keuangan ---------- */
  function bukaPengaturan() {
    const p = H().pengaturan;
    const baris = (x, i) => `<div class="row" data-pem="${esc(x.id || '')}"><input type="text" maxlength="30" value="${esc(x.nama)}" aria-label="Nama pemegang ${i + 1}" style="flex:1;min-width:0;padding:11px 12px;border-radius:12px;border:1px solid var(--line2);background:var(--bg2);font-size:16px"><button class="btn ghost sm" type="button" data-hapus-pem>Hapus</button></div>`;
    lembar({
      judul: 'Pengaturan keuangan',
      isi: `<div class="f"><span>Pemegang uang</span><small>Orang yang memegang uang kelompok. Muncul di pilihan "Uang di" dan di Posisi uang.</small></div>
        <div class="stack" data-pem-list>${p.pemegang.map(baris).join('')}</div>
        <div class="row"><button class="btn ghost sm" type="button" data-tambah-pem>+ Tambah pemegang</button></div>
        ${field({ n: 'penerimaQris', l: 'Uang QRIS/transfer masuk ke', t: 'select', o: p.pemegang.map(x => [x.id, x.nama]), v: p.penerimaQris, ket: 'Dipakai otomatis saat mencatat pesanan web yang dibayar QRIS/transfer.' })}
        ${field({ n: 'anggota', l: 'Anggota kelompok (satu nama per baris)', t: 'textarea', v: p.anggota.join('\n'), max: 1200 })}
        ${field({ n: 'catatSejak', l: 'Pesanan web dicatat mulai hari jual', t: 'date', v: p.catatSejak, ket: 'Pesanan untuk hari jual sebelum tanggal ini dianggap sudah ada di data Excel, jadi tidak muncul di "siap dicatat".' })}`,
      saatBuka: el => {
        el.addEventListener('click', e => {
          if (e.target.matches('[data-hapus-pem]')) e.target.closest('[data-pem]').remove();
          if (e.target.matches('[data-tambah-pem]')) el.querySelector('[data-pem-list]').insertAdjacentHTML('beforeend', baris({ id: '', nama: '' }, el.querySelectorAll('[data-pem]').length));
        });
      },
      tombol: [{ label: 'Batal', cls: 'ghost' }, { label: 'Simpan', proses: 'Menyimpan…', aksi: async el => {
        const f = bacaForm(el);
        const pemegang = [...el.querySelectorAll('[data-pem]')].map(x => ({ id: x.dataset.pem, nama: x.querySelector('input').value.trim() })).filter(x => x.nama);
        await kirim({ aksi: 'pengaturan', data: { pemegang, anggota: String(f.anggota || '').split('\n').map(s => s.trim()).filter(Boolean), penerimaQris: f.penerimaQris, catatSejak: f.catatSejak } });
        toast('Pengaturan keuangan disimpan.');
      } }]
    });
  }

  /* ---------- riwayat versi ---------- */
  async function gambarVersi(box) {
    if (!box) return;
    box.innerHTML = '<section class="rk-card"><h3 style="font:700 17px/1.25 var(--f-head);margin:0">Versi tersimpan</h3><p class="rk-ket">Memuat…</p></section>';
    try {
      const { riwayat } = await api('keuangan-riwayat');
      box.innerHTML = `<section class="rk-card"><div class="rk-card-h"><h3>Versi tersimpan</h3></div>
        <p class="rk-ket">Sebelum setiap perubahan, versi lama disimpan. Pulihkan kalau ada kesalahan besar (misalnya salah hapus banyak baris). Memulihkan juga dicatat dan bisa dibatalkan dengan memulihkan versi lain.</p>
        ${riwayat.length ? `<ul class="rk-list" style="margin-top:12px">${riwayat.map(v => `<li><span>Versi ${v.rev}<small>disimpan sebelum perubahan ${esc(MA.waktu(v.t))} WIB</small></span><span class="row"><button class="btn ghost sm" type="button" data-lihat="${esc(v.key)}">Lihat</button><button class="btn sm" type="button" data-pulih="${esc(v.key)}" data-rev="${v.rev}">Pulihkan</button></span></li>`).join('')}</ul>` : '<p class="rk-kosong" style="margin-top:12px">Belum ada versi lama.</p>'}</section>`;
    } catch (err) { box.innerHTML = `<p class="galat">${esc(err.message)}</p>`; }
  }
  async function lihatVersi(key) {
    const { hasil } = await api('keuangan-versi?key=' + encodeURIComponent(key));
    const r = hasil.rekap;
    lembar({ judul: `Isi versi ${hasil.rev}`, isi: `<dl class="detail">
      <dt>Diubah</dt><dd>${esc(MA.waktu(hasil.diubah_at))} oleh ${esc(hasil.diubah_oleh || '-')}</dd>
      <dt>Baris</dt><dd>${hasil.penjualan.rows.length} penjualan, ${hasil.pengeluaran.rows.length} pengeluaran, ${hasil.iuran.rows.length} iuran</dd>
      <dt>Total Penjualan</dt><dd>${rupiah(r.penjualan)}</dd><dt>Total Pengeluaran</dt><dd>${rupiah(r.pengeluaran)}</dd>
      <dt>Saldo Kas</dt><dd>${rupiah(r.saldoKas)}</dd><dt>Laba Bersih</dt><dd>${rupiah(r.labaBersih)}</dd></dl>`,
      tombol: [{ label: 'Tutup', cls: 'ghost' }] });
  }

  /* ---------- halaman ---------- */
  let view = null, tab = 'rekap';
  function gambar() {
    if (!view || !D || MA.rute.id !== 'keuangan') return;
    const root = view.querySelector('[data-rk]');
    const webNama = webMenu ? Object.fromEntries(webMenu.map(m => [m.id, m.nama])) : null;
    CCRekap.render(root, D.hasil, {
      tab, edit: true, pesanan: D.pesanan, konst: D.konst, filter: filter[tab] || '', webNama,
      onTab: t => MA.pergi('keuangan', t),
      onRow: (t, id) => bukaForm(t, id),
      onAdd: t => bukaForm(t),
      onAksi: (a, ds) => aksi(a, ds).catch(MA.gagal),
      onFilter: v => { filter[tab] = v; gambar(); }
    });
    if (tab === 'log') {
      const box = root.querySelector('[data-versi]');
      gambarVersi(box);
      box.addEventListener('click', async e => {
        const l = e.target.closest('[data-lihat]'); if (l) return lihatVersi(l.dataset.lihat).catch(MA.gagal);
        const p = e.target.closest('[data-pulih]'); if (!p) return;
        if (!(await tanya('Pulihkan versi ini?', `Data keuangan kembali seperti versi ${esc(p.dataset.rev)}. Data sekarang tetap disimpan sebagai versi lama, jadi bisa dikembalikan lagi.`, 'Ya, pulihkan'))) return;
        try { await kirim({ aksi: 'pulihkan', key: p.dataset.pulih }); toast('Data dipulihkan.'); } catch (err) { MA.gagal(err); }
      });
    }
    if (tab === 'menu' && !webMenu) muatWebMenu().then(gambar);
  }

  MA.halaman('keuangan', {
    judul: 'Rekap keuangan',
    async render(v, sub) {
      view = v; tab = sub[0] || 'rekap';
      {
        v.innerHTML = MA.intro('keuangan', 'Pengganti Excel Data Kewirausahaan. Rumusnya sama: total, HPP, laba, saldo kas, dan rekap per tanggal dihitung otomatis. Anggota lain bisa <b>melihat</b> semua ini di CC Admin (menu Rekap Kelompok), tapi hanya kamu yang bisa mengubah.', [
          'Pilih bagian lewat tombol di bawah (Rekap, Posisi uang, Penjualan, dan seterusnya).',
          'Tambah data dengan tombol <b>+ Tambah</b>. Ubah atau hapus dengan <b>mengetuk barisnya</b>.',
          'Pesanan web masuk <b>Penjualan</b> sendiri begitu lunas atau selesai diantar di CC Admin. Yang diisi manual hanya iuran, belanja, dan penjualan di luar web.',
          'Kolom berwarna di tabel dihitung otomatis, tidak perlu diisi.',
          'Salah input? Ubah barisnya, atau pulihkan versi lama di <b>Riwayat</b>.'
        ]) + `<div class="row"><button class="btn ghost sm" type="button" data-atur-keu>Pengaturan keuangan</button><button class="btn ghost sm" type="button" data-unduh-keu>Unduh semua data (CSV)</button></div><div class="rk" data-rk></div>`;
        v.querySelector('[data-atur-keu]').addEventListener('click', () => D && bukaPengaturan());
        v.querySelector('[data-unduh-keu]').addEventListener('click', () => D && unduhCSV());
      }
      // pindah sub-bagian: pakai data yang sudah ada dulu, lalu segarkan di belakang
      if (!D || Date.now() - dimuat > 60000) { await muat(); } else muat().then(gambar).catch(() => {});
      gambar();
    }
  });

  // semua tabel dalam satu file CSV (pemisah titik koma, langsung rapi di Excel Indonesia)
  function unduhCSV() {
    const h = D.hasil, out = [];
    const cell = x => { const s = String(x == null ? '' : x); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const tab = (judul, head, rows) => { out.push([judul], head, ...rows, []); };
    tab('DATA IURAN', ['No', 'Tanggal', 'Nama', 'Keterangan', 'Jumlah', 'Untuk', 'Uang di'], h.iuran.rows.map(r => [r.no, r.tanggal, r.nama, r.keterangan, r.jumlah, r.untuk, r.uangDiNama]));
    tab('BELUM BAYAR IURAN', ['Nama', 'Keterangan', 'Jumlah', 'Untuk'], h.tagihan.rows.map(r => [r.nama, r.keterangan, r.jumlah, r.untuk]));
    tab('DATA MENU', ['Menu', 'Ukuran', 'Harga', 'HPP', 'Untung'], h.menu.rows.map(r => [r.menu, r.ukuran, r.harga, r.hpp, r.untung]));
    tab('DATA PENGELUARAN', ['No', 'Tanggal', 'Item', 'Kategori', 'Qty', 'Satuan', 'Total', 'Uang dari'], h.pengeluaran.rows.map(r => [r.no, r.tanggal, r.item, r.kategori, String(r.qty).replace('.', ','), r.satuan, r.total, r.uangDariNama]));
    tab('DATA PENJUALAN', ['No', 'Tanggal', 'Menu', 'Ukuran', 'Jumlah', 'Harga', 'Total', 'HPP', 'Laba', 'Penjual', 'Pembeli', 'Uang di', 'Kode pesanan', 'Catatan'], h.penjualan.rows.map(r => [r.no, r.tanggal, r.menu, r.ukuran, r.jumlah, r.harga, r.total, r.hpp, r.laba, r.penjual, r.pembeli, r.uangDiNama, r.kode, r.catatan]));
    const R = h.rekap;
    tab('DATA REKAP', ['Total Modal', 'Total Penjualan', 'Total Pengeluaran', 'Pindah dana', 'Saldo Kas', 'Pendapatan', 'HPP', 'Laba Kotor', 'Biaya Operasional', 'Laba Bersih'], [[R.modal, R.penjualan, R.pengeluaran, R.pindahKas, R.saldoKas, R.pendapatan, R.hpp, R.labaKotor, R.biayaOperasional, R.labaBersih]]);
    tab('DANA NETLIFY', ['Iuran Netlify Masuk', 'Biaya Netlify', 'Pindah dana', 'Saldo', 'Belum dibayar', 'Setelah lunas'], [[h.netlify.masuk, h.netlify.biaya, h.netlify.pindah, h.netlify.saldo, h.netlify.tagihan, h.netlify.setelahLunas]]);
    tab('REKAP PER TANGGAL', ['Tanggal', 'Cup Terjual', 'Pendapatan', 'HPP', 'Laba Kotor', 'Belanja'], h.perTanggal.map(r => [r.tanggal, r.cup, r.pendapatan, r.hpp, r.laba, r.belanja]));
    tab('POSISI UANG', ['Pemegang', 'Kas usaha', 'Dana Netlify', 'Total'], [...h.posisi.map(p => [p.nama, p.kas, p.netlify, p.total]), ['Belum dibayar pembeli', h.belumDibayar.total, '', h.belumDibayar.total]]);
    tab('PINDAH UANG', ['Tanggal', 'Dari', 'Dana asal', 'Ke', 'Dana tujuan', 'Jumlah', 'Keterangan'], h.pindah.rows.map(r => [r.tanggal, r.dariNama, r.dariDana, r.keNama, r.keDana, r.jumlah, r.keterangan]));
    MA.unduh(`keuangan-code-caffeine-${MA.hariIni()}.csv`, '﻿' + out.map(r => r.map(cell).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  }

  MA.keuangan = { muat: () => muat(), get data() { return D; } };
})();
