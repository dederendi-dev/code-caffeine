/* Master admin: pengaturan web (menu & harga, jadwal, pembayaran & QRIS, kontak & pengumuman, teks halaman).
   Semua halaman ini memakai satu salinan pengaturan (cfg) dan satu tombol Simpan di bar bawah.
   Disimpan ke server (Netlify Blobs) lalu web memakai pengaturan baru dalam sekitar satu menit, tanpa deploy. */
(function () {
  'use strict';
  const { $, $$, esc, rupiah, waktu, api, toast, tanya, field } = MA;
  let cfg = null, saved = '', diubah = null;
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const pad = n => String(n).padStart(2, '0');

  /* ---------- status PO (logika sama dengan web: public/assets/js/app.js) ---------- */
  const DAY = 86400000;
  const toMin = hhmm => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return h * 60 + m; };
  const parseWIB = s => { const [d, t = '00:00'] = String(s).split(' '); const [y, m, dd] = d.split('-').map(Number); const [h, mi] = t.split(':').map(Number); return Date.UTC(y, m - 1, dd, h, mi); };
  const fmtWIB = ms => { const d = new Date(ms); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`; };
  const kapan = (ms, now) => { const d = new Date(ms); const sama = Math.floor(ms / DAY) === Math.floor(now / DAY); return `${sama ? 'hari ini' : HARI[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + BULAN[d.getUTCMonth()].slice(0, 3)} pukul ${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())}`; };
  const tglPanjang = ms => { const d = new Date(ms); return `${HARI[d.getUTCDay()]}, ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
  function events(C, now) {
    const today = now - now % DAY, list = [];
    for (let i = -1; i < 15; i++) {
      const d = today + i * DAY;
      if (!(C.hariJual || []).includes(new Date(d).getUTCDay())) continue;
      list.push({ day: d, buka: d - DAY + toMin(C.preorder.buka) * 60000, tutup: d - DAY + toMin(C.preorder.tutup) * 60000, mulai: d + toMin(C.serahTerima.mulai) * 60000, selesai: d + toMin(C.serahTerima.selesai) * 60000, rutin: true });
    }
    (C.jadwalKhusus || []).forEach((k, i) => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(k.tanggal || '') || !/ \d{2}:\d{2}$/.test(k.poBuka || '') || !/ \d{2}:\d{2}$/.test(k.poTutup || '')) return;
      const d = parseWIB(k.tanggal);
      list.push({ day: d, buka: parseWIB(k.poBuka), tutup: parseWIB(k.poTutup), mulai: d + toMin(k.serahTerima.mulai) * 60000, selesai: d + toMin(k.serahTerima.selesai) * 60000, idx: i });
    });
    return list.filter(e => e.selesai > now - DAY).sort((a, b) => a.day - b.day);
  }
  MA.poStatus = C => {
    const now = Date.now() + 7 * 3600000, ev = events(C, now);
    const open = ev.find(e => now >= e.buka && now < e.tutup);
    if (open) return { buka: true, judul: 'Buka', ket: `Untuk ${tglPanjang(open.day)}, ditutup ${kapan(open.tutup, now)}` };
    const jual = ev.find(e => now >= e.tutup && now < e.selesai && Math.floor(e.day / DAY) === Math.floor(now / DAY));
    if (jual) return { buka: false, judul: 'Tutup, hari jual', ket: `Antar ${pad(new Date(jual.mulai).getUTCHours())}.${pad(new Date(jual.mulai).getUTCMinutes())}–${pad(new Date(jual.selesai).getUTCHours())}.${pad(new Date(jual.selesai).getUTCMinutes())}` };
    const next = ev.find(e => now < e.buka);
    if (next) return { buka: false, judul: 'Tutup', ket: `Buka lagi ${kapan(next.buka, now)}` };
    return { buka: false, judul: 'Tutup', ket: 'Belum ada jadwal berikutnya' };
  };

  /* ---------- simpan ---------- */
  const dirty = () => cfg && JSON.stringify(cfg) !== saved;
  function syncSavebar() {
    const bar = $('[data-savebar]');
    bar.hidden = !dirty();
    if (!dirty()) $('[data-saveerr]').hidden = true;
  }
  addEventListener('beforeunload', e => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });
  async function muat() { if (cfg) return; const d = await api('katalog'); setCfg(d.config, d.diubah); }
  function setCfg(c, d) {
    cfg = c; cfg.statusManual = cfg.statusManual || null; cfg.teks = cfg.teks || {}; saved = JSON.stringify(cfg); diubah = d;
    syncSavebar();
  }
  document.addEventListener('DOMContentLoaded', () => {
    $('[data-undo]').addEventListener('click', () => { setCfg(JSON.parse(saved), diubah); MA.tampil(); });
    $('[data-save]').addEventListener('click', async e => {
      const b = e.currentTarget; b.disabled = true; b.textContent = 'Menyimpan…';
      $('[data-saveerr]').hidden = true;
      try {
        const r = await api('katalog', { config: cfg });
        setCfg(r.config, r.diubah);
        toast('Tersimpan. Web memakai pengaturan baru dalam sekitar satu menit.');
        MA.tampil();
      } catch (err) {
        if (err.status === 401) MA.gagal(err);
        else { $('[data-saveerr]').textContent = err.message; $('[data-saveerr]').hidden = false; }
      } finally { b.disabled = false; b.textContent = 'Simpan perubahan'; }
    });
  });

  // isian terhubung ke cfg lewat data-f="jalur.ke.nilai"
  const getPath = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  function setPath(o, p, val) {
    const ks = p.split('.'); let a = o;
    ks.slice(0, -1).forEach((k, i) => { if (a[k] == null) a[k] = /^\d+$/.test(ks[i + 1]) ? [] : {}; a = a[k]; });
    a[ks[ks.length - 1]] = val;
  }
  const toInput = (t, v) => t === 'csv' ? (v || []).join(', ') : t === 'dt' ? String(v || '').replace(' ', 'T') : t === 'wa' ? (v ? '0' + String(v).replace(/^62/, '') : '') : (v == null ? '' : v);
  const fromInput = (t, el) => t === 'num' ? (el.value === '' ? null : Number(String(el.value).replace(/\D/g, ''))) : t === 'bool' ? el.checked : t === 'csv' ? el.value.split(',').map(s => s.trim()).filter(Boolean) : t === 'dt' ? el.value.replace('T', ' ') : el.value;
  function isi(root) {
    $$('[data-f]', root).forEach(el => {
      const t = el.dataset.t || 'text', v = getPath(cfg, el.dataset.f);
      if (t === 'bool') el.checked = el.dataset.f.endsWith('.aktif') ? v !== false : !!v;
      else if (t === 'num') el.value = v == null ? '' : Number(v).toLocaleString('id-ID');
      else el.value = toInput(t, v);
    });
  }
  document.addEventListener('input', e => {
    const el = e.target;
    if (!el.matches || !el.matches('[data-f]') || !cfg) return;
    const t = el.dataset.t || 'text';
    if (t === 'num') { const d = el.value.replace(/\D/g, ''); el.value = d ? Number(d).toLocaleString('id-ID') : ''; }
    if (el.dataset.f.startsWith('statusManual.') && !cfg.statusManual) cfg.statusManual = { judul: '', pesan: '' };
    setPath(cfg, el.dataset.f, fromInput(t, el));
    if (el.dataset.f.endsWith('.andalan') && el.checked) cfg.menu.forEach((m, i) => { if (`menu.${i}.andalan` !== el.dataset.f) m.andalan = false; });
    syncSavebar();
    if (el.dataset.ulang) el.dispatchEvent(new CustomEvent('cfg-ulang', { bubbles: true }));
  });
  document.addEventListener('change', e => { if (e.target.matches && e.target.matches('[data-f]') && e.target.type !== 'text') e.target.dispatchEvent(new Event('input', { bubbles: true })); });
  const inp = (label, f, extra = '', t = '') => `<label class="f">${label}<input ${t ? `data-t="${t}" ` : ''}data-f="${f}" ${extra}></label>`;
  const catatanSimpan = '<p class="muted" style="font-size:13px">Perubahan di halaman ini baru tampil di web setelah kamu menekan <b>Simpan perubahan</b> di bar bawah.</p>';

  /* ================= MENU & HARGA ================= */
  let fotoIdx = -1;
  function renderMenu(view) {
    const box = view.querySelector('[data-menu]');
    box.innerHTML = cfg.menu.map((m, i) => `<section class="card${m.aktif === false ? ' off' : ''}" data-idx="${i}"><div class="mcard${m.aktif === false ? ' off' : ''}">
        <div><div class="thumb${m.foto ? '' : ' kosong'}"><img src="${esc(m.foto || '/assets/img/logo-ikon.svg')}" alt=""></div>
          <button class="btn ghost sm fotobtn" type="button" data-foto="${i}">${m.foto ? 'Ganti foto' : 'Pasang foto'}</button></div>
        <div class="stack">
          ${inp('Nama menu', `menu.${i}.nama`, 'type="text" maxlength="40"')}
          <label class="f">Deskripsi<textarea maxlength="200" data-f="menu.${i}.deskripsi"></textarea></label>
          <div class="grid3">${inp('Small', `menu.${i}.harga.S`, 'type="text" inputmode="numeric"', 'num')}${inp('Medium', `menu.${i}.harga.M`, 'type="text" inputmode="numeric"', 'num')}${inp('Large', `menu.${i}.harga.L`, 'type="text" inputmode="numeric"', 'num')}</div>
          <div class="stack" style="gap:8px">
            <label class="cek"><input type="checkbox" data-t="bool" data-f="menu.${i}.aktif" data-ulang="1"> Tampil di web</label>
            <label class="cek"><input type="checkbox" data-t="bool" data-f="menu.${i}.habis"> Habis (tampil, tapi tidak bisa dipesan)</label>
            <label class="cek"><input type="checkbox" data-t="bool" data-f="menu.${i}.andalan" data-ulang="1"> Menu andalan (hanya satu)</label>
          </div>
          <div class="row"><button class="btn ghost sm" type="button" data-move="-1" data-i="${i}"${i === 0 ? ' disabled' : ''}>Naik</button>
            <button class="btn ghost sm" type="button" data-move="1" data-i="${i}"${i === cfg.menu.length - 1 ? ' disabled' : ''}>Turun</button>
            <button class="btn warn sm" type="button" data-delmenu="${i}">Hapus menu</button></div>
        </div></div></section>`).join('');
    isi(box);
  }
  async function bacaGambar(file) {
    const url = URL.createObjectURL(file);
    try { const img = new Image(); img.decoding = 'async'; img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
  }
  function pangkas(img) {
    const W = img.naturalWidth, H = img.naturalHeight, s = Math.min(1, 1600 / Math.max(W, H));
    const c = document.createElement('canvas'); c.width = Math.round(W * s); c.height = Math.round(H * s);
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let t = c.height, b = -1, l = c.width, r = -1, transparan = false;
    for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) {
      const a = d[(y * c.width + i) * 4 + 3];
      if (a < 250) transparan = true;
      if (a > 12) { if (y < t) t = y; if (y > b) b = y; if (i < l) l = i; if (i > r) r = i; }
    }
    if (b < 0) return { canvas: c, transparan };
    const out = document.createElement('canvas'); out.width = r - l + 1; out.height = b - t + 1;
    out.getContext('2d').drawImage(c, l, t, out.width, out.height, 0, 0, out.width, out.height);
    return { canvas: out, transparan };
  }
  function ukurUlang(src, tinggi) {
    const s = Math.min(1, tinggi / src.height), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(src.width * s)); c.height = Math.max(1, Math.round(src.height * s));
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, c.width, c.height);
    return new Promise(res => c.toBlob(b => { if (b && b.type === 'image/webp') res(b); else c.toBlob(p => res(p), 'image/png'); }, 'image/webp', 0.88));
  }
  MA.halaman('menu', {
    judul: 'Menu & harga',
    async render(view) {
      await muat();
      view.innerHTML = MA.intro('menu', 'Menu yang tampil di web: nama, deskripsi, harga Small/Medium/Large, foto, dan urutan. Harga di sini yang dipakai web dan server untuk menghitung total pesanan.', [
        'Ubah isian, lalu tekan <b>Simpan perubahan</b> di bar bawah. Web berubah sekitar satu menit kemudian.',
        'Stok habis hari ini: centang <b>Habis</b>. Menu tetap tampil tapi tidak bisa dipesan.',
        'Foto: pakai PNG berlatar transparan supaya rapi. Foto dipangkas dan dikecilkan otomatis.',
        'Pesanan yang sudah masuk tetap memakai harga lama. Kalau harga jual berubah, ubah juga <a href="#/keuangan/menu">Menu & HPP di Rekap keuangan</a>.'
      ]) + `<div class="stack" data-menu></div>
        <div class="row"><button class="btn ghost" type="button" data-addmenu>+ Tambah menu</button></div>${catatanSimpan}
        <input type="file" accept="image/png,image/webp,image/jpeg" data-file hidden>`;
      renderMenu(view);
      view.addEventListener('cfg-ulang', () => renderMenu(view));
      view.querySelector('[data-addmenu]').addEventListener('click', () => {
        cfg.menu.push({ id: '', nama: 'Menu baru', deskripsi: '', harga: { S: 10000, M: 12000, L: 14000 }, andalan: false, aktif: false, habis: false });
        renderMenu(view); syncSavebar();
        const last = view.querySelector(`[data-idx="${cfg.menu.length - 1}"] input[type=text]`); last.focus(); last.select();
        toast('Menu baru disembunyikan dulu. Pasang foto, lalu centang "Tampil di web".', 5000);
      });
      view.querySelector('[data-menu]').addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.dataset.move) { const i = Number(b.dataset.i), j = i + Number(b.dataset.move); [cfg.menu[i], cfg.menu[j]] = [cfg.menu[j], cfg.menu[i]]; renderMenu(view); syncSavebar(); return; }
        if (b.dataset.delmenu != null) {
          const i = Number(b.dataset.delmenu);
          if (!(await tanya('Hapus menu?', `Hapus ${esc(cfg.menu[i].nama)} dari daftar menu? Kalau cuma sementara, lebih baik hilangkan centang "Tampil di web".`, 'Ya, hapus', 'danger'))) return;
          cfg.menu.splice(i, 1); renderMenu(view); syncSavebar(); return;
        }
        if (b.dataset.foto != null) { fotoIdx = Number(b.dataset.foto); view.querySelector('[data-file]').value = ''; view.querySelector('[data-file]').click(); }
      });
      view.querySelector('[data-file]').addEventListener('change', async e => {
        const file = e.target.files[0], i = fotoIdx;
        if (!file || i < 0 || !cfg.menu[i]) return;
        const btn = view.querySelector(`[data-foto="${i}"]`); btn.disabled = true; btn.textContent = 'Memproses…';
        try {
          const { canvas, transparan } = pangkas(await bacaGambar(file));
          const kecil = await ukurUlang(canvas, 760), besar = await ukurUlang(canvas, 1200);
          if (kecil.size > 2.5 * 1024 * 1024 || besar.size > 2.5 * 1024 * 1024) throw new Error('Foto terlalu besar setelah diproses. Coba foto lain.');
          btn.textContent = 'Mengunggah…';
          const a = await api('foto', null, kecil), bg = await api('foto', null, besar);
          cfg.menu[i].foto = a.url; cfg.menu[i].fotoBesar = bg.url;
          renderMenu(view); syncSavebar();
          toast(transparan ? 'Foto terpasang. Tekan Simpan perubahan supaya tampil di web.' : 'Foto terpasang, tapi latarnya tidak transparan, jadi terlihat kotak di web. Lebih rapi pakai PNG latar transparan.', 5000);
        } catch (err) { toast(err.message || 'Foto tidak bisa dibaca. Pakai PNG, WebP, atau JPG.', 5000); btn.disabled = false; btn.textContent = cfg.menu[i].foto ? 'Ganti foto' : 'Pasang foto'; }
      });
    }
  });

  /* ================= JADWAL ================= */
  function statusHari(k, now) {
    try {
      const b = parseWIB(k.poBuka), t = parseWIB(k.poTutup), d = parseWIB(k.tanggal), sel = d + toMin(k.serahTerima.selesai) * 60000;
      if (!(b < t)) return ['PO dibuka harus sebelum ditutup', 'off'];
      return now >= sel ? ['Sudah lewat', ''] : now >= b && now < t ? ['PO sedang buka', 'ok'] : now < b ? ['Akan dibuka', 'info'] : ['PO tutup, hari jual', 'warn'];
    } catch (e) { return ['Belum lengkap', 'off']; }
  }
  // perbarui status, judul, dan tombol tanpa menggambar ulang isian (supaya kursor tidak hilang saat mengetik)
  function infoJadwal(view) {
    const now = Date.now() + 7 * 3600000, s = MA.poStatus(cfg);
    view.querySelector('[data-j-status]').innerHTML = `<div class="st ${s.buka ? 'on' : ''}" style="flex-direction:row;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><span style="font-size:14px;color:var(--ink)">Pre-order sekarang${dirty() ? ' (jika disimpan)' : ''}</span><b>${esc(s.judul)}</b><small style="flex-basis:100%">${esc(s.ket)}</small></div>`;
    (cfg.jadwalKhusus || []).forEach((k, i) => {
      const card = view.querySelector(`[data-k="${i}"]`); if (!card) return;
      const st = statusHari(k, now);
      card.querySelector('[data-k-judul]').textContent = /^\d{4}-\d{2}-\d{2}$/.test(k.tanggal || '') ? tglPanjang(parseWIB(k.tanggal)) : 'Hari jual baru';
      const c = card.querySelector('[data-k-chip]'); c.textContent = st[0]; c.className = 'chip ' + st[1];
      card.querySelector('[data-tutup-po]').hidden = st[0] !== 'PO sedang buka';
    });
  }
  function renderJadwal(view) {
    const now = Date.now() + 7 * 3600000;
    const s = MA.poStatus(cfg);
    view.querySelector('[data-j-status]').innerHTML = `<div class="st ${s.buka ? 'on' : ''}" style="flex-direction:row;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap"><span style="font-size:14px;color:var(--ink)">Pre-order sekarang${dirty() ? ' (jika disimpan)' : ''}</span><b>${esc(s.judul)}</b><small style="flex-basis:100%">${esc(s.ket)}</small></div>`;
    const list = cfg.jadwalKhusus || [];
    view.querySelector('[data-khusus]').innerHTML = list.map((k, i) => {
      const st = statusHari(k, now);
      const bisaTutup = st[0] === 'PO sedang buka';
      return `<section class="card" data-k="${i}"><div class="card-h"><h2 data-k-judul></h2><span class="chip ${st[1]}" data-k-chip>${st[0]}</span></div>
        <div class="stack" style="margin-top:12px">
          ${inp('Tanggal jual (minuman diantar)', `jadwalKhusus.${i}.tanggal`, 'type="date" data-ulang="1"')}
          ${inp('Pre-order dibuka', `jadwalKhusus.${i}.poBuka`, 'type="datetime-local" data-ulang="1"', 'dt')}
          ${inp('Pre-order ditutup', `jadwalKhusus.${i}.poTutup`, 'type="datetime-local" data-ulang="1"', 'dt')}
          <div class="grid2">${inp('Antar mulai', `jadwalKhusus.${i}.serahTerima.mulai`, 'type="time"')}${inp('Antar selesai', `jadwalKhusus.${i}.serahTerima.selesai`, 'type="time"')}</div>
          <label class="f">Pilihan jam untuk pembeli (pisahkan dengan koma)<input type="text" data-t="csv" data-f="jadwalKhusus.${i}.slot" placeholder="16.00–17.00, 17.00–18.00"></label>
          <div class="row"><button class="btn sm" type="button" data-tutup-po="${i}"${bisaTutup ? '' : ' hidden'}>Tutup PO sekarang</button><button class="btn warn sm" type="button" data-delkhusus="${i}">Hapus hari jual ini</button></div>
        </div></section>`;
    }).join('') || '<p class="empty">Belum ada hari jual khusus. Tekan Tambah hari jual.</p>';
    view.querySelector('[data-days]').innerHTML = [1, 2, 3, 4, 5, 6, 0].map(d => `<label><input type="checkbox" value="${d}" data-day${(cfg.hariJual || []).includes(d) ? ' checked' : ''}> ${HARI[d]}</label>`).join('');
    isi(view);
    infoJadwal(view);
  }
  MA.halaman('jadwal', {
    judul: 'Jadwal jualan',
    async render(view) {
      await muat();
      view.innerHTML = MA.intro('jadwal', 'Kapan pembeli bisa pesan (pre-order) dan kapan minumannya diantar. Di luar waktu pre-order, form pesan di web terkunci otomatis.', [
        'Hari jual baru: tekan <b>+ Tambah hari jual</b>. Isinya sudah terisi contoh (PO dibuka sekarang, ditutup jam 12.00 di hari jual, antar 16.00–18.00), tinggal disesuaikan.',
        'Tutup PO lebih cepat: tekan <b>Tutup PO sekarang</b>.',
        'Setelah selesai mengubah, tekan <b>Simpan perubahan</b> di bar bawah. Cek kotak status di atas.',
        'Hari jual yang sudah lewat boleh dihapus, tidak memengaruhi pesanan yang sudah masuk.'
      ]) + `<div data-j-status></div>
        <section class="grup"><h3>Hari jual khusus</h3><div class="stack" data-khusus></div></section>
        <div class="row"><button class="btn" type="button" data-addkhusus>+ Tambah hari jual</button><button class="btn ghost" type="button" data-hapus-lewat>Hapus yang sudah lewat</button></div>
        <details class="card"><summary style="cursor:pointer;font:700 16px/1.3 var(--f-head)">Jadwal rutin mingguan (sekarang ${cfg.hariJual && cfg.hariJual.length ? 'aktif' : 'tidak dipakai'})</summary>
          <p class="ket" style="margin-top:8px">Hari jual yang berulang setiap minggu. Pre-order dibuka sehari sebelumnya. Kosongkan semua hari kalau jualan hanya mengikuti hari jual khusus.</p>
          <div class="pilihan" data-days style="margin-top:12px"></div>
          <div class="grid2" style="margin-top:12px">${inp('PO dibuka (H-1)', 'preorder.buka', 'type="time"')}${inp('PO ditutup (H-1)', 'preorder.tutup', 'type="time"')}${inp('Antar mulai', 'serahTerima.mulai', 'type="time"')}${inp('Antar selesai', 'serahTerima.selesai', 'type="time"')}</div>
          <label class="f" style="margin-top:12px">Pilihan jam (pisahkan dengan koma)<input type="text" data-t="csv" data-f="slotSerahTerima"></label></details>${catatanSimpan}`;
      renderJadwal(view);
      view.addEventListener('cfg-ulang', () => infoJadwal(view));
      view.addEventListener('input', () => setTimeout(() => infoJadwal(view)));
      view.querySelector('[data-days]').addEventListener('change', () => { cfg.hariJual = $$('[data-day]', view).filter(x => x.checked).map(x => Number(x.value)).sort(); syncSavebar(); infoJadwal(view); });
      view.querySelector('[data-addkhusus]').addEventListener('click', () => {
        const now = Date.now() + 7 * 3600000, d = new Date(now);
        const besok = new Date(now + DAY);
        const jual = d.getUTCHours() < 10 ? d : besok;          // pagi: jual hari ini, siang/sore: besok
        const tgl = x => `${x.getUTCFullYear()}-${pad(x.getUTCMonth() + 1)}-${pad(x.getUTCDate())}`;
        cfg.jadwalKhusus = [...(cfg.jadwalKhusus || []), { tanggal: tgl(jual), poBuka: fmtWIB(now - now % 60000), poTutup: `${tgl(jual)} 12:00`, serahTerima: { mulai: '16:00', selesai: '18:00' }, slot: ['16.00–17.00', '17.00–18.00'] }];
        syncSavebar(); renderJadwal(view);
        view.querySelector(`[data-k="${cfg.jadwalKhusus.length - 1}"]`).scrollIntoView({ behavior: 'smooth', block: 'center' });
        toast('Hari jual ditambahkan. Cek isinya, lalu tekan Simpan perubahan.', 4000);
      });
      view.querySelector('[data-hapus-lewat]').addEventListener('click', () => {
        const now = Date.now() + 7 * 3600000, sebelum = (cfg.jadwalKhusus || []).length;
        cfg.jadwalKhusus = (cfg.jadwalKhusus || []).filter(k => { try { return parseWIB(k.tanggal) + toMin(k.serahTerima.selesai) * 60000 > now; } catch (e) { return true; } });
        const n = sebelum - cfg.jadwalKhusus.length;
        syncSavebar(); renderJadwal(view);
        toast(n ? `${n} hari jual yang sudah lewat dihapus. Tekan Simpan perubahan.` : 'Tidak ada hari jual yang sudah lewat.');
      });
      view.querySelector('[data-khusus]').addEventListener('click', async e => {
        const t = e.target.closest('[data-tutup-po]');
        if (t) {
          const i = Number(t.dataset.tutupPo), now = Date.now() + 7 * 3600000;
          cfg.jadwalKhusus[i].poTutup = fmtWIB(now - now % 60000);
          syncSavebar(); renderJadwal(view);
          toast('PO ditutup mulai sekarang. Tekan Simpan perubahan supaya berlaku di web.', 4500);
          return;
        }
        const d = e.target.closest('[data-delkhusus]');
        if (d) {
          if (!(await tanya('Hapus hari jual?', 'Hari jual ini dihapus dari jadwal. Pesanan yang sudah masuk tidak terhapus.', 'Ya, hapus', 'danger'))) return;
          cfg.jadwalKhusus.splice(Number(d.dataset.delkhusus), 1); syncSavebar(); renderJadwal(view);
        }
      });
    }
  });

  /* ================= PEMBAYARAN & QRIS ================= */
  function renderBayar(view) {
    view.querySelector('[data-bayar]').innerHTML = (cfg.pembayaran || []).map((b, i) => `<section class="card"><div class="stack">
        <div class="grid2">${inp('Jenis', `pembayaran.${i}.jenis`, 'type="text" maxlength="24" placeholder="DANA"')}${inp('Nomor', `pembayaran.${i}.nomor`, 'type="text" maxlength="32"')}</div>
        ${inp('Atas nama', `pembayaran.${i}.atasNama`, 'type="text" maxlength="60"')}
        <div class="row"><button class="btn warn sm" type="button" data-delbayar="${i}">Hapus tujuan ini</button></div></div></section>`).join('')
      || '<p class="galat">Belum ada tujuan transfer: pembelian paket Challenge lewat transfer ditutup sampai ada yang diisi.</p>';
    isi(view);
  }
  MA.halaman('bayar', {
    judul: 'Pembayaran & QRIS',
    async render(view) {
      await muat();
      view.innerHTML = MA.intro('bayar', 'Cara pembeli membayar. QRIS: nominal otomatis terisi sesuai total pesanan. Tujuan transfer: ditampilkan ke pembeli paket Challenge dan di pesan WA untuk pembeli yang memilih transfer.', [
        'Ganti kode QRIS hanya kalau QRIS-nya diganti. Nama merchant dan NMID terbaca otomatis saat disimpan.',
        'Matikan QRIS sementara: hilangkan centang <b>Tampilkan pilihan bayar QRIS</b>.'
      ]) + `<section class="card"><h2>QRIS</h2><div class="stack" style="margin-top:12px">
          <label class="cek"><input type="checkbox" data-t="bool" data-f="qris.aktif"> Tampilkan pilihan bayar QRIS</label>
          <label class="f">Kode QRIS statis (teks isi QR, diawali 000201)<textarea rows="3" maxlength="512" data-f="qris.payload" spellcheck="false" style="font:12.5px/1.4 ui-monospace,monospace"></textarea></label>
          <p class="muted" style="font-size:13px">${cfg.qris && cfg.qris.nama ? `Terbaca: ${esc(cfg.qris.nama)} · NMID ${esc(cfg.qris.nmid)}` : 'Belum ada QRIS.'}</p></div></section>
        <section class="grup"><h3>Tujuan transfer</h3><div class="stack" data-bayar></div></section>
        <div class="row"><button class="btn ghost" type="button" data-addbayar>+ Tambah tujuan transfer</button></div>${catatanSimpan}`;
      renderBayar(view);
      view.querySelector('[data-addbayar]').addEventListener('click', () => { cfg.pembayaran = [...(cfg.pembayaran || []), { jenis: '', nomor: '', atasNama: '' }]; renderBayar(view); syncSavebar(); });
      view.querySelector('[data-bayar]').addEventListener('click', e => { const b = e.target.closest('[data-delbayar]'); if (b) { cfg.pembayaran.splice(Number(b.dataset.delbayar), 1); renderBayar(view); syncSavebar(); } });
    }
  });

  /* ================= KONTAK, LOKASI & PENGUMUMAN ================= */
  MA.halaman('kontak', {
    judul: 'Kontak, lokasi & pengumuman',
    async render(view) {
      await muat();
      view.innerHTML = MA.intro('kontak', 'Nomor WhatsApp tujuan pesanan, akun media sosial, area antar, lokasi ambil sendiri, dan pengumuman di bagian atas web.', [
        'Pengumuman menggantikan tulisan status buka/tutup di atas web, misalnya "Libur dulu sampai Senin". Pengumuman <b>tidak menutup PO</b>. Untuk menutup PO, pakai <a href="#/jadwal">Jadwal jualan</a>.',
        'Akun Instagram/TikTok yang diisi langsung muncul di bagian bawah web.'
      ]) + `<section class="card"><h2>Pengumuman di web</h2><div class="stack" style="margin-top:12px">
          <label class="cek"><input type="checkbox" data-pengumuman> Tampilkan pengumuman</label>
          ${inp('Judul', 'statusManual.judul', 'type="text" maxlength="60" placeholder="Libur dulu"')}
          <label class="f">Pesan<textarea maxlength="240" data-f="statusManual.pesan" placeholder="Kami libur sampai Senin, 30 November."></textarea></label></div></section>
        <section class="card"><h2>Kontak</h2><div class="grid2" style="margin-top:12px">
          ${inp('WhatsApp pesanan', 'whatsapp', 'type="tel" placeholder="085604504216"', 'wa')}${inp('WhatsApp admin (opsional)', 'whatsappAdmin', 'type="tel" placeholder="sama dengan nomor pesanan"', 'wa')}
          ${inp('Instagram (tanpa @)', 'instagram', 'type="text" placeholder="codecaffeine.ump"')}${inp('TikTok (tanpa @)', 'tiktok', 'type="text"')}</div></section>
        <section class="card"><h2>Lokasi</h2><div class="grid2" style="margin-top:12px">
          ${inp('Area antar', 'areaAntar', 'type="text" maxlength="80"')}${inp('Lokasi ambil sendiri', 'lokasiAmbil', 'type="text" maxlength="60"')}</div>
          <p class="ket">Lokasi ambil juga dipakai sebagai jawaban salah satu soal kuis.</p></section>
        ${catatanSimpan}
        <section class="card"><h2>Kembalikan ke bawaan</h2><p class="ket">${diubah ? `Pengaturan web terakhir disimpan ${esc(waktu(diubah.at))} oleh ${esc(diubah.oleh)}.` : 'Web sedang memakai pengaturan bawaan.'} Kembalikan ke bawaan = menu, harga, foto, jadwal, pembayaran, dan pengumuman kembali ke isi file config.js di repo.</p>
          <div class="row" style="margin-top:12px"><button class="btn warn" type="button" data-reset>Kembalikan semua ke bawaan</button></div></section>`;
      isi(view);
      const peng = view.querySelector('[data-pengumuman]');
      const kunci = () => { peng.checked = !!cfg.statusManual; $$('[data-f^="statusManual."]', view).forEach(el => { el.disabled = !cfg.statusManual; }); };
      kunci();
      peng.addEventListener('change', () => { cfg.statusManual = peng.checked ? (cfg.statusManual || { judul: '', pesan: '' }) : null; isi(view); kunci(); syncSavebar(); });
      view.querySelector('[data-reset]').addEventListener('click', async () => {
        if (!(await tanya('Kembalikan ke bawaan?', 'Semua perubahan menu, harga, foto, jadwal, pembayaran, dan pengumuman dari master admin hilang. Web kembali memakai isi file config.js.', 'Ya, kembalikan', 'danger'))) return;
        try { const r = await api('katalog-reset', {}); setCfg(r.config, null); toast('Pengaturan kembali ke bawaan.'); MA.tampil(); } catch (err) { MA.gagal(err); }
      });
    }
  });

  /* ================= TEKS HALAMAN WEB ================= */
  MA.teksBawaan = {
    heroJudul1: 'Diracik pelan.', heroJudul2: 'Diantar dingin.',
    heroSub: 'Es kopi pre-order dari dapur kecil di {lokasi}, diantar gratis ke {area}.',
    tentangJudul: 'Dari dapur kos, untuk teman sekampus.',
    tentang: 'Code Caffeine dijalankan oleh {tim}, {jumlah} mahasiswa Teknik Informatika Universitas Muhammadiyah Purwokerto. Kami meracik sendiri setiap minuman di dapur kos di {lokasi}, lalu mengantarnya ke kampus.',
    namaTim: 'Bytepreneur', jumlahTim: 6
  };
  MA.halaman('teks', {
    judul: 'Teks halaman web',
    async render(view) {
      await muat();
      const T = MA.teksBawaan;
      cfg.teks = cfg.teks || {};
      const f = (n, l, t, ket) => `<label class="f">${l}${t === 'area' ? `<textarea maxlength="400" data-f="teks.${n}" placeholder="${esc(T[n])}"></textarea>` : `<input type="${t === 'num' ? 'number' : 'text'}" maxlength="80" data-f="teks.${n}" placeholder="${esc(T[n])}"${t === 'num' ? ' min="1" max="20"' : ''}>`}${ket ? `<small>${ket}</small>` : ''}</label>`;
      view.innerHTML = MA.intro('teks', 'Tulisan utama di halaman web. Kosongkan isian untuk memakai tulisan bawaan (tulisan abu-abu di dalam kotak).', [
        'Kode <b>{lokasi}</b> diganti otomatis dengan lokasi ambil, <b>{area}</b> dengan area antar, <b>{tim}</b> dengan nama kelompok, <b>{jumlah}</b> dengan jumlah anggota (ditulis dengan huruf).',
        'Nama kelompok dan jumlah anggota juga dipakai sebagai kunci jawaban kuis, jadi isi sesuai kenyataan.',
        'Tekan <b>Simpan perubahan</b> di bar bawah.'
      ]) + `<section class="card"><h2>Bagian paling atas</h2><div class="stack" style="margin-top:12px">${f('heroJudul1', 'Judul besar baris 1')}${f('heroJudul2', 'Judul besar baris 2')}${f('heroSub', 'Kalimat pembuka', 'area')}</div></section>
        <section class="card"><h2>Bagian Tentang</h2><div class="stack" style="margin-top:12px">${f('tentangJudul', 'Judul')}${f('tentang', 'Isi', 'area')}
          <div class="grid2">${f('namaTim', 'Nama kelompok')}${f('jumlahTim', 'Jumlah anggota', 'num')}</div></div></section>${catatanSimpan}`;
      isi(view);
    }
  });

  MA.web = { muat, get cfg() { return cfg; } };
})();
