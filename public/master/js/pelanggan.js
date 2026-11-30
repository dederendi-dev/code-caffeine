/* Master admin: Kuis & umpan balik (per orang dan ringkasan) dan Pelanggan & kartu stamp */
(function () {
  'use strict';
  const { esc, rupiah, waktu, api, lembar } = MA;
  const RAT = ['Kurang', 'Biasa', 'Cukup enak', 'Enak', 'Enak banget'];
  const samarWA = wa => String(wa || '').replace(/^(\d{4})\d+(\d{3})$/, '$1•••$2');

  /* ================= KUIS ================= */
  let kuis = [], kTab = 'orang', kQ = '', kF = '';
  const nama = k => k.nama_pesanan || (k.kode === 'UMUM' ? 'Stiker tanpa nama' : 'Tanpa nama');
  const dots = k => `<span class="dots" aria-label="${k.benar} dari ${k.total} benar">${(k.soal || []).map(q => `<i class="${q.benar ? '' : 'x'}" aria-hidden="true">${q.benar ? '✓' : '✗'}</i>`).join('')}</span>`;
  const bar = (label, n, total) => `<div class="barx"><span>${esc(label)}</span><b>${n} (${total ? Math.round(n / total * 100) : 0}%)</b><i style="--p:${total ? n / total * 100 : 0}%"></i></div>`;

  function detailKuis(k) {
    lembar({
      judul: nama(k),
      isi: `<div class="chips"><span class="chip ${k.hadiah ? 'ok' : 'warn'}">${k.benar} dari ${k.total} benar</span><span class="chip ${k.hadiah ? 'ok' : ''}">${k.hadiah ? '+1 cap masuk kartu stamp' : 'Tidak dapat cap'}</span></div>
        <dl class="detail"><dt>WhatsApp</dt><dd>${esc(k.wa)}</dd><dt>Waktu</dt><dd>${esc(waktu(k.t))}</dd><dt>Pesanan</dt><dd>${esc(k.kode)}${k.isi ? ' · ' + esc(k.isi) : ''}</dd>
        <dt>Nilai rasa</dt><dd>${k.rating}/5 (${esc(RAT[k.rating - 1] || '')})</dd><dt>Perlu ditingkatkan</dt><dd>${esc(k.tingkatkan || '-')}</dd>${k.saran ? `<dt>Saran</dt><dd>${esc(k.saran)}</dd>` : ''}</dl>
        <div class="stack">${(k.soal || []).map((q, i) => `<div class="card" style="padding:12px;border-color:${q.benar ? 'color-mix(in srgb,var(--paid) 40%,transparent)' : 'color-mix(in srgb,var(--off) 40%,transparent)'}">
          <p style="font-size:13px;color:var(--ink3)">Soal ${i + 1} · ${esc(q.label || '')}</p><p style="margin-top:4px;font-size:14.5px">${esc(q.teks)}</p>
          <dl class="detail" style="margin-top:8px"><dt>Jawaban</dt><dd><b>${esc(q.jawab || '(kosong)')}</b> ${q.benar ? '<span class="chip ok">Benar</span>' : '<span class="chip off">Salah</span>'}</dd>${q.benar ? '' : `<dt>Kunci</dt><dd>${esc(q.kunci || '')}</dd>`}</dl></div>`).join('')}</div>`,
      tombol: [{ label: 'Tutup', cls: 'ghost' }]
    });
  }

  function renderKuis(view) {
    const n = kuis.length, lulus = kuis.filter(k => k.hadiah === 'cap').length;
    view.querySelector('[data-k-sum]').innerHTML = `<div><b class="num">${n}</b><span>Jawaban masuk</span></div>
      <div><b class="num">${n ? (kuis.reduce((a, k) => a + (k.rating || 0), 0) / n).toFixed(2).replace('.', ',') : '–'}</b><span>Rata-rata rasa (1–5)</span></div>
      <div><b class="num">${n ? `${lulus} (${Math.round(lulus / n * 100)}%)` : '–'}</b><span>Benar semua</span></div>
      <div><b class="num">${lulus}</b><span>Cap diberikan</span></div>`;
    view.querySelector('[data-k-seg]').innerHTML = [['orang', 'Per orang'], ['ringkas', 'Ringkasan'], ['saran', 'Saran']].map(([id, l]) => `<button type="button" data-ktab="${id}" aria-selected="${kTab === id}">${l}</button>`).join('');
    const box = view.querySelector('[data-k-isi]');
    view.querySelector('[data-k-tools]').hidden = kTab !== 'orang';
    if (kTab === 'orang') {
      const s = kQ.trim().toLowerCase(), dg = s.replace(/\D/g, '');
      const list = kuis.filter(k => (!kF || (kF === 'lulus' ? k.hadiah : !k.hadiah)) && (!s || nama(k).toLowerCase().includes(s) || String(k.kode).toLowerCase().includes(s) || (dg.length >= 3 && String(k.wa).includes(dg))));
      box.innerHTML = list.length ? `<div class="list">${list.map((k, i) => `<button class="it" type="button" data-kuis="${kuis.indexOf(k)}">
          <span class="r1"><h3>${esc(nama(k))}</h3><b class="num">${k.benar}/${k.total}</b></span>
          ${dots(k)}
          <span class="chips"><span class="chip ${k.hadiah ? 'ok' : ''}">${k.hadiah ? '+1 cap' : 'Tidak dapat cap'}</span><span class="chip">Rasa ${k.rating}/5</span>${k.tingkatkan && k.tingkatkan !== 'Sudah oke semua' ? `<span class="chip warn">${esc(k.tingkatkan)}</span>` : ''}</span>
          <span class="meta">${esc(samarWA(k.wa))} · ${esc(k.kode)} · ${esc(waktu(k.t))}</span></button>`).join('')}</div>` : '<p class="empty">Belum ada jawaban yang cocok.</p>';
    } else if (kTab === 'ringkas') {
      const tk = {}; kuis.forEach(k => { tk[k.tingkatkan] = (tk[k.tingkatkan] || 0) + 1; });
      const so = {}; kuis.forEach(k => (k.soal || []).forEach(q => { const o = so[q.id] || (so[q.id] = { teks: q.label || q.teks, n: 0, b: 0 }); o.n++; if (q.benar) o.b++; }));
      box.innerHTML = n ? `<section class="card"><h2>Nilai rasa</h2><div class="bars" style="margin-top:12px">${[5, 4, 3, 2, 1].map(r => bar(`${r}. ${RAT[r - 1]}`, kuis.filter(k => k.rating === r).length, n)).join('')}</div></section>
        <section class="card"><h2>Yang paling perlu ditingkatkan</h2><div class="bars" style="margin-top:12px">${Object.entries(tk).sort((a, b) => b[1] - a[1]).map(([t, c]) => bar(t, c, n)).join('')}</div></section>
        <section class="card"><h2>Tingkat benar per jenis soal</h2><p class="ket">Paling sulit di atas. Bisa dipakai untuk laporan validasi.</p><div class="bars" style="margin-top:12px">${Object.values(so).sort((a, b) => a.b / a.n - b.b / b.n).map(o => bar(`${o.teks} (dijawab ${o.n}x)`, o.b, o.n)).join('')}</div></section>` : '<p class="empty">Belum ada jawaban.</p>';
    } else {
      const sar = kuis.filter(k => k.saran);
      box.innerHTML = sar.length ? `<div class="list">${sar.map(k => `<div class="it"><p style="color:var(--ink);font-size:15px">“${esc(k.saran)}”</p><span class="meta">${esc(nama(k))} · rasa ${k.rating}/5 · ${esc(k.tingkatkan || '')} · ${esc(waktu(k.t))}</span></div>`).join('')}</div>` : '<p class="empty">Belum ada saran tertulis.</p>';
    }
  }
  function csvKuis() {
    const maxQ = Math.max(0, ...kuis.map(k => (k.soal || []).length));
    const head = ['Waktu', 'Kode pesanan', 'Jenis', 'Nama pesanan', 'WA penjawab', 'Isi pesanan', 'Benar', 'Jumlah soal', 'Dapat cap', 'Nilai rasa (1-5)', 'Perlu ditingkatkan', 'Saran'];
    for (let i = 1; i <= maxQ; i++) head.push(`Soal ${i}`, `Jawaban ${i}`, `Kunci ${i}`, `Benar ${i}`);
    const cell = x => { const s = String(x == null ? '' : x); return /[";\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    const lines = [head, ...kuis.map(k => {
      const r = [waktu(k.t), k.kode, k.jenis, k.nama_pesanan || '', k.wa, k.isi || '', k.benar, k.total, k.hadiah ? 'Ya' : 'Tidak', k.rating, k.tingkatkan, k.saran || ''];
      (k.soal || []).forEach(q => r.push(q.teks, q.jawab, q.kunci || '', q.benar ? 'Ya' : 'Tidak'));
      return r;
    })].map(r => r.map(cell).join(';')).join('\r\n');
    MA.unduh(`kuis-code-caffeine-${MA.hariIni()}.csv`, '﻿' + lines, 'text/csv;charset=utf-8');
  }

  MA.halaman('kuis', {
    judul: 'Kuis & umpan balik',
    async render(view) {
      view.innerHTML = MA.intro('kuis', 'Jawaban dari QR di stiker cup: 5 soal per orang plus nilai rasa dan saran. Benar semua = +1 cap otomatis masuk ke kartu stamp nomor penjawab.', [
        '<b>Per orang</b>: siapa yang menjawab, benar berapa (✓ hijau, ✗ merah), dan dapat cap atau tidak. Ketuk untuk melihat jawaban dan kuncinya.',
        '<b>Ringkasan</b>: nilai rasa, hal yang paling perlu ditingkatkan, dan soal yang paling sulit.',
        '<b>Unduh CSV</b> untuk lampiran laporan validasi konsumen.'
      ]) + `<div class="sum" data-k-sum></div>
        <div class="row"><button class="btn ghost" type="button" data-k-csv>Unduh CSV jawaban</button><a class="btn ghost" href="#/stiker">Cetak stiker cup</a></div>
        <div class="seg" role="tablist" data-k-seg></div>
        <div class="tools" data-k-tools><input type="search" placeholder="Cari nama, nomor, atau kode" aria-label="Cari jawaban" data-k-q value="${esc(kQ)}">
          <select aria-label="Saring hasil" data-k-f><option value="">Semua hasil</option><option value="lulus">Dapat cap</option><option value="gagal">Tidak dapat cap</option></select></div>
        <div data-k-isi><p class="loading">Memuat…</p></div>`;
      view.querySelector('[data-k-f]').value = kF;
      view.querySelector('[data-k-q]').addEventListener('input', e => { kQ = e.target.value; renderKuis(view); });
      view.querySelector('[data-k-f]').addEventListener('change', e => { kF = e.target.value; renderKuis(view); });
      view.querySelector('[data-k-csv]').addEventListener('click', csvKuis);
      view.addEventListener('click', e => {
        const t = e.target.closest('[data-ktab]'); if (t) { kTab = t.dataset.ktab; renderKuis(view); return; }
        const k = e.target.closest('[data-kuis]'); if (k) detailKuis(kuis[Number(k.dataset.kuis)]);
      });
      const d = await api('kuis'); kuis = d.jawab || [];
      renderKuis(view);
    }
  });

  /* ================= PELANGGAN ================= */
  let pel = [], pQ = '', pUrut = 'terakhir';
  function detailPel(p) {
    lembar({
      judul: p.nama || p.wa,
      isi: `<div class="sum" style="grid-template-columns:repeat(2,minmax(0,1fr))">
          <div><b class="num">${p.cap.sisa}</b><span>Cap sekarang</span></div><div><b class="num">${p.cap.gratis}</b><span>Cup gratis siap ditukar</span></div>
          <div><b class="num">${p.voucher.sisa}</b><span>Voucher Rp1.000</span></div><div><b class="num">${p.selesai}/${p.pesanan}</b><span>Pesanan selesai</span></div></div>
        <dl class="detail"><dt>WhatsApp</dt><dd>${esc(p.wa)}</dd><dt>Cap didapat</dt><dd>${p.cap.dapat} (${p.cap.kuis} dari kuis), dipakai ${p.cap.dipakai}${p.cap.menunggu ? `, ${p.cap.menunggu} menunggu pesanan selesai` : ''}</dd>
          <dt>Total belanja</dt><dd>${rupiah(p.belanja)}</dd><dt>Kuis</dt><dd>${p.kuis.length ? p.kuis.map(k => `${k.benar}/${k.total}${k.hadiah ? ' (+1 cap)' : ''}`).join(', ') : 'belum pernah'}</dd></dl>
        <div><p style="font-weight:650;font-size:14px">Pesanan</p><div class="list" style="margin-top:8px">${p.riwayat.map(r => `<div class="it" style="padding:12px"><span class="r1"><span style="font-size:14px">${esc(r.isi)}</span><b class="num">${rupiah(r.total)}</b></span>
          <span class="chips">${r.batal ? '<span class="chip off">Batal</span>' : r.diantar ? '<span class="chip ok">Selesai, +1 cap</span>' : '<span class="chip info">Belum selesai</span>'}${r.tukar ? '<span class="chip warn">Tukar 5 cap</span>' : ''}${r.voucher ? '<span class="chip warn">Pakai voucher</span>' : ''}${r.skor != null ? `<span class="chip">Skor ${r.skor}</span>` : ''}</span>
          <span class="meta">${esc(r.kode)} · ${esc(waktu(r.t))}</span></div>`).join('') || '<p class="empty">Belum ada pesanan.</p>'}</div></div>`,
      tombol: [{ label: 'Tutup', cls: 'ghost' }]
    });
  }
  function renderPel(view) {
    const s = pQ.trim().toLowerCase(), dg = s.replace(/\D/g, '');
    const list = pel.filter(p => !s || String(p.nama).toLowerCase().includes(s) || (dg.length >= 3 && p.wa.includes(dg)))
      .sort((a, b) => pUrut === 'cap' ? b.cap.sisa - a.cap.sisa || b.cap.dapat - a.cap.dapat : pUrut === 'belanja' ? b.belanja - a.belanja : Date.parse(b.terakhir || 0) - Date.parse(a.terakhir || 0));
    view.querySelector('[data-pl-sum]').innerHTML = `<div><b class="num">${pel.length}</b><span>Pelanggan (nomor WA)</span></div><div><b class="num">${pel.filter(p => p.selesai > 1).length}</b><span>Beli lebih dari sekali</span></div>
      <div><b class="num">${pel.reduce((a, p) => a + p.cap.sisa, 0)}</b><span>Cap beredar</span></div><div><b class="num">${pel.reduce((a, p) => a + p.cap.gratis, 0)}</b><span>Cup gratis siap ditukar</span></div>`;
    view.querySelector('[data-pl-list]').innerHTML = list.length ? list.map(p => `<button class="it" type="button" data-pel="${esc(p.wa)}">
        <span class="r1"><h3>${esc(p.nama || 'Tanpa nama')}</h3><b class="num">${p.cap.sisa} cap</b></span>
        <span class="dots" aria-hidden="true">${Array.from({ length: 5 }, (_, i) => `<i class="${i < p.cap.progres ? '' : 'x'}" style="${i < p.cap.progres ? '' : 'background:var(--soft);color:var(--ink3)'}">${i < p.cap.progres ? '✓' : ''}</i>`).join('')}</span>
        <span class="chips">${p.cap.gratis ? `<span class="chip ok">${p.cap.gratis} cup gratis siap</span>` : ''}${p.voucher.sisa ? `<span class="chip warn">${p.voucher.sisa} voucher</span>` : ''}${p.cap.kuis ? `<span class="chip">${p.cap.kuis} cap dari kuis</span>` : ''}<span class="chip">${p.selesai} pesanan selesai</span></span>
        <span class="meta">${esc(samarWA(p.wa))} · belanja ${rupiah(p.belanja)} · terakhir ${esc(waktu(p.terakhir))}</span></button>`).join('') : '<p class="empty">Belum ada pelanggan yang cocok.</p>';
  }
  MA.halaman('pelanggan', {
    judul: 'Pelanggan & kartu stamp',
    async render(view) {
      view.innerHTML = MA.intro('pelanggan', 'Setiap nomor WhatsApp = satu kartu stamp. Cap dihitung otomatis: 1 pesanan selesai = 1 cap, Challenge skor 1.800–2.999 = +1 cap, kuis benar semua = +1 cap. 5 cap = 1 cup Small gratis.', [
        'Lingkaran menunjukkan progres menuju 5 cap berikutnya.',
        'Ketuk pelanggan untuk melihat rincian cap, voucher, kuis, dan semua pesanannya.',
        'Cap yang "menunggu" baru masuk setelah pesanannya ditandai selesai di CC Admin.'
      ]) + `<div class="sum" data-pl-sum></div>
        <div class="tools"><input type="search" placeholder="Cari nama atau nomor WA" aria-label="Cari pelanggan" data-pl-q value="${esc(pQ)}">
          <select aria-label="Urutkan" data-pl-urut><option value="terakhir">Terbaru pesan</option><option value="cap">Cap terbanyak</option><option value="belanja">Belanja terbanyak</option></select></div>
        <div class="list" data-pl-list><p class="loading">Memuat…</p></div>`;
      view.querySelector('[data-pl-urut]').value = pUrut;
      view.querySelector('[data-pl-q]').addEventListener('input', e => { pQ = e.target.value; renderPel(view); });
      view.querySelector('[data-pl-urut]').addEventListener('change', e => { pUrut = e.target.value; renderPel(view); });
      view.addEventListener('click', e => { const b = e.target.closest('[data-pel]'); if (b) detailPel(pel.find(p => p.wa === b.dataset.pel)); });
      const d = await api('pelanggan'); pel = d.daftar || [];
      renderPel(view);
    }
  });
})();
