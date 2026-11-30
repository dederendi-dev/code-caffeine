/* Master admin: link CC Admin tiap anggota (buat link baru, cabut, aktifkan, tambah) */
(function () {
  'use strict';
  const { esc, waktu, api, toast, tanya } = MA;
  let linkBaru = null;

  function render(view, daftar) {
    view.querySelector('[data-linkbaru]').innerHTML = linkBaru ? `<div class="linkbaru"><p><b>Link CC Admin untuk ${esc(linkBaru.nama)}</b> (hanya tampil sekali). Kirim lewat chat pribadi, jangan di grup.</p><code>${esc(linkBaru.link)}</code>
      <div class="row"><button class="btn sm" type="button" data-salin>Salin link</button><a class="btn ghost sm" href="https://wa.me/?text=${encodeURIComponent('Link CC Admin khusus untukmu, jangan disebar: ' + linkBaru.link)}" target="_blank" rel="noopener">Kirim lewat WA</a></div></div>` : '';
    view.querySelector('[data-admins]').innerHTML = daftar.map(a => `<div class="it">
      <div class="r1"><h3>${esc(a.nama)}</h3><span class="chip ${a.aktif ? 'ok' : 'off'}">${a.aktif ? 'Aktif' : 'Akses dicabut'}</span></div>
      <p class="meta">${esc(a.sumber)}${a.diubah_at ? ` · diubah ${esc(waktu(a.diubah_at))} oleh ${esc(a.diubah_oleh)}` : ''}</p>
      <div class="row"><button class="btn ghost sm" type="button" data-adm="admin-link" data-nama="${esc(a.nama)}">Buat link baru</button>
        ${a.aktif ? `<button class="btn warn sm" type="button" data-adm="admin-cabut" data-nama="${esc(a.nama)}">Cabut akses</button>` : `<button class="btn sm" type="button" data-adm="admin-aktifkan" data-nama="${esc(a.nama)}">Aktifkan lagi</button>`}</div></div>`).join('') || '<p class="empty">Belum ada admin.</p>';
  }
  const TANYA = {
    'admin-link': n => [`Buat link baru untuk ${n}?`, `Link ${esc(n)} yang lama langsung tidak berlaku. Kirim link barunya ke ${esc(n)} lewat chat pribadi.`, 'Ya, buat link baru', ''],
    'admin-cabut': n => [`Cabut akses ${n}?`, `${esc(n)} tidak bisa membuka CC Admin lagi dan berhenti menerima notifikasi pesanan.`, 'Ya, cabut', 'danger'],
    'admin-aktifkan': n => [`Aktifkan lagi ${n}?`, `${esc(n)} bisa masuk lagi dengan link terakhirnya.`, 'Ya, aktifkan', '']
  };
  async function aksi(view, a, nama) {
    try {
      const r = await api(a, { nama });
      if (r.link) { linkBaru = { nama: r.nama, link: r.link }; window.scrollTo({ top: 0, behavior: 'smooth' }); }
      else toast(a === 'admin-cabut' ? `Akses ${nama} dicabut${r.notifDihapus ? `, notifikasi di ${r.notifDihapus} HP dihentikan` : ''}.` : `Akses ${nama} aktif lagi.`);
      render(view, r.daftar);
    } catch (err) { MA.gagal(err); }
  }

  MA.halaman('tim', {
    judul: 'Link CC Admin anggota',
    async render(view) {
      view.innerHTML = MA.intro('tim', 'Setiap anggota masuk CC Admin dengan link pribadinya (tanpa password). Di CC Admin mereka bisa mengurus pesanan dan <b>melihat</b> Rekap Kelompok, tapi tidak bisa mengubah data keuangan.', [
        'Anggota baru: tulis namanya di bawah, tekan <b>Buat link</b>, kirim link-nya lewat chat pribadi.',
        'Link seseorang tersebar: tekan <b>Buat link baru</b>. Link lamanya langsung mati.',
        'Anggota keluar: tekan <b>Cabut akses</b>. Notifikasi di HP-nya ikut berhenti.'
      ]) + `<div data-linkbaru></div><div class="list" data-admins><p class="loading">Memuat…</p></div>
        <section class="card"><h2>Tambah admin</h2><div class="row" style="margin-top:12px"><input type="text" maxlength="24" placeholder="Nama, misalnya Mila" aria-label="Nama admin baru" data-adm-nama style="flex:1;min-width:0;padding:11px 12px;border-radius:12px;border:1px solid var(--line2);background:var(--bg2);font-size:16px"><button class="btn" type="button" data-adm-tambah>Buat link</button></div></section>`;
      view.addEventListener('click', async e => {
        const b = e.target.closest('button'); if (!b) return;
        if (b.matches('[data-salin]')) { try { await navigator.clipboard.writeText(linkBaru.link); toast('Link tersalin'); } catch (err) { toast('Salin manual dari kotak di atas'); } return; }
        if (b.dataset.adm) { const [j, t, ya, cls] = TANYA[b.dataset.adm](b.dataset.nama); if (await tanya(j, t, ya, cls)) aksi(view, b.dataset.adm, b.dataset.nama); return; }
        if (b.matches('[data-adm-tambah]')) {
          const n = view.querySelector('[data-adm-nama]').value.trim();
          if (!n) return toast('Tulis nama admin dulu');
          await aksi(view, 'admin-link', n); view.querySelector('[data-adm-nama]').value = '';
        }
      });
      const d = await api('admin');
      render(view, d.daftar);
    }
  });
})();
