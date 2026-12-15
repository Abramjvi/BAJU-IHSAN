'use strict';
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = n => (n == null || n === '') ? '' : (n < 0 ? '-' : '') + 'Rp ' + Math.abs(Math.round(n)).toLocaleString('id-ID');
const num = n => (n == null || n === '') ? '' : Math.round(n).toLocaleString('id-ID');
const pct = n => n == null ? '' : (n * 100).toFixed(1).replace('.', ',') + '%';
const dmy = d => d ? d.slice(8, 10) + '-' + d.slice(5, 7) + '-' + d.slice(0, 4) : '';
const chip = t => t ? `<span class="chip ${esc(String(t).split(' ')[0])}">${esc(t)}</span>` : '';
const negc = n => n < 0 ? ' neg' : '';
let META = null;

async function api(a, { method = 'GET', params = {}, body } = {}) {
  const qs = new URLSearchParams({ a, ...params });
  const r = await fetch('api.php?' + qs, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({ error: 'Respons server tidak valid' }));
  if (!r.ok) throw new Error(j.error || 'Gagal');
  return j;
}
function toast(msg, bad) {
  const t = $('#toast');
  t.textContent = msg;
  t.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.className = '', 3200);
}
async function loadMeta() {
  META = await api('meta');
  $('#brand').textContent = META.settings.nama_usaha;
  document.title = META.settings.nama_usaha;
}
function downloadCSV(name, rows) {
  const csv = '﻿' + rows.map(r => r.map(v => { v = v == null ? '' : String(v); return /[;"\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
  a.download = name;
  a.click();
}
const thisYear = () => new Date().getFullYear();
const thisMonth = () => new Date().toISOString().slice(0, 7);

// ---------------------------------------------------------------- konfigurasi entitas
const opt = (arr, sel) => arr.map(x => `<option ${x === sel ? 'selected' : ''}>${esc(x)}</option>`).join('');
const ENT = {
  pesanan: {
    title: 'Pesanan', dated: true, hint: 'Satu baris per item pesanan. Pesanan dengan beberapa SKU = beberapa baris dengan No. Pesanan sama. Untuk banyak pesanan sekaligus pakai menu Impor laporan.',
    fields: [{ k: 'no_pesanan', l: 'No. Pesanan', req: 1 }, { k: 'tanggal', l: 'Tanggal', t: 'date', req: 1 }, { k: 'marketplace', l: 'Marketplace', t: 'mp', req: 1 }, { k: 'sku', l: 'SKU', t: 'sku', req: 1 },
      { k: 'jumlah', l: 'Jumlah', t: 'num', req: 1, def: 1 }, { k: 'harga', l: 'Harga satuan (setelah diskon penjual)', t: 'num', req: 1 }, { k: 'status', l: 'Status', t: 'status', req: 1, def: 'Selesai' }],
    cols: [{ h: 'Tanggal', f: r => dmy(r.tanggal) }, { h: 'No. Pesanan', k: 'no_pesanan' }, { h: 'Marketplace', k: 'marketplace' }, { h: 'SKU', k: 'sku' },
      { h: 'Jml', k: 'jumlah', n: 1 }, { h: 'Harga', f: r => rp(r.harga), n: 1 }, { h: 'Omzet', f: r => rp(r.jumlah * r.harga), n: 1 }, { h: 'Status', f: r => chip(r.status) },
      { h: 'Potongan', f: r => r.ada_potongan > 0 ? '' : '<span class="chip Habis">belum diisi</span>' }],
    potongan: true,
  },
  potongan: {
    title: 'Potongan Pesanan', hint: 'Satu baris per No. Pesanan. Isi angka positif. Voucher = yang ditanggung penjual.',
    fields: [{ k: 'no_pesanan', l: 'No. Pesanan', req: 1 }, { k: 'komisi', l: 'Komisi', t: 'num' }, { k: 'layanan', l: 'Biaya layanan', t: 'num' }, { k: 'ongkir', l: 'Ongkir (ditanggung penjual)', t: 'num' }, { k: 'voucher', l: 'Voucher', t: 'num' }, { k: 'iklan', l: 'Biaya iklan', t: 'num' }],
    cols: [{ h: 'No. Pesanan', k: 'no_pesanan' }, ...['komisi', 'layanan', 'ongkir', 'voucher', 'iklan'].map(k => ({ h: k[0].toUpperCase() + k.slice(1), f: r => rp(r[k]), n: 1 })),
      { h: 'Total', f: r => rp(r.komisi + r.layanan + r.ongkir + r.voucher + r.iklan), n: 1 }],
  },
  pencairan: {
    title: 'Pencairan Dana', dated: true, hint: 'Dana yang cair dari marketplace ke rekening. Isi No. Pesanan agar bisa dicocokkan di Rekonsiliasi.',
    fields: [{ k: 'tanggal', l: 'Tanggal cair', t: 'date', req: 1 }, { k: 'marketplace', l: 'Marketplace', t: 'mp' }, { k: 'no_pesanan', l: 'No. Pesanan terkait' }, { k: 'nominal', l: 'Nominal cair', t: 'num', req: 1 }],
    cols: [{ h: 'Tanggal cair', f: r => dmy(r.tanggal) }, { h: 'Marketplace', k: 'marketplace' }, { h: 'No. Pesanan', k: 'no_pesanan' }, { h: 'Nominal', f: r => rp(r.nominal), n: 1 }],
  },
  biaya: {
    title: 'Biaya Usaha', dated: true, hint: 'Semua pengeluaran usaha. Kolom Bukti: nama file foto/nota atau tautan.',
    fields: [{ k: 'tanggal', l: 'Tanggal', t: 'date', req: 1 }, { k: 'kategori', l: 'Kategori', t: 'kategori', req: 1 }, { k: 'nominal', l: 'Nominal', t: 'num', req: 1 }, { k: 'catatan', l: 'Catatan' }, { k: 'bukti', l: 'Bukti (nama file / tautan)' }],
    cols: [{ h: 'Tanggal', f: r => dmy(r.tanggal) }, { h: 'Kategori', k: 'kategori' }, { h: 'Nominal', f: r => rp(r.nominal), n: 1 }, { h: 'Catatan', k: 'catatan' }, { h: 'Bukti', k: 'bukti' }],
  },
  stok: {
    title: 'Mutasi Stok', dated: true, hint: 'Stok masuk (produksi, beli, retur) dan keluar non-penjualan (rusak, hilang, sampel). Penjualan mengurangi stok otomatis dari Pesanan.',
    fields: [{ k: 'tanggal', l: 'Tanggal', t: 'date', req: 1 }, { k: 'sku', l: 'SKU', t: 'sku', req: 1 }, { k: 'jenis', l: 'Jenis', t: 'jenisstok', req: 1 }, { k: 'alasan', l: 'Alasan', t: 'alasan' }, { k: 'jumlah', l: 'Jumlah', t: 'num', req: 1 }, { k: 'catatan', l: 'Catatan' }],
    cols: [{ h: 'Tanggal', f: r => dmy(r.tanggal) }, { h: 'SKU', k: 'sku' }, { h: 'Jenis', f: r => `<span class="chip ${r.jenis === 'Masuk' ? 'Aman' : 'Habis'}">${esc(r.jenis)}</span>` }, { h: 'Alasan', k: 'alasan' }, { h: 'Jumlah', k: 'jumlah', n: 1 }, { h: 'Catatan', k: 'catatan' }],
  },
  keuangan: {
    title: 'Modal, Prive & Utang Supplier', dated: true, hint: 'Pisahkan uang usaha dari uang pribadi. Prive = uang usaha yang diambil pemilik.',
    fields: [{ k: 'tanggal', l: 'Tanggal', t: 'date', req: 1 }, { k: 'jenis', l: 'Jenis', t: 'jeniskeu', req: 1 }, { k: 'nominal', l: 'Nominal', t: 'num', req: 1 }, { k: 'catatan', l: 'Pihak / catatan' }],
    cols: [{ h: 'Tanggal', f: r => dmy(r.tanggal) }, { h: 'Jenis', k: 'jenis' }, { h: 'Nominal', f: r => rp(r.nominal), n: 1 }, { h: 'Catatan', k: 'catatan' }],
  },
  produk: {
    title: 'Produk & Stok', pk: 'sku', hint: 'Satu baris per SKU. HPP wajib diisi. Stok sisa, status, dan saran restock dihitung otomatis.',
    fields: [{ k: 'sku', l: 'SKU (kode unik, mis. MET-MP-L)', req: 1, lockEdit: 1 }, { k: 'band', l: 'Band' }, { k: 'desain', l: 'Desain', req: 1 }, { k: 'ukuran', l: 'Ukuran' }, { k: 'warna', l: 'Warna' },
      { k: 'harga_jual', l: 'Harga jual', t: 'num' }, { k: 'hpp', l: 'HPP (harga pokok per pcs)', t: 'num', req: 1 }, { k: 'stok_awal', l: 'Stok awal', t: 'num' }],
    cols: [{ h: 'SKU', k: 'sku' }, { h: 'Band', k: 'band' }, { h: 'Desain', k: 'desain' }, { h: 'Uk.', k: 'ukuran' }, { h: 'Harga jual', f: r => rp(r.harga_jual), n: 1 }, { h: 'HPP', f: r => rp(r.hpp), n: 1 },
      { h: 'Sisa', f: r => `<b>${num(r.sisa)}</b>`, n: 1 }, { h: 'Status', f: r => chip(r.status_stok) }, { h: 'Terjual', k: 'terjual', n: 1 }, { h: 'Terakhir laku', f: r => r.terakhir ? dmy(r.terakhir) + ` (${r.hari_sejak} hr)` : '-' },
      { h: 'Saran restock', f: r => r.saran_restock > 0 ? `<b>${r.saran_restock}</b>` : '-', n: 1 }, { h: 'Nilai stok', f: r => rp(r.nilai_stok), n: 1 }, { h: 'Laba', f: r => `<span class="${negc(r.laba)}">${rp(r.laba)}</span>`, n: 1 }],
  },
};

// ---------------------------------------------------------------- dialog form
function fieldHtml(f, val) {
  const s = META.settings;
  const id = 'f_' + f.k;
  let inp;
  if (f.t === 'num') inp = `<input id="${id}" type="number" step="1" min="0" inputmode="numeric" value="${esc(val ?? '')}">`;
  else if (f.t === 'date') inp = `<input id="${id}" type="date" value="${esc(val ?? '')}">`;
  else if (f.t === 'sku') inp = `<input id="${id}" list="dl_sku" autocomplete="off" value="${esc(val ?? '')}"><datalist id="dl_sku">${META.produk.map(p => `<option value="${esc(p.sku)}">${esc(p.band + ' ' + p.desain + ' ' + p.ukuran)}</option>`).join('')}</datalist>`;
  else {
    const lists = { mp: s.marketplaces, status: s.status.map(x => x.nama), kategori: s.kategori.map(x => x.nama), alasan: ['', ...s.alasan_stok], jenisstok: ['Masuk', 'Keluar'], jeniskeu: META.jenis_keuangan };
    if (lists[f.t]) inp = `<select id="${id}">${opt(lists[f.t], val)}</select>`;
    else inp = `<input id="${id}" value="${esc(val ?? '')}">`;
  }
  return `<div class="fld"><label for="${id}">${esc(f.l)}${f.req ? ' *' : ''}</label>${inp}</div>`;
}
function openForm(e, row) {
  const cfg = ENT[e];
  const edit = !!row;
  const id = edit ? row[cfg.pk || 'id'] : null;
  const html = cfg.fields.map(f => {
    let v = edit ? row[f.k] : (f.k === 'tanggal' ? META.today : f.def);
    if (f.t === 'num' && !edit && v == null) v = '';
    const h = fieldHtml(f, v);
    return f.lockEdit && edit ? h.replace('<input ', '<input disabled ') : h;
  }).join('');
  const pot = cfg.potongan && !edit ? `<details><summary>Potongan marketplace (opsional, bisa diisi nanti)</summary>
    <div class="row2">${['komisi', 'layanan', 'ongkir', 'voucher', 'iklan'].map(k => fieldHtml({ k: 'p_' + k, l: k[0].toUpperCase() + k.slice(1), t: 'num' }, '')).join('')}</div></details>` : '';
  const dlg = $('#dlg');
  $('#dlgForm').innerHTML = `<div class="dlg"><h3>${edit ? 'Ubah' : 'Tambah'} ${esc(cfg.title)}</h3>
    <div class="row2">${html}</div>${pot}<div class="err" id="dlgErr"></div>
    <div class="acts"><button type="button" class="btn sec" id="dlgCancel">Batal</button><button type="submit" class="btn">Simpan</button></div></div>`;
  $('#dlgCancel').onclick = () => dlg.close();
  $('#dlgForm').onsubmit = async ev => {
    ev.preventDefault();
    const body = {};
    cfg.fields.forEach(f => { const el = $('#f_' + f.k); if (!el.disabled) body[f.k] = f.t === 'num' ? (el.value === '' ? 0 : Number(el.value)) : el.value; });
    if (cfg.potongan && !edit) body.potongan = Object.fromEntries(['komisi', 'layanan', 'ongkir', 'voucher', 'iklan'].map(k => [k, Number($('#f_p_' + k).value || 0)]));
    try {
      await api('crud', { method: edit ? 'PUT' : 'POST', params: { e, id: id ?? '' }, body });
      dlg.close();
      toast('Tersimpan');
      if (e === 'produk') await loadMeta();
      route();
    } catch (er) { $('#dlgErr').textContent = er.message; }
  };
  dlg.showModal();
  const first = $('#dlgForm input:not([disabled]),#dlgForm select');
  first && first.focus();
}

// ---------------------------------------------------------------- halaman daftar generik
async function pageList(e) {
  const cfg = ENT[e];
  $('#view').innerHTML = `<h1>${esc(cfg.title)}</h1><p class="muted">${esc(cfg.hint)}</p>
    <div class="bar"><button class="btn" id="add">+ Tambah</button><input id="q" placeholder="Cari..." style="width:200px">
    ${cfg.dated ? '<label class="muted">Bulan <input type="month" id="bln"></label>' : ''}<span class="grow"></span><span class="muted" id="cnt"></span><button class="btn sec" id="csv">Ekspor CSV</button></div>
    ${e === 'keuangan' ? '<div class="kpis" id="keuSum"></div>' : ''}
    <div class="tw"><table><thead><tr>${cfg.cols.map(c => `<th class="${c.n ? 'n' : ''}">${c.h}</th>`).join('')}<th></th></tr></thead><tbody id="tb"></tbody></table></div>`;
  let data = [];
  const load = async () => {
    const params = { e, q: $('#q').value };
    if (cfg.dated) params.bulan = $('#bln').value;
    const r = await api('crud', { params });
    data = r.rows;
    $('#cnt').textContent = r.total > r.rows.length ? `Menampilkan ${r.rows.length} dari ${r.total}` : `${r.total} data`;
    $('#tb').innerHTML = data.length ? data.map((row, i) => `<tr>${cfg.cols.map(c => `<td class="${c.n ? 'n' : ''}">${c.f ? c.f(row) : esc(row[c.k])}</td>`).join('')}
      <td><button class="lnk" data-edit="${i}">Ubah</button><button class="lnk del" data-del="${i}">Hapus</button></td></tr>`).join('')
      : `<tr><td colspan="${cfg.cols.length + 1}" class="muted">Belum ada data.</td></tr>`;
    if (r.ringkasan) $('#keuSum').innerHTML = [['Total modal masuk', r.ringkasan.modal], ['Total prive', r.ringkasan.prive], ['Sisa utang supplier', r.ringkasan.utang]].map(([l, v]) => `<div class="card kpi"><div class="l">${l}</div><div class="v">${rp(v)}</div></div>`).join('');
  };
  $('#add').onclick = () => openForm(e);
  let t; $('#q').oninput = () => { clearTimeout(t); t = setTimeout(load, 250); };
  if (cfg.dated) $('#bln').onchange = load;
  $('#tb').onclick = async ev => {
    const b = ev.target.closest('button'); if (!b) return;
    if (b.dataset.edit != null) openForm(e, data[b.dataset.edit]);
    if (b.dataset.del != null) {
      const row = data[b.dataset.del];
      if (!confirm('Hapus data ini?')) return;
      try { await api('crud', { method: 'DELETE', params: { e, id: row[cfg.pk || 'id'] } }); toast('Dihapus'); if (e === 'produk') await loadMeta(); load(); } catch (er) { toast(er.message, 1); }
    }
  };
  $('#csv').onclick = () => downloadCSV(e + '.csv', [cfg.cols.map(c => c.h), ...data.map(r => cfg.cols.map(c => c.k ? r[c.k] : (c.f(r) + '').replace(/<[^>]+>/g, '')))]);
  await load();
}

// ---------------------------------------------------------------- ringkasan
function barChart(labels, series) {
  const W = 760, H = 240, pl = 70, pb = 26, pt = 14, pr = 10;
  const all = series.flatMap(s => s.values);
  const max = Math.max(0, ...all), min = Math.min(0, ...all);
  const rng = (max - min) || 1;
  const y = v => pt + (H - pt - pb) * (1 - (v - min) / rng);
  const gw = (W - pl - pr) / labels.length, bw = gw / (series.length + 1);
  let g = '';
  for (let i = 0; i <= 4; i++) {
    const v = min + rng * i / 4;
    g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="#e5e8ef"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end">${Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(1).replace('.', ',') + ' jt' : num(v)}</text>`;
  }
  labels.forEach((l, i) => {
    g += `<text x="${pl + gw * i + gw / 2}" y="${H - 8}" text-anchor="middle">${l}</text>`;
    series.forEach((s, j) => {
      const v = s.values[i], x = pl + gw * i + bw * (j + 0.5), y0 = y(0), y1 = y(v);
      g += `<rect x="${x}" y="${Math.min(y0, y1)}" width="${bw * 0.9}" height="${Math.abs(y0 - y1) || 0.5}" fill="${s.color}"><title>${s.name} ${l}: ${rp(v)}</title></rect>`;
    });
  });
  const leg = series.map((s, j) => `<span style="margin-right:14px"><span style="display:inline-block;width:10px;height:10px;background:${s.color};margin-right:4px"></span>${s.name}</span>`).join('');
  return `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img">${g}</svg><div class="muted" style="font-size:12px">${leg}</div>`;
}
async function pageRingkasan() {
  const bulan = pageRingkasan.bulan || thisMonth();
  const d = await api('ringkasan', { params: { bulan } });
  const k = d.kpi, c = d.kontrol;
  const tbl = (rows, cols) => rows.length ? `<div class="tw"><table><thead><tr>${cols.map(x => `<th class="${x.n ? 'n' : ''}">${x.h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${cols.map(x => `<td class="${x.n ? 'n' : ''}">${x.f(r)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="muted">Tidak ada.</p>';
  const base = [{ h: 'SKU', f: r => esc(r.sku) }, { h: 'Desain', f: r => esc(r.desain) }, { h: 'Uk.', f: r => esc(r.ukuran) }, { h: 'Sisa', f: r => r.sisa, n: 1 }];
  $('#view').innerHTML = `<h1>Ringkasan</h1>
    <div class="bar"><label>Bulan <input type="month" id="bln" value="${bulan}"></label><span class="muted">Semua marketplace</span></div>
    <div class="kpis">
      <div class="card kpi"><div class="l">Omzet ${d.label}</div><div class="v">${rp(k.omzet)}</div></div>
      <div class="card kpi"><div class="l">Laba kotor</div><div class="v">${rp(k.laba_kotor)}</div></div>
      <div class="card kpi"><div class="l">Potongan marketplace</div><div class="v">${rp(k.potongan)}</div></div>
      <div class="card kpi"><div class="l">Biaya usaha</div><div class="v">${rp(k.biaya)}</div></div>
      <div class="card kpi ${k.laba_bersih < 0 ? 'neg' : 'good'}"><div class="l">LABA BERSIH</div><div class="v">${rp(k.laba_bersih)}</div></div>
      <div class="card kpi"><div class="l">Margin laba bersih</div><div class="v">${k.margin == null ? '-' : pct(k.margin)}</div></div></div>
    <h2>Kontrol</h2><div class="kpis">
      <div class="card kpi"><div class="l">Nilai stok (HPP)</div><div class="v">${rp(c.nilai_stok)}</div></div>
      <div class="card kpi"><div class="l">SKU menipis / habis</div><div class="v">${c.menipis}</div></div>
      <div class="card kpi"><div class="l">SKU stok mati</div><div class="v">${c.mati}</div></div>
      <div class="card kpi"><div class="l">Pesanan belum cair / selisih</div><div class="v">${c.belum_cair}</div></div>
      <div class="card kpi"><div class="l">Dana tertahan di marketplace</div><div class="v">${rp(c.tertahan)}</div></div>
      <div class="card kpi"><div class="l">Pesanan tanpa potongan</div><div class="v ${c.tanpa_potongan ? 'neg' : ''}">${c.tanpa_potongan}</div></div>
      <div class="card kpi"><div class="l">Sisa utang supplier</div><div class="v">${rp(c.utang)}</div></div></div>
    ${c.jumlah_produk === 0 ? '<div class="card"><b>Mulai dari sini:</b> tambah produk di menu <a href="#produk">Produk &amp; stok</a>, lalu catat pesanan atau <a href="#impor">impor laporan marketplace</a>. Ingin mencoba dulu? <a href="#pengaturan">Muat data contoh</a> di Pengaturan.</div>' : ''}
    <h2>Tren ${d.tren.tahun}</h2><div class="card">${barChart(d.tren.bulan, [{ name: 'Omzet', color: '#1f3864', values: d.tren.omzet }, { name: 'Laba bersih', color: '#70ad47', values: d.tren.laba_bersih }])}</div>
    <div class="grid2"><div><h2>Stok menipis / habis</h2>${tbl(d.menipis, base)}</div><div><h2>Stok mati</h2>${tbl(d.mati, base)}</div></div>
    <h2>Saran restock</h2>${tbl(d.restock, [...base, { h: 'Jual/hari', f: r => String(r.kecepatan).replace('.', ','), n: 1 }, { h: 'Saran (unit)', f: r => `<b>${r.saran_restock}</b>`, n: 1 }])}`;
  $('#bln').onchange = e => { pageRingkasan.bulan = e.target.value; route(); };
}

// ---------------------------------------------------------------- laporan bulanan
async function pageBulanan() {
  const st = pageBulanan.st ??= { tahun: thisYear(), mp: 'Semua' };
  const d = await api('bulanan', { params: { tahun: st.tahun, mp: st.mp } });
  const fmt = (v, f) => v == null ? '' : f === 'pct' ? pct(v) : v === 0 ? '<span class="muted">-</span>' : `<span class="${negc(v)}">${rp(v)}</span>`;
  $('#view').innerHTML = `<h1>Laporan Bulanan</h1><p class="muted">Laba rugi dan arus kas. Omzet = jumlah x harga satuan sebelum potongan marketplace, hanya status yang dihitung sebagai penjualan (lihat Pengaturan).</p>
    <div class="bar"><label>Tahun <input type="number" id="thn" value="${st.tahun}" style="width:90px"></label>
    <label>Marketplace <select id="mp">${opt(['Semua', ...META.settings.marketplaces], st.mp)}</select></label><span class="grow"></span>
    <button class="btn sec" id="csv">Unduh CSV (Excel)</button><button class="btn sec" id="prn">Cetak / PDF</button></div>
    <div class="tw"><table class="compact"><thead><tr><th>Keterangan</th>${d.bulan.map(b => `<th class="n">${b}</th>`).join('')}<th class="n">Total</th></tr></thead><tbody>
    ${d.rows.map(r => r.kind === 'head' ? `<tr class="head"><td colspan="14">${esc(r.label)}</td></tr>` : `<tr class="${r.kind === 'tot' ? 'tot' : r.kind === 'b' ? 'b' : ''}"><td>${esc(r.label)}</td>${r.vals.map(v => `<td class="n">${fmt(v, r.fmt)}</td>`).join('')}<td class="n"><b>${fmt(r.total, r.fmt)}</b></td></tr>`).join('')}
    </tbody></table></div>`;
  $('#thn').onchange = e => { st.tahun = +e.target.value || thisYear(); route(); };
  $('#mp').onchange = e => { st.mp = e.target.value; route(); };
  $('#prn').onclick = () => window.print();
  $('#csv').onclick = () => downloadCSV(`laporan-bulanan-${st.tahun}.csv`, [['Keterangan', ...d.bulan, 'Total'], ...d.rows.filter(r => r.kind !== 'head').map(r => [r.label, ...r.vals.map(v => v == null ? '' : r.fmt === 'pct' ? (v * 100).toFixed(1) + '%' : Math.round(v)), r.total == null ? '' : r.fmt === 'pct' ? (r.total * 100).toFixed(1) + '%' : Math.round(r.total)])]);
}

// ---------------------------------------------------------------- laba produk
async function pageLabaProduk() {
  const d = await api('labaproduk');
  const tab = pageLabaProduk.tab ??= 'desain';
  const defs = {
    desain: [{ h: 'Desain', f: r => esc(r.nama) }, { h: 'Band', f: r => esc(r.band) }],
    band: [{ h: 'Band', f: r => esc(r.nama) }], ukuran: [{ h: 'Ukuran', f: r => esc(r.nama) }],
    sku: [{ h: 'SKU', f: r => esc(r.nama) }, { h: 'Desain', f: r => esc(r.desain) }, { h: 'Uk.', f: r => esc(r.ukuran) }],
  };
  const cols = [{ h: '#', f: (r, i) => i + 1 }, ...defs[tab], { h: 'Unit terjual', f: r => num(r.unit), n: 1 }, { h: 'Omzet', f: r => rp(r.omzet), n: 1 }, { h: 'Laba', f: r => `<b class="${negc(r.laba)}">${rp(r.laba)}</b>`, n: 1 }, { h: 'Margin', f: r => pct(r.margin), n: 1 }];
  $('#view').innerHTML = `<h1>Laba per Produk</h1><p class="muted">Laba = omzet - potongan marketplace (dialokasikan per baris) - HPP saat pesanan dicatat. Semua waktu, urut dari paling untung.</p>
    <div class="bar">${['desain', 'band', 'ukuran', 'sku'].map(t => `<button class="btn ${t === tab ? '' : 'sec'}" data-t="${t}">Per ${t}</button>`).join('')}<span class="grow"></span><button class="btn sec" id="csv">Ekspor CSV</button></div>
    <div class="tw"><table><thead><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}">${c.h}</th>`).join('')}</tr></thead><tbody>
    ${d[tab].length ? d[tab].map((r, i) => `<tr>${cols.map(c => `<td class="${c.n ? 'n' : ''}">${c.f(r, i)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length}" class="muted">Belum ada data penjualan.</td></tr>`}</tbody></table></div>`;
  $$('[data-t]').forEach(b => b.onclick = () => { pageLabaProduk.tab = b.dataset.t; route(); });
  $('#csv').onclick = () => downloadCSV(`laba-per-${tab}.csv`, [cols.map(c => c.h), ...d[tab].map((r, i) => cols.map(c => (c.f(r, i) + '').replace(/<[^>]+>/g, '')))]);
}

// ---------------------------------------------------------------- rekonsiliasi
async function pageRekon() {
  const tahun = pageRekon.tahun ??= thisYear();
  const d = await api('rekon', { params: { tahun } });
  $('#view').innerHTML = `<h1>Rekonsiliasi Pencairan Dana</h1><p class="muted">Isi 'Mutasi rekening masuk' per bulan dari mutasi bank. Selisih di bawah 2% dianggap OK.</p>
    <div class="bar"><label>Tahun <input type="number" id="thn" value="${tahun}" style="width:90px"></label></div>
    <div class="tw"><table><thead><tr><th>Bulan</th><th class="n">Penghasilan bersih pesanan</th><th class="n">Sudah cair</th><th class="n">Masih tertahan</th><th class="n">Pencairan menurut sistem (tgl cair)</th><th class="n">Mutasi rekening masuk</th><th class="n">Selisih</th><th class="n">Selisih %</th><th>Status</th></tr></thead><tbody>
    ${d.bulan.map(b => `<tr><td>${b.bulan}</td><td class="n">${rp(b.bersih)}</td><td class="n">${rp(b.cair)}</td><td class="n">${rp(b.tertahan)}</td><td class="n">${rp(b.sistem)}</td>
      <td class="n"><input type="number" data-m="${b.key}" value="${b.mutasi ?? ''}" style="width:140px;text-align:right"></td><td class="n"><span class="${negc(b.selisih)}">${rp(b.selisih)}</span></td><td class="n">${pct(b.pct)}</td><td>${chip(b.status)}</td></tr>`).join('')}</tbody></table></div>
    <h2>Pesanan belum cair atau selisih ${d.total_masalah > d.masalah.length ? `(300 pertama dari ${d.total_masalah})` : `(${d.total_masalah})`}</h2>
    <div class="tw"><table><thead><tr><th>Tgl pesanan</th><th>No. Pesanan</th><th>Marketplace</th><th class="n">Penghasilan bersih</th><th class="n">Sudah cair</th><th class="n">Selisih</th><th>Status</th></tr></thead><tbody>
    ${d.masalah.length ? d.masalah.map(r => `<tr><td>${dmy(r.tanggal)}</td><td>${esc(r.no)}${r.ada_potongan ? '' : ' <span class="chip Habis">potongan belum diisi</span>'}</td><td>${esc(r.mp)}</td><td class="n">${rp(r.bersih)}</td><td class="n">${rp(r.cair)}</td><td class="n">${rp(r.selisih)}</td><td>${chip(r.status)}</td></tr>`).join('') : '<tr><td colspan="7" class="muted">Semua pesanan sudah cair sesuai.</td></tr>'}</tbody></table></div>`;
  $('#thn').onchange = e => { pageRekon.tahun = +e.target.value || thisYear(); route(); };
  $$('[data-m]').forEach(i => i.onchange = async () => { try { await api('mutasi', { method: 'POST', body: { bulan: i.dataset.m, nominal: i.value } }); toast('Tersimpan'); route(); } catch (er) { toast(er.message, 1); } });
}

// ---------------------------------------------------------------- impor
const IMPORT_FIELDS = [['no_pesanan', 'No. Pesanan', ['no. pesanan', 'no pesanan', 'nomor pesanan', 'order id', 'id pesanan', 'order_id']],
  ['tanggal', 'Tanggal pesanan', ['waktu pesanan dibuat', 'tanggal pesanan', 'tanggal', 'waktu pesanan', 'order creation', 'created time', 'created']],
  ['sku', 'SKU', ['nomor referensi sku', 'sku induk', 'sku penjual', 'seller sku', 'sku']],
  ['jumlah', 'Jumlah', ['jumlah', 'quantity', 'qty']], ['harga', 'Harga satuan', ['harga setelah diskon', 'harga satuan', 'unit price', 'harga']],
  ['status', 'Status', ['status pesanan', 'order status', 'status']],
  ['komisi', 'Komisi', ['komisi', 'commission']], ['layanan', 'Biaya layanan', ['biaya layanan', 'service fee', 'layanan']],
  ['ongkir', 'Ongkir ditanggung penjual', ['ongkos kirim penjual', 'ongkir', 'shipping fee', 'ongkos kirim']], ['voucher', 'Voucher penjual', ['voucher penjual', 'voucher']], ['iklan', 'Biaya iklan', ['biaya iklan', 'iklan', 'ads']]];
function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/, 1)[0];
  const delim = [';', ',', '\t'].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some(x => x !== '')) rows.push(row); row = []; }
    else cur += ch;
  }
  row.push(cur); if (row.some(x => x !== '')) rows.push(row);
  return rows;
}
function parseNum(v) {
  if (v == null) return 0;
  let s = String(v).replace(/[^\d,.\-]/g, '');
  if (!s) return 0;
  if (s.includes('.') && s.includes(',')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  else if (/^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '');
  else s = s.replace(',', '.');
  return Math.round(parseFloat(s) || 0);
}
function parseDate(v) {
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}
async function pageImpor() {
  const s = META.settings;
  const st = pageImpor.st ??= { mp: s.marketplaces[0], csv: null };
  $('#view').innerHTML = `<h1>Impor Laporan Marketplace</h1><p class="muted">Unduh laporan pesanan dari marketplace (CSV; bila Excel, simpan sebagai CSV), lalu pilih file di bawah. Pemetaan kolom disimpan per marketplace.</p>
    <div class="card"><div class="bar"><label>Marketplace <select id="mp">${opt(s.marketplaces, st.mp)}</select></label><input type="file" id="file" accept=".csv,.txt"></div><div id="step2"></div></div><div id="hasil"></div>`;
  $('#mp').onchange = e => { st.mp = e.target.value; if (st.csv) render(); };
  $('#file').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = () => { const rows = parseCSV(rd.result); if (rows.length < 2) return toast('File kosong atau format tidak terbaca', 1); st.csv = { head: rows[0].map(x => x.trim()), rows: rows.slice(1) }; render(); };
    rd.readAsText(f);
  };
  function render() {
    const { head, rows } = st.csv;
    const saved = (s.import_map && s.import_map[st.mp]) || {};
    const norm = x => x.toLowerCase().replace(/\s+/g, ' ').trim();
    const guess = (key, syn) => { if (saved[key] && head.includes(saved[key])) return saved[key]; for (const sy of syn) { const h = head.find(x => norm(x) === sy); if (h) return h; } for (const sy of syn) { const h = head.find(x => norm(x).includes(sy)); if (h) return h; } return ''; };
    $('#step2').innerHTML = `<h2>1. Pemetaan kolom (${rows.length} baris terbaca)</h2>${IMPORT_FIELDS.map(([k, l, syn]) => `<div class="maprow"><span>${l}${k.length && ['no_pesanan', 'tanggal', 'sku', 'jumlah', 'harga', 'status'].includes(k) ? ' *' : ''}</span>
      <select data-k="${k}"><option value="">(tidak ada)</option>${head.map(h => `<option ${h === guess(k, syn) ? 'selected' : ''}>${esc(h)}</option>`).join('')}</select></div>`).join('')}
      <h2>2. Status</h2><div id="stmap"></div><div class="bar"><button class="btn sec" id="prev">Pratinjau</button><button class="btn" id="go">Impor sekarang</button></div><div id="prevbox"></div>`;
    const idx = () => Object.fromEntries($$('[data-k]').map(x => [x.dataset.k, x.value ? head.indexOf(x.value) : -1]));
    const buildStatus = () => {
      const si = idx().status; const vals = si < 0 ? [] : [...new Set(rows.map(r => (r[si] ?? '').trim()))].filter(Boolean);
      const names = s.status.map(x => x.nama);
      $('#stmap').innerHTML = vals.length ? vals.map(v => `<div class="maprow"><span>"${esc(v)}" dari laporan</span><select data-st="${esc(v)}">${names.map(n => `<option ${n.toLowerCase() === v.toLowerCase() ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></div>`).join('') : '<p class="muted">Pilih kolom Status di atas.</p>';
    };
    $$('[data-k]').forEach(x => x.onchange = buildStatus); buildStatus();
    const build = () => {
      const ix = idx(), sm = Object.fromEntries($$('[data-st]').map(x => [x.dataset.st, x.value]));
      for (const k of ['no_pesanan', 'tanggal', 'sku', 'jumlah', 'harga', 'status']) if (ix[k] < 0) { toast('Kolom wajib belum dipilih: ' + k, 1); return null; }
      const seen = new Set();
      return rows.map(r => {
        const g = k => ix[k] >= 0 ? (r[ix[k]] ?? '') : '';
        const o = { no_pesanan: g('no_pesanan').trim(), tanggal: parseDate(g('tanggal')), sku: g('sku').trim(), jumlah: parseNum(g('jumlah')), harga: parseNum(g('harga')), status: sm[g('status').trim()] || g('status').trim() };
        // potongan hanya dari baris pertama tiap pesanan (laporan sering mengulang biaya di tiap baris)
        if (!seen.has(o.no_pesanan)) { seen.add(o.no_pesanan); for (const k of ['komisi', 'layanan', 'ongkir', 'voucher', 'iklan']) o[k] = Math.abs(parseNum(g(k))); }
        return o;
      });
    };
    $('#prev').onclick = () => { const b = build(); if (!b) return; $('#prevbox').innerHTML = `<div class="tw"><table><thead><tr><th>No. Pesanan</th><th>Tanggal</th><th>SKU</th><th>Jml</th><th>Harga</th><th>Status</th><th>Komisi</th><th>Layanan</th><th>Ongkir</th><th>Voucher</th><th>Iklan</th></tr></thead><tbody>${b.slice(0, 8).map(o => `<tr><td>${esc(o.no_pesanan)}</td><td>${dmy(o.tanggal) || '<span class="neg">?</span>'}</td><td>${esc(o.sku)}</td><td>${o.jumlah}</td><td>${num(o.harga)}</td><td>${esc(o.status)}</td><td>${num(o.komisi)}</td><td>${num(o.layanan)}</td><td>${num(o.ongkir)}</td><td>${num(o.voucher)}</td><td>${num(o.iklan)}</td></tr>`).join('')}</tbody></table></div><p class="muted">Menampilkan 8 baris pertama dari ${b.length}.</p>`; };
    $('#go').onclick = async () => {
      const b = build(); if (!b) return;
      const map = { ...(s.import_map || {}), [st.mp]: Object.fromEntries($$('[data-k]').filter(x => x.value).map(x => [x.dataset.k, x.value])) };
      try {
        await api('settings', { method: 'POST', body: { import_map: map } });
        const r = await api('import', { method: 'POST', body: { marketplace: st.mp, rows: b } });
        await loadMeta();
        $('#hasil').innerHTML = `<h2>Hasil impor</h2><div class="card"><ul class="list"><li>Pesanan baru: <b>${r.baru}</b></li><li>Diperbarui (No. Pesanan + SKU sudah ada): <b>${r.diperbarui}</b></li><li>Potongan tersimpan: <b>${r.potongan}</b></li></ul>
          ${r.sku_hilang.length ? `<p class="neg"><b>SKU belum ada di Produk (baris dilewati):</b> ${r.sku_hilang.map(esc).join(', ')}<br><span class="muted">Tambahkan produk tersebut lalu impor ulang file yang sama (aman, tidak menggandakan).</span></p>` : ''}
          ${r.jumlah_gagal ? `<p class="neg"><b>${r.jumlah_gagal} baris gagal:</b></p><ul class="list">${r.gagal.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}</div>`;
        toast('Impor selesai');
      } catch (er) { toast(er.message, 1); }
    };
  }
  if (st.csv) render();
}

// ---------------------------------------------------------------- pengaturan
async function pagePengaturan() {
  const s = META.settings;
  const rowSt = x => `<tr><td><input data-c="nama" value="${esc(x.nama)}"></td><td><input type="checkbox" data-c="hitung" ${x.hitung ? 'checked' : ''}></td><td><input type="checkbox" data-c="stok" ${x.stok ? 'checked' : ''}></td><td><button class="lnk del" type="button" data-rm>x</button></td></tr>`;
  const rowKt = x => `<tr><td><input data-c="nama" value="${esc(x.nama)}" style="width:300px"></td><td><input type="checkbox" data-c="lr" ${x.lr ? 'checked' : ''}></td><td><button class="lnk del" type="button" data-rm>x</button></td></tr>`;
  const P = [['batas_menipis', 'Batas stok menipis (unit)'], ['hari_mati', 'Tanpa penjualan = stok mati (hari)'], ['lead_time', 'Lead time produksi / restock (hari)'], ['cadangan', 'Cadangan stok yang diinginkan (hari)'], ['periode', 'Periode hitung kecepatan jual (hari)'], ['toleransi', 'Toleransi selisih pencairan (Rp)']];
  $('#view').innerHTML = `<h1>Pengaturan</h1>
    <div class="card"><div class="fld"><label>Nama usaha</label><input id="nama" value="${esc(s.nama_usaha)}"></div><div class="row2">${P.map(([k, l]) => `<div class="fld"><label>${l}</label><input type="number" min="0" id="p_${k}" value="${s[k]}"></div>`).join('')}</div></div>
    <div class="grid2"><div><h2>Marketplace (satu per baris)</h2><textarea id="mps" rows="6" style="width:100%">${esc(s.marketplaces.join('\n'))}</textarea>
      <h2>Alasan mutasi stok (satu per baris)</h2><textarea id="als" rows="6" style="width:100%">${esc(s.alasan_stok.join('\n'))}</textarea></div>
    <div><h2>Status pesanan</h2><div class="tw"><table><thead><tr><th>Nama</th><th>Dihitung sbg penjualan</th><th>Mengurangi stok</th><th></th></tr></thead><tbody id="tst">${s.status.map(rowSt).join('')}</tbody></table></div><button class="btn sec" type="button" id="addst" style="margin-top:6px">+ Status</button>
      <h2>Kategori biaya</h2><div class="tw"><table><thead><tr><th>Nama</th><th>Masuk laba rugi</th><th></th></tr></thead><tbody id="tkt">${s.kategori.map(rowKt).join('')}</tbody></table></div><button class="btn sec" type="button" id="addkt" style="margin-top:6px">+ Kategori</button>
      <p class="muted">Kategori bahan, sablon, dan beli supplier sebaiknya TIDAK masuk laba rugi karena sudah terwakili di HPP (hindari dobel hitung); tetap tampil di arus kas.</p></div></div>
    <div class="bar"><button class="btn" id="save">Simpan pengaturan</button></div>
    <h2>Data</h2><div class="card"><div class="bar"><a class="btn sec" style="text-decoration:none" href="api.php?a=backup">Unduh cadangan database</a><button class="btn sec" id="seed">Muat data contoh</button><button class="btn danger" id="reset">Kosongkan semua data</button></div>
    <p class="muted">Cadangan: simpan file hasil unduhan di tempat aman (Google Drive/flashdisk). Database ada di folder <code>web/data</code>.</p></div>`;
  $('#addst').onclick = () => $('#tst').insertAdjacentHTML('beforeend', rowSt({ nama: '', hitung: false, stok: false }));
  $('#addkt').onclick = () => $('#tkt').insertAdjacentHTML('beforeend', rowKt({ nama: '', lr: true }));
  $('#view').onclick = e => { const b = e.target.closest('[data-rm]'); if (b) b.closest('tr').remove(); };
  const lines = id => $(id).value.split('\n').map(x => x.trim()).filter(Boolean);
  const tbl = id => $$(id + ' tr').map(tr => Object.fromEntries($$('[data-c]', tr).map(i => [i.dataset.c, i.type === 'checkbox' ? i.checked : i.value.trim()])));
  $('#save').onclick = async () => {
    const body = { nama_usaha: $('#nama').value.trim() || 'Usaha Baju Band', marketplaces: lines('#mps'), alasan_stok: lines('#als'), status: tbl('#tst'), kategori: tbl('#tkt') };
    P.forEach(([k]) => body[k] = $('#p_' + k).value);
    try { await api('settings', { method: 'POST', body }); await loadMeta(); toast('Pengaturan tersimpan'); } catch (er) { toast(er.message, 1); }
  };
  $('#seed').onclick = async () => { if (!confirm('Muat data contoh (fiktif)? Hanya bisa bila data produk masih kosong.')) return; try { await api('seed', { method: 'POST' }); await loadMeta(); toast('Data contoh dimuat'); location.hash = '#ringkasan'; } catch (er) { toast(er.message, 1); } };
  $('#reset').onclick = async () => { const t = prompt('Ini menghapus SEMUA produk, pesanan, biaya, dll (pengaturan tetap). Unduh cadangan dulu!\nKetik HAPUS untuk lanjut:'); if (t == null) return; try { await api('reset', { method: 'POST', body: { konfirmasi: t } }); await loadMeta(); toast('Semua data dikosongkan'); } catch (er) { toast(er.message, 1); } };
}

// ---------------------------------------------------------------- router
async function pageKatalog() {
  $('#view').innerHTML = `<h1>Katalog Baju</h1><p class="muted">Tampilan etalase dari data Produk. Arahkan kursor ke baju untuk memutarnya; klik untuk melihat detail dan sisi belakang.</p>
    <div class="tw" style="height:calc(100vh - 170px);min-height:520px"><iframe src="katalog/index.html" title="Katalog baju" style="width:100%;height:100%;border:0;display:block"></iframe></div>`;
}
const PAGES = { katalog: pageKatalog, ringkasan: pageRingkasan, bulanan: pageBulanan, labaproduk: pageLabaProduk, rekon: pageRekon, impor: pageImpor, pengaturan: pagePengaturan };
async function route() {
  const h = (location.hash || '#ringkasan').slice(1);
  $$('#nav a').forEach(a => a.classList.toggle('on', a.getAttribute('href') === '#' + h));
  $('#nav').classList.remove('open');
  try {
    if (!META) await loadMeta();
    if (PAGES[h]) await PAGES[h]();
    else if (ENT[h]) await pageList(h);
    else location.hash = '#ringkasan';
  } catch (er) { $('#view').innerHTML = `<div class="card neg">Gagal memuat: ${esc(er.message)}</div>`; }
}
$('#menuBtn').onclick = () => $('#nav').classList.toggle('open');
window.addEventListener('hashchange', route);
route();
