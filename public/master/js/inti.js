/* Master admin: inti (masuk, API, navigasi halaman, lembar pop-up, notifikasi kecil). Halaman didaftarkan
   di file lain lewat MA.halaman(id, { judul, render }). Alamat halaman ada di hash: #/keuangan/penjualan */
(function (root) {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rupiah = n => (Number(n) < 0 ? '−' : '') + 'Rp' + Math.abs(Math.round(Number(n) || 0)).toLocaleString('id-ID');
  const fmt = new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const waktu = iso => iso ? fmt.format(new Date(iso)) : '';
  const pad = n => String(n).padStart(2, '0');
  const hariIni = () => { const d = new Date(Date.now() + 7 * 3600000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const K_KEY = 'cc-master-key';

  const IKON = {
    pesanan: '<path d="M6 3h12l1 4H5l1-4z"/><path d="M5 7h14l-1.2 12.2A2 2 0 0 1 15.8 21H8.2a2 2 0 0 1-2-1.8L5 7z"/><path d="M9 11h6"/>',
    uang: '<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="16.5" cy="14.5" r="1.5"/>',
    tambah: '<path d="M12 5v14M5 12h14"/>',
    kuis: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.9"/><path d="M12 17h.01"/>',
    orang: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M16 5.2a3 3 0 0 1 0 5.6M17.5 19a5.5 5.5 0 0 0-2.4-4.5"/>',
    stiker: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 17v4h10v-4"/>',
    poster: '<rect x="4" y="3" width="16" height="18" rx="2"/><circle cx="9.5" cy="9" r="1.8"/><path d="M20 15l-4.5-4.5L7 19"/>',
    menu: '<path d="M6 8h10v6a5 5 0 0 1-10 0V8z"/><path d="M16 9h1.5a2.5 2.5 0 0 1 0 5H16"/><path d="M8 3v2M11 3v2M14 3v2"/>',
    jadwal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    bayar: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3M21 14v.01M14 21h3M21 18v3"/>',
    kontak: '<path d="M4 5h16v11H8l-4 4V5z"/><path d="M8 9h8M8 12h5"/>',
    kunci: '<circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M17 6l3 3M15 8l2 2"/>',
    buku: '<path d="M4 4h6a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4V4z"/><path d="M20 4h-4a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h5V4z"/>',
    sampah: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'
  };
  const ikon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[n] || ''}</svg>`;

  /* ---------- masuk ---------- */
  function keyFrom(str) {
    try { const u = new URL(str, location.origin); return new URLSearchParams(u.hash.replace(/^#\/?/, '')).get('k') || u.searchParams.get('k') || ''; }
    catch (e) { return ''; }
  }
  let key = keyFrom(location.href);
  if (key) { try { localStorage.setItem(K_KEY, key); } catch (e) { /* mode privat */ } history.replaceState(null, '', '/master/#/'); }
  else { try { key = localStorage.getItem(K_KEY) || ''; } catch (e) { key = ''; } }

  function showGate(msg) {
    $('[data-app]').hidden = true; $('[data-gate]').hidden = false; $('[data-savebar]').hidden = true;
    if (msg) { $('[data-gate-err]').textContent = msg; $('[data-gate-err]').hidden = false; }
  }

  async function api(path, data, raw) {
    const opt = { headers: { 'x-master-key': key }, cache: 'no-store' };
    if (raw) { opt.method = 'POST'; opt.headers['content-type'] = raw.type; opt.body = raw; }
    else if (data) { opt.method = 'POST'; opt.headers['content-type'] = 'application/json'; opt.body = JSON.stringify(data); }
    let res;
    try { res = await fetch('/api/master/' + path, opt); } catch (e) { throw new Error('Koneksi bermasalah. Coba lagi.'); }
    let j = {}; try { j = await res.json(); } catch (e) { /* bukan JSON */ }
    if (!res.ok) { const err = new Error(j.error || 'Terjadi kesalahan.'); err.status = res.status; err.data = j; throw err; }
    return j;
  }
  let toastT = 0;
  function toast(msg, lama) { const t = $('[data-toast]'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, lama || 3000); }
  function gagal(err) {
    if (err && err.status === 401) {
      try { localStorage.removeItem(K_KEY); } catch (e) { /* abaikan */ }
      key = ''; showGate('Link master ini tidak valid atau sudah diganti.');
    } else toast((err && err.message) || 'Terjadi kesalahan.', 5000);
  }

  /* ---------- lembar pop-up ---------- */
  // MA.lembar({ judul, isi (HTML), tombol: [{ label, cls, aksi(lembarEl) -> false untuk tetap terbuka | Promise }], kiri: [...] })
  const dlg = () => $('[data-sheet]');
  let lembarTutup = null;
  function lembar({ judul, isi, tombol = [], kiri = [], saatBuka, saatTutup }) {
    const d = dlg();
    $('[data-sheet-title]').textContent = judul;
    $('[data-sheet-body]').innerHTML = isi;
    const foot = $('[data-sheet-foot]');
    foot.innerHTML = '';
    const buat = (t, sisi) => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'btn ' + (t.cls || '') + (sisi ? ' ' + sisi : ''); b.textContent = t.label;
      b.addEventListener('click', async () => {
        if (!t.aksi) return tutup();
        const semua = $$('button', foot); semua.forEach(x => { x.disabled = true; });
        const teks = b.textContent; if (t.proses) b.textContent = t.proses;
        try { const r = await t.aksi($('[data-sheet-body]')); if (r !== false) tutup(); }
        catch (err) { tampilGalat(err); }
        finally { semua.forEach(x => { x.disabled = false; }); b.textContent = teks; }
      });
      foot.appendChild(b);
    };
    kiri.forEach(t => buat(t, 'kiri'));
    tombol.forEach(t => buat(t, ''));
    lembarTutup = saatTutup || null;
    if (!d.open) d.showModal();
    $('[data-sheet-body]').scrollTop = 0;
    if (saatBuka) saatBuka($('[data-sheet-body]'));
    const first = $('[data-sheet-body] input:not([type=hidden]):not([readonly]), [data-sheet-body] select, [data-sheet-body] textarea');
    if (first && matchMedia('(pointer: fine)').matches) first.focus();
  }
  function tampilGalat(err) {
    if (err && err.status === 401) { tutup(); return gagal(err); }
    let box = $('[data-sheet-body] [data-galat]');
    if (!box) { box = document.createElement('p'); box.className = 'galat'; box.setAttribute('data-galat', ''); box.setAttribute('role', 'alert'); $('[data-sheet-body]').prepend(box); }
    box.textContent = (err && err.message) || String(err);
    box.scrollIntoView({ block: 'nearest' });
  }
  function tutup() { const d = dlg(); if (d.open) d.close(); }
  document.addEventListener('DOMContentLoaded', () => {
    $('[data-sheet-x]').addEventListener('click', tutup);
    dlg().addEventListener('close', () => { const f = lembarTutup; lembarTutup = null; if (f) f(); });
    dlg().addEventListener('click', e => { if (e.target === dlg()) tutup(); });
  });
  // konfirmasi sederhana
  function tanya(judul, teks, ya, cls) {
    return new Promise(res => {
      let jawab = false;
      lembar({ judul, isi: `<p>${teks}</p>`, tombol: [{ label: 'Tidak jadi', cls: 'ghost' }, { label: ya || 'Ya, lanjut', cls: cls || '', aksi: () => { jawab = true; } }], saatTutup: () => res(jawab) });
    });
  }

  /* ---------- formulir ---------- */
  // field: { n: nama, l: label, t: 'text'|'number'|'date'|'select'|'textarea'|'rp'|'radio', o: opsi [[nilai, label]], v, ket, ph, max, list, attr, lebar }
  function field(f) {
    const v = f.v == null ? '' : f.v;
    const id = 'f-' + f.n + '-' + Math.random().toString(36).slice(2, 7);
    const ket = f.ket ? `<small>${f.ket}</small>` : '';
    const at = f.attr || '';
    if (f.t === 'select') return `<label class="f" for="${id}">${esc(f.l)}<select id="${id}" name="${f.n}" ${at}>${(f.o || []).map(([a, b]) => `<option value="${esc(a)}"${String(a) === String(v) ? ' selected' : ''}>${esc(b)}</option>`).join('')}</select>${ket}</label>`;
    if (f.t === 'radio') return `<div class="f"><span>${esc(f.l)}</span><div class="pilihan" role="radiogroup">${(f.o || []).map(([a, b]) => `<label><input type="radio" name="${f.n}" value="${esc(a)}"${String(a) === String(v) ? ' checked' : ''} ${at}> ${esc(b)}</label>`).join('')}</div>${ket}</div>`;
    if (f.t === 'textarea') return `<label class="f" for="${id}">${esc(f.l)}<textarea id="${id}" name="${f.n}" maxlength="${f.max || 300}" placeholder="${esc(f.ph || '')}" ${at}>${esc(v)}</textarea>${ket}</label>`;
    if (f.t === 'cek') return `<label class="cek"><input type="checkbox" name="${f.n}"${v ? ' checked' : ''} ${at}> ${esc(f.l)}</label>`;
    const type = f.t === 'rp' || f.t === 'number' ? 'text' : (f.t || 'text');
    const mode = f.t === 'rp' ? ' inputmode="numeric" data-rp' : f.t === 'number' ? ' inputmode="decimal"' : '';
    const val = f.t === 'rp' && v !== '' ? Number(v).toLocaleString('id-ID') : v;
    return `<label class="f" for="${id}">${esc(f.l)}<input id="${id}" type="${type}" name="${f.n}" value="${esc(val)}"${mode}${f.max ? ` maxlength="${f.max}"` : ''}${f.list ? ` list="${f.list}"` : ''} placeholder="${esc(f.ph || '')}" autocomplete="off" ${at}>${ket}</label>`;
  }
  const angkaDari = s => { const t = String(s == null ? '' : s).replace(/[^\d,-]/g, '').replace(',', '.'); return t === '' || t === '-' ? NaN : Number(t); };
  function bacaForm(el) {
    const out = {};
    $$('input[name], select[name], textarea[name]', el).forEach(x => {
      if (x.type === 'radio') { if (x.checked) out[x.name] = x.value; return; }
      if (x.type === 'checkbox') { out[x.name] = x.checked; return; }
      out[x.name] = x.hasAttribute('data-rp') ? angkaDari(x.value) : x.inputMode === 'decimal' ? angkaDari(x.value) : x.value.trim();
    });
    return out;
  }
  // input rupiah: tampil 15.000 saat diketik
  document.addEventListener('input', e => {
    const x = e.target;
    if (!x.matches || !x.matches('input[data-rp]')) return;
    const neg = x.value.trim().startsWith('-') && x.hasAttribute('data-neg');
    const d = x.value.replace(/\D/g, '');
    x.value = (neg ? '-' : '') + (d ? Number(d).toLocaleString('id-ID') : '');
  });

  /* ---------- halaman ---------- */
  const H = {};
  function halaman(id, def) { H[id] = def; }
  let rute = { id: '', sub: [] }, tampilKe = 0;
  function bacaRute() {
    const h = location.hash.replace(/^#\/?/, '');
    if (/^k=/.test(h)) return { id: '', sub: [] };
    const [id = '', ...sub] = h.split('/').filter(Boolean).map(decodeURIComponent);
    return { id: H[id] ? id : '', sub };
  }
  const pergi = (id, ...sub) => { location.hash = '#/' + [id, ...sub].map(encodeURIComponent).join('/'); };
  async function tampil() {
    rute = bacaRute();
    const def = H[rute.id] || H[''];
    $('[data-title]').textContent = def.judul || 'Master Admin';
    $('[data-back]').hidden = !rute.id;
    $('[data-who-wrap]').hidden = !!rute.id;
    document.title = (rute.id ? def.judul + ' · ' : '') + 'Master Admin · Code Caffeine';
    // setiap tampil memakai wadah baru, jadi pendengar klik dari tampilan sebelumnya tidak menumpuk
    const host = $('[data-view]');
    const ganti = host.dataset.hal !== rute.id;
    const view = document.createElement('div');
    view.className = 'view';
    view.innerHTML = '<p class="loading">Memuat…</p>';
    const lama = host.firstElementChild;
    if (ganti || !lama) { host.replaceChildren(view); scrollTo({ top: 0 }); }
    host.dataset.hal = rute.id;
    const nomor = ++tampilKe;
    try {
      if (!ganti && lama) { view.hidden = true; host.appendChild(view); }
      await def.render(view, rute.sub);
      if (nomor !== tampilKe) { view.remove(); return; }              // sudah pindah halaman lagi
      if (!ganti && lama) { const y = scrollY; host.replaceChildren(view); view.hidden = false; scrollTo({ top: y }); }
    } catch (err) {
      if (err.status === 401) return gagal(err);
      if (nomor !== tampilKe) return;
      view.hidden = false; host.replaceChildren(view);
      view.innerHTML = `<div class="galat">${esc(err.message || 'Halaman tidak bisa dimuat.')}</div><button class="btn ghost" type="button" data-coba>Coba lagi</button>`;
      view.querySelector('[data-coba]').addEventListener('click', tampil);
    }
  }
  addEventListener('hashchange', () => {
    const k = keyFrom(location.href);
    if (k) { key = k; try { localStorage.setItem(K_KEY, key); } catch (e) { /* abaikan */ } history.replaceState(null, '', '/master/#/'); return mulai(); }
    tampil();
  });

  // pengantar halaman: untuk apa + cara pakai (bisa dilipat, diingat per halaman)
  function intro(id, apa, langkah) {
    let buka = true; try { buka = localStorage.getItem('cc-m-intro-' + id) !== '0'; } catch (e) { /* abaikan */ }
    return `<div class="intro"><p>${apa}</p>${langkah && langkah.length ? `<details data-intro="${id}"${buka ? ' open' : ''}><summary>Cara pakai</summary><ol>${langkah.map(x => `<li>${x}</li>`).join('')}</ol></details>` : ''}</div>`;
  }
  document.addEventListener('toggle', e => { const d = e.target; if (d.matches && d.matches('[data-intro]')) { try { localStorage.setItem('cc-m-intro-' + d.dataset.intro, d.open ? '1' : '0'); } catch (x) { /* abaikan */ } } }, true);

  let admin = '';
  async function mulai() {
    if (!key) { showGate(); return; }
    try {
      const d = await api('siapa');
      admin = d.admin;
      $('[data-who]').textContent = admin;
      $('[data-gate]').hidden = true; $('[data-app]').hidden = false;
      tampil();
    } catch (err) { gagal(err); }
  }
  document.addEventListener('DOMContentLoaded', () => {
    $('[data-gate-form]').addEventListener('submit', e => {
      e.preventDefault();
      const k = keyFrom(e.target.link.value.trim());
      if (!k) { $('[data-gate-err]').textContent = 'Link ini tidak berisi kunci. Salin ulang link lengkapnya.'; $('[data-gate-err]').hidden = false; return; }
      key = k; try { localStorage.setItem(K_KEY, key); } catch (err) { /* abaikan */ }
      mulai();
    });
  });
  function keluar() {
    try { localStorage.removeItem(K_KEY); } catch (e) { /* abaikan */ }
    key = ''; showGate();
    $('[data-gate-text]').textContent = 'Kamu sudah keluar dari HP ini. Buka lagi link master pribadimu untuk masuk.';
  }

  // unduh file dari teks/Blob
  function unduh(nama, isi, type) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(isi instanceof Blob ? isi : new Blob([isi], { type: type || 'text/plain;charset=utf-8' }));
    a.download = nama; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  root.MA = { $, $$, esc, rupiah, waktu, hariIni, ikon, api, toast, gagal, lembar, tutup, tanya, tampilGalat, field, bacaForm, angkaDari,
    halaman, pergi, tampil, intro, mulai, keluar, unduh, get admin() { return admin; }, get rute() { return rute; } };
})(this);
