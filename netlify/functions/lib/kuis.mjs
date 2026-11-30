// Kuis QR di cup: token bertanda tangan per pesanan, bank soal, sesi, dan penilaian.
// Kunci jawaban HANYA dihitung di server. Halaman kuis cuma bisa dipakai lewat token dari QR di stiker cup.
//
// Soal sengaja dibuat dari hal yang hanya ada di Code Caffeine (harga & urutan menu di web, aturan kartu
// stamp, game Caffeine Challenge, tulisan di stiker cup), jadi tidak bisa dijawab dengan bertanya ke AI.
// Angka dan nama menu diambil dari pengaturan toko yang sedang berlaku, jadi soal selalu cocok dengan web.
// Soal untuk satu nomor WA di satu QR selalu sama (dibuat dari benih token + nomor), jadi memuat ulang
// halaman tidak bisa dipakai untuk mengganti soal sampai dapat yang gampang.
import crypto from 'node:crypto';
import SIM from '../../../public/main/sim.js';
import { menuAktif } from './katalog.mjs';
import { CAP_GRATIS } from './poin.mjs';
import { rupiah } from './util.mjs';

// Rahasia untuk menandatangani token & sesi. Di Netlify diisi lewat env KUIS_SECRET.
function rahasia() {
  return process.env.KUIS_SECRET || ('lokal-' + (process.env.MASTER_KEYS || 'code-caffeine'));
}
const ALFA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const hmac = teks => crypto.createHmac('sha256', rahasia()).update(teks).digest();
function tanda(teks, panjang) {
  const h = hmac(teks);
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

/* ---------------- aturan ---------------- */
export const JUMLAH_SOAL = 5;
export const LULUS_MIN = 5;                 // benar minimal berapa untuk dapat +1 cap (sekarang: semua)
export const CAP_GRATIS_TEKS = `Kumpulkan ${CAP_GRATIS} cap untuk 1 cup Small gratis.`;
export const NAMA_TIM = 'Bytepreneur';      // sesuai bagian "Tentang" di web
const JUMLAH_TIM = 6;                       // "enam mahasiswa Teknik Informatika" di bagian Tentang
const ANGKA_KATA = ['nol', 'satu', 'dua', 'tiga', 'empat', 'lima', 'enam', 'tujuh', 'delapan', 'sembilan', 'sepuluh', 'sebelas', 'dua belas'];
// nama & jumlah anggota bisa diubah dari master admin (Teks halaman web); kuis memakai yang sama dengan web
const namaTim = C => (C.teks && C.teks.namaTim) || NAMA_TIM;
const jumlahTim = C => (C.teks && Number(C.teks.jumlahTim)) || JUMLAH_TIM;
const TULISAN_STIKER = 'diracik untuk';     // tercetak di bar nama setiap stiker cup: "// diracik untuk"
const VERSI = 2;                            // naikkan kalau bank soal diubah, supaya sesi lama diminta muat ulang

// Pertanyaan umpan balik (bukan kuis, tidak dinilai)
export const RATING = ['Kurang', 'Biasa', 'Cukup enak', 'Enak', 'Enak banget'];
export const TINGKATKAN = ['Rasa', 'Harga', 'Ukuran cup', 'Kecepatan antar', 'Kemasan dan tampilan', 'Sudah oke semua'];

/* ---------------- membaca jawaban ketikan ---------------- */
export const normal = v => String(v == null ? '' : v).toLowerCase().normalize('NFKC').replace(/["'`’‘“”\s.,!?;:()\-_/]/g, '');

// Angka bebas format: "37000", "37.000", "Rp37.000,-", "37rb", "37 ribu", "37k", "skor 3.000"
export function bacaAngka(v) {
  let s = String(v == null ? '' : v).toLowerCase().normalize('NFKC').replace(/\s+/g, '').replace(/idr|rp\.?/g, '');
  s = s.replace(/[,.]-$/, '').replace(/,00$/, '');
  const m = /(\d[\d.,]*)(ribu|rb|k)?/.exec(s);
  if (!m) return NaN;
  if (m[2]) {
    const x = m[1].replace(/[.,]$/, '');
    if (!/^\d+([.,]\d{1,2})?$/.test(x)) return NaN;
    return Math.round(parseFloat(x.replace(',', '.')) * 1000);
  }
  const x = m[1].replace(/[.,]/g, '');
  return /^\d+$/.test(x) ? Number(x) : NaN;
}
const bacaBasis = (v, basis) => {
  let s = normal(v);
  if (basis === 2) s = s.replace(/^0b/, '').replace(/b$/, '');
  if (basis === 16) s = s.replace(/^0x/, '').replace(/h$/, '');
  const pola = basis === 2 ? /^[01]+$/ : /^[0-9a-f]+$/;
  return pola.test(s) ? parseInt(s, basis) : NaN;
};
// Salah ketik satu huruf masih diterima untuk jawaban kata yang panjang
function jarak(a, b) {
  if (Math.abs(a.length - b.length) > 1) return 2;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const cocokKata = (jawab, target) => {
  const j = normal(jawab), t = normal(target);
  return !!j && (j === t || (t.length >= 8 && jarak(j, t) <= 1));
};

/* ---------------- angka acak berbenih ---------------- */
function rngDari(benih) {
  let a = hmac('soal:' + benih).readUInt32LE(0);
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const ambil = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const kocok = (rng, arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fmt = n => Number(n).toLocaleString('id-ID');

// Opsi pilihan ganda: jawaban benar + pengecoh unik, diambil acak lalu diurutkan/diacak
function opsiDari(rng, benar, pengecoh, n = 4, urut) {
  const lain = kocok(rng, [...new Set(pengecoh.filter(x => x !== benar))]).slice(0, n - 1);
  const semua = [benar, ...lain];
  return urut ? semua.sort(urut) : kocok(rng, semua);
}

/* ---------------- bank soal ----------------
   Setiap jenis soal punya slot. Satu sesi = 1 soal stiker cup + 2 soal web (pilihan ganda)
   + 1 soal hitungan + 1 soal isian, jadi selalu campuran pilihan ganda dan ketik. Setiap buat() mengembalikan null kalau datanya tidak cukup. */
const ukuranDari = C => C.ukuran || [];
const hargaMenu = C => menuAktif(C).flatMap(m => ukuranDari(C).filter(u => m.harga && m.harga[u.id] > 0).map(u => ({ m, u, h: m.harga[u.id] })));

const BANK = [
  // ---- stiker cup (harus pegang cup-nya) ----
  { id: 'stiker', slot: 'cup', tema: 'stiker', label: 'Tulisan di stiker cup (pilihan)', buat: (C, rng) => ({
    tipe: 'pilihan',
    teks: 'Lihat stiker di cup-mu. Di bar nama paling bawah ada tulisan kecil yang diawali tanda //. Apa lanjutannya?',
    opsi: kocok(rng, [TULISAN_STIKER, 'dibuat untuk', 'spesial untuk', 'dipesan oleh']), benar: TULISAN_STIKER }) },
  { id: 'stiker-tulis', slot: 'cup', tema: 'stiker', label: 'Tulisan di stiker cup (isian)', buat: () => ({
    tipe: 'isian', petunjuk: 'Tulis dua kata',
    teks: 'Lihat bar nama di bagian bawah stiker cup-mu. Tulis dua kata yang tercetak tepat setelah tanda //.',
    kunci: TULISAN_STIKER, cek: j => cocokKata(j, TULISAN_STIKER) }) },

  // ---- web Code Caffeine (pilihan ganda) ----
  { id: 'harga', slot: 'web', tema: 'harga', label: 'Harga menu', buat: (C, rng) => {
    const semua = hargaMenu(C), pilih = semua.filter(x => x.u.id !== 'M');   // Medium tampil duluan, jadi tanya S/L
    if (!pilih.length) return null;
    const x = ambil(rng, pilih);
    // pengecoh dekat dengan harga aslinya supaya tidak bisa ditebak tanpa cek web
    const lain = [...new Set([...semua.map(y => y.h), x.h + 1000, x.h + 2000, x.h - 1000, x.h - 2000])]
      .filter(h => h > 0 && h !== x.h).sort((a, b) => Math.abs(a - x.h) - Math.abs(b - x.h)).slice(0, 5);
    return { tipe: 'pilihan', teks: `Berapa harga ${x.m.nama} ukuran ${x.u.nama} di Code Caffeine?`,
      opsi: opsiDari(rng, x.h, lain, 4, (a, b) => a - b).map(rupiah), benar: rupiah(x.h) };
  } },
  { id: 'urutan', slot: 'web', tema: 'menu', label: 'Urutan menu sebagai array', buat: (C, rng) => {
    const nama = menuAktif(C).map(m => m.nama);
    if (nama.length < 3) return null;
    const i = 1 + Math.floor(rng() * (nama.length - 1));
    const pengecoh = [nama[i - 1], ...(nama[i + 1] ? [nama[i + 1]] : []), ...kocok(rng, nama)];
    const opsi = [nama[i]];
    for (const n of pengecoh) if (!opsi.includes(n) && opsi.length < Math.min(4, nama.length)) opsi.push(n);
    return { tipe: 'pilihan', opsi: kocok(rng, opsi), benar: nama[i],
      teks: `Semua menu di web Code Caffeine disimpan dalam array menu, urut sesuai kartu menu dari yang pertama. Apa isi menu[${i}]?` };
  } },
  { id: 'stamp-cap', slot: 'web', tema: 'stamp', label: 'Aturan kartu stamp (jumlah cap)', buat: (C, rng) => ({
    tipe: 'pilihan', teks: 'Di kartu stamp digital Code Caffeine, berapa cap yang harus dikumpulkan untuk dapat 1 cup gratis?',
    opsi: opsiDari(rng, CAP_GRATIS, [3, 4, 6, 7, 8, 10], 4, (a, b) => a - b).map(n => `${n} cap`), benar: `${CAP_GRATIS} cap` }) },
  { id: 'stamp-ukuran', slot: 'web', tema: 'stamp', label: 'Aturan kartu stamp (ukuran gratis)', buat: C => {
    const uk = ukuranDari(C), s = uk.find(u => u.id === 'S');
    if (!s) return null;
    return { tipe: 'pilihan', teks: 'Kalau kartu stamp Code Caffeine sudah penuh, kamu dapat 1 minuman gratis ukuran apa?',
      opsi: [...uk.map(u => u.nama), 'Bebas pilih ukuran'], benar: s.nama };
  } },
  { id: 'challenge-skor', slot: 'web', tema: 'challenge', label: 'Bonus Caffeine Challenge', buat: (C, rng) => {
    const skor = ambil(rng, [700, 1200, 1750, 1800, 2400, 2999, 3000]);
    const L = (ukuranDari(C).find(u => u.id === 'L') || { nama: 'Large' }).nama;
    const teks = { voucher: `Voucher ${rupiah(SIM.VOUCHER)}`, cap: '+1 cap kartu stamp', large: `Naik ke ${L}` };
    return { tipe: 'pilihan', teks: `Di paket tantangan Caffeine Challenge, kalau skormu ${fmt(skor)}, bonus apa yang kamu dapat?`,
      opsi: [teks.voucher, teks.cap, teks.large, '1 cup gratis'], benar: teks[SIM.tierFor(skor).key] };
  } },
  { id: 'challenge-paket', slot: 'web', tema: 'challenge', label: 'Isi paket Caffeine Challenge', buat: C => {
    const uk = ukuranDari(C);
    if (!uk.length) return null;
    return { tipe: 'pilihan', teks: 'Paket tantangan Caffeine Challenge berisi 1 cup ukuran apa?',
      opsi: [...uk.map(u => u.nama), 'Bebas pilih ukuran'], benar: SIM.TIERS[0].size };
  } },
  { id: 'game-stage', slot: 'web', tema: 'game', label: 'Tema stage 1 di game', buat: (C, rng) => {
    const nama = SIM.STAGES.map(s => s.name);
    return { tipe: 'pilihan', teks: 'Coba main game Caffeine Challenge (mode latihan gratis). Stage 1 bertema minuman apa?',
      opsi: opsiDari(rng, nama[0], nama.slice(1)), benar: nama[0] };
  } },
  { id: 'ukuran-oz', slot: 'web', tema: 'ukuran', label: 'Ukuran cup (oz)', buat: (C, rng) => {
    const uk = ukuranDari(C).filter(u => u.oz > 0);
    if (!uk.length) return null;
    const u = ambil(rng, uk);
    return { tipe: 'pilihan', teks: `Di Code Caffeine, ukuran ${u.nama} itu berapa oz?`,
      opsi: opsiDari(rng, u.oz, [...uk.map(x => x.oz), 8, 10, 18, 20], 4, (a, b) => a - b).map(n => `${n} oz`), benar: `${u.oz} oz` };
  } },
  { id: 'andalan', slot: 'web', tema: 'menu', label: 'Menu andalan', buat: (C, rng) => {
    // label Andalan hanya tampil kalau menunya tidak habis (kalau habis, labelnya diganti "Habis")
    const menu = menuAktif(C), a = menu.find(m => m.andalan);
    if (!a || a.habis || menu.length < 3) return null;
    return { tipe: 'pilihan', teks: 'Di web Code Caffeine, minuman mana yang diberi label Andalan?',
      opsi: opsiDari(rng, a.nama, menu.map(m => m.nama)), benar: a.nama };
  } },

  // ---- hitungan (perlu data dari web + sedikit ilmu IT) ----
  { id: 'harga-biner', slot: 'hitung', tema: 'harga', label: 'Harga menu dalam biner', buat: (C, rng) => {
    const pilih = hargaMenu(C).filter(x => x.h % 1000 === 0 && x.h !== 20000);
    if (!pilih.length) return null;
    const x = ambil(rng, pilih), k = x.h / 1000;
    return { tipe: 'isian', petunjuk: 'Tulis dengan angka 0 dan 1',
      teks: `Cek harga ${x.m.nama} ukuran ${x.u.nama} di web Code Caffeine, lalu tulis dalam ribuan (contoh: Rp20.000 jadi 20). Ubah angka itu ke bilangan biner.`,
      kunci: k.toString(2), cek: j => bacaBasis(j, 2) === k };
  } },
  { id: 'harga-hex', slot: 'hitung', tema: 'harga', label: 'Harga menu dalam heksadesimal', buat: (C, rng) => {
    const pilih = hargaMenu(C).filter(x => x.h % 1000 === 0 && x.h >= 10000 && x.h !== 20000);
    if (!pilih.length) return null;
    const x = ambil(rng, pilih), k = x.h / 1000;
    return { tipe: 'isian', petunjuk: 'Tulis dalam heksadesimal',
      teks: `Cek harga ${x.m.nama} ukuran ${x.u.nama} di web Code Caffeine, lalu tulis dalam ribuan (contoh: Rp20.000 jadi 20). Ubah angka itu ke heksadesimal.`,
      kunci: k.toString(16).toUpperCase(), cek: j => bacaBasis(j, 16) === k };
  } },
  { id: 'harga-total', slot: 'hitung', tema: 'harga', label: 'Total harga pesanan', buat: (C, rng) => {
    const semua = hargaMenu(C);
    const a = ambil(rng, semua), lain = semua.filter(x => x.m.id !== (a && a.m.id));
    if (!a || !lain.length) return null;
    const b = ambil(rng, lain), n = 2 + Math.floor(rng() * 2), total = a.h * n + b.h;
    return { tipe: 'isian', petunjuk: 'Tulis angkanya, misal 25000',
      teks: `Berapa total harga ${n} ${a.m.nama} ${a.u.nama} dan 1 ${b.m.nama} ${b.u.nama} di Code Caffeine?`,
      kunci: rupiah(total), cek: j => bacaAngka(j) === total };
  } },

  // ---- isian fakta Code Caffeine ----
  { id: 'tim', slot: 'isian', tema: 'tim', label: 'Nama kelompok', buat: C => ({
    tipe: 'isian', petunjuk: 'Tulis namanya',
    teks: 'Code Caffeine dijalankan oleh kelompok mahasiswa Teknik Informatika UMP. Apa nama kelompoknya?',
    kunci: namaTim(C), cek: j => cocokKata(String(j).replace(/^\s*(kelompok|tim)\s+/i, ''), namaTim(C)) }) },
  { id: 'tim-jumlah', slot: 'isian', tema: 'tim', label: 'Jumlah anggota tim', buat: C => ({
    tipe: 'isian', petunjuk: 'Tulis angkanya',
    teks: 'Menurut web Code Caffeine, ada berapa mahasiswa yang menjalankan Code Caffeine?',
    kunci: String(jumlahTim(C)), cek: j => bacaAngka(j) === jumlahTim(C) || normal(j).replace(/(orang|mahasiswa|anggota)$/, '') === normal(ANGKA_KATA[jumlahTim(C)] || '') }) },
  { id: 'lokasi', slot: 'isian', tema: 'lokasi', label: 'Titik ambil sendiri', buat: C => {
    const lok = String(C.lokasiAmbil || '').trim();
    if (!lok || lok.length > 30) return null;
    return { tipe: 'isian', petunjuk: 'Tulis nama daerahnya',
      teks: 'Kalau tidak mau diantar, pesanan Code Caffeine bisa diambil sendiri. Di daerah mana titik ambilnya?',
      kunci: lok, cek: j => cocokKata(j, lok) || cocokKata(String(j).split(/[,(]/)[0], lok) };
  } },
  { id: 'skor-min', slot: 'isian', tema: 'challenge', label: 'Skor minimal bonus Challenge', buat: (C, rng) => {
    const L = (ukuranDari(C).find(u => u.id === 'L') || { nama: 'Large' }).nama;
    const pilih = ambil(rng, [
      { min: SIM.TIERS[2].min, teks: `skor minimal berapa supaya cup-mu naik ke ${L}?` },
      { min: SIM.TIERS[1].min, teks: 'skor minimal berapa untuk dapat bonus +1 cap kartu stamp?' }
    ]);
    return { tipe: 'isian', petunjuk: 'Tulis angkanya', teks: `Di paket tantangan Caffeine Challenge, ${pilih.teks}`,
      kunci: fmt(pilih.min), cek: j => bacaAngka(j) === pilih.min };
  } }
];
// Urutan pengambilan (hasil akhirnya diacak). Satu tema paling banyak 1 soal, kecuali harga 2.
const SLOT = ['cup', 'hitung', 'isian', 'web', 'web'];
const MAKS_TEMA = { harga: 2 };
export const labelSoal = id => (BANK.find(b => b.id === id) || {}).label || id;

// Sidik data toko yang dipakai soal. Kalau berubah di tengah sesi (harga diubah admin), soal dibuat ulang.
const sidik = C => crypto.createHash('sha256').update(JSON.stringify({
  m: menuAktif(C).map(m => [m.id, m.nama, m.harga, !!m.andalan]), u: ukuranDari(C),
  ...(C.teks && (C.teks.namaTim || C.teks.jumlahTim) ? { t: [namaTim(C), jumlahTim(C)] } : {})
})).digest('base64url').slice(0, 10);

// Soal lengkap (dengan kunci) untuk satu QR + satu nomor WA. Selalu sama untuk masukan yang sama.
export function buatSoal(token, wa, C) {
  const rng = rngDari(`${VERSI}|${token}|${wa}`);
  const dipakai = new Set(), tema = {}, hasil = [];
  for (const slot of SLOT) {
    const calon = BANK.filter(x => x.slot === slot && !dipakai.has(x.id) && (tema[x.tema] || 0) < (MAKS_TEMA[x.tema] || 1));
    for (const b of kocok(rng, calon)) {
      const q = b.buat(C, rng);
      if (q) { dipakai.add(b.id); tema[b.tema] = (tema[b.tema] || 0) + 1; hasil.push({ id: b.id, label: b.label, ...q }); break; }
    }
  }
  return kocok(rng, hasil);
}
// Soal untuk dikirim ke HP: tanpa kunci jawaban
export const soalPublik = soal => soal.map(s => s.tipe === 'pilihan'
  ? { id: s.id, tipe: s.tipe, teks: s.teks, opsi: s.opsi }
  : { id: s.id, tipe: s.tipe, teks: s.teks, petunjuk: s.petunjuk });

/* ---------------- sesi bertanda tangan ---------------- */
const SESI_MENIT = 30;
export function buatSesi(token, wa, C) {
  const isi = Buffer.from(JSON.stringify({ t: token, w: wa, v: VERSI, h: sidik(C), e: Date.now() + SESI_MENIT * 60000 })).toString('base64url');
  return `${isi}.${tanda('sesi:' + isi, 16)}`;
}
export function bacaSesi(sesi, token, C) {
  const ulang = 'Sesi kuis tidak valid. Muat ulang halaman.';
  const [isi, sig] = String(sesi || '').split('.');
  if (!isi || !sig || !sama(sig, tanda('sesi:' + isi, 16))) return { error: ulang };
  let d; try { d = JSON.parse(Buffer.from(isi, 'base64url').toString()); } catch (e) { return { error: ulang }; }
  if (d.t !== token) return { error: 'Sesi kuis tidak cocok dengan QR ini. Muat ulang halaman.' };
  if (d.v !== VERSI) return { error: 'Soal kuis baru saja diperbarui. Muat ulang halaman, jawabanmu yang sudah diisi tetap tersimpan.', ulang: true };
  if (Date.now() > d.e) return { error: 'Waktu sesi habis. Muat ulang halaman, soal dan jawabanmu tetap sama.', kadaluarsa: true };
  if (d.h !== sidik(C)) return { error: 'Menu atau harga baru saja diubah, jadi soalnya kami perbarui. Cek lagi jawabanmu.', berubah: true };
  return { wa: d.w };
}

/* ---------------- penilaian ---------------- */
export function nilai(soal, jawab) {
  return soal.map(s => {
    const j = String((jawab || {})[s.id] == null ? '' : jawab[s.id]).trim().slice(0, 60);
    const benar = s.tipe === 'pilihan' ? normal(j) === normal(s.benar) : !!j && s.cek(j);
    return { id: s.id, label: s.label, teks: s.teks, jawab: j, kunci: s.tipe === 'pilihan' ? s.benar : s.kunci, benar };
  });
}
