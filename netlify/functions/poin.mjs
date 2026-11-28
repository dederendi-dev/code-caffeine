// Cek kartu stamp digital, voucher, skor Challenge, dan status pesanan dengan nomor WhatsApp: GET /api/poin?wa=08...
// Hanya menampilkan data yang aman (nama disamarkan, tanpa alamat dan nomor).
import { json, fail, normalWA } from './lib/util.mjs';
import { pesananDariWA, publikPelanggan } from './lib/poin.mjs';
import { store } from './lib/store.mjs';
import crypto from 'node:crypto';

export const config = { path: '/api/poin' };

// Cegah orang menebak-nebak nomor satu per satu: 60 pengecekan per 10 menit per jaringan (Wi-Fi kampus dipakai bersama)
async function terlaluSering(req, context) {
  const ip = (context && context.ip) || req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || 'lokal';
  const k = `rl-poin/${crypto.createHash('sha256').update(String(ip)).digest('hex').slice(0, 16)}/${Math.floor(Date.now() / 600000)}`;
  const st = store('web');
  const n = (await st.get(k, { type: 'json' })) || 0;
  if (n >= 60) return true;
  await st.setJSON(k, n + 1);
  return false;
}

export default async (req, context) => {
  if (req.method !== 'GET') return fail('Metode tidak didukung.', 405);
  const wa = normalWA(new URL(req.url).searchParams.get('wa'));
  if (!wa) return fail('Tulis nomor WhatsApp yang dipakai saat pesan, misalnya 0812 3456 7890.');
  if (await terlaluSering(req, context)) return fail('Terlalu sering mengecek dari jaringan ini. Coba lagi beberapa menit lagi.', 429);
  const d = await pesananDariWA(wa);
  return json(publikPelanggan(d));
};
