/* Halaman kuis QR di cup. Token diambil dari alamat /k/<token>; tanpa token halaman tidak bisa dipakai.
   Alur: cek QR -> isi nomor WhatsApp -> soal (selalu sama untuk QR + nomor yang sama) -> kirim -> hasil.
   Jawaban disimpan sementara di HP (localStorage) supaya tidak hilang kalau pembeli pindah ke web untuk cari petunjuk. */
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tahap = n => document.querySelectorAll('[data-tahap]').forEach(el => { el.hidden = el.dataset.tahap !== n; });

  const seg = location.pathname.split('/').filter(Boolean);
  const token = seg[0] && seg[0].toLowerCase() === 'k' && seg[1] ? decodeURIComponent(seg[1]).toUpperCase() : '';
  const DRAF = 'cc-kuis-draf';
  const awal = $('[data-tahap="awal"]'), form = $('[data-tahap="kuis"]');
  let sesi = '', soal = [], wa = '', jumlah = 5;

  function tolak(pesan) {
    if (pesan) $('[data-tolak-pesan]').textContent = pesan;
    tahap('tolak');
  }
  function habis(d) {
    $('[data-habis-judul]').textContent = d.sapaan ? `Terima kasih, ${d.sapaan}!` : 'Kuis cup ini sudah dijawab';
    $('[data-habis-pesan]').textContent = d.pesan;
    hapusDraf();
    tahap('habis');
  }

  async function api(path, data) {
    const r = await fetch('/api/kuis/' + path, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {});
    let d = {}; try { d = await r.json(); } catch (e) { /* abaikan */ }
    if (!r.ok) { const err = new Error(d.error || 'Koneksi bermasalah. Coba lagi.'); err.status = r.status; err.data = d; throw err; }
    return d;
  }

  /* ---------- draf jawaban di HP ---------- */
  function bacaDraf() {
    try {
      const d = JSON.parse(localStorage.getItem(DRAF) || 'null');
      if (d && d.t === token && Date.now() - d.at < 12 * 3600e3) return d;
    } catch (e) { /* abaikan */ }
    return null;
  }
  function kumpulJawab() {
    const f = form.elements, j = {};
    for (const s of soal) {
      const el = f['q_' + s.id];
      const v = el ? String(el.value || '').trim() : '';
      if (v) j[s.id] = v;
    }
    return j;
  }
  function simpanDraf() {
    if (!wa) return;
    const f = form.elements, jawab = kumpulJawab();
    const isi = {};
    for (const s of soal) if (jawab[s.id]) isi[s.id] = { teks: s.teks, v: jawab[s.id] };
    try {
      localStorage.setItem(DRAF, JSON.stringify({
        t: token, wa, at: Date.now(), jawab: isi,
        rating: f.rating ? f.rating.value : '', tingkatkan: f.tingkatkan ? f.tingkatkan.value : '',
        saran: f.saran.value, minuman: f.minuman ? f.minuman.value : ''
      }));
    } catch (e) { /* abaikan */ }
  }
  function hapusDraf() { try { localStorage.removeItem(DRAF); } catch (e) { /* abaikan */ } }
  const setRadio = (nama, v) => { if (!v) return; const el = [...form.querySelectorAll(`input[name="${nama}"]`)].find(i => i.value === String(v)); if (el) el.checked = true; };

  /* ---------- tampilan soal ---------- */
  function radios(wadah, nama, opsi) {
    wadah.innerHTML = opsi.map(o => `<label><input type="radio" name="${nama}" value="${esc(o.v)}"><span>${esc(o.t)}</span></label>`).join('');
  }
  function progres() {
    const n = Object.keys(kumpulJawab()).length;
    $('[data-progres]').textContent = n === soal.length ? `Semua ${soal.length} soal terjawab` : `${n} dari ${soal.length} soal terjawab`;
  }

  function tampilSoal(d, draf) {
    soal = d.soal; sesi = d.sesi; wa = d.wa;
    $('[data-wa-tampil]').textContent = wa;
    $('[data-soal]').innerHTML = soal.map((s, i) => `
      <li class="kuis-q glass" data-q="${esc(s.id)}">
        <p class="kuis-no">Soal ${i + 1} dari ${soal.length}${s.tipe === 'pilihan' ? '' : ' <span>ketik jawabanmu</span>'}</p>
        <p class="kuis-teks" id="q-${esc(s.id)}">${esc(s.teks)}</p>
        ${s.tipe === 'pilihan'
          ? `<div class="kuis-opsi" role="radiogroup" aria-labelledby="q-${esc(s.id)}">${s.opsi.map(o => `<label><input type="radio" name="q_${esc(s.id)}" value="${esc(o)}"><span>${esc(o)}</span></label>`).join('')}</div>`
          : `<input class="kuis-isian" name="q_${esc(s.id)}" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" placeholder="${esc(s.petunjuk || 'Tulis jawabanmu')}" aria-labelledby="q-${esc(s.id)}">`}
      </li>`).join('');
    if (!$('[data-rating]').children.length) {
      radios($('[data-rating]'), 'rating', d.rating.map((t, i) => ({ v: i + 1, t: `${i + 1}` })));
      $('[data-rating]').querySelectorAll('label').forEach((l, i) => { l.querySelector('span').innerHTML = `<b>${i + 1}</b><small>${esc(d.rating[i])}</small>`; });
      radios($('[data-tingkatkan]'), 'tingkatkan', d.tingkatkan.map(t => ({ v: t, t })));
      if (d.minuman) { $('[data-minuman-field]').hidden = false; radios($('[data-minuman]'), 'minuman', d.minuman.map(t => ({ v: t, t }))); }
    }
    // pulihkan jawaban yang tersimpan (hanya untuk soal yang teksnya masih sama)
    if (draf && draf.wa === wa) {
      const f = form.elements;
      for (const s of soal) {
        const j = draf.jawab && draf.jawab[s.id];
        if (!j || j.teks !== s.teks) continue;
        if (s.tipe === 'pilihan') setRadio('q_' + s.id, j.v); else if (f['q_' + s.id]) f['q_' + s.id].value = j.v;
      }
      setRadio('rating', draf.rating); setRadio('tingkatkan', draf.tingkatkan); setRadio('minuman', draf.minuman);
      if (draf.saran && !f.saran.value) f.saran.value = draf.saran;
    }
    progres();
    simpanDraf();
    tahap('kuis');
  }

  /* ---------- alur ---------- */
  async function ambilSoal(nomor, draf) {
    const d = await api(`soal?t=${encodeURIComponent(token)}&wa=${encodeURIComponent(nomor)}`);
    if (d.habis) return habis(d), null;
    tampilSoal(d, draf);
    return d;
  }

  async function mulai() {
    if (!token) return tolak();
    let d;
    try { d = await api('mulai?t=' + encodeURIComponent(token)); } catch (e) {
      if (e.status === 404 || e.status === 410) return tolak(e.message);
      return tolak(e.message + ' Muat ulang halaman ini untuk mencoba lagi.');
    }
    if (d.habis) return habis(d);
    jumlah = d.jumlah || 5;
    $('[data-sapa]').textContent = d.sapaan ? `Hai, ${d.sapaan}!` : 'Hai, terima kasih sudah beli!';
    $('[data-n-soal]').textContent = `${jumlah} soal`;
    $('[data-syarat]').textContent = d.lulus && d.lulus < jumlah ? `benar minimal ${d.lulus}` : 'benar semua';
    const draf = bacaDraf();
    let w = draf ? draf.wa : '';
    if (!w) { try { w = localStorage.getItem('cc-wa') || ''; } catch (e) { /* abaikan */ } }
    awal.elements.wa.value = w;
    // sudah pernah mulai di HP ini: langsung lanjutkan soal yang sama
    if (draf && draf.wa) {
      try { await ambilSoal(draf.wa, draf); return; } catch (e) { salahAwal(e.message); }
    }
    tahap('awal');
  }

  function salahAwal(msg) {
    const p = $('[data-error-awal]'); p.textContent = msg; p.hidden = false;
    tahap('awal');
  }
  awal.addEventListener('input', () => { $('[data-error-awal]').hidden = true; });
  awal.addEventListener('submit', async e => {
    e.preventDefault();
    const nomor = awal.elements.wa.value.trim();
    if (!/^(\+?62|0)?8\d{8,12}$/.test(nomor.replace(/[\s-]/g, ''))) {
      salahAwal('Tulis nomor WhatsApp yang aktif, contoh 081234567890.');
      return awal.elements.wa.focus();
    }
    const btn = $('[data-mulai]');
    btn.disabled = true; btn.textContent = 'Menyiapkan soal…';
    try {
      const d = await ambilSoal(nomor, bacaDraf());
      if (d) window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { salahAwal(err.message); }
    btn.disabled = false; btn.textContent = 'Mulai kuis';
  });
  $('[data-ganti-wa]').addEventListener('click', () => {
    awal.elements.wa.value = wa;
    $('[data-error-awal]').hidden = true;
    tahap('awal');
    awal.elements.wa.focus();
  });

  function salah(msg, el) {
    const p = $('[data-error]'); p.textContent = msg; p.hidden = false;
    const ke = el || p;
    ke.scrollIntoView({ behavior: 'smooth', block: 'center' });
    if (el && el.focus) setTimeout(() => el.focus({ preventScroll: true }), 300);
  }
  form.addEventListener('input', () => { $('[data-error]').hidden = true; progres(); simpanDraf(); });
  form.addEventListener('change', () => { $('[data-error]').hidden = true; progres(); simpanDraf(); });

  async function kirim(data, coba) {
    try { return await api('jawab', data); } catch (err) {
      const d = err.data || {};
      // sesi habis waktu: ambil sesi baru (soalnya sama) lalu kirim ulang sekali
      if (coba && (d.kadaluarsa || d.berubah || d.ulang)) {
        simpanDraf();
        const lama = JSON.stringify(soal.map(s => [s.id, s.teks]));
        const baru = await ambilSoal(wa, bacaDraf());
        if (!baru) return null;
        if (d.kadaluarsa && JSON.stringify(soal.map(s => [s.id, s.teks])) === lama) return kirim({ ...data, sesi }, false);
        throw new Error(d.berubah || d.ulang ? err.message : 'Soalnya diperbarui. Cek lagi jawabanmu, lalu kirim.');
      }
      throw err;
    }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = form.elements, jawab = kumpulJawab();
    for (const s of soal) if (!jawab[s.id]) return salah(`Soal ${soal.indexOf(s) + 1} belum dijawab.`, $(`[data-q="${s.id}"]`));
    if (!$('[data-minuman-field]').hidden && !(f.minuman && f.minuman.value)) return salah('Pilih minuman yang kamu beli.', $('[data-minuman]'));
    if (!f.rating.value) return salah('Pilih seberapa enak minumannya.', $('[data-rating]'));
    if (!f.tingkatkan.value) return salah('Pilih hal yang paling perlu kami tingkatkan.', $('[data-tingkatkan]'));

    const btn = $('[data-kirim]');
    btn.disabled = true; btn.textContent = 'Mengirim…';
    try {
      const d = await kirim({
        t: token, sesi, jawab, rating: Number(f.rating.value), tingkatkan: f.tingkatkan.value,
        saran: f.saran.value.trim(), minuman: f.minuman ? f.minuman.value : ''
      }, true);
      if (!d) return;
      try { localStorage.setItem('cc-wa', wa); } catch (e2) { /* abaikan */ }
      hapusDraf();
      tampilHasil(d);
    } catch (err) {
      salah(err.message);
    } finally {
      btn.disabled = false; btn.textContent = 'Kirim jawaban';
    }
  });

  function tampilHasil(d) {
    $('[data-skor]').textContent = `${d.benar}/${d.total}`;
    $('[data-skor-lingkar]').classList.toggle('lulus', !!d.hadiah);
    $('[data-hasil-judul]').textContent = d.hadiah ? (d.benar === d.total ? 'Benar semua! +1 cap untukmu' : 'Lolos! +1 cap untukmu') : 'Terima kasih sudah ikut kuis';
    $('[data-hasil-pesan]').textContent = d.pesan;
    $('[data-hasil-list]').innerHTML = d.hasil.map((h, i) => {
      const s = soal.find(x => x.id === h.id) || {};
      return `<li class="${h.benar ? 'ok' : 'no'}"><span aria-hidden="true">${h.benar ? '✓' : '✕'}</span><p><b>Soal ${i + 1}</b> ${esc(s.teks || '')}</p><em>${h.benar ? 'Benar' : 'Belum tepat'}</em></li>`;
    }).join('');
    tahap('hasil');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  mulai();
})();
