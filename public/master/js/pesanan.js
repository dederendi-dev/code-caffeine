/* Master admin: data pesanan pembeli (web + paket Challenge), tempat sampah, unduh CSV */
(function () {
  'use strict';
  const { $, $$, esc, rupiah, waktu, api, toast, tanya, lembar } = MA;
  let rows = [], sel = new Set(), mode = 'aktif', q = '', fJenis = '', fHari = '';
  const keyOf = r => r.jenis + ':' + r.id;
  const isWeb = r => r.jenis === 'web';
  const hari = r => (isWeb(r) ? r.untuk_hari : r.untuk) || 'Tanpa tanggal';
  const totalOf = r => isWeb(r) ? r.total : r.harga;
  const cupOf = r => isWeb(r) ? (r.jumlah_cup || 0) : 1;
  const batal = r => (r.status || 'baru') === 'batal';
  const lunas = r => isWeb(r) ? !!r.lunas && !batal(r) : ['lunas', 'main', 'selesai'].includes(r.status);
  const STATUS_CH = { menunggu_bayar: ['Menunggu transfer', ''], cek_admin: ['Cek transfer', 'warn'], lunas: ['Lunas, belum main', 'ok'], main: ['Sedang main', 'info'], selesai: ['Selesai main', 'ok'], batal: ['Batal', 'off'] };
  function statusOf(r) {
    if (batal(r)) return ['Batal', 'off'];
    if (r.diantar) return ['Selesai', 'ok'];
    if (r.antar_at) return [r.cara_terima === 'Diantar' ? 'Sedang diantar' : 'Siap diambil', 'info'];
    if (isWeb(r)) return r.pj || r.diterima_oleh ? ['Diproses', 'info'] : ['Belum diproses', 'warn'];
    return STATUS_CH[r.status] || [r.status, ''];
  }
  function chips(r) {
    const [t, c] = statusOf(r);
    const out = [`<span class="chip ${c}">${esc(t)}</span>`];
    if (!isWeb(r)) out.push('<span class="chip">Challenge</span>');
    if (isWeb(r) && !batal(r)) out.push(r.lunas ? '<span class="chip ok">Lunas</span>' : `<span class="chip warn">Belum bayar · ${esc(r.bayar || '')}</span>`);
    if (r.pj) out.push(`<span class="chip">PJ ${esc(r.pj)}</span>`);
    return out.join('');
  }
  const isiOf = r => isWeb(r) ? r.pesanan : `${r.menuNama} Medium · paket Challenge${r.hadiah ? ' → ' + r.hadiah : ''}`;

  function filtered() {
    const s = q.trim().toLowerCase(), digits = s.replace(/\D/g, '');
    return rows.filter(r => (mode === 'sampah' ? !!r.dihapus_at : !r.dihapus_at) && (!fJenis || r.jenis === fJenis) && (!fHari || hari(r) === fHari) &&
      (!s || String(r.nama).toLowerCase().includes(s) || String(r.kode).toLowerCase().includes(s) || (digits.length >= 3 && String(r.wa).includes(digits))))
      .sort((a, b) => mode === 'sampah' ? Date.parse(b.dihapus_at) - Date.parse(a.dihapus_at) : Date.parse(b.dibuat) - Date.parse(a.dibuat));
  }

  function detail(r) {
    const d = [
      ['Kode', r.kode], ['Jenis', isWeb(r) ? 'Pesanan web' + (r.dari_forms ? ' (data lama)' : '') : 'Paket Challenge'],
      ['Pesanan', isiOf(r)], ['Total', rupiah(totalOf(r))],
      ['Masuk', waktu(r.dibuat)], ['Untuk', `${hari(r)}${r.jam ? ', ' + r.jam : ''}`],
      ['WhatsApp', r.wa], ['Terima', r.cara_terima === 'Diantar' ? 'Diantar ke ' + r.lokasi : r.lokasi],
      ['Bayar', isWeb(r) ? r.bayar : `${r.bayar_ke ? r.bayar_ke.jenis : ''} (paket)`],
      ['Status', statusOf(r)[0] + (lunas(r) ? ', lunas' : '')], ['Penanggung jawab', r.pj || r.diterima_oleh],
      isWeb(r) && r.potongan_stamp ? ['Tukar stamp', `${r.stamp_gratis} gratis (−${rupiah(r.potongan_stamp)})`] : null,
      isWeb(r) && r.potongan_voucher ? ['Voucher', '−' + rupiah(r.potongan_voucher)] : null,
      !isWeb(r) && r.hadiah ? ['Hadiah', `${r.hadiah} (skor ${r.skor})`] : null,
      ['Pernah beli', r.pernah_beli], ['Tahu dari', r.sumber], ['Catatan', r.catatan],
      r.alasan_batal ? ['Alasan batal', r.alasan_batal] : null,
      r.dihapus_at ? ['Dihapus', `${waktu(r.dihapus_at)} oleh ${r.dihapus_oleh}`] : null
    ].filter(x => x && x[1]);
    const riw = (r.riwayat || []).map(x => `<li>${esc(waktu(x.t))} · ${esc(x.ev)}${x.oleh ? ' · <b>' + esc(x.oleh) + '</b>' : ''}</li>`).join('');
    lembar({
      judul: r.nama,
      isi: `<div class="chips">${chips(r)}</div><dl class="detail">${d.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
        ${riw ? `<div><p style="font-weight:650;font-size:14px">Riwayat</p><ul style="margin:6px 0 0;padding-left:18px;font-size:13.5px;color:var(--ink2);display:grid;gap:3px">${riw}</ul></div>` : ''}`,
      tombol: [{ label: 'Tutup', cls: 'ghost' }]
    });
  }

  function render(view) {
    const list = filtered(), aktif = list.filter(r => !batal(r));
    [...sel].forEach(k => { if (!list.some(r => keyOf(r) === k)) sel.delete(k); });
    const days = [...new Set(rows.filter(r => mode === 'sampah' ? r.dihapus_at : !r.dihapus_at).map(hari))];
    const nSampah = rows.filter(r => r.dihapus_at).length;
    view.querySelector('[data-p-seg]').innerHTML = `<button type="button" data-mode="aktif" aria-selected="${mode === 'aktif'}">Pesanan</button><button type="button" data-mode="sampah" aria-selected="${mode === 'sampah'}">Sampah${nSampah ? ` (${nSampah})` : ''}</button>`;
    view.querySelector('[data-p-sum]').hidden = mode === 'sampah';
    view.querySelector('[data-p-sum]').innerHTML = `<div><b class="num">${aktif.length}</b><span>Pesanan (tanpa batal)</span></div><div><b class="num">${aktif.reduce((a, r) => a + cupOf(r), 0)}</b><span>Cup</span></div>
      <div><b class="num">${rupiah(aktif.filter(lunas).reduce((a, r) => a + totalOf(r), 0))}</b><span>Sudah lunas</span></div><div><b class="num">${rupiah(aktif.filter(r => !lunas(r) && (isWeb(r) || r.status === 'cek_admin')).reduce((a, r) => a + totalOf(r), 0))}</b><span>Belum lunas</span></div>`;
    const hs = view.querySelector('[data-p-hari]');
    hs.innerHTML = '<option value="">Semua hari</option>' + days.map(d => `<option value="${esc(d)}"${d === fHari ? ' selected' : ''}>${esc(d)}</option>`).join('');
    if (!days.includes(fHari)) fHari = '';
    const n = sel.size;
    view.querySelector('[data-p-sel]').innerHTML = `<label><input type="checkbox" data-all${list.length && n === list.length ? ' checked' : ''}> <span>${n ? n + ' dipilih' : 'Pilih semua'}</span></label>
      <div class="row">${mode === 'aktif' ? `<button class="btn warn sm" type="button" data-bulk="hapus"${n ? '' : ' disabled'}>Pindahkan ke sampah</button>`
        : `<button class="btn ghost sm" type="button" data-bulk="pulihkan"${n ? '' : ' disabled'}>Pulihkan</button><button class="btn warn sm" type="button" data-bulk="hapus-permanen"${n ? '' : ' disabled'}>Hapus permanen</button>`}</div>`;
    const all = view.querySelector('[data-all]'); if (all) all.indeterminate = n > 0 && n < list.length;
    view.querySelector('[data-p-list]').innerHTML = list.length ? list.map(r => `<div class="it pilih">
        <input type="checkbox" data-sel value="${esc(keyOf(r))}"${sel.has(keyOf(r)) ? ' checked' : ''} aria-label="Pilih ${esc(r.nama)} ${esc(r.kode)}">
        <button type="button" data-buka="${esc(keyOf(r))}" style="all:unset;cursor:pointer;display:grid;gap:6px;min-width:0">
          <span class="r1"><h3>${esc(r.nama)}</h3><b class="num">${esc(rupiah(totalOf(r)))}</b></span>
          <p>${esc(isiOf(r))}</p>
          <span class="chips">${chips(r)}</span>
          <span class="meta num">${esc(r.kode)} · ${esc(hari(r))} · masuk ${esc(waktu(r.dibuat))}</span>
        </button></div>`).join('') : `<p class="empty">${mode === 'sampah' ? 'Tempat sampah kosong.' : 'Belum ada pesanan yang cocok.'}</p>`;
  }

  async function muat(view) {
    const d = await api('data');
    rows = [...d.web.map(r => ({ ...r, jenis: 'web' })), ...d.challenge.map(r => ({ ...r, jenis: 'challenge', id: r.kode }))];
    render(view);
  }

  function csv() {
    const list = filtered();
    if (!list.length) return toast('Tidak ada data untuk diunduh');
    const H = ['Jenis', 'Kode', 'Masuk', 'Untuk hari', 'Jam', 'Nama', 'WhatsApp', 'Pesanan', 'Cup', 'Total', 'Bayar', 'Status', 'Lunas', 'Diantar', 'Penanggung jawab', 'Cara terima', 'Lokasi', 'Catatan', 'Pernah beli', 'Tahu dari'];
    const v = r => [isWeb(r) ? 'Web' : 'Challenge', r.kode, waktu(r.dibuat), hari(r), r.jam, r.nama, r.wa, isiOf(r), cupOf(r), totalOf(r),
      isWeb(r) ? r.bayar : 'DANA', statusOf(r)[0], lunas(r) ? 'Ya' : 'Tidak', r.diantar ? 'Ya' : 'Tidak', r.pj || '', r.cara_terima, r.lokasi, r.catatan, r.pernah_beli, r.sumber];
    const cell = x => { const s = String(x == null ? '' : x); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    MA.unduh(`pesanan-code-caffeine-${MA.hariIni()}.csv`, '﻿' + [H, ...list.map(v)].map(r => r.map(cell).join(';')).join('\r\n'), 'text/csv;charset=utf-8');
  }

  const TANYA = {
    hapus: n => ['Pindahkan ke sampah?', `${n} pesanan dipindah ke sampah. Pesanan ini hilang dari CC Admin dan tidak dihitung, tapi bisa dipulihkan dari Sampah.`, 'Ya, pindahkan', 'warn'],
    pulihkan: n => ['Pulihkan?', `${n} pesanan kembali tampil di CC Admin.`, 'Ya, pulihkan', ''],
    'hapus-permanen': n => ['Hapus permanen?', `${n} pesanan dihapus selamanya. Ini tidak bisa dibatalkan.`, 'Ya, hapus permanen', 'danger']
  };

  MA.halaman('pesanan', {
    judul: 'Pesanan',
    async render(view) {
      view.innerHTML = MA.intro('pesanan', 'Semua data pembeli dari web dan paket Caffeine Challenge. Untuk menerima, menandai lunas, dan mengantar, pakai <b>CC Admin</b>. Di sini untuk melihat semua data, mengunduh CSV untuk laporan, dan membuang pesanan uji.', [
        'Ketuk pesanan untuk melihat detail lengkap dan riwayatnya.',
        'Pesanan uji: centang, lalu <b>Pindahkan ke sampah</b>. Data di sampah tidak tampil di CC Admin dan tidak dihitung.',
        '<b>Unduh CSV</b> mengikuti filter yang sedang dipakai, bisa langsung dibuka di Excel.'
      ]) + `<div class="seg" role="tablist" data-p-seg></div>
        <div class="sum" data-p-sum></div>
        <div class="tools"><input type="search" placeholder="Cari nama, nomor WA, atau kode" aria-label="Cari" data-p-q value="${esc(q)}">
          <select aria-label="Jenis pesanan" data-p-jenis><option value="">Semua jenis</option><option value="web">Pesanan web</option><option value="challenge">Paket Challenge</option></select>
          <select aria-label="Hari jual" data-p-hari></select>
          <button class="btn ghost" type="button" data-p-csv>Unduh CSV</button></div>
        <div class="selbar" data-p-sel></div>
        <div class="list" data-p-list><p class="loading">Memuat…</p></div>`;
      view.querySelector('[data-p-jenis]').value = fJenis;
      view.querySelector('[data-p-q]').addEventListener('input', e => { q = e.target.value; render(view); });
      view.querySelector('[data-p-jenis]').addEventListener('change', e => { fJenis = e.target.value; render(view); });
      view.querySelector('[data-p-hari]').addEventListener('change', e => { fHari = e.target.value; render(view); });
      view.querySelector('[data-p-csv]').addEventListener('click', csv);
      view.addEventListener('click', async e => {
        const m = e.target.closest('[data-mode]'); if (m) { mode = m.dataset.mode; sel.clear(); render(view); return; }
        const b = e.target.closest('[data-buka]'); if (b) { const r = rows.find(x => keyOf(x) === b.dataset.buka); if (r) detail(r); return; }
        const k = e.target.closest('[data-bulk]');
        if (k) {
          const aksi = k.dataset.bulk, [j, t, ya, cls] = TANYA[aksi](sel.size);
          if (!(await tanya(j, t, ya, cls))) return;
          const items = [...sel].map(x => { const i = x.indexOf(':'); return { jenis: x.slice(0, i), id: x.slice(i + 1) }; });
          try {
            const r = await api(aksi, { items });
            sel.clear();
            toast({ hapus: `${r.jumlah} pesanan dipindah ke sampah`, pulihkan: `${r.jumlah} pesanan dipulihkan`, 'hapus-permanen': `${r.jumlah} pesanan dihapus permanen` }[aksi]);
            await muat(view);
          } catch (err) { MA.gagal(err); }
        }
      });
      view.addEventListener('change', e => {
        if (e.target.matches('[data-sel]')) { e.target.checked ? sel.add(e.target.value) : sel.delete(e.target.value); render(view); }
        if (e.target.matches('[data-all]')) { sel = e.target.checked ? new Set(filtered().map(keyOf)) : new Set(); render(view); }
      });
      await muat(view);
    }
  });
})();
