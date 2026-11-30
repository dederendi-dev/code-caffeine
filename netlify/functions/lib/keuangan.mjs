// Pembukuan kelompok (pengganti Excel Data_Kewirausahaan): iuran, menu & HPP, pengeluaran, penjualan,
// pindah dana, hitungan uang nyata, dan rekap. Rumusnya sama dengan Excel:
//   Penjualan: Total = Jumlah x Harga, HPP = Jumlah x HPP satuan (dari tabel Menu), Laba = Total - HPP
//   Rekap:     Total Modal = iuran "Modal", Total Pengeluaran = semua pengeluaran kecuali kategori "Sistem",
//              Saldo Kas = Modal + Penjualan - Pengeluaran (+ pindah dana masuk kas - keluar kas),
//              Laba Kotor = Pendapatan - HPP, Biaya Operasional = Peralatan + Operasional, Laba Bersih = Laba Kotor - Biaya Operasional
//   Netlify:   dipisah (iuran "Netlify" dan pengeluaran "Sistem"), tidak ikut kas dan laba.
// Data disimpan di Netlify Blobs (store 'keuangan', kunci 'buku'). Hanya master admin yang bisa mengubah,
// setiap perubahan dicatat (log) dan versi sebelumnya disimpan (riwayat/...), jadi bisa dipulihkan.
import crypto from 'node:crypto';
import { store } from './store.mjs';
import AWAL from './keuangan-awal.mjs';

export const KUNCI = 'buku';
export const KATEGORI = ['Bahan Baku', 'Kemasan', 'Peralatan', 'Operasional', 'Sistem'];
export const KATEGORI_KET = {
  'Bahan Baku': 'Bahan minuman: susu, kopi, matcha, gula, es batu',
  'Kemasan': 'Cup, tutup, sedotan, plastik, stiker',
  'Peralatan': 'Alat yang dipakai berkali-kali, misalnya hand mixer. Masuk biaya operasional',
  'Operasional': 'Biaya jalan usaha lain, misalnya bensin antar. Masuk biaya operasional',
  'Sistem': 'Netlify dan web. Dipisah: tidak ikut kas, pengeluaran, dan laba'
};
export const UNTUK = ['Modal', 'Netlify'];
export const UKURAN = ['Small', 'Medium', 'Large'];
export const UK_ID = { S: 'Small', M: 'Medium', L: 'Large' };
export const DANA = ['Kas', 'Netlify'];
export const BELUM = 'belum';                       // uangDi untuk penjualan yang belum dibayar pembeli
const MAKS = { iuran: 500, tagihan: 100, menu: 120, pengeluaran: 2000, penjualan: 3000, pindah: 300, hitungKas: 300 };
const LOG_MAKS = 400;

const idBaru = () => crypto.randomBytes(6).toString('base64url');
const teks = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const rp = n => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');
const TGL = /^(\d{4})-(\d{2})-(\d{2})$/;
function tglValid(s) {
  const m = TGL.exec(String(s || ''));
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3] && +m[1] >= 2025 && +m[1] <= 2028;
}
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
export const tglTeks = s => { const m = TGL.exec(s || ''); return m ? `${+m[3]} ${BULAN[+m[2] - 1]} ${m[1]}` : ''; };
export const tglWIB = ms => new Date(ms + 7 * 3600000).toISOString().slice(0, 10);

/* ---------------- data awal (dari Excel, terenkripsi di repo) ---------------- */
// File keuangan-awal.mjs berisi data Excel yang dienkripsi AES-256-GCM dengan kunci turunan KUIS_SECRET,
// supaya angka dan nama anggota tidak terbaca di repo publik.
function kunciAwal() {
  const s = process.env.KUIS_SECRET || '';
  return s ? crypto.createHmac('sha256', s).update('code-caffeine:keuangan-awal:v1').digest() : null;
}
export function bukaAwal(enc = AWAL) {
  const k = kunciAwal();
  if (!k || !enc || !enc.data) return null;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', k, Buffer.from(enc.iv, 'base64'));
    d.setAuthTag(Buffer.from(enc.tag, 'base64'));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(enc.data, 'base64')), d.final()]).toString('utf8'));
  } catch (e) { console.error('keuangan-awal tidak bisa dibuka:', e.message); return null; }
}
export function kunciAwalUntukSkrip(isi) {
  const k = kunciAwal(), iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', k, iv);
  const data = Buffer.concat([c.update(Buffer.from(JSON.stringify(isi), 'utf8')), c.final()]);
  return { v: 1, iv: iv.toString('base64'), tag: c.getAuthTag().toString('base64'), data: data.toString('base64') };
}

export function bukuKosong() {
  return {
    v: 1, rev: 0, diubah_at: null, diubah_oleh: null,
    pengaturan: { pemegang: [{ id: 'kas', nama: 'Bendahara' }], anggota: [], penerimaQris: 'kas', catatSejak: '' },
    iuran: [], tagihan: [], menu: [], pengeluaran: [], penjualan: [], pindah: [], hitungKas: [], abaikan: [], aturPesanan: {}, log: []
  };
}

const st = () => store('keuangan');
export async function bacaBuku() {
  const s = st();
  let cur = await s.getWithMetadata(KUNCI, { type: 'json' });
  if (!cur) {
    const awal = bukaAwal();
    // data awal ada tapi tidak bisa dibuka: jangan buat buku kosong (nanti data Excel tidak pernah masuk)
    if (!awal && AWAL && AWAL.data) throw new Error('Data awal keuangan tidak bisa dibuka (kunci server berbeda). Data belum dibuat, tidak ada yang hilang.');
    const b = awal ? rapikan({ ...bukuKosong(), ...awal }) : bukuKosong();
    b.rev = 1; b.diubah_at = new Date().toISOString(); b.diubah_oleh = 'Data awal';
    b.log = [{ t: b.diubah_at, oleh: 'Sistem', teks: awal ? 'Data awal diambil dari Excel Data Kewirausahaan (30 Nov 2026)' : 'Buku baru dibuat (kosong)' }];
    await s.setJSON(KUNCI, b, { onlyIfNew: true });
    cur = await s.getWithMetadata(KUNCI, { type: 'json' });
  }
  return { buku: cur.data, etag: cur.etag };
}

// Pastikan setiap baris punya id dan bidang yang benar (dipakai saat data awal dimuat)
function rapikan(b) {
  for (const t of Object.keys(MAKS)) b[t] = (b[t] || []).map(r => ({ ...r, id: r.id || idBaru() }));
  b.abaikan = b.abaikan || []; b.log = b.log || [];
  return b;
}

/* ---------------- validasi baris ---------------- */
// kosong (null, '', tidak diisi) = tidak valid, jangan dianggap 0
const kosong = v => v === null || v === undefined || (typeof v === 'string' && !v.trim()) || typeof v === 'boolean';
const bulat = (v, min, max) => { if (kosong(v)) return null; const n = Number(v); return Number.isInteger(n) && n >= min && n <= max ? n : null; };
const desimal = (v, min, max) => { if (kosong(v)) return null; const n = Math.round(Number(v) * 100) / 100; return Number.isFinite(n) && n >= min && n <= max ? n : null; };

export function validasiBaris(tabel, raw, b) {
  const r = raw || {}, salah = msg => ({ error: msg });
  const pem = new Set(b.pengaturan.pemegang.map(p => p.id));
  const tgl = () => tglValid(r.tanggal) ? r.tanggal : null;
  switch (tabel) {
    case 'iuran': {
      const x = { tanggal: tgl(), nama: teks(r.nama, 60), keterangan: teks(r.keterangan, 60), jumlah: bulat(r.jumlah, 1, 10000000), untuk: r.untuk, uangDi: r.uangDi };
      if (!x.tanggal) return salah('Isi tanggal iuran.');
      if (!x.nama) return salah('Isi nama yang membayar iuran.');
      if (x.jumlah == null) return salah('Jumlah iuran harus angka bulat, misalnya 50000.');
      if (!UNTUK.includes(x.untuk)) return salah('Pilih iuran ini untuk Modal atau Netlify.');
      if (!pem.has(x.uangDi)) return salah('Pilih siapa yang memegang uang iuran ini.');
      return { data: x };
    }
    case 'tagihan': {
      const x = { nama: teks(r.nama, 60), keterangan: teks(r.keterangan, 60), jumlah: bulat(r.jumlah, 1, 10000000), untuk: r.untuk };
      if (!x.nama) return salah('Isi nama yang belum membayar.');
      if (x.jumlah == null) return salah('Jumlah tagihan harus angka bulat, misalnya 40000.');
      if (!UNTUK.includes(x.untuk)) return salah('Pilih tagihan ini untuk Modal atau Netlify.');
      return { data: x };
    }
    case 'menu': {
      const x = { menu: teks(r.menu, 40), ukuran: r.ukuran, harga: bulat(r.harga, 0, 1000000), hpp: bulat(r.hpp, 0, 1000000), webId: teks(r.webId, 30) };
      if (!x.menu) return salah('Isi nama menu.');
      if (!UKURAN.includes(x.ukuran)) return salah('Pilih ukuran Small, Medium, atau Large.');
      if (x.harga == null || x.hpp == null) return salah('Harga dan HPP harus angka bulat (boleh 0).');
      if (!/^[a-z0-9-]{0,30}$/.test(x.webId)) x.webId = '';
      return { data: x };
    }
    case 'pengeluaran': {
      const x = { tanggal: tgl(), item: teks(r.item, 60), kategori: r.kategori, qty: desimal(r.qty, 0.01, 100000), satuan: teks(r.satuan, 20), total: bulat(r.total, 0, 50000000), uangDari: r.uangDari };
      if (!x.tanggal) return salah('Isi tanggal belanja.');
      if (!x.item) return salah('Isi nama barang yang dibeli.');
      if (!KATEGORI.includes(x.kategori)) return salah('Pilih kategori pengeluaran.');
      if (x.qty == null) return salah('Qty harus angka lebih dari 0, misalnya 1 atau 2,5.');
      if (x.total == null) return salah('Total harus angka bulat dalam rupiah, misalnya 23300.');
      if (!pem.has(x.uangDari)) return salah('Pilih uang siapa yang dipakai belanja.');
      return { data: x };
    }
    case 'penjualan': {
      const x = { tanggal: tgl(), menu: teks(r.menu, 40), ukuran: r.ukuran, jumlah: bulat(r.jumlah, 1, 500), harga: bulat(r.harga, 0, 1000000), hppSatuan: bulat(r.hppSatuan, 0, 1000000),
        penjual: teks(r.penjual, 40), pembeli: teks(r.pembeli, 60), uangDi: r.uangDi, kode: teks(r.kode, 12), catatan: teks(r.catatan, 120) };
      if (!x.tanggal) return salah('Isi tanggal penjualan (tanggal minuman diserahkan).');
      if (!x.menu) return salah('Pilih menu.');
      if (!UKURAN.includes(x.ukuran)) return salah('Pilih ukuran Small, Medium, atau Large.');
      if (x.jumlah == null) return salah('Jumlah cup harus angka bulat 1 sampai 500.');
      if (x.harga == null || x.hppSatuan == null) return salah('Harga dan HPP satuan harus angka bulat (boleh 0 untuk cup gratis).');
      if (x.uangDi !== BELUM && !pem.has(x.uangDi)) return salah('Pilih uangnya ada di siapa, atau "Belum dibayar".');
      if (x.kode && !/^(W|CC)[A-Z0-9]{5}$|^F[A-Z0-9]{5}$/.test(x.kode)) x.kode = '';
      return { data: x };
    }
    case 'pindah': {
      const x = { tanggal: tgl(), dari: r.dari, ke: r.ke, dariDana: r.dariDana, keDana: r.keDana, jumlah: bulat(r.jumlah, 1, 50000000), keterangan: teks(r.keterangan, 120) };
      if (!x.tanggal) return salah('Isi tanggal pindah uang.');
      if (!pem.has(x.dari) || !pem.has(x.ke)) return salah('Pilih uang pindah dari siapa ke siapa.');
      if (!DANA.includes(x.dariDana) || !DANA.includes(x.keDana)) return salah('Pilih dana asal dan tujuan (Kas atau Netlify).');
      if (x.dari === x.ke && x.dariDana === x.keDana) return salah('Asal dan tujuan sama, tidak ada uang yang pindah.');
      if (x.jumlah == null) return salah('Jumlah harus angka bulat, misalnya 20000.');
      return { data: x };
    }
    case 'hitungKas': {
      const x = { tanggal: tgl(), pemegang: r.pemegang, jumlah: bulat(r.jumlah, -50000000, 50000000), catatan: teks(r.catatan, 120) };
      if (!x.tanggal) return salah('Isi tanggal uang dihitung.');
      if (!pem.has(x.pemegang)) return salah('Pilih uang siapa yang dihitung.');
      if (x.jumlah == null) return salah('Jumlah uang nyata harus angka bulat.');
      return { data: x };
    }
  }
  return salah('Tabel tidak dikenal.');
}

export function validasiPengaturan(raw, b) {
  const r = raw || {}, salah = msg => ({ error: msg });
  const lama = new Map(b.pengaturan.pemegang.map(p => [p.id, p]));
  const pemegang = [];
  for (const p of (Array.isArray(r.pemegang) ? r.pemegang : []).slice(0, 12)) {
    const nama = teks(p.nama, 30);
    if (!nama) return salah('Setiap pemegang uang perlu nama.');
    let id = lama.has(p.id) ? p.id : nama.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 20) || 'orang';
    while (id === BELUM || pemegang.some(x => x.id === id) || (!lama.has(p.id) && lama.has(id))) id = id.slice(0, 16) + '-' + Math.floor(Math.random() * 900 + 100);
    pemegang.push({ id, nama });
  }
  if (!pemegang.length) return salah('Minimal satu pemegang uang.');
  // pemegang yang masih dipakai di data tidak boleh dihapus
  const dipakai = new Set([...b.iuran.map(x => x.uangDi), ...b.pengeluaran.map(x => x.uangDari), ...b.penjualan.map(x => x.uangDi),
    ...b.pindah.flatMap(x => [x.dari, x.ke]), ...b.hitungKas.map(x => x.pemegang)]);
  for (const p of b.pengaturan.pemegang) if (dipakai.has(p.id) && !pemegang.some(x => x.id === p.id)) return salah(`${p.nama} masih dipakai di data, jadi tidak bisa dihapus. Ganti namanya saja kalau perlu.`);
  const anggota = [...new Set((Array.isArray(r.anggota) ? r.anggota : []).map(a => teks(a, 60)).filter(Boolean))].slice(0, 20);
  const penerimaQris = pemegang.some(p => p.id === r.penerimaQris) ? r.penerimaQris : pemegang[0].id;
  const catatSejak = r.catatSejak && tglValid(r.catatSejak) ? r.catatSejak : '';
  return { data: { pemegang, anggota, penerimaQris, catatSejak } };
}

// Hitungan uang nyata dari data awal Excel: angka catatan saat itu = posisi uang di data awal
let _jangkarAwal = null;
function jangkarAwal() {
  if (_jangkarAwal) return _jangkarAwal;
  _jangkarAwal = {};
  const awal = bukaAwal();
  if (awal && awal.hitungKas) {
    const b = { ...bukuKosong(), ...awal, hitungKas: [] };
    const pos = hitung(b).posisi;
    for (const h of awal.hitungKas) { const p = pos.find(x => x.id === h.pemegang); if (p) _jangkarAwal[h.id] = { jumlah: h.jumlah, buku: p.total }; }
  }
  return _jangkarAwal;
}

/* ---------------- hitung (rumus Excel) ---------------- */
const jum = (arr, f) => arr.reduce((a, x) => a + (Number(f(x)) || 0), 0);
const bulanDari = t => t.slice(0, 7);
const namaBulan = ym => `${BULAN[+ym.slice(5, 7) - 1]} ${ym.slice(0, 4)}`;

export function hitung(b, { sampai, pesanan } = {}) {
  const ok = r => !sampai || r.tanggal <= sampai;
  const oto = penjualanOtomatis(b, pesanan);
  const pem = b.pengaturan.pemegang;
  const namaPem = id => id === BELUM ? 'Belum dibayar' : (pem.find(p => p.id === id) || {}).nama || '(tidak diketahui)';

  const iuran = b.iuran.filter(ok).map((r, i) => ({ ...r, no: i + 1, uangDiNama: namaPem(r.uangDi) }));
  const tagihan = b.tagihan.map((r, i) => ({ ...r, no: i + 1 }));
  const menu = b.menu.map(r => ({ ...r, untung: r.harga - r.hpp }));
  const pengeluaran = b.pengeluaran.filter(ok).map((r, i) => ({ ...r, no: i + 1, uangDariNama: namaPem(r.uangDari) }));
  // baris manual + baris otomatis dari pesanan, urut tanggal (urutan masuk dipertahankan untuk tanggal yang sama)
  const semuaJual = [...b.penjualan, ...oto.rows].map((r, i) => ({ r, i })).sort((x, y) => x.r.tanggal.localeCompare(y.r.tanggal) || x.i - y.i).map(x => x.r);
  const penjualan = semuaJual.filter(ok).map((r, i) => {
    const total = r.jumlah * r.harga, hpp = r.jumlah * r.hppSatuan;
    return { ...r, no: i + 1, total, hpp, laba: total - hpp, uangDiNama: namaPem(r.uangDi) };
  });
  const pindah = b.pindah.filter(ok).map((r, i) => ({ ...r, no: i + 1, dariNama: namaPem(r.dari), keNama: namaPem(r.ke) }));

  const iuranModal = jum(iuran.filter(r => r.untuk === 'Modal'), r => r.jumlah);
  const iuranNetlify = jum(iuran.filter(r => r.untuk === 'Netlify'), r => r.jumlah);
  const perKategori = KATEGORI.map(k => ({ kategori: k, total: jum(pengeluaran.filter(r => r.kategori === k), r => r.total) }));
  const kat = k => perKategori.find(x => x.kategori === k).total;
  const totalPengeluaranSemua = jum(pengeluaran, r => r.total);
  const sistem = kat('Sistem');

  const namaMenu = [...new Set([...b.menu.map(m => m.menu), ...penjualan.map(r => r.menu)])];
  const perMenu = namaMenu.map(m => {
    const rs = penjualan.filter(r => r.menu === m);
    return { menu: m, cup: jum(rs, r => r.jumlah), pendapatan: jum(rs, r => r.total), laba: jum(rs, r => r.laba) };
  });
  const jual = { cup: jum(penjualan, r => r.jumlah), total: jum(penjualan, r => r.total), hpp: jum(penjualan, r => r.hpp), laba: jum(penjualan, r => r.laba) };

  // pindah dana antar-dana (Kas <-> Netlify) memengaruhi saldo masing-masing dana
  const pindahKe = dana => jum(pindah.filter(r => r.keDana === dana && r.dariDana !== dana), r => r.jumlah);
  const pindahDari = dana => jum(pindah.filter(r => r.dariDana === dana && r.keDana !== dana), r => r.jumlah);
  const pindahKas = pindahKe('Kas') - pindahDari('Kas');
  const pengeluaranKas = totalPengeluaranSemua - sistem;
  const rekap = {
    modal: iuranModal, penjualan: jual.total, pengeluaran: pengeluaranKas, pindahKas,
    saldoKas: iuranModal + jual.total - pengeluaranKas + pindahKas,
    pendapatan: jual.total, hpp: jual.hpp, labaKotor: jual.total - jual.hpp,
    biayaOperasional: kat('Peralatan') + kat('Operasional')
  };
  rekap.labaBersih = rekap.labaKotor - rekap.biayaOperasional;

  const tagihanModal = jum(tagihan.filter(r => r.untuk === 'Modal'), r => r.jumlah);
  const tagihanNetlify = jum(tagihan.filter(r => r.untuk === 'Netlify'), r => r.jumlah);
  const pindahNetlify = pindahKe('Netlify') - pindahDari('Netlify');
  const netlify = { masuk: iuranNetlify, biaya: sistem, pindah: pindahNetlify, saldo: iuranNetlify - sistem + pindahNetlify, tagihan: tagihanNetlify };
  netlify.setelahLunas = netlify.saldo + tagihanNetlify;

  // per tanggal (tanggal yang ada penjualan atau belanja), per bulan
  const tanggal = [...new Set([...penjualan.map(r => r.tanggal), ...pengeluaran.map(r => r.tanggal)])].sort();
  const baris = (rs, ps) => {
    const pendapatan = jum(rs, r => r.total), hpp = jum(rs, r => r.hpp);
    return { cup: jum(rs, r => r.jumlah), pendapatan, hpp, laba: pendapatan - hpp, belanja: jum(ps.filter(r => r.kategori !== 'Sistem'), r => r.total) };
  };
  const perTanggal = tanggal.map(t => ({ tanggal: t, ...baris(penjualan.filter(r => r.tanggal === t), pengeluaran.filter(r => r.tanggal === t)) }));
  const bulan = [...new Set(tanggal.map(bulanDari))];
  const perBulan = bulan.map(m => ({ bulan: m, nama: namaBulan(m), ...baris(penjualan.filter(r => bulanDari(r.tanggal) === m), pengeluaran.filter(r => bulanDari(r.tanggal) === m)) }));
  const totalTanggal = baris(penjualan, pengeluaran);

  // posisi uang: siapa memegang berapa (dana Kas dan dana Netlify dipisah)
  const posisiDari = (rIuran, rJual, rKeluar, rPindah, id) => {
    const kas = jum(rIuran.filter(r => r.uangDi === id && r.untuk === 'Modal'), r => r.jumlah)
      + jum(rJual.filter(r => r.uangDi === id), r => r.total)
      - jum(rKeluar.filter(r => r.uangDari === id && r.kategori !== 'Sistem'), r => r.total)
      + jum(rPindah.filter(r => r.ke === id && r.keDana === 'Kas'), r => r.jumlah) - jum(rPindah.filter(r => r.dari === id && r.dariDana === 'Kas'), r => r.jumlah);
    const net = jum(rIuran.filter(r => r.uangDi === id && r.untuk === 'Netlify'), r => r.jumlah)
      - jum(rKeluar.filter(r => r.uangDari === id && r.kategori === 'Sistem'), r => r.total)
      + jum(rPindah.filter(r => r.ke === id && r.keDana === 'Netlify'), r => r.jumlah) - jum(rPindah.filter(r => r.dari === id && r.dariDana === 'Netlify'), r => r.jumlah);
    return { kas, netlify: net, total: kas + net };
  };
  const belumDibayar = penjualan.filter(r => r.uangDi === BELUM);
  const posisi = pem.map(p => {
    const now = posisiDari(iuran, penjualan, pengeluaran, pindah, p.id);
    const hk = b.hitungKas.filter(h => h.pemegang === p.id && ok(h)).sort((a, c) => a.tanggal.localeCompare(c.tanggal)).slice(-1)[0];
    let cek = null;
    if (hk) {
      const s = r => r.tanggal <= hk.tanggal;
      const bk = posisiDari(iuran.filter(s), penjualan.filter(s), pengeluaran.filter(s), pindah.filter(s), p.id);
      // Hitungan hari ini disimpan bersama angka catatan SAAT dihitung (hk.buku), jadi uang yang masuk/keluar setelahnya
      // tidak dianggap selisih. Hitungan lama tanpa angka itu dibandingkan dengan catatan sampai tanggalnya.
      const awal = jangkarAwal()[hk.id];
      const jangkar = Number.isFinite(hk.buku) ? hk.buku : (awal && awal.jumlah === hk.jumlah ? awal.buku : null);
      const bukuSaatItu = Number.isFinite(jangkar) ? jangkar : bk.total;
      cek = { id: hk.id, tanggal: hk.tanggal, dicatat_at: hk.dicatat_at || null, nyata: hk.jumlah, buku: bukuSaatItu, selisih: hk.jumlah - bukuSaatItu, catatan: hk.catatan || '',
        sejak: Number.isFinite(jangkar) ? now.total - jangkar : 0, sekarang: Number.isFinite(jangkar) ? hk.jumlah + (now.total - jangkar) : null, terkunci: Number.isFinite(jangkar) };
    }
    return { id: p.id, nama: p.nama, ...now, cek };
  });
  const piutang = jum(belumDibayar, r => r.total);

  // cek kebenaran: angka di beberapa tempat harus sama (seperti baris "Cek" di Excel)
  const cek = [
    { nama: 'Total per tanggal = total penjualan', ok: totalTanggal.pendapatan === jual.total },
    { nama: 'Total belanja per tanggal = total pengeluaran (tanpa Sistem)', ok: totalTanggal.belanja === pengeluaranKas },
    { nama: 'Ringkasan kategori = total pengeluaran', ok: jum(perKategori, x => x.total) === totalPengeluaranSemua },
    { nama: 'Uang kas di semua pemegang + belum dibayar = saldo kas', ok: jum(posisi, p => p.kas) + piutang === rekap.saldoKas },
    { nama: 'Uang Netlify di semua pemegang = saldo dana Netlify', ok: jum(posisi, p => p.netlify) === netlify.saldo },
    { nama: 'Semua penjualan punya menu yang ada di tabel Menu & HPP', ok: penjualan.every(r => b.menu.some(m => m.menu === r.menu && m.ukuran === r.ukuran)) }
  ];

  return {
    rev: b.rev, diubah_at: b.diubah_at, diubah_oleh: b.diubah_oleh, sampai: sampai || null,
    pengaturan: b.pengaturan,
    iuran: { rows: iuran, total: iuranModal + iuranNetlify, modal: iuranModal, netlify: iuranNetlify },
    tagihan: { rows: tagihan, total: tagihanModal + tagihanNetlify, modal: tagihanModal, netlify: tagihanNetlify },
    menu: { rows: menu },
    pengeluaran: { rows: pengeluaran, total: totalPengeluaranSemua, tanpaSistem: pengeluaranKas, perKategori },
    penjualan: { rows: penjualan, ...jual, perMenu, otomatis: oto.info, diabaikan: oto.diabaikan },
    pindah: { rows: pindah },
    rekap, netlify, perTanggal, perBulan, totalTanggal,
    posisi, belumDibayar: { total: piutang, rows: belumDibayar.map(r => ({ id: r.id, no: r.no, tanggal: r.tanggal, pembeli: r.pembeli, menu: r.menu, ukuran: r.ukuran, jumlah: r.jumlah, total: r.total, kode: r.kode, otomatis: !!r.otomatis })) },
    hitungKas: b.hitungKas.map(h => ({ ...h, pemegangNama: namaPem(h.pemegang) })).sort((a, c) => c.tanggal.localeCompare(a.tanggal)),
    cek,
    log: (b.log || []).slice(-60).reverse()
  };
}

/* ---------------- dari pesanan web ke baris penjualan ---------------- */
// Pesanan yang sudah selesai/lunas dicatat ke Data Penjualan dengan sekali ketuk. Harga diambil dari pesanan
// (harga saat dibeli), HPP dari tabel Menu & HPP. Cup gratis kartu stamp = harga 0, voucher Rp1.000 mengurangi harga 1 cup.
export function barisDariPesanan(p, b, { tanggal, penjual, uangDi } = {}) {
  const web = p.jenis === 'web';
  const cariMenu = (webId, ukuran) => b.menu.find(m => m.webId === webId && m.ukuran === ukuran);
  const lunas = lunasPesanan(p);
  const bayar = web ? p.bayar : (p.bayar_ke && p.bayar_ke.jenis === 'QRIS' ? 'QRIS' : 'Transfer');
  // tunai: uangnya dipegang admin yang menandai lunas (kalau tidak ada, penanggung jawab)
  const penerimaTunai = bayar === 'Tunai' ? (p.lunas_oleh || p.pj || p.diterima_oleh || '') : '';
  const cocokPem = nama => (b.pengaturan.pemegang.find(x => x.nama.toLowerCase().split(/[\s(]/)[0] === String(nama || '').toLowerCase().split(/\s/)[0]) || {}).id;
  const tunaiDikenal = bayar === 'Tunai' ? cocokPem(penerimaTunai) : null;
  const defUang = !lunas ? BELUM : bayar === 'Tunai' ? (tunaiDikenal || b.pengaturan.penerimaQris) : b.pengaturan.penerimaQris;
  const tgl = tanggal || (p.diantar_at ? tglWIB(Date.parse(p.diantar_at)) : p.untuk_ms ? new Date(p.untuk_ms).toISOString().slice(0, 10) : tglWIB(Date.parse(p.dibuat)));
  // uangDi pilihan master hanya berlaku kalau pesanan sudah lunas; belum lunas selalu "Belum dibayar"
  const dasar = { tanggal: tgl, penjual: penjual ? penjual : (p.pj || p.diterima_oleh || p.lunas_oleh || ''), pembeli: p.nama || '', uangDi: lunas ? (uangDi && uangDi !== BELUM ? uangDi : defUang) : BELUM, kode: p.kode };
  const rows = [], salah = [];
  const tambah = (webId, nama, uk, qty, harga, catatan) => {
    const m = cariMenu(webId, uk);
    if (!m) { salah.push(`${nama} ${uk} belum ada di tabel Menu & HPP (hubungkan menu web "${nama}" dulu).`); return; }
    rows.push({ ...dasar, menu: m.menu, ukuran: uk, jumlah: qty, harga, hppSatuan: m.hpp, catatan: catatan || '' });
  };
  if (web) {
    const items = (p.items || []).map(i => ({ ...i, uk: UK_ID[i.ukuran] || i.ukuran }));
    if (!items.length) salah.push('Pesanan lama tanpa rincian menu. Catat manual dengan Tambah penjualan.');
    let gratis = p.potongan_stamp > 0, voucher = Number(p.potongan_voucher) || 0;
    // potongan stamp: satu cup Small termahal jadi harga 0 (sama dengan hitungan server saat pesan)
    const kecil = gratis ? items.filter(i => i.ukuran === 'S').sort((x, y) => y.harga - x.harga)[0] : null;
    for (const i of items) {
      let q = i.qty;
      if (kecil === i && gratis) { tambah(i.id, i.nama, i.uk, 1, 0, 'Gratis tukar 5 cap'); q--; gratis = false; }
      if (q > 0 && voucher > 0) { tambah(i.id, i.nama, i.uk, 1, Math.max(0, i.harga - voucher), `Voucher Challenge −${rp(voucher)}`); q--; voucher = 0; }
      if (q > 0) tambah(i.id, i.nama, i.uk, q, i.harga);
    }
  } else {
    tambah(p.menu, p.menuNama, p.tier === 'large' ? 'Large' : 'Medium', 1, p.harga, p.tier === 'large' ? 'Paket Challenge, naik ke Large' : 'Paket Challenge');
  }
  const totalBaris = jum(rows, r => r.jumlah * r.harga);
  const totalPesanan = web ? p.total : p.harga;
  if (!salah.length && totalBaris !== totalPesanan) salah.push(`Total baris ${rp(totalBaris)} beda dengan total pesanan ${rp(totalPesanan)}. Catat manual.`);
  return { rows, salah, lunas, bayar, defUang, penerimaTunai, tunaiBukanPemegang: lunas && bayar === 'Tunai' && !tunaiDikenal };
}

export const lunasPesanan = p => p.jenis === 'web' ? !!p.lunas : ['lunas', 'main', 'selesai'].includes(p.status);
export const hariJualPesanan = p => p.untuk_ms ? new Date(p.untuk_ms).toISOString().slice(0, 10) : tglWIB(Date.parse(p.dibuat));

// Penjualan otomatis dari pesanan web & paket Challenge: dihitung langsung dari data pesanan setiap kali rekap dibuka,
// jadi selalu sama dengan status di CC Admin. Masuk kalau sudah lunas ATAU sudah selesai diantar; batal/dihapus tidak dihitung.
// Tidak dihitung juga: hari jual sebelum "catatSejak" (sudah ada di data Excel), pesanan yang diabaikan master,
// dan pesanan yang sudah dicatat manual dengan kode yang sama.
export function penjualanOtomatis(b, pesanan) {
  const sejak = b.pengaturan.catatSejak || '';
  const manual = new Set(b.penjualan.filter(r => r.kode).map(r => r.kode));
  const abaikan = new Set(b.abaikan || []);
  const atur = b.aturPesanan || {};
  const rows = [], info = [], diabaikan = [];
  for (const p of pesanan || []) {
    if (p.dihapus_at || (p.status || 'baru') === 'batal' || p.status === 'menunggu_bayar') continue;
    if (manual.has(p.kode) || (sejak && hariJualPesanan(p) < sejak)) continue;
    const lunas = lunasPesanan(p);
    if (!lunas && !p.diantar) continue;
    const o = atur[p.kode] || {};
    const pr = barisDariPesanan(p, b, { tanggal: o.tanggal || undefined, penjual: o.penjual || undefined, uangDi: o.uangDi || undefined });
    const ringkas = { kode: p.kode, jenis: p.jenis, nama: p.nama, isi: p.jenis === 'web' ? p.pesanan : `${p.menuNama} (paket Challenge)`,
      total: p.jenis === 'web' ? p.total : p.harga, lunas, diantar: !!p.diantar, bayar: pr.bayar, penerimaTunai: pr.penerimaTunai,
      tanggal: pr.rows[0] ? pr.rows[0].tanggal : hariJualPesanan(p), uangDi: pr.rows[0] ? pr.rows[0].uangDi : pr.defUang, penjual: pr.rows[0] ? pr.rows[0].penjual : '',
      atur: o, salah: pr.salah, tunaiBukanPemegang: pr.tunaiBukanPemegang && !o.uangDi };
    if (abaikan.has(p.kode)) { diabaikan.push(ringkas); continue; }
    info.push(ringkas);
    if (pr.salah.length) continue;
    pr.rows.forEach((r, i) => rows.push({ ...r, id: `auto-${p.kode}-${i}`, otomatis: true }));
  }
  return { rows, info, diabaikan };
}

export function validasiAturPesanan(raw, b) {
  const r = raw || {}, out = {};
  if (r.tanggal) { if (!tglValid(r.tanggal)) return { error: 'Tanggal tidak valid.' }; out.tanggal = r.tanggal; }
  if (r.penjual) out.penjual = teks(r.penjual, 40);
  if (r.uangDi) { if (!b.pengaturan.pemegang.some(p => p.id === r.uangDi)) return { error: 'Pilih uangnya ada di siapa.' }; out.uangDi = r.uangDi; }
  return { data: out };
}


/* ---------------- simpan dengan aman ---------------- */
// Satu perubahan: baca versi terbaru, cek rev sama dengan yang dilihat master, terapkan, simpan (atomik),
// simpan versi sebelumnya ke riwayat. Kalau rev beda (diubah dari HP/laptop lain), ditolak supaya tidak menimpa.
export async function ubahBuku(rev, oleh, fn) {
  const s = st();
  for (let i = 0; i < 4; i++) {
    const { buku, etag } = await bacaBuku();
    if (rev != null && Number(rev) !== buku.rev) return { error: 'Data keuangan baru saja diubah dari perangkat lain. Halaman dimuat ulang, coba lagi.', code: 409, buku };
    const next = structuredClone(buku);
    const r = fn(next);
    if (r && r.error) return r;
    if (r === null) return { buku, hasil: null, unchanged: true };      // tidak ada yang berubah
    const t = new Date().toISOString();
    next.rev = buku.rev + 1; next.diubah_at = t; next.diubah_oleh = oleh;
    next.log = [...(next.log || []), { t, oleh, teks: r && r.log ? r.log : 'Perubahan data' }].slice(-LOG_MAKS);
    const res = await s.setJSON(KUNCI, next, { onlyIfMatch: etag });
    if (res.modified) {
      await s.setJSON(`riwayat/${t}_${buku.rev}`, buku).catch(e => console.error('riwayat gagal:', e.message));
      return { buku: next, hasil: r };
    }
  }
  return { error: 'Data sedang diubah, coba lagi sebentar.', code: 409 };
}

export async function daftarRiwayat() {
  const { blobs } = await st().list({ prefix: 'riwayat/' });
  return blobs.map(x => x.key).sort().reverse().slice(0, 80).map(k => {
    const [t, rev] = k.slice(8).split('_');
    return { key: k, t, rev: Number(rev) };
  });
}
export const bacaRiwayat = key => /^riwayat\/[0-9T:.\-Z]+_\d+$/.test(key) ? st().get(key, { type: 'json' }) : null;

/* ---------------- aksi tabel ---------------- */
export const TABEL = Object.keys(MAKS);
export const LABEL_TABEL = { iuran: 'iuran', tagihan: 'tagihan iuran', menu: 'menu & HPP', pengeluaran: 'pengeluaran', penjualan: 'penjualan', pindah: 'pindah uang', hitungKas: 'hitungan uang nyata' };
export function ringkasBaris(tabel, r, b) {
  const nm = id => id === BELUM ? 'belum dibayar' : ((b.pengaturan.pemegang.find(p => p.id === id) || {}).nama || id);
  switch (tabel) {
    case 'iuran': return `${r.nama} ${rp(r.jumlah)} (${r.untuk}, ${tglTeks(r.tanggal)})`;
    case 'tagihan': return `${r.nama} ${rp(r.jumlah)} (${r.untuk})`;
    case 'menu': return `${r.menu} ${r.ukuran}: harga ${rp(r.harga)}, HPP ${rp(r.hpp)}`;
    case 'pengeluaran': return `${r.item} ${rp(r.total)} (${r.kategori}, ${tglTeks(r.tanggal)})`;
    case 'penjualan': return `${r.jumlah} ${r.menu} ${r.ukuran} ${rp(r.jumlah * r.harga)}${r.pembeli ? ' · ' + r.pembeli : ''} (${tglTeks(r.tanggal)}, uang ${nm(r.uangDi)})`;
    case 'pindah': return `${rp(r.jumlah)} dari ${nm(r.dari)} (${r.dariDana}) ke ${nm(r.ke)} (${r.keDana})`;
    case 'hitungKas': return `uang nyata ${nm(r.pemegang)} ${rp(r.jumlah)} (${tglTeks(r.tanggal)})`;
  }
  return '';
}
export const maksBaris = t => MAKS[t];
export { idBaru, rp };
