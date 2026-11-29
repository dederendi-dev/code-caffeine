// QRIS (EMVCo): cek format & CRC, ambil nama merchant dan NMID dari kodenya.
export function crc16(s) {
  let c = 0xFFFF;
  for (const b of Buffer.from(s, 'utf8')) {
    c ^= b << 8;
    for (let i = 0; i < 8; i++) c = (c & 0x8000) ? ((c << 1) ^ 0x1021) & 0xFFFF : (c << 1) & 0xFFFF;
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
export function urai(p) {
  const out = []; let i = 0;
  while (i < p.length) {
    const t = p.substr(i, 2), l = Number(p.substr(i + 2, 2));
    if (!/^\d{2}$/.test(t) || !Number.isInteger(l) || i + 4 + l > p.length) return null;
    out.push([t, p.substr(i + 4, l)]); i += 4 + l;
  }
  return out;
}
export function qrisValid(p) {
  p = String(p || '');
  return /^000201/.test(p) && /6304[0-9A-F]{4}$/.test(p) && !!urai(p) && crc16(p.slice(0, -4)) === p.slice(-4);
}
export function qrisInfo(p) {
  const f = urai(p) || [];
  const tag = t => (f.find(x => x[0] === t) || [])[1] || '';
  const sub = urai(tag('51')) || [];
  return { nama: tag('59'), nmid: (sub.find(x => x[0] === '02') || [])[1] || '' };
}
