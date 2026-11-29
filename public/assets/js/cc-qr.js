/*
  Code Caffeine: alat QR bersama (butuh qr.js = qrcode-generator, MIT).
  - CCQR.svg(teks, opsi)        -> string <svg> tajam untuk cetak & layar
  - CCQR.canvas(teks, px)       -> <canvas> QR (untuk gambar yang disimpan)
  - CCQR.qrisDinamis(kode, Rp)  -> kode QRIS dengan nominal terisi (tag 54, CRC dihitung ulang)
  - CCQR.qrisValid(kode)        -> true kalau format & CRC QRIS benar
*/
(function () {
  'use strict';

  function matriks(teks, ecc) {
    const q = window.qrcode(0, ecc || 'M');
    q.addData(teks);
    q.make();
    const n = q.getModuleCount(), m = [];
    for (let y = 0; y < n; y++) { const r = []; for (let x = 0; x < n; x++) r.push(q.isDark(y, x)); m.push(r); }
    return m;
  }

  // Satu <path> per QR, modul yang berurutan dalam satu baris digabung supaya tidak ada garis tipis saat dicetak.
  function svg(teks, o = {}) {
    const m = matriks(teks, o.ecc), n = m.length, tepi = o.tepi == null ? 4 : o.tepi, uk = n + tepi * 2;
    let d = '';
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!m[y][x]) continue;
        let w = 1; while (x + w < n && m[y][x + w]) w++;
        d += `M${x + tepi} ${y + tepi}h${w}v1h-${w}z`;
        x += w - 1;
      }
    }
    const bg = o.latar ? `<rect width="${uk}" height="${uk}" fill="${o.latar}"/>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${uk} ${uk}" shape-rendering="crispEdges"${o.kelas ? ` class="${o.kelas}"` : ''} role="img" aria-label="${o.label || 'QR code'}">${bg}<path d="${d}" fill="${o.warna || '#000'}"/></svg>`;
  }

  function canvas(teks, px, o = {}) {
    const m = matriks(teks, o.ecc), n = m.length, tepi = o.tepi == null ? 4 : o.tepi;
    const sel = Math.max(1, Math.floor(px / (n + tepi * 2))), uk = sel * (n + tepi * 2);
    const c = document.createElement('canvas'); c.width = c.height = uk;
    const g = c.getContext('2d');
    g.fillStyle = o.latar || '#fff'; g.fillRect(0, 0, uk, uk);
    g.fillStyle = o.warna || '#000';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y][x]) g.fillRect((x + tepi) * sel, (y + tepi) * sel, sel, sel);
    return c;
  }

  /* ---------------- QRIS (standar EMVCo) ---------------- */
  function crc16(s) {
    let c = 0xFFFF;
    for (const b of new TextEncoder().encode(s)) {
      c ^= b << 8;
      for (let i = 0; i < 8; i++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF;
    }
    return c.toString(16).toUpperCase().padStart(4, '0');
  }
  function urai(p) {
    const out = []; let i = 0;
    while (i < p.length) {
      const t = p.substr(i, 2), l = Number(p.substr(i + 2, 2));
      if (!/^\d{2}$/.test(t) || !Number.isInteger(l) || i + 4 + l > p.length) throw new Error('QRIS rusak');
      out.push([t, p.substr(i + 4, l)]); i += 4 + l;
    }
    return out;
  }
  function qrisValid(p) {
    try { p = String(p || ''); urai(p); return /^000201/.test(p) && /6304[0-9A-F]{4}$/.test(p) && crc16(p.slice(0, -4)) === p.slice(-4); }
    catch (e) { return false; }
  }
  // Statis (01=11) -> dinamis (01=12) dengan nominal di tag 54. Tag lain tidak diubah.
  function qrisDinamis(p, rupiah) {
    const n = Math.round(Number(rupiah));
    if (!qrisValid(p) || !(n > 0)) return p;
    const f = urai(p).filter(([t]) => t !== '63' && t !== '54');
    const i01 = f.findIndex(([t]) => t === '01');
    if (i01 >= 0) f[i01] = ['01', '12']; else f.splice(1, 0, ['01', '12']);
    let pos = f.findIndex(([t]) => t > '54'); if (pos < 0) pos = f.length;
    f.splice(pos, 0, ['54', String(n)]);
    const isi = f.map(([t, v]) => t + String(v.length).padStart(2, '0') + v).join('') + '6304';
    return isi + crc16(isi);
  }

  window.CCQR = { svg, canvas, matriks, crc16, qrisValid, qrisDinamis };
})();
