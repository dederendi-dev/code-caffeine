/* Master admin: poster PO otomatis. Jadwal, menu, harga, dan QR web diambil dari pengaturan yang berlaku,
   digambar di kanvas, lalu diunduh sebagai PNG (Instagram/WhatsApp) atau PDF A4 (cetak). */
(function () {
  'use strict';
  const { esc, api, toast } = MA;
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const pad = n => String(n).padStart(2, '0');
  const DAY = 86400000;
  const FORMAT = {
    feed: { nama: 'Feed Instagram (4:5)', w: 1080, h: 1350, skala: 1 },
    story: { nama: 'Story / status WA (9:16)', w: 1080, h: 1920, skala: 1 },
    a4: { nama: 'A4 untuk dicetak', w: 1080, h: 1527, skala: 2480 / 1080 }
  };
  const AKSEN = ['#E09A5C', '#F0B47A', '#8FC79A', '#F5EBDD'];
  const C0 = { bg: '#1B120C', krem: '#F5EBDD', kartu: '#2A1C13', garis: '#4A3426', redup: '#D8C6B3', redup2: '#BFA994', coklat: '#5C4636' };
  const st = { format: 'feed', hari: '', judul: ['Ngopi.', 'Main.', 'Dapat cap.'], catatan: '', aksen: AKSEN[0] };

  /* ---------- jadwal dari pengaturan ---------- */
  const toMin = s => { const [h, m] = String(s || '0:0').split(':').map(Number); return h * 60 + m; };
  const parseWIB = s => { const [d, t = '00:00'] = String(s).split(' '); const [y, m, dd] = d.split('-').map(Number); const [h, mi] = t.split(':').map(Number); return Date.UTC(y, m - 1, dd, h, mi); };
  const jam = ms => { const d = new Date(ms); return `${pad(d.getUTCHours())}.${pad(d.getUTCMinutes())}`; };
  function hariJual(C) {
    const now = Date.now() + 7 * 3600000, today = now - now % DAY, out = [];
    for (let i = 0; i < 15; i++) {
      const d = today + i * DAY;
      if ((C.hariJual || []).includes(new Date(d).getUTCDay())) out.push({ day: d, tutup: d - DAY + toMin(C.preorder.tutup) * 60000, mulai: d + toMin(C.serahTerima.mulai) * 60000, selesai: d + toMin(C.serahTerima.selesai) * 60000 });
    }
    (C.jadwalKhusus || []).forEach(k => { try { const d = parseWIB(k.tanggal); out.push({ day: d, tutup: parseWIB(k.poTutup), mulai: d + toMin(k.serahTerima.mulai) * 60000, selesai: d + toMin(k.serahTerima.selesai) * 60000 }); } catch (e) { /* abaikan */ } });
    return out.filter(e => e.selesai > now).sort((a, b) => a.day - b.day).map(e => ({ ...e, id: String(e.day) }));
  }
  const tglPendek = ms => { const d = new Date(ms); return `${HARI[d.getUTCDay()]}, ${d.getUTCDate()} ${BLN[d.getUTCMonth()]}`; };
  function kapanTeks(ev) {
    const now = Date.now() + 7 * 3600000, hariIni = Math.floor(now / DAY), h = Math.floor(ev.day / DAY), ht = Math.floor(ev.tutup / DAY);
    const label = h === hariIni ? 'Pre-order hari ini' : h === hariIni + 1 ? 'Pre-order untuk besok' : `Pre-order untuk ${tglPendek(ev.day)}`;
    const tutup = ht === h ? `Tutup ${jam(ev.tutup)}` : `Tutup ${HARI[new Date(ev.tutup).getUTCDay()]} ${jam(ev.tutup)}`;
    return { label, tutup, antar: `Diantar ${jam(ev.mulai)}–${jam(ev.selesai)}` };
  }

  /* ---------- aset ---------- */
  let asetJanji = null;
  function muatAset(C) {
    if (asetJanji) return asetJanji;
    asetJanji = (async () => {
      for (const [nama, url] of [['Inter', '/assets/fonts/inter.woff2'], ['Inter Tight', '/assets/fonts/inter-tight.woff2'], ['Press Start 2P', '/assets/fonts/press-start-2p.woff2']]) {
        try { const ff = new FontFace(nama, `url(${url})`, nama === 'Press Start 2P' ? {} : { weight: '100 900' }); await ff.load(); document.fonts.add(ff); } catch (e) { /* font sistem */ }
      }
      const img = async src => { const i = new Image(); i.src = src; try { await i.decode(); return i; } catch (e) { return null; } };
      const logo = await img('/assets/img/logo-ikon.svg');
      const foto = {};
      for (const m of C.menu) if (m.foto) foto[m.id] = await img(m.foto);
      return { logo, foto };
    })();
    return asetJanji;
  }

  /* ---------- menggambar ---------- */
  const F = (g, w, px, fam) => { g.font = `${w} ${px}px "${fam || 'Inter'}", system-ui, sans-serif`; };
  function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  function bungkus(g, teks, maks) {
    const kata = String(teks).split(/\s+/), baris = []; let cur = '';
    for (const k of kata) { const t = cur ? cur + ' ' + k : k; if (g.measureText(t).width > maks && cur) { baris.push(cur); cur = k; } else cur = t; }
    if (cur) baris.push(cur);
    return baris;
  }
  function paragraf(g, teks, x, y, maks, lh, warna) { g.fillStyle = warna; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; const b = bungkus(g, teks, maks); b.forEach((t, i) => g.fillText(t, x, y + i * lh)); return b.length * lh; }
  function pas(g, teks, w, px, fam, maks, min) { let s = px; F(g, w, s, fam); while (g.measureText(teks).width > maks && s > min) { s -= 1; F(g, w, s, fam); } return s; }
  const IKON = {
    game: 'M2 11a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v3a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4z M7 11v3 M5.5 12.5h3',
    qr: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h3v3h-3z M20 14v.01 M14 20h.01 M17 20h4v-3',
    kartu: 'M6 5h12a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3z'
  };
  function ikon(g, nama, x, y, s, warna) {
    g.save(); g.translate(x, y); g.scale(s / 24, s / 24); g.strokeStyle = warna; g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round';
    g.stroke(new Path2D(IKON[nama]));
    if (nama === 'game') { g.fillStyle = warna; [[15.5, 11.5], [18, 13.5]].forEach(([a, b]) => { g.beginPath(); g.arc(a, b, 1, 0, 7); g.fill(); }); }
    if (nama === 'kartu') { [8, 12, 16].forEach(a => { g.beginPath(); g.arc(a, 12, 1.6, 0, 7); g.stroke(); }); }
    g.restore();
  }

  async function gambar(C, fmt, opsi) {
    const f = FORMAT[fmt], aset = await muatAset(C), A = opsi.aksen;
    const c = document.createElement('canvas'); c.width = Math.round(f.w * f.skala); c.height = Math.round(f.h * f.skala);
    const g = c.getContext('2d'); g.scale(f.skala, f.skala);
    const W = f.w, L = 56, R = W - 56, CW = R - L;
    // story: sisakan ruang atas & bawah yang tertutup tampilan Instagram/WhatsApp
    const aman = fmt === 'story' ? 130 : 0, H = f.h - 2 * aman;
    const ekstra = H - 1350, foto = 176 + Math.max(0, Math.min(110, ekstra * 0.3)), sela = Math.max(0, ekstra - (foto - 176)) / 5;
    g.fillStyle = C0.bg; g.fillRect(0, 0, W, f.h);
    g.translate(0, aman);
    const ev = (opsi.ev) || null, k = ev ? kapanTeks(ev) : null;

    // kepala: logo, nama, pil tanggal
    let y = 54 + sela * 0.5;
    if (aset.logo) g.drawImage(aset.logo, L, y, 50, 52);
    F(g, 800, 32, 'Inter Tight'); g.fillStyle = C0.krem; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('Code Caffeine', L + 64, y + 27);
    const pil = ev ? `Pre-order ${tglPendek(ev.day)}` : 'Pre-order segera dibuka';
    F(g, 600, 21); const pw = g.measureText(pil).width + 40;
    rr(g, R - pw, y + 1, pw, 50, 25); g.strokeStyle = A; g.lineWidth = 2; g.stroke();
    g.fillStyle = C0.krem; g.textAlign = 'center'; g.fillText(pil, R - pw / 2, y + 27);
    y += 52 + 30 + sela * 0.4;
    F(g, 400, 26, 'Press Start 2P'); g.fillStyle = A; g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText('while(ngantuk) kopi++;', L, y + 4);
    y += 36 + 18;

    // judul besar + kartu jadwal
    const kartuW = 380, judulW = CW - kartuW - 28, blokH = 254;
    const baris = opsi.judul.filter(Boolean).slice(0, 3);
    let js = 92; F(g, 800, js, 'Inter Tight');
    while (baris.some(t => g.measureText(t).width > judulW) && js > 56) { js -= 2; F(g, 800, js, 'Inter Tight'); }
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    const lhJ = js * 0.92, totJ = baris.length * lhJ, jy = y + (blokH - totJ) / 2 + js * 0.8;
    baris.forEach((t, i) => { g.fillStyle = i === baris.length - 1 && baris.length > 1 ? A : C0.krem; g.fillText(t, L, jy + i * lhJ); });
    const kx = R - kartuW;
    rr(g, kx, y, kartuW, blokH, 28); g.fillStyle = C0.krem; g.fill();
    F(g, 600, 20); g.fillStyle = C0.coklat; g.textBaseline = 'top'; g.fillText(k ? k.label : 'Jadwal berikutnya', kx + 26, y + 24);
    const s1 = pas(g, k ? k.tutup : 'Segera diumumkan', 800, 54, 'Inter Tight', kartuW - 52, 30); g.fillStyle = C0.bg; g.fillText(k ? k.tutup : 'Segera diumumkan', kx + 26, y + 62);
    if (k) { pas(g, k.antar, 700, 30, 'Inter Tight', kartuW - 52, 20); g.fillText(k.antar, kx + 26, y + 62 + s1 + 10); }
    // keterangan antar, rata bawah kartu (baris dihitung dulu supaya tidak keluar kartu)
    const ket = `Gratis antar ke ${C.areaAntar || 'kampus'}. Ambil sendiri di ${C.lokasiAmbil || 'Kembaran'} juga bisa.`;
    let fk = 18; F(g, 400, fk); let bk = bungkus(g, ket, kartuW - 52);
    while (bk.length > 3 && fk > 14) { fk -= 1; F(g, 400, fk); bk = bungkus(g, ket, kartuW - 52); }
    g.textBaseline = 'alphabetic'; g.fillStyle = C0.coklat;
    bk.slice(0, 3).forEach((t, i, a) => g.fillText(t, kx + 26, y + blokH - 24 - (a.length - 1 - i) * fk * 1.38));
    y += blokH + 30 + sela;

    // tiga kartu keunggulan
    const kw = (CW - 36) / 3, kh = 250;
    const kartu = [
      { ik: 'game', j: 'Game berhadiah', p: 'Latihannya gratis. Ambil paket tantangan (1 cup Medium), main sekali, skormu jadi bonusnya.', baris: [['3.000+', 'Naik ke Large'], ['1.800+', '+1 cap'], ['<1.800', 'Voucher Rp1.000']] },
      { ik: 'qr', j: 'QR di setiap cup', p: 'Setiap cup ada stiker QR atas namamu. Scan, jawab 5 soal tentang Code Caffeine.', akhir: 'Benar semua, +1 cap' },
      { ik: 'kartu', j: 'Kartu stamp', titik: true, p: 'Digital, cukup pakai nomor WhatsApp. Setiap pesanan dapat 1 cap.', akhir: '5 cap = 1 cup gratis' }
    ];
    kartu.forEach((d, i) => {
      const x = L + i * (kw + 18);
      rr(g, x, y, kw, kh, 24); g.fillStyle = C0.kartu; g.fill(); g.strokeStyle = C0.garis; g.lineWidth = 1.5; g.stroke();
      ikon(g, d.ik, x + 22, y + 22, 30, A);
      pas(g, d.j, 800, 24, 'Inter Tight', kw - 44 - 40, 16); g.fillStyle = C0.krem; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(d.j, x + 62, y + 37);
      let yy = y + 66;
      if (d.titik) { for (let t = 0; t < 5; t++) { g.beginPath(); g.arc(x + 22 + 17 + t * 42, yy + 17, 17, 0, 7); if (t < 4) { g.fillStyle = A; g.fill(); } else { g.save(); g.setLineDash([5, 4]); g.strokeStyle = A; g.lineWidth = 2; g.stroke(); g.restore(); } } yy += 46; }
      F(g, 400, 17); g.textBaseline = 'alphabetic';
      yy += paragraf(g, d.p, x + 22, yy + 17, kw - 44, 24, C0.redup);
      if (d.baris) d.baris.forEach((b, j) => {
        const by = y + kh - 22 - (d.baris.length - 1 - j) * 26;
        F(g, 400, 13, 'Press Start 2P'); g.fillStyle = A; g.textAlign = 'left'; g.fillText(b[0], x + 22, by);
        F(g, 600, 16); g.fillStyle = C0.krem; g.textAlign = 'right'; g.fillText(b[1], x + kw - 22, by);
      });
      if (d.akhir) { pas(g, d.akhir, 800, 23, 'Inter Tight', kw - 44, 16); g.fillStyle = A; g.textAlign = 'left'; g.fillText(d.akhir, x + 22, y + kh - 22); }
    });
    y += kh + 30 + sela;

    // menu: foto, nama, harga S/M/L
    const menu = C.menu.filter(m => m.aktif !== false).slice(0, 6), n = Math.max(1, menu.length), mw = (CW - (n - 1) * 12) / n;
    const rb = h => (h % 1000 ? (h / 1000).toLocaleString('id-ID') : h / 1000);
    menu.forEach((m, i) => {
      const cx = L + i * (mw + 12) + mw / 2, im = aset.foto[m.id];
      if (im) { const s = foto / im.naturalHeight, iw = Math.min(mw, im.naturalWidth * s), ih = im.naturalHeight * (iw / im.naturalWidth); g.save(); if (m.habis) g.globalAlpha = 0.4; g.drawImage(im, cx - iw / 2, y + foto - ih, iw, ih); g.restore(); }
      if (m.habis) { F(g, 800, 18, 'Inter Tight'); const t = 'HABIS', tw = g.measureText(t).width + 20; rr(g, cx - tw / 2, y + foto / 2 - 16, tw, 32, 16); g.fillStyle = A; g.fill(); g.fillStyle = C0.bg; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, cx, y + foto / 2); }
      F(g, 700, 18); g.fillStyle = C0.krem; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const nb = bungkus(g, m.nama, mw - 4).slice(0, 2);
      nb.forEach((t, j) => g.fillText(t, cx, y + foto + 6 + 20 + (nb.length === 1 ? 11 : 0) + j * 22));
      F(g, 400, 16); g.fillStyle = C0.redup; g.fillText(`${rb(m.harga.S)} / ${rb(m.harga.M)} / ${rb(m.harga.L)}rb`, cx, y + foto + 6 + 44 + 6 + 18);
    });
    y += foto + 6 + 44 + 6 + 22;
    F(g, 400, 15); g.fillStyle = C0.redup2; g.textAlign = 'center';
    const uk = (C.ukuran || []).map(u => `${u.nama} ${u.oz} oz`).join(', ');
    g.fillText(`Harga Small / Medium / Large. ${uk}.`, W / 2, y + 22);
    if (opsi.catatan) { F(g, 700, 20, 'Inter Tight'); g.fillStyle = A; g.fillText(opsi.catatan, W / 2, y + 22 + 34); }

    // bawah: QR ke web
    const qh = 184, qy = H - 52 - qh - sela * 0.5;
    rr(g, L, qy, CW, qh, 28); g.fillStyle = C0.krem; g.fill();
    const qb = 152; rr(g, L + 16, qy + 16, qb, qb, 18); g.fillStyle = A; g.fill(); rr(g, L + 21, qy + 21, qb - 10, qb - 10, 14); g.fillStyle = '#fff'; g.fill();
    const url = location.origin.replace(/^http:\/\/localhost(:\d+)?/, 'https://codecaffeine-ump.netlify.app') + '/';
    const m = CCQR.matriks(url, 'M'), nq = m.length, sel = Math.floor(124 / nq), tq = sel * nq, qx = L + 16 + (qb - tq) / 2, qyy = qy + 16 + (qb - tq) / 2;
    g.fillStyle = C0.bg; for (let r = 0; r < nq; r++) for (let cc = 0; cc < nq; cc++) if (m[r][cc]) g.fillRect(qx + cc * sel, qyy + r * sel, sel, sel);
    const tx = L + 16 + qb + 26, tw = R - 28 - tx;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = C0.bg;
    pas(g, 'Scan untuk pesan', 800, 44, 'Inter Tight', tw, 28); g.fillText('Scan untuk pesan', tx, qy + 72);
    const host = url.replace(/^https?:\/\//, '').replace(/\/$/, '');
    pas(g, host, 700, 24, 'Inter', tw, 16); g.fillText(host, tx, qy + 108);
    const min = Math.min(...C.menu.filter(mm => mm.aktif !== false).map(mm => mm.harga.S));
    F(g, 400, 18); g.fillStyle = C0.coklat; g.fillText(`Bayar ${C.qris && C.qris.aktif ? 'QRIS, ' : ''}transfer, atau tunai. Mulai Rp${min.toLocaleString('id-ID')}.`, tx, qy + 140);
    return c;
  }

  function caption(C, ev) {
    const k = ev ? kapanTeks(ev) : null;
    let tutupTeks = '';
    if (ev) { const d1 = Math.floor(ev.day / DAY), d2 = Math.floor(ev.tutup / DAY); tutupTeks = d1 === d2 ? `jam ${jam(ev.tutup)} WIB` : `${tglPendek(ev.tutup)} jam ${jam(ev.tutup)} WIB`; }
    const menu = C.menu.filter(m => m.aktif !== false && !m.habis).map(m => `• ${m.nama}: ${(m.harga.S / 1000)}/${m.harga.M / 1000}/${m.harga.L / 1000}rb`).join('\n');
    const url = location.origin.replace(/^http:\/\/localhost(:\d+)?/, 'https://codecaffeine-ump.netlify.app') + '/';
    const d = ev ? new Date(ev.day) : null;
    return [
      `☕ PRE-ORDER CODE CAFFEINE${d ? ` · ${HARI[d.getUTCDay()]}, ${d.getUTCDate()} ${BULAN[d.getUTCMonth()]}` : ''}`,
      '',
      k ? `⏰ PO ditutup ${tutupTeks}` : '⏰ Jadwal PO berikutnya segera diumumkan',
      k ? `🛵 ${k.antar} WIB, gratis antar ke ${C.areaAntar || 'kampus UMP'}` : '',
      `📍 Bisa ambil sendiri di ${C.lokasiAmbil || 'Kembaran'}`,
      '',
      'Menu (Small/Medium/Large):', menu,
      '',
      '🎮 Main Caffeine Challenge, skormu jadi bonus (sampai naik ke Large)',
      '🧾 Kartu stamp digital: 5 cap = 1 cup Small gratis',
      '📱 Setiap cup ada QR kuis, benar semua dapat +1 cap',
      '',
      `Pesan di sini 👉 ${url}`,
      `Bayar ${C.qris && C.qris.aktif ? 'QRIS, ' : ''}transfer, atau tunai.`
    ].filter((x, i, a) => !(x === '' && a[i - 1] === '')).join('\n');
  }

  MA.halaman('poster', {
    judul: 'Poster PO',
    async render(view) {
      const { config: C } = await api('katalog');
      const evs = hariJual(C);
      if (!evs.some(e => e.id === st.hari)) st.hari = evs[0] ? evs[0].id : '';
      view.innerHTML = MA.intro('poster', 'Poster pre-order yang terisi otomatis dari pengaturan web: tanggal dan jam PO, jam antar, menu dan harga, foto menu, serta QR ke web. Kalau jadwal atau harga diubah, poster ikut berubah.', [
        'Pilih format: Feed Instagram, Story/status WhatsApp, atau A4 untuk dicetak.',
        'Pilih hari jual (diambil dari <a href="#/jadwal">Jadwal jualan</a>). Judul besar dan catatan boleh diubah.',
        'Tekan <b>Unduh</b>. Untuk A4 tersedia PDF siap cetak.',
        'Caption untuk Instagram/WhatsApp sudah dibuatkan di bawah, tinggal salin.'
      ]) + `<section class="card"><div class="stack">
          <div class="grid2"><label class="f">Format<select data-p-format>${Object.entries(FORMAT).map(([id, f]) => `<option value="${id}"${id === st.format ? ' selected' : ''}>${f.nama}</option>`).join('')}</select></label>
            <label class="f">Hari jual<select data-p-hari>${evs.map(e => `<option value="${e.id}"${e.id === st.hari ? ' selected' : ''}>${esc(tglPendek(e.day))} (tutup ${jam(e.tutup)})</option>`).join('') || '<option value="">Belum ada jadwal</option>'}</select></label></div>
          <div class="grid3">${st.judul.map((t, i) => `<label class="f">Judul baris ${i + 1}<input type="text" maxlength="18" value="${esc(t)}" data-p-judul="${i}"></label>`).join('')}</div>
          <label class="f">Catatan kecil (opsional)<input type="text" maxlength="60" value="${esc(st.catatan)}" placeholder="Stok terbatas, pesan lebih awal" data-p-catatan></label>
          <div class="f"><span>Warna aksen</span><div class="pilihan">${AKSEN.map(a => `<label><input type="radio" name="aksen" value="${a}"${a === st.aksen ? ' checked' : ''}> <span style="display:inline-block;width:18px;height:18px;border-radius:50%;background:${a};border:1px solid var(--line2)"></span></label>`).join('')}</div></div>
          <div class="row"><button class="btn" type="button" data-p-png>Unduh PNG</button><button class="btn ghost" type="button" data-p-pdf>Unduh PDF A4</button></div>
          ${evs.length ? '' : '<p class="peringatan">Belum ada hari jual yang akan datang. Tambahkan dulu di <a href="#/jadwal">Jadwal jualan</a>, atau poster menampilkan "segera dibuka".</p>'}
        </div></section>
        <section class="grup"><h3>Pratinjau</h3><div data-p-prev style="display:grid;place-items:center"><p class="loading">Menggambar…</p></div></section>
        <section class="card"><div class="card-h"><h2>Caption</h2><button class="btn sm" type="button" data-p-salin>Salin caption</button></div>
          <textarea data-p-caption rows="14" style="margin-top:12px;width:100%;padding:12px;border-radius:12px;border:1px solid var(--line2);background:var(--bg2);font:14px/1.5 var(--f-body)"></textarea></section>`;
      const ev = () => evs.find(e => e.id === st.hari) || null;
      let t = 0;
      const ulang = () => {
        clearTimeout(t);
        t = setTimeout(async () => {
          const c = await gambar(C, st.format, { ...st, ev: ev() });
          if (!view.isConnected) return;
          const box = view.querySelector('[data-p-prev]');
          box.innerHTML = ''; c.style.cssText = `width:100%;max-width:${st.format === 'story' ? 340 : 480}px;height:auto;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.3)`;
          box.appendChild(c);
        }, 200);
        view.querySelector('[data-p-caption]').value = caption(C, ev());
        view.querySelector('[data-p-pdf]').hidden = st.format !== 'a4';
      };
      view.addEventListener('input', e => {
        const x = e.target;
        if (x.dataset.pJudul) st.judul[Number(x.dataset.pJudul)] = x.value;
        else if (x.matches('[data-p-catatan]')) st.catatan = x.value;
        else if (x.name === 'aksen') st.aksen = x.value;
        else if (x.matches('[data-p-format]')) st.format = x.value;
        else if (x.matches('[data-p-hari]')) st.hari = x.value;
        else return;
        ulang();
      });
      view.addEventListener('change', e => { if (e.target.matches('select, [name=aksen]')) e.target.dispatchEvent(new Event('input', { bubbles: true })); });
      const nama = ext => `poster-po-${(ev() ? new Date(ev().day).toISOString().slice(0, 10) : MA.hariIni())}-${st.format}.${ext}`;
      view.querySelector('[data-p-png]').addEventListener('click', async e => {
        const b = e.currentTarget; b.disabled = true;
        try { const c = await gambar(C, st.format, { ...st, ev: ev() }); const blob = await new Promise(r => c.toBlob(r, 'image/png')); MA.unduh(nama('png'), blob); toast('Poster diunduh.'); }
        catch (err) { toast('Gagal membuat poster: ' + err.message, 5000); } finally { b.disabled = false; }
      });
      view.querySelector('[data-p-pdf]').addEventListener('click', async e => {
        const b = e.currentTarget; b.disabled = true;
        try { const c = await gambar(C, 'a4', { ...st, ev: ev() }); const pdf = await MA.stiker.buatPDF([c]); MA.unduh(nama('pdf'), pdf); toast('PDF A4 diunduh. Cetak skala 100%.'); }
        catch (err) { toast('Gagal membuat PDF: ' + err.message, 5000); } finally { b.disabled = false; }
      });
      view.querySelector('[data-p-salin]').addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(view.querySelector('[data-p-caption]').value); toast('Caption tersalin.'); } catch (err) { toast('Salin manual dari kotak caption.'); }
      });
      ulang();
    }
  });
})();
