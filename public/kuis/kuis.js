/* Halaman kuis QR di cup. Token diambil dari alamat /k/<token>; tanpa token halaman tidak bisa dipakai. */
(function () {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tahap = n => document.querySelectorAll('[data-tahap]').forEach(el => { el.hidden = el.dataset.tahap !== n; });

  const seg = location.pathname.split('/').filter(Boolean);
  const token = seg[0] && seg[0].toLowerCase() === 'k' && seg[1] ? decodeURIComponent(seg[1]).toUpperCase() : '';
  let sesi = '', soal = [];

  function tolak(pesan) {
    if (pesan) $('[data-tolak-pesan]').textContent = pesan;
    tahap('tolak');
  }

  async function api(path, data) {
    const r = await fetch('/api/kuis/' + path, data ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) } : {});
    let d = {}; try { d = await r.json(); } catch (e) { /* abaikan */ }
    if (!r.ok) { const err = new Error(d.error || 'Koneksi bermasalah. Coba lagi.'); err.status = r.status; throw err; }
    return d;
  }

  function radios(wadah, nama, opsi) {
    wadah.innerHTML = opsi.map(o => `<label><input type="radio" name="${nama}" value="${esc(o.v)}"><span>${esc(o.t)}</span></label>`).join('');
  }

  function isi(d) {
    $('[data-sapa]').textContent = d.sapaan ? `Hai, ${d.sapaan}!` : 'Hai, terima kasih sudah beli!';
    soal = d.soal; sesi = d.sesi;
    $('[data-soal]').innerHTML = soal.map((s, i) => `
      <li class="kuis-q glass" data-q="${esc(s.id)}">
        <p class="kuis-no">Soal ${i + 1} dari ${soal.length}</p>
        <p class="kuis-teks" id="q-${esc(s.id)}">${esc(s.teks)}</p>
        ${s.tipe === 'pilihan'
          ? `<div class="kuis-opsi" role="radiogroup" aria-labelledby="q-${esc(s.id)}">${s.opsi.map(o => `<label><input type="radio" name="q_${esc(s.id)}" value="${esc(o.k)}"><span>${esc(o.v)}</span></label>`).join('')}</div>`
          : `<input class="kuis-isian" name="q_${esc(s.id)}" type="text" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="40" placeholder="${esc(s.petunjuk || 'Tulis jawabanmu')}" aria-labelledby="q-${esc(s.id)}">`}
      </li>`).join('');
    radios($('[data-rating]'), 'rating', d.rating.map((t, i) => ({ v: i + 1, t: `${i + 1}`, ket: t })));
    // label angka + keterangan di bawah
    $('[data-rating]').querySelectorAll('label').forEach((l, i) => { l.querySelector('span').innerHTML = `<b>${i + 1}</b><small>${esc(d.rating[i])}</small>`; });
    radios($('[data-tingkatkan]'), 'tingkatkan', d.tingkatkan.map(t => ({ v: t, t })));
    if (d.minuman) { $('[data-minuman-field]').hidden = false; radios($('[data-minuman]'), 'minuman', d.minuman.map(t => ({ v: t, t }))); }
    try { const w = localStorage.getItem('cc-wa'); if (w) $('form').elements.wa.value = w; } catch (e) { /* abaikan */ }
    tahap('kuis');
  }

  async function mulai() {
    if (!token) return tolak();
    try {
      const d = await api('mulai?t=' + encodeURIComponent(token));
      if (d.habis) {
        $('[data-habis-judul]').textContent = d.sapaan ? `Terima kasih, ${d.sapaan}!` : 'Kuis cup ini sudah dijawab';
        $('[data-habis-pesan]').textContent = d.pesan;
        return tahap('habis');
      }
      isi(d);
    } catch (e) {
      if (e.status === 404 || e.status === 410) return tolak(e.message);
      tolak(e.message + ' Muat ulang halaman ini untuk mencoba lagi.');
    }
  }

  const form = $('[data-tahap="kuis"]');
  function salah(msg, el) {
    const p = $('[data-error]'); p.textContent = msg; p.hidden = false;
    if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (el.focus) setTimeout(() => el.focus({ preventScroll: true }), 300); }
  }
  form.addEventListener('input', () => { $('[data-error]').hidden = true; });
  form.addEventListener('change', () => { $('[data-error]').hidden = true; });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = form.elements, jawab = {};
    for (const s of soal) {
      const v = f['q_' + s.id] ? String(f['q_' + s.id].value || '').trim() : '';
      if (!v) return salah(`Soal ${soal.indexOf(s) + 1} belum dijawab.`, $(`[data-q="${s.id}"]`));
      jawab[s.id] = v;
    }
    if (!$('[data-minuman-field]').hidden && !(f.minuman && f.minuman.value)) return salah('Pilih minuman yang kamu beli.', $('[data-minuman]'));
    if (!f.rating.value) return salah('Pilih seberapa enak minumannya.', $('[data-rating]'));
    if (!f.tingkatkan.value) return salah('Pilih hal yang paling perlu kami tingkatkan.', $('[data-tingkatkan]'));
    const wa = f.wa.value.trim();
    if (!/^(\+?62|0)?8\d{8,12}$/.test(wa.replace(/[\s-]/g, ''))) return salah('Tulis nomor WhatsApp yang aktif, contoh 081234567890.', f.wa);

    const btn = $('[data-kirim]');
    btn.disabled = true; btn.textContent = 'Mengirim…';
    try {
      const d = await api('jawab', {
        t: token, sesi, wa, jawab, rating: Number(f.rating.value), tingkatkan: f.tingkatkan.value,
        saran: f.saran.value.trim(), minuman: f.minuman ? f.minuman.value : ''
      });
      try { localStorage.setItem('cc-wa', wa.replace(/\D/g, '').replace(/^62/, '0').replace(/^8/, '08')); } catch (e2) { /* abaikan */ }
      tampilHasil(d);
    } catch (err) {
      btn.disabled = false; btn.textContent = 'Kirim jawaban';
      salah(err.message);
    }
  });

  function tampilHasil(d) {
    $('[data-skor]').textContent = `${d.benar}/${d.total}`;
    $('[data-skor-lingkar]').classList.toggle('lulus', !!d.hadiah);
    $('[data-hasil-judul]').textContent = d.hadiah ? 'Benar semua! +1 cap untukmu' : 'Terima kasih sudah ikut kuis';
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
