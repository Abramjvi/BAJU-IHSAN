/*
 * Versi statis (tanpa server) dari api.php untuk demo di GitHub Pages.
 * Logika hitung sama dengan api.php; data disimpan di localStorage browser.
 * Dipakai dengan menyisipkan skrip ini sebelum app.js; skrip mengganti fetch() untuk "api.php".
 */
(function (root) {
  'use strict';

  const JENIS_KEU = ['Modal masuk', 'Prive', 'Utang supplier baru', 'Bayar utang supplier'];
  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const TABLES = ['produk', 'pesanan', 'potongan', 'pencairan', 'biaya', 'stok', 'keuangan', 'riwayat_hpp'];
  const ENT = {
    produk: { pk: 'sku', cols: { sku: 's', band: 's', desain: 's', ukuran: 's', warna: 's', harga_jual: 'i', hpp: 'i', stok_awal: 'i' }, req: ['sku', 'desain', 'hpp'] },
    pesanan: { pk: 'id', cols: { no_pesanan: 's', tanggal: 'd', marketplace: 's', sku: 's', jumlah: 'i', harga: 'i', status: 's', hpp_satuan: 'i' }, req: ['no_pesanan', 'tanggal', 'marketplace', 'sku', 'jumlah', 'harga', 'status'] },
    potongan: { pk: 'id', cols: { no_pesanan: 's', komisi: 'i', layanan: 'i', ongkir: 'i', voucher: 'i', iklan: 'i' }, req: ['no_pesanan'] },
    pencairan: { pk: 'id', cols: { tanggal: 'd', marketplace: 's', no_pesanan: 's', nominal: 'i' }, req: ['tanggal', 'nominal'] },
    biaya: { pk: 'id', cols: { tanggal: 'd', kategori: 's', nominal: 'i', catatan: 's', bukti: 's' }, req: ['tanggal', 'kategori', 'nominal'] },
    stok: { pk: 'id', cols: { tanggal: 'd', sku: 's', jenis: 's', alasan: 's', jumlah: 'i', catatan: 's' }, req: ['tanggal', 'sku', 'jenis', 'jumlah'] },
    keuangan: { pk: 'id', cols: { tanggal: 'd', jenis: 's', nominal: 'i', catatan: 's' }, req: ['tanggal', 'jenis', 'nominal'] },
  };
  const DEF_CFG = () => ({
    nama_usaha: 'Usaha Baju Band', batas_menipis: 5, hari_mati: 60, lead_time: 14, cadangan: 30, periode: 30, toleransi: 100,
    marketplaces: ['Shopee', 'Tokopedia', 'TikTok Shop', 'Lazada', 'Lainnya'],
    status: [{ nama: 'Selesai', hitung: true, stok: true }, { nama: 'Dikirim', hitung: true, stok: true }, { nama: 'Diproses', hitung: false, stok: true }, { nama: 'Batal', hitung: false, stok: false }, { nama: 'Retur', hitung: false, stok: true }],
    kategori: [{ nama: 'Bahan baku / blanko', lr: false }, { nama: 'Sablon / produksi', lr: false }, { nama: 'Pembelian dari supplier', lr: false }, { nama: 'Ongkir (di luar potongan marketplace)', lr: true },
      { nama: 'Iklan (di luar potongan marketplace)', lr: true }, { nama: 'Kemasan', lr: true }, { nama: 'Operasional', lr: true }, { nama: 'Lainnya', lr: true }],
    alasan_stok: ['Produksi', 'Pembelian supplier', 'Retur', 'Rusak', 'Hilang', 'Sampel / hadiah', 'Koreksi opname'],
    import_map: {},
  });

  const pad = n => String(n).padStart(2, '0');
  const dnum = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 86400000;
  const addDays = (s, n) => { const d = new Date((dnum(s) + n) * 86400000); return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`; };
  const realToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' }).format(new Date());
  const validDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && (() => { const x = new Date(Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10))); return x.getUTCMonth() + 1 === +d.slice(5, 7) && x.getUTCDate() === +d.slice(8, 10); })();
  const roundAway = x => Math.sign(x) * Math.round(Math.abs(x));
  const sum = a => a.reduce((s, x) => s + x, 0);
  class Bad extends Error {}
  const bad = m => { throw new Bad(m); };

  function emptyDb() {
    const db = { seq: {}, mutasi: {}, setting: {} };
    TABLES.forEach(t => { db[t] = []; db.seq[t] = 0; });
    return db;
  }

  function createApi(store, opts = {}) {
    const getToday = opts.today ? () => opts.today : realToday;
    let db = store.load() || emptyDb();
    const save = () => store.save(db);
    const insert = (t, row) => { row.id = ++db.seq[t]; db[t].push(row); return row; };

    const cfg = () => { const d = DEF_CFG(); for (const k of Object.keys(db.setting)) d[k] = db.setting[k]; return d; };
    function saveCfg(inp) {
      const allowed = ['nama_usaha', 'batas_menipis', 'hari_mati', 'lead_time', 'cadangan', 'periode', 'toleransi', 'marketplaces', 'status', 'kategori', 'alasan_stok', 'import_map'];
      for (let [k, v] of Object.entries(inp)) {
        if (!allowed.includes(k)) continue;
        if (['batas_menipis', 'hari_mati', 'lead_time', 'cadangan', 'periode', 'toleransi'].includes(k)) v = Math.max(0, Math.trunc(Number(v) || 0));
        if (k === 'periode' && v < 1) v = 30;
        if (k === 'marketplaces') v = (v || []).map(x => String(x).trim()).filter(x => x.length);
        if (k === 'status' || k === 'kategori') {
          v = (v || []).filter(x => String(x.nama ?? '').trim() !== '');
          if (!v.length) bad('Daftar ' + k + ' tidak boleh kosong.');
        }
        db.setting[k] = v;
      }
    }
    const statusMap = () => { const m = {}; cfg().status.forEach(s => { m[s.nama] = { hitung: !!s.hitung, stok: !!s.stok }; }); return m; };

    // ---------------------------------------------------------------- inti
    function buildOrders() {
      const st = statusMap();
      const pot = {}; db.potongan.forEach(r => { pot[r.no_pesanan] = r; });
      const cair = {}; db.pencairan.forEach(r => { if (r.no_pesanan !== '') cair[r.no_pesanan] = (cair[r.no_pesanan] || 0) + r.nominal; });
      const tol = Number(cfg().toleransi);
      const prod = {}; db.produk.forEach(p => { prod[p.sku] = p; });
      const lines = [...db.pesanan].sort((a, b) => a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : a.id - b.id);
      const o = {}; const order = [];
      for (const src of lines) {
        const l = { ...src, band: prod[src.sku]?.band ?? null, desain: prod[src.sku]?.desain ?? null, ukuran: prod[src.sku]?.ukuran ?? null };
        const n = l.no_pesanan;
        const f = st[l.status] || { hitung: false, stok: false };
        l.omzet = l.jumlah * l.harga; l.hitung = f.hitung; l.stokkeluar = f.stok; l.hpp_total = l.jumlah * l.hpp_satuan;
        if (!o[n]) { o[n] = { no: n, tanggal: l.tanggal, mp: l.marketplace, hitung: f.hitung, lines: [], omzet: 0, hpp: 0 }; order.push(n); }
        o[n].lines.push(l);
        if (l.hitung) { o[n].omzet += l.omzet; o[n].hpp += l.hpp_total; }
      }
      for (const n of order) {
        const x = o[n]; const p = pot[n] || null;
        x.ada_potongan = p !== null;
        x.pot = {}; ['komisi', 'layanan', 'ongkir', 'voucher', 'iklan'].forEach(k => { x.pot[k] = p ? p[k] : 0; });
        x.pot_total = sum(Object.values(x.pot));
        x.bersih = x.hitung ? x.omzet - x.pot_total : 0;
        x.laba = x.hitung ? x.bersih - x.hpp : 0;
        for (const l of x.lines) {
          l.alokasi = (x.hitung && l.hitung && x.omzet > 0) ? x.pot_total * l.omzet / x.omzet : 0;
          l.laba = (x.hitung && l.hitung) ? l.omzet - l.alokasi - l.hpp_total : 0;
        }
        x.cair = cair[n] || 0;
        x.selisih = x.hitung ? x.bersih - x.cair : null;
        if (!x.hitung) x.status_cair = '-';
        else if (x.cair === 0) x.status_cair = 'Belum cair';
        else if (Math.abs(x.selisih) <= tol) x.status_cair = 'Cair';
        else x.status_cair = x.selisih > 0 ? 'Kurang cair' : 'Lebih cair';
      }
      return order.map(n => o[n]);
    }

    function stokReport() {
      const c = cfg(); const today = getToday();
      const cut = addDays(today, -Number(c.periode));
      const mut = {};
      db.stok.forEach(r => { (mut[r.sku] ||= {})[r.jenis] = (mut[r.sku][r.jenis] || 0) + r.jumlah; });
      const agg = {};
      for (const o of buildOrders()) for (const l of o.lines) {
        const a = (agg[l.sku] ||= { keluar: 0, terjual: 0, periode: 0, last: null, omzet: 0, laba: 0 });
        if (l.stokkeluar) a.keluar += l.jumlah;
        if (l.hitung) {
          a.terjual += l.jumlah;
          if (l.tanggal > cut) a.periode += l.jumlah;
          if (a.last === null || l.tanggal > a.last) a.last = l.tanggal;
          a.omzet += l.omzet; a.laba += l.laba;
        }
      }
      return [...db.produk].sort((a, b) => a.sku < b.sku ? -1 : 1).map(p => {
        const a = agg[p.sku] || { keluar: 0, terjual: 0, periode: 0, last: null, omzet: 0, laba: 0 };
        const m = mut[p.sku] || {};
        const sisa = p.stok_awal + (m.Masuk || 0) - (m.Keluar || 0) - a.keluar;
        const hari = a.last ? Math.trunc(dnum(today) - dnum(a.last)) : null;
        let s;
        if (sisa <= 0) s = 'Habis';
        else if (sisa <= Number(c.batas_menipis)) s = 'Menipis';
        else if (hari === null) s = 'Belum terjual';
        else if (hari >= Number(c.hari_mati)) s = 'Mati';
        else s = 'Aman';
        const kec = a.periode / Math.max(1, Number(c.periode));
        return {
          ...p, masuk: m.Masuk || 0, keluar_lain: m.Keluar || 0, keluar_pesanan: a.keluar, sisa, nilai_stok: sisa * p.hpp, terjual: a.terjual,
          terakhir: a.last, hari_sejak: hari, status_stok: s, kecepatan: Math.round(kec * 100) / 100,
          saran_restock: Math.max(0, Math.ceil(kec * (Number(c.lead_time) + Number(c.cadangan)) - sisa)),
          omzet: a.omzet, laba: roundAway(a.laba),
        };
      });
    }

    function laporanBulanan(tahun, mp) {
      const m = {}; for (let i = 1; i <= 12; i++) m[i] = { omzet: 0, hpp: 0, komisi: 0, layanan: 0, ongkir: 0, voucher: 0, iklan: 0 };
      for (const o of buildOrders()) {
        if (+o.tanggal.slice(0, 4) !== tahun || !o.hitung) continue;
        if (mp !== 'Semua' && o.mp !== mp) continue;
        const i = +o.tanggal.slice(5, 7);
        m[i].omzet += o.omzet; m[i].hpp += o.hpp;
        for (const [k, v] of Object.entries(o.pot)) m[i][k] += v;
      }
      const col = k => Array.from({ length: 12 }, (_, i) => m[i + 1][k]);
      const sub = (a, b) => a.map((x, i) => x - b[i]);
      const row = (label, v, kind = 'n', fmt = 'rp') => ({ label, vals: v, total: fmt === 'pct' ? null : sum(v), kind, fmt });
      const head = label => ({ label, vals: Array(12).fill(null), total: null, kind: 'head', fmt: 'rp' });
      const omzet = col('omzet'), hpp = col('hpp'), kotor = sub(omzet, hpp);
      const potK = { komisi: 'Komisi', layanan: 'Biaya layanan', ongkir: 'Ongkir (ditanggung penjual)', voucher: 'Voucher', iklan: 'Biaya iklan marketplace' };
      const rows = [row('Omzet (penjualan kotor)', omzet, 'b'), row('HPP (harga pokok barang terjual)', hpp), row('Laba kotor', kotor, 'tot'), head('Potongan marketplace')];
      for (const [k, lab] of Object.entries(potK)) rows.push(row(lab, col(k)));
      const potTot = Array.from({ length: 12 }, (_, i) => sum(Object.keys(potK).map(k => m[i + 1][k])));
      rows.push(row('Total potongan marketplace', potTot, 'b'));
      const lbPot = sub(kotor, potTot);
      rows.push(row('Laba setelah potongan marketplace', lbPot, 'tot'));
      rows.push(head("Biaya usaha (hanya kategori 'masuk laba rugi')"));
      const bk = {};
      db.biaya.filter(r => r.tanggal.slice(0, 4) === String(tahun)).forEach(r => { ((bk[r.kategori] ||= {})[+r.tanggal.slice(5, 7)] = (bk[r.kategori]?.[+r.tanggal.slice(5, 7)] || 0) + r.nominal); });
      const biayaLR = Array(12).fill(0), biayaAll = Array(12).fill(0);
      const katNames = cfg().kategori.map(k => k.nama);
      Object.keys(bk).forEach(kn => { if (!katNames.includes(kn)) katNames.push(kn); });
      const lrMap = {}; cfg().kategori.forEach(k => { lrMap[k.nama] = !!k.lr; });
      for (const kn of katNames) {
        const lr = kn in lrMap ? lrMap[kn] : true;
        const v = Array.from({ length: 12 }, (_, i) => bk[kn]?.[i + 1] || 0);
        v.forEach((x, i) => { biayaAll[i] += x; if (lr) biayaLR[i] += x; });
        rows.push(row(kn + (lr ? '' : ' (sudah di HPP)'), lr ? v : Array(12).fill(0)));
      }
      rows.push(row('Total biaya usaha', biayaLR, 'b'));
      const bersih = sub(lbPot, biayaLR);
      rows.push(row('LABA BERSIH', bersih, 'tot'));
      rows.push({ label: 'Margin laba bersih', vals: bersih.map((b, i) => omzet[i] > 0 ? b / omzet[i] : null), total: sum(omzet) > 0 ? sum(bersih) / sum(omzet) : null, kind: 'n', fmt: 'pct' });
      const cair = Array(12).fill(0);
      db.pencairan.filter(r => r.tanggal.slice(0, 4) === String(tahun) && (mp === 'Semua' || r.marketplace === mp)).forEach(r => { cair[+r.tanggal.slice(5, 7) - 1] += r.nominal; });
      const keu = {};
      db.keuangan.filter(r => r.tanggal.slice(0, 4) === String(tahun)).forEach(r => { ((keu[r.jenis] ||= Array(12).fill(0))[+r.tanggal.slice(5, 7) - 1] += r.nominal); });
      const kv = j => keu[j] || Array(12).fill(0);
      const modal = kv('Modal masuk'), utangB = kv('Utang supplier baru'), prive = kv('Prive'), bayarU = kv('Bayar utang supplier');
      rows.push(head('Arus kas (filter marketplace hanya berlaku untuk pencairan)'));
      rows.push(row('Pencairan dana marketplace (masuk)', cair));
      rows.push(row('Modal masuk', modal));
      rows.push(row('Utang supplier baru (belum dibayar tunai)', utangB));
      rows.push(row('Biaya usaha dibayar (semua kategori)', biayaAll));
      rows.push(row('Prive (diambil pemilik)', prive));
      rows.push(row('Bayar utang supplier', bayarU));
      rows.push(row('ARUS KAS BERSIH', cair.map((_, i) => cair[i] + modal[i] + utangB[i] - biayaAll[i] - prive[i] - bayarU[i]), 'tot'));
      return { tahun, marketplace: mp, bulan: BULAN, rows, omzet, laba_bersih: bersih };
    }

    function labaProduk() {
      const stok = stokReport();
      const grp = key => {
        const g = {};
        for (const p of stok) {
          const k = p[key]; if (k === '') continue;
          const x = (g[k] ||= { nama: k, band: p.band, unit: 0, omzet: 0, laba: 0 });
          x.unit += p.terjual; x.omzet += p.omzet; x.laba += p.laba;
        }
        const a = Object.values(g).sort((x, y) => y.laba - x.laba);
        a.forEach(x => { x.margin = x.omzet > 0 ? x.laba / x.omzet : null; });
        return a;
      };
      const sku = stok.map(p => ({ nama: p.sku, band: p.band, desain: p.desain, ukuran: p.ukuran, unit: p.terjual, omzet: p.omzet, laba: p.laba, margin: p.omzet > 0 ? p.laba / p.omzet : null })).sort((a, b) => b.laba - a.laba);
      return { desain: grp('desain'), band: grp('band'), ukuran: grp('ukuran'), sku };
    }

    function rekon(tahun) {
      const bulan = {};
      for (let i = 1; i <= 12; i++) bulan[i] = { bulan: BULAN[i - 1], key: `${tahun}-${pad(i)}`, bersih: 0, cair: 0, sistem: 0, mutasi: null };
      let masalah = [];
      for (const o of buildOrders()) {
        if (!o.hitung) continue;
        if (+o.tanggal.slice(0, 4) === tahun) { const i = +o.tanggal.slice(5, 7); bulan[i].bersih += o.bersih; bulan[i].cair += o.cair; }
        if (o.status_cair !== 'Cair') masalah.push({ no: o.no, mp: o.mp, tanggal: o.tanggal, bersih: o.bersih, cair: o.cair, selisih: o.selisih, status: o.status_cair, ada_potongan: o.ada_potongan });
      }
      db.pencairan.filter(r => r.tanggal.slice(0, 4) === String(tahun)).forEach(r => { bulan[+r.tanggal.slice(5, 7)].sistem += r.nominal; });
      Object.entries(db.mutasi).forEach(([bk, nom]) => { if (bk.slice(0, 4) === String(tahun)) bulan[+bk.slice(5, 7)].mutasi = nom; });
      const out = Object.values(bulan).map(b => {
        b.tertahan = b.bersih - b.cair;
        b.selisih = b.mutasi === null ? null : b.mutasi - b.sistem;
        b.pct = (b.mutasi === null || b.mutasi === 0) ? null : Math.abs(b.selisih) / b.mutasi;
        b.status = b.pct === null ? '' : (b.pct < 0.02 ? 'OK' : 'Cek');
        return b;
      });
      masalah.sort((a, b) => a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : 0);
      return { tahun, bulan: out, masalah: masalah.slice(0, 300), total_masalah: masalah.length };
    }

    function ringkasan(bulanKey) {
      if (!/^(\d{4})-(\d{2})$/.test(bulanKey)) bulanKey = getToday().slice(0, 7);
      const tahun = +bulanKey.slice(0, 4), i = +bulanKey.slice(5, 7) - 1;
      const lap = laporanBulanan(tahun, 'Semua');
      const get = label => { const r = lap.rows.find(x => x.label === label); return r ? r.vals[i] : 0; };
      const stok = stokReport();
      const pick = a => a.slice(0, 10);
      const orders = buildOrders();
      let belum = 0, tertahan = 0, tanpa = 0;
      for (const o of orders) {
        if (!o.hitung) continue;
        if (o.status_cair !== 'Cair') belum++;
        if (['Belum cair', 'Kurang cair'].includes(o.status_cair)) tertahan += o.selisih;
        if (!o.ada_potongan) tanpa++;
      }
      let utang = 0; db.keuangan.forEach(r => { if (r.jenis === 'Utang supplier baru') utang += r.nominal; else if (r.jenis === 'Bayar utang supplier') utang -= r.nominal; });
      const low = p => ['Menipis', 'Habis'].includes(p.status_stok);
      return {
        bulan: bulanKey, label: BULAN[i] + ' ' + tahun,
        kpi: { omzet: get('Omzet (penjualan kotor)'), hpp: get('HPP (harga pokok barang terjual)'), laba_kotor: get('Laba kotor'), potongan: get('Total potongan marketplace'), biaya: get('Total biaya usaha'), laba_bersih: get('LABA BERSIH'), margin: get('Margin laba bersih') },
        kontrol: { nilai_stok: sum(stok.map(p => p.nilai_stok)), menipis: stok.filter(low).length, mati: stok.filter(p => p.status_stok === 'Mati').length, belum_cair: belum, tertahan, tanpa_potongan: tanpa, utang, jumlah_produk: stok.length, jumlah_pesanan: orders.length },
        menipis: pick(stok.filter(low)), mati: pick(stok.filter(p => p.status_stok === 'Mati')), restock: pick(stok.filter(p => p.saran_restock > 0)),
        tren: { bulan: BULAN, omzet: lap.omzet, laba_bersih: lap.laba_bersih, tahun },
      };
    }

    // ---------------------------------------------------------------- CRUD
    const skuExists = s => db.produk.some(p => p.sku === s);
    function clean(e, b) {
      const d = {};
      for (const [c, t] of Object.entries(ENT[e].cols)) {
        if (!(c in b)) continue;
        let v = b[c];
        if (t === 'i') { v = Math.round(Number(v)); if (!Number.isFinite(v)) v = 0; } else v = String(v ?? '').trim();
        if (t === 'd' && !validDate(v)) bad(`Tanggal tidak valid (${c}).`);
        d[c] = v;
      }
      for (const c of ENT[e].req) if (d[c] === undefined || d[c] === '') bad(`Kolom '${c}' wajib diisi.`);
      if (e === 'produk') { d.sku = d.sku.toUpperCase(); if (d.hpp <= 0) bad('HPP wajib diisi dan lebih dari 0.'); }
      if (e === 'pesanan' || e === 'stok') {
        if (d.jumlah <= 0) bad('Jumlah harus lebih dari 0.');
        d.sku = d.sku.toUpperCase();
        if (!skuExists(d.sku)) bad(`SKU ${d.sku} belum ada di Produk.`);
      }
      if (e === 'pesanan') {
        if (!(d.status in statusMap())) bad(`Status '${d.status}' tidak dikenal (lihat Pengaturan).`);
        if (d.harga < 0) bad('Harga tidak boleh negatif.');
      }
      if (e === 'stok' && !['Masuk', 'Keluar'].includes(d.jenis)) bad('Jenis stok harus Masuk atau Keluar.');
      if (e === 'keuangan' && !JENIS_KEU.includes(d.jenis)) bad('Jenis keuangan tidak dikenal.');
      for (const c of ['nominal', 'komisi', 'layanan', 'ongkir', 'voucher', 'iklan']) if (d[c] !== undefined && d[c] < 0) bad(`${c} tidak boleh negatif.`);
      return d;
    }
    function upsertPotongan(no, b) {
      const v = {}; ['komisi', 'layanan', 'ongkir', 'voucher', 'iklan'].forEach(k => { v[k] = Math.max(0, Math.round(Number(b[k] || 0)) || 0); });
      const ex = db.potongan.find(r => r.no_pesanan === no);
      if (ex) Object.assign(ex, v); else insert('potongan', { no_pesanan: no, ...v });
    }

    function crudList(e, params) {
      const qs = String(params.q ?? '').trim(); const bulan = String(params.bulan ?? '');
      if (e === 'produk') {
        let rows = stokReport();
        if (qs !== '') rows = rows.filter(r => [r.sku, r.band, r.desain, r.ukuran, r.warna].join(' ').toLowerCase().includes(qs.toLowerCase()));
        return { rows, total: rows.length };
      }
      const cols = Object.keys(ENT[e].cols);
      let rows = db[e].slice();
      if (qs !== '') { const txt = Object.entries(ENT[e].cols).filter(([, t]) => t === 's').map(([c]) => c); rows = rows.filter(r => txt.some(c => String(r[c] ?? '').toLowerCase().includes(qs.toLowerCase()))); }
      if (bulan !== '' && cols.includes('tanggal')) rows = rows.filter(r => r.tanggal.slice(0, 7) === bulan);
      rows.sort(cols.includes('tanggal') ? (a, b) => (a.tanggal < b.tanggal ? 1 : a.tanggal > b.tanggal ? -1 : b.id - a.id) : (a, b) => b.id - a.id);
      const total = rows.length;
      rows = rows.slice(0, 500).map(r => ({ ...r }));
      if (e === 'pesanan') rows.forEach(r => { r.ada_potongan = db.potongan.filter(x => x.no_pesanan === r.no_pesanan).length; });
      const res = { rows, total };
      if (e === 'keuangan') { const s = {}; db.keuangan.forEach(r => { s[r.jenis] = (s[r.jenis] || 0) + r.nominal; }); res.ringkasan = { modal: s['Modal masuk'] || 0, prive: s['Prive'] || 0, utang: (s['Utang supplier baru'] || 0) - (s['Bayar utang supplier'] || 0) }; }
      return res;
    }

    function crudWrite(e, method, id, body) {
      const pk = ENT[e].pk;
      const find = () => db[e].find(r => String(r[pk]) === String(id));
      if (method === 'DELETE') {
        if (e === 'produk' && (db.pesanan.some(r => r.sku === id) || db.stok.some(r => r.sku === id))) bad('SKU ini sudah dipakai di pesanan/stok, tidak bisa dihapus.');
        db[e] = db[e].filter(r => String(r[pk]) !== String(id));
        return { ok: true };
      }
      const d = clean(e, body);
      if (method === 'POST') {
        if (e === 'pesanan' && !d.hpp_satuan) d.hpp_satuan = db.produk.find(p => p.sku === d.sku).hpp;
        if (e === 'produk' && skuExists(d.sku)) bad('SKU sudah ada.');
        if (e === 'pesanan' && db.pesanan.some(r => r.no_pesanan === d.no_pesanan && r.sku === d.sku)) bad('Baris pesanan dengan No. Pesanan dan SKU yang sama sudah ada.');
        if (e === 'potongan' && db.potongan.some(r => r.no_pesanan === d.no_pesanan)) bad('Potongan untuk pesanan ini sudah ada. Edit baris yang ada.');
        if (e === 'produk') db.produk.push({ band: '', desain: '', ukuran: '', warna: '', harga_jual: 0, stok_awal: 0, ...d });
        else insert(e, { ...(e === 'pesanan' ? { hpp_satuan: 0 } : {}), ...d });
        if (e === 'pesanan' && body.potongan && typeof body.potongan === 'object') {
          if (sum(Object.values(body.potongan).map(Number)) > 0) upsertPotongan(d.no_pesanan, body.potongan);
        }
        return { ok: true };
      }
      const row = find();
      if (e === 'produk') {
        if (!row) bad('SKU tidak ditemukan.');
        delete d.sku;
        if (row.hpp !== d.hpp) insert('riwayat_hpp', { tanggal: getToday(), sku: id, hpp_lama: row.hpp, hpp_baru: d.hpp });
      }
      if (e === 'pesanan' && !d.hpp_satuan) delete d.hpp_satuan;
      if (!row) return { ok: true };
      if (e === 'pesanan' && db.pesanan.some(r => r !== row && r.no_pesanan === (d.no_pesanan ?? row.no_pesanan) && r.sku === (d.sku ?? row.sku))) bad('Kesalahan server: UNIQUE constraint failed: pesanan.no_pesanan, pesanan.sku');
      if (e === 'potongan' && d.no_pesanan && db.potongan.some(r => r !== row && r.no_pesanan === d.no_pesanan)) bad('Kesalahan server: UNIQUE constraint failed: potongan.no_pesanan');
      Object.assign(row, d);
      return { ok: true };
    }

    function doImport(b) {
      const mp = String(b.marketplace ?? '').trim();
      if (mp === '') bad('Pilih marketplace.');
      const rows = b.rows;
      if (!Array.isArray(rows) || !rows.length) bad('Tidak ada baris untuk diimpor.');
      const st = statusMap();
      let baru = 0, upd = 0, potN = 0; const skuHilang = new Set(); const gagal = []; const seenPot = new Set();
      rows.forEach((r, i) => {
        const no = String(r.no_pesanan ?? '').trim(), sku = String(r.sku ?? '').trim().toUpperCase(), tgl = String(r.tanggal ?? '');
        const jml = Math.round(Number(r.jumlah || 0)), hrg = Math.round(Number(r.harga || 0)), sts = String(r.status ?? ''), baris = i + 1;
        if (no === '' || sku === '') { gagal.push(`Baris ${baris}: No. Pesanan/SKU kosong`); return; }
        if (!validDate(tgl)) { gagal.push(`Baris ${baris} (${no}): tanggal tidak terbaca`); return; }
        if (!(jml > 0)) { gagal.push(`Baris ${baris} (${no}): jumlah tidak valid`); return; }
        if (!(sts in st)) { gagal.push(`Baris ${baris} (${no}): status '${sts}' tidak dikenal`); return; }
        const pr = db.produk.find(p => p.sku === sku);
        if (!pr) { skuHilang.add(sku); return; }
        const ex = db.pesanan.find(p => p.no_pesanan === no && p.sku === sku);
        if (ex) { Object.assign(ex, { tanggal: tgl, marketplace: mp, jumlah: jml, harga: hrg, status: sts }); upd++; }
        else { insert('pesanan', { no_pesanan: no, tanggal: tgl, marketplace: mp, sku, jumlah: jml, harga: hrg, status: sts, hpp_satuan: pr.hpp }); baru++; }
        if (!seenPot.has(no)) {
          seenPot.add(no);
          if (['komisi', 'layanan', 'ongkir', 'voucher', 'iklan'].some(k => r[k])) { upsertPotongan(no, r); potN++; }
        }
      });
      return { baru, diperbarui: upd, potongan: potN, sku_hilang: [...skuHilang], gagal: gagal.slice(0, 50), jumlah_gagal: gagal.length };
    }

    // ---------------------------------------------------------------- data contoh
    function seedDemo() {
      if (db.produk.length > 0) bad('Data produk sudah ada. Kosongkan semua data dulu bila ingin memuat contoh.');
      let a = 7;
      const rnd = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
      const ri = (x, y) => x + Math.floor(rnd() * (y - x + 1));
      const today = getToday(); const dd = ago => addDays(today, -ago);
      const prods = [['MET-MP-M', 'Metallica', 'Master of Puppets', 'M', 149000, 65000, 20, 3], ['MET-MP-L', 'Metallica', 'Master of Puppets', 'L', 149000, 65000, 25, 4], ['MET-MP-XL', 'Metallica', 'Master of Puppets', 'XL', 149000, 65000, 15, 2],
        ['NIR-SM-M', 'Nirvana', 'Smiley Logo', 'M', 139000, 60000, 15, 3], ['NIR-SM-L', 'Nirvana', 'Smiley Logo', 'L', 139000, 60000, 20, 3], ['LP-HT-L', 'Linkin Park', 'Hybrid Theory', 'L', 145000, 62000, 10, 3],
        ['LP-HT-XL', 'Linkin Park', 'Hybrid Theory', 'XL', 145000, 62000, 10, 2], ['SLP-IW-L', 'Slipknot', 'Iowa', 'L', 155000, 70000, 8, 1], ['IM-ED-M', 'Iron Maiden', 'Eddie Trooper', 'M', 149000, 66000, 12, 2], ['IM-ED-L', 'Iron Maiden', 'Eddie Trooper', 'L', 149000, 66000, 12, 2]];
      prods.forEach(p => db.produk.push({ sku: p[0], band: p[1], desain: p[2], ukuran: p[3], warna: 'Hitam', harga_jual: p[4], hpp: p[5], stok_awal: p[6] }));
      const mps = ['Shopee', 'Shopee', 'Shopee', 'Shopee', 'Shopee', 'Shopee', 'Tokopedia', 'Tokopedia', 'TikTok Shop', 'TikTok Shop'];
      const codes = { Shopee: 'SHP', Tokopedia: 'TKP', 'TikTok Shop': 'TTS' };
      let n = 0; const cairBulan = {};
      insert('pesanan', { no_pesanan: 'SHP-' + dd(75).replace(/-/g, '') + '-000', tanggal: dd(75), marketplace: 'Shopee', sku: 'IM-ED-L', jumlah: 2, harga: 149000, status: 'Selesai', hpp_satuan: 66000 });
      for (let ago = 74; ago >= 1; ago--) {
        const cnt = [0, 1, 1, 1, 2][ri(0, 4)];
        for (let k = 0; k < cnt; k++) {
          n++;
          const mp = mps[ri(0, 9)];
          const no = `${codes[mp]}-${dd(ago).replace(/-/g, '')}-${String(n).padStart(3, '0')}`;
          let stt = ago > 7 ? 'Selesai' : (ago > 3 ? 'Dikirim' : 'Diproses');
          const rr = ri(0, 99);
          if (rr < 5) stt = 'Batal'; else if (rr < 8 && ago > 7) stt = 'Retur';
          let omzet = 0; const used = [];
          const nl = ri(0, 99) < 12 ? 2 : 1;
          for (let l = 0; l < nl; l++) {
            const cand = prods.filter(p => !used.includes(p[0]) && p[0] !== 'IM-ED-L');
            let x = ri(1, sum(cand.map(c => c[7]))); let p = cand[0];
            for (const c of cand) { x -= c[7]; if (x <= 0) { p = c; break; } }
            used.push(p[0]);
            const q = [1, 1, 1, 2][ri(0, 3)]; const hrg = p[4] - [0, 0, 5000, 10000][ri(0, 3)];
            omzet += q * hrg;
            insert('pesanan', { no_pesanan: no, tanggal: dd(ago), marketplace: mp, sku: p[0], jumlah: q, harga: hrg, status: stt, hpp_satuan: p[5] });
          }
          const kom = Math.round(omzet * 0.08 / 100) * 100, lay = Math.round(omzet * 0.04 / 100) * 100;
          const ong = [9000, 12000, 15000][ri(0, 2)], vou = [0, 0, 3000, 5000][ri(0, 3)], ikl = [0, 1500, 2500][ri(0, 2)];
          insert('potongan', { no_pesanan: no, komisi: kom, layanan: lay, ongkir: ong, voucher: vou, iklan: ikl });
          if (stt === 'Selesai' && ago > 12 && n % 17 !== 5) {
            const amt = omzet - (kom + lay + ong + vou + ikl) - (n % 13 === 4 ? 5000 : 0);
            const tc = dd(ago - 7);
            insert('pencairan', { tanggal: tc, marketplace: mp, no_pesanan: no, nominal: amt });
            cairBulan[tc.slice(0, 7)] = (cairBulan[tc.slice(0, 7)] || 0) + amt;
          }
        }
      }
      const t0 = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 2, 1)); const prev = `${t0.getUTCFullYear()}-${pad(t0.getUTCMonth() + 1)}`;
      if (cairBulan[prev] !== undefined) db.mutasi[prev] = cairBulan[prev] + 3000;
      const K = ['Bahan baku / blanko', 'Sablon / produksi', 'Kemasan', 'Iklan (di luar potongan marketplace)', 'Operasional'];
      for (const back of [2, 1, 0]) {
        const base = new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1 - back, 1));
        const b0 = `${base.getUTCFullYear()}-${pad(base.getUTCMonth() + 1)}-01`;
        for (const b of [[2, 0, 1800000, 'Blanko kaos'], [3, 1, 1000000, 'Ongkos sablon'], [15, 2, 250000, 'Polybag & lakban'], [20, 3, 400000, 'Iklan toko'], [28, 4, 300000, 'Listrik & internet']]) {
          const tgl = addDays(b0, b[0] - 1);
          if (tgl <= today) insert('biaya', { tanggal: tgl, kategori: K[b[1]], nominal: b[2], catatan: b[3], bukti: '' });
        }
      }
      [[40, 'MET-MP-L', 30, 'Produksi', 'Batch sablon 2'], [30, 'NIR-SM-M', 20, 'Produksi', 'Batch sablon 2'], [20, 'LP-HT-L', 15, 'Pembelian supplier', 'Supplier Bandung']]
        .forEach(s => insert('stok', { tanggal: dd(s[0]), sku: s[1], jenis: 'Masuk', alasan: s[3], jumlah: s[2], catatan: s[4] }));
      [[100, 'Modal masuk', 15000000, 'Modal awal'], [30, 'Utang supplier baru', 1500000, 'Supplier Bandung'], [10, 'Bayar utang supplier', 500000, 'Cicilan 1'], [35, 'Prive', 1000000, 'Ambil pribadi']]
        .forEach(k => insert('keuangan', { tanggal: dd(k[0]), jenis: k[1], nominal: k[2], catatan: k[3] }));
    }

    // ---------------------------------------------------------------- router
    function handle(a, method, params, body) {
      try {
        let out;
        switch (a) {
          case 'meta': out = { settings: cfg(), produk: [...db.produk].sort((x, y) => x.sku < y.sku ? -1 : 1).map(p => ({ sku: p.sku, band: p.band, desain: p.desain, ukuran: p.ukuran })), jenis_keuangan: JENIS_KEU, bulan: BULAN, today: getToday() }; break;
          case 'settings': if (method === 'POST') saveCfg(body); out = { ok: true }; break;
          case 'crud': { const e = String(params.e ?? ''); if (!ENT[e]) bad('Entitas tidak dikenal.'); out = method === 'GET' ? crudList(e, params) : crudWrite(e, method, String(params.id ?? ''), body); break; }
          case 'ringkasan': out = ringkasan(String(params.bulan ?? getToday().slice(0, 7))); break;
          case 'bulanan': out = laporanBulanan(+(params.tahun ?? getToday().slice(0, 4)), String(params.mp ?? 'Semua')); break;
          case 'labaproduk': out = labaProduk(); break;
          case 'rekon': out = rekon(+(params.tahun ?? getToday().slice(0, 4))); break;
          case 'mutasi': {
            const bk = String(body.bulan ?? '');
            if (!/^\d{4}-\d{2}$/.test(bk)) bad('Bulan tidak valid.');
            if (body.nominal === '' || body.nominal == null) delete db.mutasi[bk]; else db.mutasi[bk] = Math.round(Number(body.nominal));
            out = { ok: true }; break;
          }
          case 'import': out = doImport(body); break;
          case 'seed': seedDemo(); out = { ok: true }; break;
          case 'reset':
            if ((body.konfirmasi ?? '') !== 'HAPUS') bad('Ketik HAPUS untuk konfirmasi.');
            TABLES.forEach(t => { db[t] = []; }); db.mutasi = {};
            out = { ok: true }; break;
          default: bad('Aksi tidak dikenal.');
        }
        if (method !== 'GET') save();
        return { status: 200, json: out };
      } catch (x) {
        if (x instanceof Bad) return { status: 422, json: { error: x.message } };
        return { status: 500, json: { error: 'Kesalahan server: ' + x.message } };
      }
    }
    return { handle, getDb: () => db, setDb: d => { db = d; }, seed: seedDemo, save };
  }

  root.BajuApi = { createApi, emptyDb };

  // ------------------------------------------------------------------ pemasangan di browser
  if (typeof window === 'undefined' || !window.document) return;
  const KEY = 'baju-demo-v1';
  let mem = null;
  const store = {
    load() { try { const s = localStorage.getItem(KEY); return s ? JSON.parse(s) : mem; } catch (e) { return mem; } },
    save(db) { mem = db; try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { /* penyimpanan penuh/diblokir: tetap di memori */ } },
  };
  const api = createApi(store);
  if (!api.getDb().produk.length && !(function () { try { return localStorage.getItem(KEY); } catch (e) { return null; } })()) { api.seed(); api.save(); }

  const realFetch = window.fetch.bind(window);
  window.fetch = async function (input, init) {
    const href = typeof input === 'string' ? input : (input instanceof URL ? input.href : input.url);
    const url = new URL(href, window.location.href);
    if (!/\/api\.php$/.test(url.pathname)) return realFetch(input, init);
    const params = Object.fromEntries(url.searchParams);
    let body = {}; try { body = init && init.body ? JSON.parse(init.body) : {}; } catch (e) { body = {}; }
    const r = api.handle(params.a, (init && init.method) || 'GET', params, body);
    return new Response(JSON.stringify(r.json), { status: r.status, headers: { 'Content-Type': 'application/json' } });
  };

  document.addEventListener('click', e => {
    const a = e.target.closest && e.target.closest('a[href*="a=backup"]');
    if (!a) return;
    e.preventDefault();
    const l = document.createElement('a');
    l.href = URL.createObjectURL(new Blob([JSON.stringify(api.getDb(), null, 1)], { type: 'application/json' }));
    l.download = 'backup-demo-keuangan.json';
    l.click();
  }, true);

  if (window === window.top) {
    document.addEventListener('DOMContentLoaded', () => {
      const bar = document.createElement('div');
      bar.style.cssText = 'position:fixed;left:232px;bottom:10px;z-index:60;background:#fff8e1;border:1px solid #f0c36d;color:#6b4a00;border-radius:8px;padding:6px 10px;font:12px Arial;box-shadow:0 2px 8px rgba(0,0,0,.15)';
      bar.innerHTML = 'MODE DEMO: data hanya tersimpan di browser ini. <button style="margin-left:6px;cursor:pointer" id="demoReset">Reset demo</button>';
      document.body.appendChild(bar);
      bar.querySelector('#demoReset').onclick = () => { if (confirm('Kembalikan data demo ke kondisi awal?')) { try { localStorage.removeItem(KEY); } catch (e) { /* abaikan */ } location.reload(); } };
      if (/toko\.html/.test(location.pathname) || window.matchMedia('(max-width:860px)').matches) bar.style.left = '10px';
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
