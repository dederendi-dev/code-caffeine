/* Master admin: cetak stiker cup. Stiker digambar di kanvas dengan ukuran milimeter yang tepat, lalu
   dijadikan PDF A4 (300 dpi) langsung di HP/laptop. Pratinjau di layar = gambar yang sama dengan PDF-nya.
   Ukuran: Small 58 x 40 mm (mendatar), Medium 48 x 66 mm, Large 52 x 76 mm. Cetak skala 100%. */
(function () {
  'use strict';
  const { esc, api, toast } = MA;
  const UK = { S: { nama: 'Small', oz: 12 }, M: { nama: 'Medium', oz: 14 }, L: { nama: 'Large', oz: 16 } };
  const W = { esp: '#1E130C', tinta: '#2E1D12', latte: '#F3E3CC', krem: '#F6EEE3', kar: '#C8874A', karTeks: '#A8652F', coklat: '#6E5241', redup: '#9B8170', garis: '#C4AE98', putus: '#BDA894' };
  const DIM = {
    M: { w: 48, h: 66, band: 15, qr: 25, nama: 4.4, pad: 2.8, logo: 7.6, merek: 3.6, minum: 2.9 },
    L: { w: 52, h: 76, band: 16.5, qr: 29, nama: 4.8, pad: 3, logo: 8.4, merek: 4, minum: 3.2 },
    S: { w: 58, h: 40, band: 9, qr: 20.5, nama: 3.7, pad: 2.4, logo: 5.8, merek: 3.3, minum: 2.6 }
  };
  const A4 = { w: 210, h: 297, tepi: 8, jarak: 3, atas: 15 };
  let aturan = { soal: 5, lulus: 5 };

  /* ---------- aset: font & logo ---------- */
  let siap = null;
  function muatAset() {
    if (siap) return siap;
    siap = (async () => {
      const f = [['Inter', '/assets/fonts/inter.woff2'], ['Inter Tight', '/assets/fonts/inter-tight.woff2']];
      for (const [nama, url] of f) {
        try { const ff = new FontFace(nama, `url(${url})`, { weight: '100 900' }); await ff.load(); document.fonts.add(ff); } catch (e) { /* pakai font sistem */ }
      }
      const logo = new Image(); logo.src = '/assets/img/ikon-satu-warna-gelap.svg';
      try { await logo.decode(); } catch (e) { /* tanpa logo */ }
      return { logo };
    })();
    return siap;
  }

  /* ---------- menggambar ---------- */
  // Nama tercetak: huruf depan kapital, maksimal 2 kata dan 14 huruf
  function namaCetak(n) {
    const kata = String(n || '').trim().replace(/\s+/g, ' ').split(' ').filter(Boolean).map(w => w[0].toUpperCase() + w.slice(1).toLowerCase());
    let out = kata.slice(0, 2).join(' ');
    if (out.length > 14) out = kata[0] || '';
    return out.slice(0, 16);
  }
  function font(g, k, berat, mm, keluarga) { g.font = `${berat} ${mm * k}px "${keluarga || 'Inter'}", system-ui, sans-serif`; }
  // tulis teks, kecilkan sampai muat di lebar maks (mm)
  function teksPas(g, k, t, x, y, maks, { berat = 700, mm = 3, min = 1.6, keluarga, warna, rata = 'left' } = {}) {
    let s = mm;
    font(g, k, berat, s, keluarga);
    while (g.measureText(t).width > maks * k && s > min) { s -= 0.1; font(g, k, berat, s, keluarga); }
    g.fillStyle = warna || W.tinta; g.textAlign = rata; g.textBaseline = 'alphabetic';
    g.fillText(t, x * k, y * k);
    return s;
  }
  function kotakBulat(g, k, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x * k, y * k, w * k, h * k, r * k) : g.rect(x * k, y * k, w * k, h * k); }
  function gambarQR(g, k, url, x, y, ukuran) {
    const m = CCQR.matriks(url, 'Q'), n = m.length;
    const sel = Math.max(1, Math.round(ukuran * k / n));     // modul = piksel bulat supaya tajam, tanpa garis tipis
    const total = sel * n, ox = Math.round(x * k + (ukuran * k - total) / 2), oy = Math.round(y * k + (ukuran * k - total) / 2);
    g.fillStyle = '#fff'; g.fillRect(x * k, y * k, ukuran * k, ukuran * k);
    g.fillStyle = W.tinta;
    for (let r = 0; r < n; r++) { let c = 0; while (c < n) { if (!m[r][c]) { c++; continue; } let w = 1; while (c + w < n && m[r][c + w]) w++; g.fillRect(ox + c * sel, oy + r * sel, w * sel, sel); c += w; } }
  }
  // blok QR: bingkai karamel + cahaya + label "Scan untuk kuis". (x, y) = pojok kiri atas bingkai luar
  function blokQR(g, k, D, url, x, y, kecil) {
    const pad = kecil ? 1 : 1.2, bd = kecil ? 0.8 : 0.9, luar = D.qr + 2 * pad + 2 * bd;
    g.save(); kotakBulat(g, k, x - 1.1, y - 1.1, luar + 2.2, luar + 2.2, 4); g.fillStyle = 'rgba(200,135,74,.22)'; g.fill(); g.restore();
    kotakBulat(g, k, x, y, luar, luar, 3); g.fillStyle = W.kar; g.fill();
    kotakBulat(g, k, x + bd, y + bd, luar - 2 * bd, luar - 2 * bd, 2.2); g.fillStyle = '#fff'; g.fill();
    gambarQR(g, k, url, x + bd + pad, y + bd + pad, D.qr);
    const lbl = kecil ? 'Scan kuis' : 'Scan untuk kuis', fs = kecil ? 1.6 : 1.8;
    font(g, k, 700, fs); const tw = g.measureText(lbl).width / k, ph = fs * 1.1 + 1.1, pw = tw + (kecil ? 3.2 : 4);
    const px = x + luar / 2 - pw / 2, py = y - ph * 0.62;
    kotakBulat(g, k, px, py, pw, ph, ph / 2); g.fillStyle = W.kar; g.fill();
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(lbl, (x + luar / 2) * k, (py + ph / 2 + 0.05) * k);
    return luar;
  }
  function ajakan(g, k, x, y, maks, rata, dua) {
    const syarat = aturan.lulus < aturan.soal ? `benar ${aturan.lulus}` : 'benar semua';
    const fs = 2.05;
    const baris = dua ? [[`Jawab ${aturan.soal} soal,`, ''], [`${syarat} `, '+1 cap']] : [[`Jawab ${aturan.soal} soal, ${syarat} `, '+1 cap']];
    baris.forEach(([a, b], i) => {
      let s = fs; font(g, k, 600, s);
      const lebar = () => { font(g, k, 600, s); const wa = g.measureText(a).width; font(g, k, 800, s); return (wa + g.measureText(b).width) / k; };
      while (lebar() > maks && s > 1.5) s -= 0.05;
      const tot = lebar(); let cx = rata === 'center' ? x - tot / 2 : x;
      const by = y + i * s * 1.3;
      font(g, k, 600, s); g.fillStyle = W.coklat; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(a, cx * k, by * k);
      cx += g.measureText(a).width / k;
      if (b) { font(g, k, 800, s); g.fillStyle = W.kar; g.fillText(b, cx * k, by * k); }
    });
    return baris.length * fs * 1.3;
  }
  function barNama(g, k, D, x, y, w, nama, kode) {
    const h = 1.3 + 1.98 + 0.5 + D.nama * 1.15 + 1.5;
    kotakBulat(g, k, x, y, w, h, 2.2); g.fillStyle = W.krem; g.fill();
    const tx = x + 2.2, by = y + 1.3 + 1.65;
    font(g, k, 700, 1.65); g.fillStyle = W.kar; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText('//', tx * k, by * k);
    const sl = g.measureText('//').width / k + 0.5;
    font(g, k, 500, 1.65); g.fillStyle = W.coklat; g.fillText('diracik untuk', (tx + sl) * k, by * k);
    if (kode) { font(g, k, 600, 1.45); g.fillStyle = W.redup; g.textAlign = 'right'; g.fillText(kode, (x + w - 2.2) * k, by * k); }
    const ny = y + 1.3 + 1.98 + 0.5 + D.nama * 0.92;
    if (nama) teksPas(g, k, nama, tx, ny, w - 4.4, { berat: 700, mm: D.nama, min: 2.2, keluarga: 'Inter Tight' });
    else { g.save(); g.strokeStyle = W.putus; g.lineWidth = 0.3 * k; g.setLineDash([0.9 * k, 0.6 * k]); g.beginPath(); g.moveTo(tx * k, (ny + 0.6) * k); g.lineTo((x + w - 2.2) * k, (ny + 0.6) * k); g.stroke(); g.restore(); }
    return h;
  }
  function garisTulis(g, k, x, y, w) { g.save(); g.strokeStyle = W.putus; g.lineWidth = 0.3 * k; g.setLineDash([0.9 * k, 0.6 * k]); g.beginPath(); g.moveTo(x * k, y * k); g.lineTo((x + w) * k, y * k); g.stroke(); g.restore(); }

  // satu stiker; (ox, oy) dalam mm di halaman
  function stiker(g, k, aset, s, ox, oy) {
    const D = DIM[s.u];
    g.save(); g.translate(ox * k, oy * k);
    g.fillStyle = '#fff'; g.fillRect(0, 0, D.w * k, D.h * k);
    const logoH = D.logo * 513 / 495;
    if (s.u === 'S') {
      // pita atas: logo, merek, ukuran
      g.fillStyle = W.latte; g.fillRect(0, 0, D.w * k, (D.band - 0.5) * k);
      g.fillStyle = W.kar; g.fillRect(0, (D.band - 0.5) * k, D.w * k, 0.5 * k);
      if (aset.logo.naturalWidth) g.drawImage(aset.logo, D.pad * k, ((D.band - 0.5) / 2 - logoH / 2) * k, D.logo * k, logoH * k);
      const mx = D.pad + D.logo + 1.6;
      teksPas(g, k, 'Code Caffeine', mx, (D.band - 0.5) / 2 + D.merek * 0.36, 24, { berat: 700, mm: D.merek, keluarga: 'Inter Tight', warna: W.tinta });
      teksPas(g, k, `${UK.S.nama} · ${UK.S.oz} oz`, D.w - D.pad, (D.band - 0.5) / 2 + 0.6, 16, { berat: 600, mm: 1.7, warna: W.karTeks, rata: 'right' });
      // kiri: QR
      const luar = D.qr + 2 * 1 + 2 * 0.8, sisaH = D.h - D.band;
      const qy = D.band + (sisaH - luar) / 2 + 0.7;
      blokQR(g, k, D, s.url, D.pad, qy, true);
      // kanan: minuman, ajakan, bar nama
      const kx = D.pad + luar + 2.2, kw = D.w - kx - D.pad;
      const hNama = 1.3 + 1.98 + 0.5 + D.nama * 1.15 + 1.5;
      const tinggi = D.minum * 1.25 + 1.2 + 2 * 2.05 * 1.3 + 1.6 + hNama;
      let y = D.band + (sisaH - tinggi) / 2;
      if (s.menu) teksPas(g, k, s.menu, kx, y + D.minum * 0.95, kw, { berat: 750, mm: D.minum, min: 1.8, keluarga: 'Inter Tight', warna: W.tinta });
      else garisTulis(g, k, kx, y + D.minum * 1.05, kw);
      y += D.minum * 1.25 + 1.2;
      ajakan(g, k, kx, y + 2.05 * 0.95, kw, 'left', true);
      y += 2 * 2.05 * 1.3 + 1.6;
      barNama(g, k, D, kx, y, kw, s.nama, s.kode);
    } else {
      g.fillStyle = W.latte; g.fillRect(0, 0, D.w * k, (D.band - 0.5) * k);
      g.fillStyle = W.kar; g.fillRect(0, (D.band - 0.5) * k, D.w * k, 0.5 * k);
      const ly = 1.9;
      if (aset.logo.naturalWidth) g.drawImage(aset.logo, D.pad * k, ly * k, D.logo * k, logoH * k);
      const mx = D.pad + D.logo + 1.8, mw = D.w - mx - D.pad;
      teksPas(g, k, 'Code Caffeine', mx, ly + logoH * 0.52, mw, { berat: 700, mm: D.merek, keluarga: 'Inter Tight' });
      teksPas(g, k, `${UK[s.u].nama} · ${UK[s.u].oz} oz`, mx, ly + logoH * 0.52 + 2.45, mw, { berat: 600, mm: 1.75, warna: W.karTeks });
      // nama minuman di baris kedua pita
      const my = D.band - 0.5 - 1.25;
      if (s.menu) teksPas(g, k, s.menu, D.pad, my, D.w - 2 * D.pad, { berat: 750, mm: D.minum, min: 2, keluarga: 'Inter Tight', warna: W.tinta });
      else garisTulis(g, k, D.pad, my + 0.2, D.w - 2 * D.pad);
      // bar nama di bawah
      const hNama = 1.3 + 1.98 + 0.5 + D.nama * 1.15 + 1.5, yNama = D.h - D.pad - hNama;
      barNama(g, k, D, D.pad, yNama, D.w - 2 * D.pad, s.nama, s.kode);
      // QR + ajakan di tengah
      const luar = D.qr + 2 * 1.2 + 2 * 0.9, blok = 1.6 + luar + 1.6 + 2.05 * 1.25;
      const y0 = D.band + (yNama - D.band - blok) / 2 + 1.6;
      blokQR(g, k, D, s.url, D.w / 2 - luar / 2, y0, false);
      ajakan(g, k, D.w / 2, y0 + luar + 1.6 + 2.05 * 0.95, D.w - 2 * D.pad, 'center', false);
    }
    // garis potong (sudut tajam)
    g.strokeStyle = W.garis; g.lineWidth = 0.25 * k; g.setLineDash([]);
    g.strokeRect(0.125 * k, 0.125 * k, (D.w - 0.25) * k, (D.h - 0.25) * k);
    g.restore();
  }

  // susun stiker ke halaman A4 (rak: kiri ke kanan, baris baru kalau penuh). Urut Large, Medium, Small supaya rapi.
  function susun(list) {
    const urut = { L: 0, M: 1, S: 2 };
    const items = list.map((s, i) => ({ ...s, i })).sort((a, b) => urut[a.u] - urut[b.u] || a.i - b.i);
    const halaman = []; let hal = [], x = A4.tepi, y = A4.atas, tinggiBaris = 0;
    const lebarMaks = A4.w - A4.tepi, tinggiMaks = A4.h - A4.tepi - 5;
    for (const s of items) {
      const D = DIM[s.u];
      if (x + D.w > lebarMaks + 0.01) { x = A4.tepi; y += tinggiBaris + A4.jarak; tinggiBaris = 0; }
      if (y + D.h > tinggiMaks + 0.01) { halaman.push(hal); hal = []; x = A4.tepi; y = A4.atas; tinggiBaris = 0; }
      hal.push({ s, x, y }); x += D.w + A4.jarak; tinggiBaris = Math.max(tinggiBaris, D.h);
    }
    if (hal.length) halaman.push(hal);
    return halaman;
  }
  async function gambarHalaman(isi, k, no, total, judul) {
    const aset = await muatAset();
    const c = document.createElement('canvas');
    c.width = Math.round(A4.w * k); c.height = Math.round(A4.h * k);
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    // garis kalibrasi 5 cm
    g.strokeStyle = '#333'; g.lineWidth = 0.3 * k;
    g.beginPath(); g.moveTo(A4.tepi * k, 10 * k); g.lineTo((A4.tepi + 50) * k, 10 * k);
    g.moveTo(A4.tepi * k, 8.8 * k); g.lineTo(A4.tepi * k, 11.2 * k); g.moveTo((A4.tepi + 50) * k, 8.8 * k); g.lineTo((A4.tepi + 50) * k, 11.2 * k); g.stroke();
    font(g, k, 500, 2.6); g.fillStyle = '#666'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText('Garis ini harus tepat 5 cm. Cetak skala 100% (Actual size), jangan "Fit to page".', (A4.tepi + 53) * k, 10 * k);
    font(g, k, 500, 2.3); g.fillStyle = '#888'; g.textAlign = 'right'; g.textBaseline = 'alphabetic';
    g.fillText(`Code Caffeine · stiker cup${judul ? ' · ' + judul : ''} · halaman ${no} dari ${total}`, (A4.w - A4.tepi) * k, (A4.h - 5) * k);
    for (const it of isi) stiker(g, k, aset, it.s, it.x, it.y);
    return c;
  }

  /* ---------- PDF (gambar JPEG per halaman, ukuran A4 persis) ---------- */
  async function buatPDF(kanvas) {
    const enc = new TextEncoder(), bagian = [], offset = [];
    let pos = 0;
    const tulis = x => { const b = typeof x === 'string' ? enc.encode(x) : x; bagian.push(b); pos += b.length; };
    const obj = (n, isi) => { offset[n] = pos; tulis(`${n} 0 obj\n`); isi(); tulis('\nendobj\n'); };
    tulis('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const n = kanvas.length, kids = [];
    for (let i = 0; i < n; i++) kids.push(`${3 + i * 3} 0 R`);
    obj(1, () => tulis('<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>'));
    obj(2, () => tulis(`<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${n} >>`));
    const PW = 595.276, PH = 841.89;
    for (let i = 0; i < n; i++) {
      const c = kanvas[i];
      const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.95));
      const jpg = new Uint8Array(await blob.arrayBuffer());
      const p = 3 + i * 3, im = p + 1, ct = p + 2;
      obj(p, () => tulis(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im${i} ${im} 0 R >> >> /Contents ${ct} 0 R >>`));
      obj(im, () => { tulis(`<< /Type /XObject /Subtype /Image /Width ${c.width} /Height ${c.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`); tulis(jpg); tulis('\nendstream'); });
      const isi = `q ${PW} 0 0 ${PH} 0 0 cm /Im${i} Do Q`;
      obj(ct, () => tulis(`<< /Length ${isi.length} >>\nstream\n${isi}\nendstream`));
    }
    const xref = pos, jumlah = 3 + n * 3;
    tulis(`xref\n0 ${jumlah}\n0000000000 65535 f \n`);
    for (let i = 1; i < jumlah; i++) tulis(String(offset[i]).padStart(10, '0') + ' 00000 n \n');
    tulis(`trailer\n<< /Size ${jumlah} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(bagian, { type: 'application/pdf' });
  }

  /* ---------- halaman ---------- */
  let daftar = [], umum = '', pilih = new Map(), hari = '', kosong = { S: 0, M: 0, L: 0 }, sibuk = false;
  const kunciHari = p => String(p.untuk_ms || p.untuk || '-');
  const diHari = () => daftar.filter(p => !hari || kunciHari(p) === hari);
  function stikerTerpilih() {
    const out = [];
    for (const p of diHari()) {
      const s = pilih.get(p.kode); if (!s) continue;
      p.cups.forEach((c, i) => { if (s.cup[i]) out.push({ u: c.u, menu: c.menu, nama: s.nama, kode: p.kode, url: p.url }); });
    }
    for (const u of ['S', 'M', 'L']) for (let i = 0; i < kosong[u]; i++) out.push({ u, menu: '', nama: '', kode: '', url: umum });
    return out;
  }
  function renderDaftar(view) {
    const list = diHari();
    view.querySelector('[data-s-daftar]').innerHTML = list.length ? list.map(p => {
      const s = pilih.get(p.kode), on = s.cup.filter(Boolean).length;
      return `<section class="card" data-ord="${esc(p.kode)}"><div class="card-h"><label class="cek" style="font-weight:650"><input type="checkbox" data-ord-on="${esc(p.kode)}"${on === p.cups.length && on ? ' checked' : ''}> ${esc(p.nama)}</label><span class="chip ${p.status === 'selesai' ? 'ok' : p.status === 'baru' ? 'warn' : 'info'}">${p.status === 'selesai' ? 'Selesai' : p.status === 'baru' ? 'Belum diterima' : 'Diproses'}</span></div>
        <p class="meta" style="font-size:12.5px;color:var(--ink3);margin-top:4px">${esc(p.kode)} · ${esc(p.isi || '')}</p>
        <label class="f" style="margin-top:10px">Nama yang dicetak<input type="text" maxlength="16" value="${esc(s.nama)}" data-nama="${esc(p.kode)}"></label>
        <div class="pilihan" style="margin-top:10px">${p.cups.length ? p.cups.map((c, i) => `<label><input type="checkbox" data-cup="${esc(p.kode)}" data-i="${i}"${s.cup[i] ? ' checked' : ''}> ${esc(c.menu)} · ${UK[c.u] ? UK[c.u].nama : c.u}</label>`).join('') : '<span class="muted" style="font-size:13px">Pesanan lama tanpa rincian cup.</span>'}</div></section>`;
    }).join('') : '<p class="empty">Belum ada pesanan untuk hari ini.</p>';
  }
  let pratinjauT = 0;
  function ringkas(view) {
    const st = stikerTerpilih(), n = { S: 0, M: 0, L: 0 }; st.forEach(s => { n[s.u]++; });
    const hal = susun(st).length;
    view.querySelector('[data-s-ringkas]').innerHTML = st.length ? `<b>${st.length} stiker</b>: ${n.S} Small, ${n.M} Medium, ${n.L} Large · ${hal} halaman A4` : 'Belum ada stiker yang dipilih.';
    view.querySelector('[data-s-pdf]').disabled = !st.length || sibuk;
    clearTimeout(pratinjauT); pratinjauT = setTimeout(() => pratinjau(view), 250);
  }
  async function pratinjau(view) {
    const box = view.querySelector('[data-s-pratinjau]'); if (!box) return;
    const st = stikerTerpilih(), hal = susun(st);
    if (!hal.length) { box.innerHTML = ''; return; }
    const out = [];
    for (let i = 0; i < hal.length; i++) { const c = await gambarHalaman(hal[i], 4, i + 1, hal.length, judulHari()); out.push(c.toDataURL('image/png')); }
    if (!view.isConnected) return;
    box.innerHTML = out.map((u, i) => `<img src="${u}" alt="Pratinjau halaman ${i + 1}" style="width:100%;max-width:520px;display:block;margin:0 auto;border-radius:6px;box-shadow:0 6px 24px rgba(0,0,0,.25);background:#fff">`).join('');
  }
  const judulHari = () => { const p = diHari()[0]; return hari && p ? (p.untuk || '') : ''; };

  MA.halaman('stiker', {
    judul: 'Cetak stiker cup',
    async render(view) {
      view.innerHTML = MA.intro('stiker', 'Satu stiker untuk setiap cup: nama pembeli, nama minuman, ukuran, dan QR kuis khusus pesanan itu (1 jawaban per cup). Ukuran stiker mengikuti ukuran cup yang dipesan.', [
        'Pilih hari jual. Semua pesanan hari itu otomatis tercentang.',
        'Hilangkan centang pesanan atau cup yang tidak mau dicetak. Nama yang dicetak bisa diubah.',
        'Perlu stiker cadangan untuk pembeli langsung? Isi jumlah <b>Stiker tanpa nama</b> (nama dan minuman ditulis tangan).',
        'Tekan <b>Unduh PDF A4</b>. Saat mencetak pilih skala <b>100% / Actual size</b>, lalu cek garis kalibrasi di atas kertas harus tepat 5 cm.',
        'Ukuran: Small 58 × 40 mm, Medium 48 × 66 mm, Large 52 × 76 mm. Sudutnya tajam supaya mudah dipotong pakai cutter.'
      ]) + `<section class="card"><div class="card-h"><h2>1. Pilih pesanan</h2></div>
          <div class="tools" style="margin-top:12px"><select aria-label="Hari jual" data-s-hari></select><button class="btn ghost sm" type="button" data-s-semua>Pilih semua</button><button class="btn ghost sm" type="button" data-s-kosong>Kosongkan</button></div></section>
        <div class="stack" data-s-daftar><p class="loading">Memuat…</p></div>
        <section class="card"><h2>2. Stiker tanpa nama (cadangan)</h2><p class="ket">Untuk pembeli langsung. QR-nya kuis umum: satu nomor WhatsApp hanya bisa menjawab sekali.</p>
          <div class="grid3" style="margin-top:12px">${['S', 'M', 'L'].map(u => `<label class="f">${UK[u].nama} (${UK[u].oz} oz)<input type="number" min="0" max="60" value="${kosong[u]}" inputmode="numeric" data-s-kosong-n="${u}"></label>`).join('')}</div></section>
        <section class="card"><h2>3. Unduh</h2><p style="margin-top:8px" data-s-ringkas></p>
          <div class="row" style="margin-top:12px"><button class="btn" type="button" data-s-pdf disabled>Unduh PDF A4</button></div>
          <p class="ket">Tempel stiker di bagian cup yang paling lurus sebelum cup diisi es, supaya tidak basah. Jangan tutup QR-nya.</p></section>
        <section class="grup"><h3>Pratinjau (sama dengan PDF)</h3><div class="stack" data-s-pratinjau></div></section>`;
      const d = await api('stiker');
      daftar = d.daftar.map(p => ({ ...p, cups: p.cups || [] })); umum = d.umum;
      if (d.soal) aturan = { soal: d.soal, lulus: d.lulus || d.soal };
      daftar.forEach(p => { if (!pilih.has(p.kode)) pilih.set(p.kode, { nama: namaCetak(p.nama), cup: p.cups.map(() => true) }); });
      const hs = []; daftar.forEach(p => { const k = kunciHari(p); if (!hs.some(h => h.k === k)) hs.push({ k, label: p.untuk || 'Tanpa tanggal' }); });
      if (!hs.some(h => h.k === hari)) hari = hs[0] ? hs[0].k : '';
      const sel = view.querySelector('[data-s-hari]');
      sel.innerHTML = hs.map(h => `<option value="${esc(h.k)}">${esc(h.label)}</option>`).join('') + '<option value="">Semua hari</option>';
      sel.value = hari;
      sel.addEventListener('change', () => { hari = sel.value; renderDaftar(view); ringkas(view); });
      renderDaftar(view); ringkas(view);
      view.addEventListener('change', e => {
        const t = e.target;
        if (t.dataset.ordOn) { const s = pilih.get(t.dataset.ordOn); s.cup = s.cup.map(() => t.checked); renderDaftar(view); ringkas(view); }
        else if (t.dataset.cup) { pilih.get(t.dataset.cup).cup[Number(t.dataset.i)] = t.checked; renderDaftar(view); ringkas(view); }
      });
      view.addEventListener('input', e => {
        const t = e.target;
        if (t.dataset.nama) { pilih.get(t.dataset.nama).nama = t.value.trim(); ringkas(view); }
        if (t.dataset.sKosongN) { kosong[t.dataset.sKosongN] = Math.max(0, Math.min(60, Math.floor(Number(t.value) || 0))); ringkas(view); }
      });
      view.querySelector('[data-s-semua]').addEventListener('click', () => { diHari().forEach(p => { const s = pilih.get(p.kode); s.cup = s.cup.map(() => true); }); renderDaftar(view); ringkas(view); });
      view.querySelector('[data-s-kosong]').addEventListener('click', () => { diHari().forEach(p => { const s = pilih.get(p.kode); s.cup = s.cup.map(() => false); }); renderDaftar(view); ringkas(view); });
      view.querySelector('[data-s-pdf]').addEventListener('click', async e => {
        const b = e.currentTarget, st = stikerTerpilih(), hal = susun(st);
        if (!hal.length) return;
        sibuk = true; b.disabled = true; b.textContent = 'Membuat PDF…';
        try {
          const kanvas = [];
          for (let i = 0; i < hal.length; i++) { b.textContent = `Menggambar halaman ${i + 1}/${hal.length}…`; kanvas.push(await gambarHalaman(hal[i], 300 / 25.4, i + 1, hal.length, judulHari())); }
          b.textContent = 'Menyimpan PDF…';
          const pdf = await buatPDF(kanvas);
          kanvas.forEach(c => { c.width = c.height = 0; });
          MA.unduh(`stiker-cup-${MA.hariIni()}.pdf`, pdf);
          toast(`PDF ${hal.length} halaman siap. Cetak skala 100%.`, 4500);
        } catch (err) { toast('PDF gagal dibuat: ' + (err.message || err), 6000); }
        finally { sibuk = false; b.textContent = 'Unduh PDF A4'; b.disabled = false; }
      });
    }
  });
  MA.stiker = { gambarHalaman, susun, buatPDF, DIM };
})();
