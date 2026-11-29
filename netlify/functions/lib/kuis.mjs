// Kuis QR di cup: token bertanda tangan per pesanan, bank soal, sesi, dan penilaian.
// Kunci jawaban HANYA ada di server. Halaman kuis cuma bisa dipakai lewat token dari QR di stiker cup.
import crypto from 'node:crypto';

// Rahasia untuk menandatangani token & sesi. Di Netlify diisi lewat env KUIS_SECRET.
function rahasia() {
  return process.env.KUIS_SECRET || ('lokal-' + (process.env.MASTER_KEYS || 'code-caffeine'));
}
const ALFA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function tanda(teks, panjang) {
  const h = crypto.createHmac('sha256', rahasia()).update(teks).digest();
  let out = '';
  for (let i = 0; i < panjang; i++) out += ALFA[h[i] % ALFA.length];
  return out;
}
const sama = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const KODE_UMUM = 'UMUM';

// Token = KODE-TANDA. KODE: pesanan web (W + 5), Challenge (CC + 5), atau UMUM (stiker tanpa nama).
export function buatToken(kode) { return `${kode}-${tanda('kuis:' + kode, 7)}`; }
export function bacaToken(t) {
  const m = /^(W[A-Z0-9]{5}|CC[A-Z0-9]{5}|UMUM)-([A-Z0-9]{7})$/.exec(String(t || '').trim().toUpperCase());
  if (!m || !sama(m[2], tanda('kuis:' + m[1], 7))) return null;
  return { kode: m[1], jenis: m[1] === KODE_UMUM ? 'umum' : m[1].startsWith('CC') ? 'challenge' : 'web' };
}
export const urlKuis = (origin, kode) => `${origin}/k/${buatToken(kode)}`;

/* ---------------- bank soal ---------------- */
// pilihan: opsi a–d, benar = id opsi. isian: daftar jawaban yang diterima (dibandingkan setelah dinormalkan).
export const SOAL = [
  { id: 'p418', tipe: 'pilihan', teks: 'Kode status HTTP 418 punya nama yang nyambung dengan dunia minuman. Apa namanya?',
    opsi: { a: "I'm a teapot", b: 'Coffee not found', c: 'Payment required', d: 'Too many requests' }, benar: 'a' },
  { id: 'pjs', tipe: 'pilihan', teks: 'Di JavaScript, apa hasil dari "2" + 2?',
    opsi: { a: '4', b: '"22"', c: 'NaN', d: 'Error' }, benar: 'b' },
  { id: 'pespresso', tipe: 'pilihan', teks: 'Espresso dibuat dengan cara…',
    opsi: { a: 'Merebus bubuk kopi bersama gula', b: 'Menekan air panas bertekanan tinggi melewati bubuk kopi halus', c: 'Merendam bubuk kopi semalaman di air dingin', d: 'Meneteskan air pelan-pelan lewat kertas saring' }, benar: 'b' },
  { id: 'pamericano', tipe: 'pilihan', teks: 'Americano adalah espresso yang ditambah…',
    opsi: { a: 'Susu', b: 'Air', c: 'Cokelat', d: 'Krim kocok' }, benar: 'b' },
  { id: 'pjava', tipe: 'pilihan', teks: 'Bahasa pemrograman yang logonya cangkir kopi panas adalah…',
    opsi: { a: 'Python', b: 'Kotlin', c: 'Java', d: 'C++' }, benar: 'c' },
  { id: 'pmatcha', tipe: 'pilihan', teks: 'Matcha dibuat dari…',
    opsi: { a: 'Daun teh hijau yang digiling jadi bubuk halus', b: 'Biji kopi hijau yang belum disangrai', c: 'Daun pandan yang dikeringkan', d: 'Teh hitam yang difermentasi' }, benar: 'a' },
  { id: 'pdalgona', tipe: 'pilihan', teks: 'Busa dalgona coffee dibuat dengan mengocok kopi instan, gula, dan…',
    opsi: { a: 'Susu cair', b: 'Air panas', c: 'Krimer kental', d: 'Es serut' }, benar: 'b' },
  { id: 'pcpu', tipe: 'pilihan', teks: 'Kepanjangan CPU adalah…',
    opsi: { a: 'Computer Personal Unit', b: 'Central Program Utility', c: 'Central Processing Unit', d: 'Core Processing Unit' }, benar: 'c' },
  { id: 'pgit', tipe: 'pilihan', teks: 'Di Git, perintah untuk menyimpan perubahan ke riwayat repositori lokal adalah…',
    opsi: { a: 'git push', b: 'git commit', c: 'git clone', d: 'git pull' }, benar: 'b' },
  { id: 'phtml', tipe: 'pilihan', teks: 'Di HTML, tag untuk membuat tautan (link) ke halaman lain adalah…',
    opsi: { a: '<link>', b: '<href>', c: '<a>', d: '<url>' }, benar: 'c' },
  { id: 'pcss', tipe: 'pilihan', teks: 'Di CSS, properti untuk mengubah warna teks adalah…',
    opsi: { a: 'font-color', b: 'text-color', c: 'foreground', d: 'color' }, benar: 'd' },

  { id: 'ibiner', tipe: 'isian', teks: 'Ubah bilangan biner 1010 ke desimal.', petunjuk: 'Tulis angkanya', terima: ['10', 'sepuluh'] },
  { id: 'ipangkat', tipe: 'isian', teks: 'Berapa hasil 2 pangkat 10?', petunjuk: 'Tulis angkanya', terima: ['1024'] },
  { id: 'ibyte', tipe: 'isian', teks: 'Satu byte terdiri dari berapa bit?', petunjuk: 'Tulis angkanya', terima: ['8', 'delapan'] },
  { id: 'ilen', tipe: 'isian', teks: 'Di Python, apa hasil dari len("kopi")?', petunjuk: 'Tulis hasilnya', terima: ['4', 'empat'] },
  { id: 'ihex', tipe: 'isian', teks: 'Sistem bilangan heksadesimal memakai basis berapa?', petunjuk: 'Tulis angkanya', terima: ['16', 'enambelas', 'basis16'] },
  { id: 'iff', tipe: 'isian', teks: 'Berapa nilai desimal dari bilangan heksadesimal FF?', petunjuk: 'Tulis angkanya', terima: ['255'] },
  { id: 'ifloor', tipe: 'isian', teks: 'Di Python, apa hasil dari 7 // 2?', petunjuk: 'Tulis hasilnya', terima: ['3', 'tiga'] },
  { id: 'ibin5', tipe: 'isian', teks: 'Ubah bilangan desimal 5 ke biner.', petunjuk: 'Tulis dengan angka 0 dan 1', terima: ['101', '0101'] }
];
const PER_SESI = { pilihan: 2, isian: 1 };

// Pertanyaan umpan balik (bukan kuis, tidak dinilai)
export const RATING = ['Kurang', 'Biasa', 'Cukup enak', 'Enak', 'Enak banget'];
export const TINGKATKAN = ['Rasa', 'Harga', 'Ukuran cup', 'Kecepatan antar', 'Kemasan dan tampilan', 'Sudah oke semua'];

const acak = arr => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function pilihSoal() {
  const ids = [];
  for (const [tipe, n] of Object.entries(PER_SESI)) ids.push(...acak(SOAL.filter(s => s.tipe === tipe)).slice(0, n).map(s => s.id));
  return acak(ids);
}
// Soal untuk dikirim ke HP (tanpa kunci), urutan opsi diacak
export function soalPublik(ids) {
  return ids.map(id => SOAL.find(s => s.id === id)).filter(Boolean).map(s => s.tipe === 'pilihan'
    ? { id: s.id, tipe: s.tipe, teks: s.teks, opsi: acak(Object.entries(s.opsi)).map(([k, v]) => ({ k, v })) }
    : { id: s.id, tipe: s.tipe, teks: s.teks, petunjuk: s.petunjuk });
}

/* ---------------- sesi bertanda tangan ---------------- */
const SESI_MENIT = 30;
export function buatSesi(token, ids) {
  const isi = Buffer.from(JSON.stringify({ t: token, s: ids, e: Date.now() + SESI_MENIT * 60000 })).toString('base64url');
  return `${isi}.${tanda('sesi:' + isi, 16)}`;
}
export function bacaSesi(sesi, token) {
  const [isi, sig] = String(sesi || '').split('.');
  if (!isi || !sig || !sama(sig, tanda('sesi:' + isi, 16))) return { error: 'Sesi kuis tidak valid. Muat ulang halaman.' };
  let d; try { d = JSON.parse(Buffer.from(isi, 'base64url').toString()); } catch (e) { return { error: 'Sesi kuis tidak valid. Muat ulang halaman.' }; }
  if (d.t !== token) return { error: 'Sesi kuis tidak cocok dengan QR ini. Muat ulang halaman.' };
  if (Date.now() > d.e) return { error: 'Waktu menjawab sudah habis (30 menit). Muat ulang halaman untuk soal baru.' };
  return { ids: d.s };
}

/* ---------------- penilaian ---------------- */
export const normal = v => String(v == null ? '' : v).toLowerCase().normalize('NFKC').replace(/["'`’‘“”\s.,]/g, '');
export function nilai(ids, jawab) {
  return ids.map(id => {
    const s = SOAL.find(x => x.id === id);
    const j = String((jawab || {})[id] == null ? '' : jawab[id]).slice(0, 60);
    const benar = !!s && (s.tipe === 'pilihan' ? j === s.benar : s.terima.map(normal).includes(normal(j)));
    return { id, jawab: s && s.tipe === 'pilihan' ? (s.opsi[j] || '') : j, benar };
  });
}
export const teksSoal = id => (SOAL.find(s => s.id === id) || {}).teks || id;
