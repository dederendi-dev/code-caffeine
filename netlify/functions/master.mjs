// API master admin (khusus pemilik kunci di env MASTER_KEYS): /api/master/<aksi>
// - data pembeli: pesanan web + paket Challenge, tempat sampah (hapus, pulihkan, hapus permanen)
// - pengaturan toko: menu, harga, foto, jadwal, pembayaran, pengumuman
import crypto from 'node:crypto';
import { purgeCache } from '@netlify/functions';
import { store, update } from './lib/store.mjs';
import { json, fail, body, pemilikKunci, normalWA } from './lib/util.mjs';
import { hitung as hitungPoin } from './lib/poin.mjs';
import { imporForms } from './lib/web.mjs';
import { daftarAdmin, linkBaru, aturAktif } from './lib/adminkey.mjs';
import { hapusLanggananAdmin } from './lib/push.mjs';
import { KEY, kedaluwarsa, hadiahTeks } from './lib/pesanan.mjs';
import { bacaOverride, gabung, validasi, simpanConfig, hapusOverride } from './lib/katalog.mjs';
import { urlKuis, KODE_UMUM, JUMLAH_SOAL, LULUS_MIN } from './lib/kuis.mjs';
import { keuanganMasterGet, keuanganMasterPost } from './lib/keuangan-api.mjs';

export const config = { path: '/api/master/*' };

const JENIS = {
  web: { store: 'web', key: id => 'web/' + id, ok: id => /^[A-Za-z0-9_-]{4,48}$/.test(id) },
  challenge: { store: 'challenge', key: id => KEY(id), ok: id => /^CC[A-Z0-9]{5}$/.test(id) }
};

async function bersihkanCache() {
  if (process.env.CC_LOCAL_DATA) return;
  try { await purgeCache({ tags: ['config'] }); } catch (e) { console.error('purgeCache gagal:', e.message); }
}

async function semua(st, prefix) {
  const { blobs } = await st.list({ prefix });
  return (await Promise.all(blobs.map(b => st.get(b.key, { type: 'json' })))).filter(Boolean);
}

export default async (req) => {
  const url = new URL(req.url);
  const aksi = url.pathname.split('/').pop();
  const admin = pemilikKunci('MASTER_KEYS', req.headers.get('x-master-key'));
  if (!admin) return fail('Link master admin tidak valid.', 401);
  const t = new Date().toISOString();

  if (req.method === 'GET' && aksi === 'siapa') return json({ admin });

  /* ---------- data pembeli ---------- */
  if (req.method === 'GET' && aksi === 'data') {
    const sw = store('web'), sc = store('challenge');
    await imporForms(sw);
    const web = await semua(sw, 'web/');
    const ch = await Promise.all((await sc.list({ prefix: 'pesanan/' })).blobs.map(async b => {
      let p = await sc.get(b.key, { type: 'json' });
      if (p && !p.dihapus_at && kedaluwarsa(p)) p = (await update(sc, b.key, cur => kedaluwarsa(cur))).data || p;
      return p;
    }));
    const challenge = ch.filter(Boolean).map(p => { const { token, ...rest } = p; return { ...rest, jenis: 'challenge', id: p.kode, hadiah: hadiahTeks(p) }; });
    return json({ admin, web, challenge });
  }

  if (req.method === 'GET' && aksi === 'katalog') {
    const o = await bacaOverride();
    return json({ admin, config: gabung(o && o.config), diubah: o ? { at: o.diubah_at, oleh: o.diubah_oleh } : null });
  }

  if (req.method === 'GET' && aksi === 'admin') return json({ admin, daftar: await daftarAdmin() });

  /* ---------- pembukuan kelompok (pengganti Excel) ---------- */
  if (req.method === 'GET' && ['keuangan', 'keuangan-riwayat', 'keuangan-versi'].includes(aksi)) return keuanganMasterGet(admin, url);

  /* ---------- kuis QR di cup: jawaban & umpan balik (untuk laporan) ---------- */
  if (req.method === 'GET' && aksi === 'kuis') {
    const jawab = (await semua(store('kuis'), 'jawab/')).sort((a, b) => Date.parse(b.t) - Date.parse(a.t));
    return json({ admin, jawab });
  }

  /* ---------- pelanggan: kartu stamp, voucher, kuis, dan pesanan per nomor WA ---------- */
  if (req.method === 'GET' && aksi === 'pelanggan') {
    const [web, ch, kuis] = await Promise.all([semua(store('web'), 'web/'), semua(store('challenge'), 'pesanan/'), semua(store('kuis'), 'jawab/')]);
    const peta = new Map();
    const ambil = wa => { if (!peta.has(wa)) peta.set(wa, { wa, web: [], challenge: [], kuis: [] }); return peta.get(wa); };
    for (const p of web) { const wa = normalWA(p.wa); if (wa && !p.dihapus_at) ambil(wa).web.push(p); }
    for (const p of ch) { const wa = normalWA(p.wa); if (wa && !p.dihapus_at) ambil(wa).challenge.push(p); }
    for (const k of kuis) { const wa = normalWA(k.wa); if (wa && !k.dihapus_at) ambil(wa).kuis.push(k); }
    const daftar = [...peta.values()].map(d => {
      const h = hitungPoin(d);
      const ps = [...d.web.map(p => ({ ...p, jenis: 'web' })), ...d.challenge.map(p => ({ ...p, jenis: 'challenge' }))].sort((a, b) => Date.parse(b.dibuat) - Date.parse(a.dibuat));
      const aktif = ps.filter(p => (p.status || 'baru') !== 'batal' && p.status !== 'menunggu_bayar');
      return {
        wa: d.wa, nama: (ps[0] || {}).nama || (d.kuis[0] || {}).nama_pesanan || '', ...h,
        pesanan: aktif.length, selesai: aktif.filter(p => p.diantar).length, belanja: aktif.reduce((a, p) => a + (Number(p.jenis === 'web' ? p.total : p.harga) || 0), 0),
        terakhir: (ps[0] || {}).dibuat || (d.kuis[0] || {}).t || null,
        kuis: d.kuis.map(k => ({ kode: k.kode, t: k.t, benar: k.benar, total: k.total, hadiah: k.hadiah })),
        riwayat: ps.slice(0, 30).map(p => ({ kode: p.kode, jenis: p.jenis, t: p.dibuat, isi: p.jenis === 'web' ? p.pesanan : `${p.menuNama} (paket Challenge)`,
          total: p.jenis === 'web' ? p.total : p.harga, batal: (p.status || 'baru') === 'batal' || p.status === 'menunggu_bayar', diantar: !!p.diantar,
          tukar: !!p.tukar_stamp, voucher: !!p.pakai_voucher, skor: p.skor ?? null, tier: p.tier || null }))
      };
    }).sort((a, b) => Date.parse(b.terakhir || 0) - Date.parse(a.terakhir || 0));
    return json({ admin, daftar });
  }

  /* ---------- stiker cup: pesanan + URL QR kuis bertanda tangan ---------- */
  if (req.method === 'GET' && aksi === 'stiker') {
    const origin = url.origin;
    const web = (await semua(store('web'), 'web/')).filter(p => !p.dihapus_at && (p.status || 'baru') !== 'batal');
    const ch = (await semua(store('challenge'), 'pesanan/')).filter(p => !p.dihapus_at && !['batal', 'menunggu_bayar'].includes(p.status));
    const cupWeb = p => {
      const n = { S: 0, M: 0, L: 0 };
      for (const i of p.items || []) { const u = i.ukuran || i.size; if (n[u] != null) n[u] += Number(i.qty) || 0; }
      return n;
    };
    // satu baris per cup: ukuran + nama minuman (untuk dicetak di stiker)
    const cupsWeb = p => (p.items || []).flatMap(i => Array.from({ length: Math.min(50, Number(i.qty) || 0) }, () => ({ u: i.ukuran || i.size, menu: i.nama })));
    const daftar = [
      ...web.map(p => ({ kode: p.kode, jenis: 'web', nama: p.nama, untuk: p.untuk_hari, untuk_ms: p.untuk_ms || 0, dibuat: p.dibuat, isi: p.pesanan, cup: cupWeb(p), cups: cupsWeb(p),
        status: p.diantar ? 'selesai' : (p.pj || p.diterima_oleh) ? 'diproses' : 'baru', url: urlKuis(origin, /^W[A-Z0-9]{5}$/.test(p.kode || '') ? p.kode : KODE_UMUM) })),
      ...ch.map(p => ({ kode: p.kode, jenis: 'challenge', nama: p.nama, untuk: p.untuk, untuk_ms: p.untuk_ms || 0, dibuat: p.dibuat, isi: `${p.menuNama} (Challenge)`,
        cup: p.tier === 'large' ? { S: 0, M: 0, L: 1 } : { S: 0, M: 1, L: 0 }, cups: [{ u: p.tier === 'large' ? 'L' : 'M', menu: p.menuNama }],
        status: p.diantar ? 'selesai' : 'diproses', url: urlKuis(origin, p.kode) }))
    ].sort((a, b) => (b.untuk_ms - a.untuk_ms) || Date.parse(a.dibuat) - Date.parse(b.dibuat));
    return json({ admin, daftar, umum: urlKuis(origin, KODE_UMUM), soal: JUMLAH_SOAL, lulus: LULUS_MIN });
  }

  if (req.method !== 'POST') return fail('Metode tidak didukung.', 405);

  /* ---------- foto menu (badan permintaan = gambar mentah) ---------- */
  if (aksi === 'foto') {
    const type = (req.headers.get('content-type') || '').split(';')[0].trim();
    const ext = { 'image/webp': 'webp', 'image/png': 'png', 'image/jpeg': 'jpg' }[type];
    if (!ext) return fail('Format foto harus PNG, WebP, atau JPG.');
    const buf = Buffer.from(await req.arrayBuffer());
    if (!buf.length || buf.length > 2.5 * 1024 * 1024) return fail('Ukuran foto maksimal 2,5 MB.');
    const name = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16) + '.' + ext;
    await store('foto').set(name, buf, { metadata: { type, oleh: admin, t } });
    return json({ url: '/foto/' + name });
  }

  const b = await body(req);

  if (aksi === 'keuangan') return keuanganMasterPost(admin, b);

  /* ---------- tempat sampah ---------- */
  if (['hapus', 'pulihkan', 'hapus-permanen'].includes(aksi)) {
    const items = (Array.isArray(b.items) ? b.items : []).slice(0, 300).filter(i => JENIS[i.jenis] && JENIS[i.jenis].ok(String(i.id)));
    if (!items.length) return fail('Pilih data dulu.');
    let n = 0;
    for (const i of items) {
      const J = JENIS[i.jenis], st = store(J.store), k = J.key(String(i.id));
      if (aksi === 'hapus-permanen') {
        const cur = await st.get(k, { type: 'json' });
        if (cur && cur.dihapus_at) { await st.delete(k); n++; }
        continue;
      }
      const r = await update(st, k, cur => aksi === 'hapus'
        ? (cur.dihapus_at ? null : { ...cur, dihapus_at: t, dihapus_oleh: admin })
        : (!cur.dihapus_at ? null : (({ dihapus_at, dihapus_oleh, ...rest }) => rest)(cur)));
      if (r.data && !r.unchanged) n++;
    }
    return json({ ok: true, jumlah: n });
  }

  /* ---------- link CC Admin (tanpa deploy ulang) ---------- */
  if (['admin-link', 'admin-cabut', 'admin-aktifkan'].includes(aksi)) {
    const nama = String(b.nama || '').trim().replace(/\s+/g, ' ');
    if (!/^[A-Za-z][A-Za-z .'-]{1,23}$/.test(nama)) return fail('Nama admin 2–24 huruf, misalnya Ridho.');
    if (aksi === 'admin-link') {
      const kunci = await linkBaru(nama, admin);
      return json({ ok: true, nama, link: `${new URL(req.url).origin}/admin/#k=${kunci}`, daftar: await daftarAdmin() });
    }
    if (aksi === 'admin-cabut') {
      await aturAktif(nama, false, admin);
      const n = await hapusLanggananAdmin(nama);
      return json({ ok: true, notifDihapus: n, daftar: await daftarAdmin() });
    }
    await aturAktif(nama, true, admin);
    return json({ ok: true, daftar: await daftarAdmin() });
  }

  /* ---------- pengaturan toko ---------- */
  if (aksi === 'katalog') {
    const v = validasi(b.config);
    if (v.error) return fail(v.error);
    await simpanConfig(v.config, admin);
    await bersihkanCache();
    return json({ ok: true, config: gabung(v.config), diubah: { at: t, oleh: admin } });
  }
  if (aksi === 'katalog-reset') {
    await hapusOverride();
    await bersihkanCache();
    return json({ ok: true, config: gabung(null), diubah: null });
  }

  return fail('Aksi tidak dikenal.', 404);
};
