// API pembukuan: dibaca semua admin (lihat saja), diubah hanya oleh master admin.
import { store } from './store.mjs';
import { json, fail } from './util.mjs';
import {
  bacaBuku, ubahBuku, hitung, validasiBaris, validasiPengaturan, validasiAturPesanan, barisDariPesanan, daftarRiwayat, bacaRiwayat, lunasPesanan,
  TABEL, LABEL_TABEL, ringkasBaris, maksBaris, idBaru, rp, KATEGORI, KATEGORI_KET, UNTUK, UKURAN, DANA, BELUM, tglTeks
} from './keuangan.mjs';

const KONST = { KATEGORI, KATEGORI_KET, UNTUK, UKURAN, DANA, BELUM };

async function semua(name, prefix) {
  const st = store(name);
  const { blobs } = await st.list({ prefix });
  return (await Promise.all(blobs.map(b => st.get(b.key, { type: 'json' })))).filter(Boolean);
}
async function semuaPesanan() {
  const [web, ch] = await Promise.all([semua('web', 'web/'), semua('challenge', 'pesanan/')]);
  return [...web.map(p => ({ ...p, jenis: 'web' })), ...ch.map(p => { const { token, ...r } = p; return { ...r, jenis: 'challenge' }; })];
}
// Peringatan untuk baris penjualan yang dicatat manual dengan kode pesanan (cara lama), plus pesanan otomatis yang perlu dicek
function bandingPesanan(buku, pesanan, hasil) {
  const tercatat = new Map();
  for (const r of buku.penjualan) if (r.kode) tercatat.set(r.kode, [...(tercatat.get(r.kode) || []), r]);
  const byKode = new Map(pesanan.map(p => [p.kode, p]));
  const peringatan = [];
  for (const [kode, rows] of tercatat) {
    const p = byKode.get(kode);
    if (!p) { peringatan.push({ jenis: 'hilang', kode, teks: `Penjualan dari pesanan ${kode} masih tercatat, tapi pesanannya sudah dihapus permanen.`, ids: rows.map(r => r.id) }); continue; }
    if (p.dihapus_at || (p.status || 'baru') === 'batal') peringatan.push({ jenis: 'batal', kode, teks: `Pesanan ${kode} (${p.nama}) sudah ${p.dihapus_at ? 'dihapus' : 'dibatalkan'}, tapi penjualannya masih tercatat manual.`, ids: rows.map(r => r.id) });
    else if (lunasPesanan(p) && rows.some(r => r.uangDi === BELUM)) peringatan.push({ jenis: 'lunas', kode, teks: `${p.nama} (${kode}) sudah ditandai lunas di CC Admin${p.lunas_oleh ? ' oleh ' + p.lunas_oleh : ''}, tapi di penjualan manual masih "Belum dibayar".`, ids: rows.filter(r => r.uangDi === BELUM).map(r => r.id), bayar: p.jenis === 'web' ? p.bayar : 'Transfer' });
  }
  for (const o of hasil.penjualan.otomatis) {
    if (o.salah.length) peringatan.push({ jenis: 'salah', kode: o.kode, teks: `${o.nama} (${o.kode}) belum bisa masuk penjualan: ${o.salah[0]}` });
    else if (o.tunaiBukanPemegang) peringatan.push({ jenis: 'tunai', kode: o.kode, teks: `Uang tunai ${o.nama} (${o.kode}, ${rp(o.total)}) diterima ${o.penerimaTunai || 'admin'}, yang tidak ada di daftar pemegang uang. Pilih sekarang uangnya ada di siapa.` });
  }
  return { peringatan };
}

export async function keuanganAdmin(admin) {
  try { return await keuanganAdmin_(admin); } catch (e) { console.error('keuangan:', e); return fail(e.message || 'Rekap tidak bisa dimuat.', 500); }
}
async function keuanganAdmin_(admin) {
  const [{ buku }, pesanan] = await Promise.all([bacaBuku(), semuaPesanan()]);
  return json({ admin, hasil: hitung(buku, { pesanan }), konst: KONST });
}

export async function keuanganMasterGet(admin, url) {
  try { return await keuanganMasterGet_(admin, url); } catch (e) { console.error('keuangan:', e); return fail(e.message || 'Rekap tidak bisa dimuat.', 500); }
}
async function keuanganMasterGet_(admin, url) {
  const aksi = url.pathname.split('/').pop();
  if (aksi === 'keuangan-riwayat') return json({ admin, riwayat: await daftarRiwayat() });
  if (aksi === 'keuangan-versi') {
    const [b, pesanan] = await Promise.all([bacaRiwayat(url.searchParams.get('key') || ''), semuaPesanan()]);
    if (!b) return fail('Versi tidak ditemukan.', 404);
    return json({ admin, hasil: hitung(b, { pesanan }) });
  }
  const sampai = url.searchParams.get('sampai');
  const [{ buku }, pesanan] = await Promise.all([bacaBuku(), semuaPesanan()]);
  const hasil = hitung(buku, { pesanan, sampai: /^\d{4}-\d{2}-\d{2}$/.test(sampai || '') ? sampai : null });
  return json({ admin, hasil, konst: KONST, pesanan: bandingPesanan(buku, pesanan, hasil) });
}

const cari = (b, tabel, id) => b[tabel].findIndex(r => r.id === id);
// Hitungan uang nyata untuk hari ini: simpan juga angka catatan orang itu saat ini (termasuk penjualan otomatis),
// supaya uang yang masuk setelah dihitung tidak muncul sebagai selisih. Tanggal lampau: dibandingkan per tanggal.
let pesananSaatIni = [];
function jangkar(buku, d) {
  const hariIni = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
  if (d.tanggal !== hariIni) return {};
  const p = hitung(buku, { pesanan: pesananSaatIni }).posisi.find(x => x.id === d.pemegang);
  return p ? { buku: p.total, dicatat_at: new Date().toISOString() } : {};
}

export async function keuanganMasterPost(admin, b) {
  try { return await keuanganMasterPost_(admin, b); } catch (e) { console.error('keuangan:', e); return fail(e.message || 'Perubahan tidak bisa disimpan.', 500); }
}
async function keuanganMasterPost_(admin, b) {
  const aksi = String(b.aksi || '');
  const tabel = String(b.tabel || '');
  const pesanan = await semuaPesanan();
  pesananSaatIni = pesanan;
  let snap = null;
  if (aksi === 'pulihkan') { snap = await bacaRiwayat(String(b.key || '')); if (!snap) return fail('Versi yang mau dipulihkan tidak ditemukan.', 404); }

  const r = await ubahBuku(b.rev, admin, buku => {
    const L = LABEL_TABEL[tabel];
    switch (aksi) {
      case 'tambah': {
        if (!TABEL.includes(tabel) || tabel === 'menu') return { error: 'Tabel tidak dikenal.' };
        if (buku[tabel].length >= maksBaris(tabel)) return { error: `Baris ${L} sudah terlalu banyak.` };
        const v = validasiBaris(tabel, b.data, buku); if (v.error) return v;
        buku[tabel].push({ id: idBaru(), ...v.data, ...(tabel === 'hitungKas' ? jangkar(buku, v.data) : {}) });
        return { log: `Tambah ${L}: ${ringkasBaris(tabel, v.data, buku)}` };
      }
      case 'ubah': {
        if (!TABEL.includes(tabel) || tabel === 'menu') return { error: 'Tabel tidak dikenal.' };
        const i = cari(buku, tabel, b.id); if (i < 0) return { error: 'Baris ini sudah tidak ada (mungkin baru dihapus). Muat ulang.' };
        const v = validasiBaris(tabel, { ...buku[tabel][i], ...b.data }, buku); if (v.error) return v;
        const lama = ringkasBaris(tabel, buku[tabel][i], buku), sebelum = buku[tabel][i];
        let tambahan = {};
        if (tabel === 'hitungKas') {
          // jumlah/tanggal/orang berubah = dihitung ulang sekarang; hanya catatan berubah = angka catatan saat itu tetap
          const ulang = sebelum.jumlah !== v.data.jumlah || sebelum.tanggal !== v.data.tanggal || sebelum.pemegang !== v.data.pemegang || !Number.isFinite(sebelum.buku);
          tambahan = ulang ? jangkar(buku, v.data) : (Number.isFinite(sebelum.buku) ? { buku: sebelum.buku, dicatat_at: sebelum.dicatat_at } : {});
        }
        buku[tabel][i] = { id: buku[tabel][i].id, ...v.data, ...tambahan };
        const baru = ringkasBaris(tabel, v.data, buku);
        return { log: lama === baru ? `Ubah ${L}: ${baru}` : `Ubah ${L}: ${lama} → ${baru}` };
      }
      case 'hapus': {
        if (!TABEL.includes(tabel) || tabel === 'menu') return { error: 'Tabel tidak dikenal.' };
        const i = cari(buku, tabel, b.id); if (i < 0) return { error: 'Baris ini sudah tidak ada. Muat ulang.' };
        const [x] = buku[tabel].splice(i, 1);
        return { log: `Hapus ${L}: ${ringkasBaris(tabel, x, buku)}` };
      }
      // Menu & HPP diubah per menu (Small, Medium, Large sekaligus), seperti 3 baris di Excel
      case 'menu-simpan': {
        const d = b.data || {}, lamaNama = b.nama ? String(b.nama) : null;
        const rows = ['Small', 'Medium', 'Large'].map(uk => validasiBaris('menu', { menu: d.menu, ukuran: uk, harga: d.harga && d.harga[uk], hpp: d.hpp && d.hpp[uk], webId: d.webId }, buku));
        const e = rows.find(x => x.error); if (e) return e;
        const nama = rows[0].data.menu;
        if (buku.menu.some(m => m.menu.toLowerCase() === nama.toLowerCase() && m.menu !== lamaNama)) return { error: `Menu ${nama} sudah ada.` };
        if (rows[0].data.webId && buku.menu.some(m => m.webId === rows[0].data.webId && m.menu !== lamaNama)) return { error: 'Menu web itu sudah dihubungkan ke menu lain.' };
        let ubahJual = 0;
        if (lamaNama) {
          const lama = buku.menu.filter(m => m.menu === lamaNama);
          if (!lama.length) return { error: 'Menu ini sudah tidak ada. Muat ulang.' };
          const pos = buku.menu.findIndex(m => m.menu === lamaNama);
          for (const r of buku.penjualan) {
            if (r.menu !== lamaNama) continue;
            const old = lama.find(m => m.ukuran === r.ukuran), nw = rows.find(x => x.data.ukuran === r.ukuran).data;
            if (b.terapkan && old && r.harga === old.harga && r.hppSatuan === old.hpp && (r.harga !== nw.harga || r.hppSatuan !== nw.hpp)) { r.harga = nw.harga; r.hppSatuan = nw.hpp; ubahJual++; }
            r.menu = nama;   // nama menu ikut berubah di semua penjualan supaya tetap terhubung
          }
          buku.menu = buku.menu.filter(m => m.menu !== lamaNama);
          buku.menu.splice(pos, 0, ...rows.map((x, j) => ({ id: (lama.find(m => m.ukuran === x.data.ukuran) || {}).id || idBaru(), ...x.data })));
          const ringkas = rows.map(x => `${x.data.ukuran[0]} ${rp(x.data.harga)}/${rp(x.data.hpp)}`).join(', ');
          return { log: `Ubah menu & HPP ${lamaNama}${nama !== lamaNama ? ' → ' + nama : ''}: ${ringkas}${ubahJual ? ` (${ubahJual} baris penjualan ikut diperbarui)` : ''}` };
        }
        if (buku.menu.length + 3 > maksBaris('menu')) return { error: 'Menu sudah terlalu banyak.' };
        buku.menu.push(...rows.map(x => ({ id: idBaru(), ...x.data })));
        return { log: `Tambah menu & HPP: ${nama}` };
      }
      case 'menu-hapus': {
        const nama = String(b.nama || '');
        if (!buku.menu.some(m => m.menu === nama)) return { error: 'Menu ini sudah tidak ada.' };
        const n = buku.penjualan.filter(r => r.menu === nama).length;
        if (n) return { error: `${nama} dipakai di ${n} baris penjualan, jadi tidak bisa dihapus.` };
        buku.menu = buku.menu.filter(m => m.menu !== nama);
        return { log: `Hapus menu & HPP: ${nama}` };
      }
      case 'pengaturan': {
        const v = validasiPengaturan(b.data, buku); if (v.error) return v;
        buku.pengaturan = v.data;
        return { log: `Ubah pengaturan keuangan: pemegang uang ${v.data.pemegang.map(p => p.nama).join(', ')}` };
      }
      case 'lunasi-tagihan': {
        const i = cari(buku, 'tagihan', b.id); if (i < 0) return { error: 'Tagihan ini sudah tidak ada. Muat ulang.' };
        const t = buku.tagihan[i];
        const v = validasiBaris('iuran', { tanggal: b.tanggal, nama: t.nama, keterangan: t.keterangan, jumlah: t.jumlah, untuk: t.untuk, uangDi: b.uangDi }, buku);
        if (v.error) return v;
        buku.tagihan.splice(i, 1);
        buku.iuran.push({ id: idBaru(), ...v.data });
        return { log: `Iuran lunas: ${ringkasBaris('iuran', v.data, buku)}` };
      }
      case 'catat-pesanan': {
        const kode = String(b.kode || '');
        const p = pesanan.find(x => x.kode === kode && !x.dihapus_at);
        if (!p) return { error: 'Pesanan tidak ditemukan.' };
        if ((p.status || 'baru') === 'batal') return { error: 'Pesanan ini sudah dibatalkan.' };
        if (!p.diantar) return { error: 'Pesanan ini belum selesai diantar. Catat setelah selesai.' };
        if (buku.penjualan.some(r => r.kode === kode)) return { error: `Pesanan ${kode} sudah tercatat di penjualan.` };
        const pr = barisDariPesanan(p, buku, { tanggal: b.tanggal, penjual: b.penjual, uangDi: b.uangDi });
        if (pr.salah.length) return { error: pr.salah[0] };
        const vs = pr.rows.map(x => validasiBaris('penjualan', x, buku));
        const e = vs.find(x => x.error); if (e) return e;
        if (buku.penjualan.length + vs.length > maksBaris('penjualan')) return { error: 'Baris penjualan sudah terlalu banyak.' };
        buku.penjualan.push(...vs.map(x => ({ id: idBaru(), ...x.data })));
        buku.abaikan = (buku.abaikan || []).filter(k => k !== kode);
        return { log: `Catat penjualan dari pesanan ${kode} (${p.nama}): ${vs.map(x => `${x.data.jumlah} ${x.data.menu} ${x.data.ukuran}`).join(', ')}, ${rp(vs.reduce((a, x) => a + x.data.jumlah * x.data.harga, 0))}` };
      }
      // penjualan otomatis dari pesanan: master boleh mengganti tanggal, penjual, dan uang di siapa (untuk pesanan lunas)
      case 'atur-pesanan': {
        const kode = String(b.kode || '');
        const p = pesanan.find(x => x.kode === kode);
        if (!p) return { error: 'Pesanan tidak ditemukan.' };
        const v = validasiAturPesanan(b.data, buku); if (v.error) return v;
        buku.aturPesanan = { ...(buku.aturPesanan || {}) };
        if (Object.keys(v.data).length) buku.aturPesanan[kode] = v.data; else delete buku.aturPesanan[kode];
        const nm = id => (buku.pengaturan.pemegang.find(x => x.id === id) || {}).nama || id;
        return { log: Object.keys(v.data).length ? `Atur penjualan pesanan ${kode} (${p.nama}): ${[v.data.tanggal && 'tanggal ' + tglTeks(v.data.tanggal), v.data.penjual && 'penjual ' + v.data.penjual, v.data.uangDi && 'uang di ' + nm(v.data.uangDi)].filter(Boolean).join(', ')}` : `Penjualan pesanan ${kode} (${p.nama}) kembali otomatis penuh` };
      }
      case 'abaikan-pesanan': case 'batal-abaikan': {
        const kode = String(b.kode || '');
        if (!/^(W|CC|F)[A-Z0-9]{5}$/.test(kode)) return { error: 'Kode pesanan tidak valid.' };
        const set = new Set(buku.abaikan || []);
        if (aksi === 'abaikan-pesanan') { if (set.has(kode)) return null; set.add(kode); } else { if (!set.has(kode)) return null; set.delete(kode); }
        buku.abaikan = [...set].slice(-500);
        return { log: aksi === 'abaikan-pesanan' ? `Pesanan ${kode} ditandai tidak perlu dicatat` : `Pesanan ${kode} dikembalikan ke daftar belum dicatat` };
      }
      case 'tandai-dibayar': {
        // dari peringatan "sudah lunas di CC Admin": ubah uangDi baris-baris penjualan pesanan itu
        const ids = new Set(Array.isArray(b.ids) ? b.ids.map(String) : []);
        const pem = buku.pengaturan.pemegang.find(x => x.id === b.uangDi);
        if (!pem) return { error: 'Pilih uangnya ada di siapa.' };
        let n = 0;
        for (const r of buku.penjualan) if (ids.has(r.id) && r.uangDi === BELUM) { r.uangDi = pem.id; n++; }
        if (!n) return { error: 'Tidak ada baris yang perlu diubah.' };
        return { log: `${n} baris penjualan ditandai sudah dibayar, uang di ${pem.nama}` };
      }
      case 'pulihkan': {
        if (!snap || !Array.isArray(snap.penjualan) || !snap.pengaturan) return { error: 'Versi ini rusak, tidak bisa dipulihkan.' };
        const keep = { log: buku.log };
        for (const k of Object.keys(buku)) delete buku[k];
        Object.assign(buku, structuredClone(snap), keep);
        return { log: `Data dipulihkan ke versi ${snap.rev} (${snap.diubah_at ? new Date(snap.diubah_at).toISOString().slice(0, 16).replace('T', ' ') + ' UTC' : ''}, oleh ${snap.diubah_oleh || '-'})` };
      }
    }
    return { error: 'Aksi tidak dikenal.' };
  });
  if (r.error) return json({ error: r.error, ...(r.buku ? { rev: r.buku.rev } : {}) }, r.code || 400);
  return json({ ok: true, hasil: hitung(r.buku, { pesanan }) });
}
export { tglTeks };
