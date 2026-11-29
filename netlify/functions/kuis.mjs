// API kuis QR di cup: /api/kuis/mulai (GET ?t=TOKEN), /api/kuis/soal (GET ?t=TOKEN&wa=NOMOR), /api/kuis/jawab (POST).
// Hanya bisa dipakai dengan token dari QR stiker cup (ditandatangani server).
import crypto from 'node:crypto';
import { json, fail, body, str, normalWA } from './lib/util.mjs';
import { store } from './lib/store.mjs';
import { getConfig, menuAktif } from './lib/katalog.mjs';
import { bacaToken, buatSoal, soalPublik, buatSesi, bacaSesi, nilai, RATING, TINGKATKAN, KODE_UMUM, JUMLAH_SOAL, LULUS_MIN, CAP_GRATIS_TEKS } from './lib/kuis.mjs';

export const config = { path: '/api/kuis/*' };

const TOLAK_QR = 'QR ini tidak dikenali. Halaman kuis hanya bisa dibuka dari QR di stiker cup Code Caffeine.';

async function terlaluSering(req, context) {
  const ip = (context && context.ip) || req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || 'lokal';
  const k = `rl-kuis/${crypto.createHash('sha256').update(String(ip)).digest('hex').slice(0, 16)}/${Math.floor(Date.now() / 600000)}`;
  const st = store('web');
  const n = (await st.get(k, { type: 'json' })) || 0;
  if (n >= 90) return true;
  await st.setJSON(k, n + 1);
  return false;
}

// Pesanan yang boleh ikut kuis: ada, tidak dihapus, tidak batal. Jumlah cup = jatah jawaban.
async function cariPesanan(tk) {
  if (tk.jenis === 'umum') return { umum: true, cup: Infinity, nama: '', isi: '' };
  const p = tk.jenis === 'web'
    ? await store('web').get(`web/${tk.kode}`, { type: 'json' })
    : await store('challenge').get(`pesanan/${tk.kode}`, { type: 'json' });
  if (!p || p.dihapus_at) return { error: 'Pesanan untuk QR ini tidak ditemukan.' };
  if ((p.status || 'baru') === 'batal') return { error: 'Pesanan untuk QR ini sudah dibatalkan, jadi kuisnya tidak berlaku.' };
  const cup = tk.jenis === 'web' ? (Number(p.jumlah_cup) || (p.items || []).reduce((a, i) => a + (Number(i.qty) || 0), 0) || 1) : 1;
  const isi = tk.jenis === 'web' ? p.pesanan : `${p.menuNama} (Caffeine Challenge)`;
  return { cup, nama: String(p.nama || '').trim(), isi, wa: p.wa };
}
const terpakai = async kode => (await store('kuis').list({ prefix: `jawab/${kode}/` })).blobs.length;
const sudahJawab = async (kode, wa) => !!(await store('kuis').get(`jawab/${kode}/${wa}`));
const sudahTeks = kode => kode === KODE_UMUM ? 'Nomor ini sudah pernah menjawab kuis dari stiker umum.' : 'Nomor ini sudah menjawab kuis untuk pesanan ini. Pakai nomor lain kalau cup ini milik temanmu.';
const HABIS = 'Semua cup di pesanan ini sudah dipakai untuk menjawab kuis. Terima kasih!';
const SALAH_WA = 'Tulis nomor WhatsApp yang aktif, contoh 081234567890. Bonus cap masuk ke nomor ini.';
const namaDepan = n => { const w = String(n || '').trim().split(/\s+/)[0] || ''; return w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''; };

export default async (req, context) => {
  const aksi = new URL(req.url).pathname.split('/').pop();
  if (await terlaluSering(req, context)) return fail('Terlalu banyak percobaan dari jaringan ini. Coba lagi beberapa menit lagi.', 429);

  // 1) Cek QR: siapa pemesannya dan masih ada jatah cup atau tidak (belum ada soal)
  if (aksi === 'mulai' && req.method === 'GET') {
    const token = String(new URL(req.url).searchParams.get('t') || '').toUpperCase();
    const tk = bacaToken(token);
    if (!tk) return fail(TOLAK_QR, 404);
    const p = await cariPesanan(tk);
    if (p.error) return fail(p.error, 410);
    const sisa = p.umum ? null : p.cup - await terpakai(tk.kode);
    if (sisa !== null && sisa <= 0) return json({ habis: true, sapaan: namaDepan(p.nama), pesan: HABIS });
    return json({ sapaan: namaDepan(p.nama), umum: !!p.umum, sisa, jumlah: JUMLAH_SOAL, lulus: LULUS_MIN });
  }

  // 2) Soal untuk satu nomor WA. Soalnya selalu sama untuk QR + nomor yang sama.
  if (aksi === 'soal' && req.method === 'GET') {
    const q = new URL(req.url).searchParams;
    const token = String(q.get('t') || '').toUpperCase();
    const tk = bacaToken(token);
    if (!tk) return fail(TOLAK_QR, 404);
    const wa = normalWA(q.get('wa'));
    if (!wa) return fail(SALAH_WA);
    const p = await cariPesanan(tk);
    if (p.error) return fail(p.error, 410);
    if (!p.umum && p.cup - await terpakai(tk.kode) <= 0) return json({ habis: true, sapaan: namaDepan(p.nama), pesan: HABIS });
    if (await sudahJawab(tk.kode, wa)) return fail(sudahTeks(tk.kode), 409);
    const C = await getConfig();
    return json({
      wa, sesi: buatSesi(token, wa, C), soal: soalPublik(buatSoal(token, wa, C)),
      rating: RATING, tingkatkan: TINGKATKAN, minuman: p.umum ? [...menuAktif(C).map(m => m.nama), 'Lainnya'] : null
    });
  }

  // 3) Kirim jawaban
  if (aksi === 'jawab' && req.method === 'POST') {
    const b = await body(req);
    const token = String(b.t || '').toUpperCase();
    const tk = bacaToken(token);
    if (!tk) return fail(TOLAK_QR, 404);
    const C = await getConfig();
    const s = bacaSesi(b.sesi, token, C);
    if (s.error) return json({ error: s.error, kadaluarsa: !!s.kadaluarsa, berubah: !!s.berubah, ulang: !!s.ulang }, 409);
    const wa = s.wa;
    const rating = Number(b.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) return fail('Pilih seberapa enak minumannya.');
    if (!TINGKATKAN.includes(b.tingkatkan)) return fail('Pilih hal yang paling perlu kami tingkatkan.');
    const soal = buatSoal(token, wa, C);
    const jawab = b.jawab && typeof b.jawab === 'object' ? b.jawab : {};
    if (soal.some(x => !String(jawab[x.id] == null ? '' : jawab[x.id]).trim())) return fail('Masih ada soal yang belum dijawab.');

    const p = await cariPesanan(tk);
    if (p.error) return fail(p.error, 410);
    if (!p.umum && p.cup - await terpakai(tk.kode) <= 0) return fail('Semua cup di pesanan ini sudah dipakai untuk menjawab kuis.', 409);

    const hasil = nilai(soal, jawab);
    const benar = hasil.filter(h => h.benar).length;
    const lulus = benar >= LULUS_MIN;
    const t = new Date().toISOString();
    const rec = {
      kode: tk.kode, jenis: tk.jenis, wa, t,
      nama_pesanan: p.nama || '', isi: p.umum ? str(b.minuman, 40) : p.isi,
      soal: hasil, benar, total: hasil.length,
      hadiah: lulus ? 'cap' : null,
      rating, tingkatkan: b.tingkatkan, saran: str(b.saran, 300)
    };
    // satu nomor WA hanya sekali per pesanan (stiker tanpa nama: sekali per nomor)
    const r = await store('kuis').setJSON(`jawab/${tk.kode}/${wa}`, rec, { onlyIfNew: true });
    if (!r.modified) return fail(sudahTeks(tk.kode), 409);
    const syarat = LULUS_MIN >= hasil.length ? 'yang benar semua' : `yang benar minimal ${LULUS_MIN}`;
    return json({
      benar, total: hasil.length, hasil: hasil.map(h => ({ id: h.id, benar: h.benar })), hadiah: rec.hadiah,
      pesan: lulus ? `Cap bonusnya sudah masuk ke kartu stamp nomormu. ${CAP_GRATIS_TEKS}`
        : `${benar} dari ${hasil.length} benar. Bonus cap hanya untuk ${syarat}, tapi jawabanmu tetap kami catat. Terima kasih!`
    });
  }
  return fail('Tidak ditemukan.', 404);
};
