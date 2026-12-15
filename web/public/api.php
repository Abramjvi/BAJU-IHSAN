<?php
declare(strict_types=1);
date_default_timezone_set('Asia/Jakarta');

$DB_FILE = __DIR__ . '/../data/keuangan.sqlite';
if (!is_dir(dirname($DB_FILE))) mkdir(dirname($DB_FILE), 0777, true);

if (($_GET['a'] ?? '') === 'backup') {
    if (!is_file($DB_FILE)) { http_response_code(404); exit('Belum ada data'); }
    header('Content-Type: application/octet-stream');
    header('Content-Disposition: attachment; filename="backup-keuangan-' . date('Ymd-His') . '.sqlite"');
    readfile($DB_FILE);
    exit;
}

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

$pdo = new PDO('sqlite:' . $DB_FILE, null, null, [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
]);
$pdo->exec(<<<'SQL'
CREATE TABLE IF NOT EXISTS produk(sku TEXT PRIMARY KEY, band TEXT NOT NULL DEFAULT '', desain TEXT NOT NULL DEFAULT '', ukuran TEXT NOT NULL DEFAULT '', warna TEXT NOT NULL DEFAULT '', harga_jual INTEGER NOT NULL DEFAULT 0, hpp INTEGER NOT NULL DEFAULT 0, stok_awal INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS pesanan(id INTEGER PRIMARY KEY AUTOINCREMENT, no_pesanan TEXT NOT NULL, tanggal TEXT NOT NULL, marketplace TEXT NOT NULL, sku TEXT NOT NULL, jumlah INTEGER NOT NULL, harga INTEGER NOT NULL, status TEXT NOT NULL, hpp_satuan INTEGER NOT NULL DEFAULT 0, UNIQUE(no_pesanan, sku));
CREATE INDEX IF NOT EXISTS ix_pesanan_tgl ON pesanan(tanggal);
CREATE TABLE IF NOT EXISTS potongan(id INTEGER PRIMARY KEY AUTOINCREMENT, no_pesanan TEXT NOT NULL UNIQUE, komisi INTEGER NOT NULL DEFAULT 0, layanan INTEGER NOT NULL DEFAULT 0, ongkir INTEGER NOT NULL DEFAULT 0, voucher INTEGER NOT NULL DEFAULT 0, iklan INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS pencairan(id INTEGER PRIMARY KEY AUTOINCREMENT, tanggal TEXT NOT NULL, marketplace TEXT NOT NULL DEFAULT '', no_pesanan TEXT NOT NULL DEFAULT '', nominal INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS ix_pencairan_no ON pencairan(no_pesanan);
CREATE TABLE IF NOT EXISTS biaya(id INTEGER PRIMARY KEY AUTOINCREMENT, tanggal TEXT NOT NULL, kategori TEXT NOT NULL, nominal INTEGER NOT NULL DEFAULT 0, catatan TEXT NOT NULL DEFAULT '', bukti TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS stok(id INTEGER PRIMARY KEY AUTOINCREMENT, tanggal TEXT NOT NULL, sku TEXT NOT NULL, jenis TEXT NOT NULL, alasan TEXT NOT NULL DEFAULT '', jumlah INTEGER NOT NULL, catatan TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS keuangan(id INTEGER PRIMARY KEY AUTOINCREMENT, tanggal TEXT NOT NULL, jenis TEXT NOT NULL, nominal INTEGER NOT NULL DEFAULT 0, catatan TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS riwayat_hpp(id INTEGER PRIMARY KEY AUTOINCREMENT, tanggal TEXT NOT NULL, sku TEXT NOT NULL, hpp_lama INTEGER NOT NULL, hpp_baru INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS mutasi(bulan TEXT PRIMARY KEY, nominal INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS setting(k TEXT PRIMARY KEY, v TEXT NOT NULL);
SQL);

const JENIS_KEU = ['Modal masuk', 'Prive', 'Utang supplier baru', 'Bayar utang supplier'];
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function q(string $sql, array $p = []): array
{
    global $pdo;
    $st = $pdo->prepare($sql);
    $st->execute($p);
    return $st->fetchAll();
}
function ex(string $sql, array $p = []): int
{
    global $pdo;
    $st = $pdo->prepare($sql);
    $st->execute($p);
    return $st->rowCount();
}
function bad(string $m): never
{
    throw new InvalidArgumentException($m);
}

// ------------------------------------------------------------------ pengaturan
function cfg(): array
{
    static $c = null;
    if ($c !== null) return $c;
    $def = [
        'nama_usaha' => 'Usaha Baju Band',
        'batas_menipis' => 5, 'hari_mati' => 60, 'lead_time' => 14, 'cadangan' => 30, 'periode' => 30, 'toleransi' => 100,
        'marketplaces' => ['Shopee', 'Tokopedia', 'TikTok Shop', 'Lazada', 'Lainnya'],
        'status' => [
            ['nama' => 'Selesai', 'hitung' => true, 'stok' => true], ['nama' => 'Dikirim', 'hitung' => true, 'stok' => true],
            ['nama' => 'Diproses', 'hitung' => false, 'stok' => true], ['nama' => 'Batal', 'hitung' => false, 'stok' => false],
            ['nama' => 'Retur', 'hitung' => false, 'stok' => true],
        ],
        'kategori' => [
            ['nama' => 'Bahan baku / blanko', 'lr' => false], ['nama' => 'Sablon / produksi', 'lr' => false],
            ['nama' => 'Pembelian dari supplier', 'lr' => false], ['nama' => 'Ongkir (di luar potongan marketplace)', 'lr' => true],
            ['nama' => 'Iklan (di luar potongan marketplace)', 'lr' => true], ['nama' => 'Kemasan', 'lr' => true],
            ['nama' => 'Operasional', 'lr' => true], ['nama' => 'Lainnya', 'lr' => true],
        ],
        'alasan_stok' => ['Produksi', 'Pembelian supplier', 'Retur', 'Rusak', 'Hilang', 'Sampel / hadiah', 'Koreksi opname'],
        'import_map' => new stdClass(),
    ];
    foreach (q('SELECT k, v FROM setting') as $r) {
        $def[$r['k']] = json_decode($r['v'], true);
    }
    return $c = $def;
}
function saveCfg(array $in): void
{
    $allowed = ['nama_usaha', 'batas_menipis', 'hari_mati', 'lead_time', 'cadangan', 'periode', 'toleransi', 'marketplaces', 'status', 'kategori', 'alasan_stok', 'import_map'];
    foreach ($in as $k => $v) {
        if (!in_array($k, $allowed, true)) continue;
        if (in_array($k, ['batas_menipis', 'hari_mati', 'lead_time', 'cadangan', 'periode', 'toleransi'], true)) $v = max(0, (int)$v);
        if ($k === 'periode' && $v < 1) $v = 30;
        if ($k === 'marketplaces') $v = array_values(array_filter(array_map('trim', (array)$v), 'strlen'));
        if ($k === 'status' || $k === 'kategori') {
            $v = array_values(array_filter((array)$v, fn($x) => trim((string)($x['nama'] ?? '')) !== ''));
            if (!$v) bad('Daftar ' . $k . ' tidak boleh kosong.');
        }
        ex('INSERT INTO setting(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v', [$k, json_encode($v, JSON_UNESCAPED_UNICODE)]);
    }
}
function statusMap(): array
{
    $m = [];
    foreach (cfg()['status'] as $s) $m[$s['nama']] = ['hitung' => !empty($s['hitung']), 'stok' => !empty($s['stok'])];
    return $m;
}

// ------------------------------------------------------------------ perhitungan inti
function buildOrders(): array
{
    static $cache = null;
    if ($cache !== null) return $cache;
    $st = statusMap();
    $pot = [];
    foreach (q('SELECT * FROM potongan') as $r) $pot[$r['no_pesanan']] = $r;
    $cair = [];
    foreach (q("SELECT no_pesanan, SUM(nominal) s FROM pencairan WHERE no_pesanan <> '' GROUP BY no_pesanan") as $r) $cair[$r['no_pesanan']] = (int)$r['s'];
    $tol = (int)cfg()['toleransi'];
    $o = [];
    foreach (q('SELECT p.*, pr.band, pr.desain, pr.ukuran FROM pesanan p LEFT JOIN produk pr ON pr.sku = p.sku ORDER BY p.tanggal, p.id') as $l) {
        $n = $l['no_pesanan'];
        $f = $st[$l['status']] ?? ['hitung' => false, 'stok' => false];
        $l['jumlah'] = (int)$l['jumlah'];
        $l['omzet'] = $l['jumlah'] * (int)$l['harga'];
        $l['hitung'] = $f['hitung'];
        $l['stokkeluar'] = $f['stok'];
        $l['hpp_total'] = $l['jumlah'] * (int)$l['hpp_satuan'];
        if (!isset($o[$n])) $o[$n] = ['no' => $n, 'tanggal' => $l['tanggal'], 'mp' => $l['marketplace'], 'hitung' => $f['hitung'], 'lines' => [], 'omzet' => 0, 'hpp' => 0];
        $o[$n]['lines'][] = $l;
        if ($l['hitung']) {
            $o[$n]['omzet'] += $l['omzet'];
            $o[$n]['hpp'] += $l['hpp_total'];
        }
    }
    foreach ($o as $n => &$x) {
        $p = $pot[$n] ?? null;
        $x['ada_potongan'] = $p !== null;
        $x['pot'] = [];
        foreach (['komisi', 'layanan', 'ongkir', 'voucher', 'iklan'] as $k) $x['pot'][$k] = (int)($p[$k] ?? 0);
        $x['pot_total'] = array_sum($x['pot']);
        $x['bersih'] = $x['hitung'] ? $x['omzet'] - $x['pot_total'] : 0;
        $x['laba'] = $x['hitung'] ? $x['bersih'] - $x['hpp'] : 0;
        foreach ($x['lines'] as &$l) {
            $l['alokasi'] = ($x['hitung'] && $l['hitung'] && $x['omzet'] > 0) ? $x['pot_total'] * $l['omzet'] / $x['omzet'] : 0;
            $l['laba'] = ($x['hitung'] && $l['hitung']) ? $l['omzet'] - $l['alokasi'] - $l['hpp_total'] : 0;
        }
        unset($l);
        $x['cair'] = $cair[$n] ?? 0;
        $x['selisih'] = $x['hitung'] ? $x['bersih'] - $x['cair'] : null;
        if (!$x['hitung']) $x['status_cair'] = '-';
        elseif ($x['cair'] == 0) $x['status_cair'] = 'Belum cair';
        elseif (abs($x['selisih']) <= $tol) $x['status_cair'] = 'Cair';
        else $x['status_cair'] = $x['selisih'] > 0 ? 'Kurang cair' : 'Lebih cair';
    }
    unset($x);
    return $cache = $o;
}

function stokReport(): array
{
    $c = cfg();
    $today = date('Y-m-d');
    $cut = date('Y-m-d', strtotime('-' . (int)$c['periode'] . ' days'));
    $mut = [];
    foreach (q('SELECT sku, jenis, SUM(jumlah) s FROM stok GROUP BY sku, jenis') as $r) $mut[$r['sku']][$r['jenis']] = (int)$r['s'];
    $agg = [];
    foreach (buildOrders() as $o) foreach ($o['lines'] as $l) {
        $a = &$agg[$l['sku']];
        $a ??= ['keluar' => 0, 'terjual' => 0, 'periode' => 0, 'last' => null, 'omzet' => 0, 'laba' => 0];
        if ($l['stokkeluar']) $a['keluar'] += $l['jumlah'];
        if ($l['hitung']) {
            $a['terjual'] += $l['jumlah'];
            if ($l['tanggal'] > $cut) $a['periode'] += $l['jumlah'];
            if ($a['last'] === null || $l['tanggal'] > $a['last']) $a['last'] = $l['tanggal'];
            $a['omzet'] += $l['omzet'];
            $a['laba'] += $l['laba'];
        }
        unset($a);
    }
    $out = [];
    foreach (q('SELECT * FROM produk ORDER BY sku') as $p) {
        $a = $agg[$p['sku']] ?? ['keluar' => 0, 'terjual' => 0, 'periode' => 0, 'last' => null, 'omzet' => 0, 'laba' => 0];
        $m = $mut[$p['sku']] ?? [];
        $sisa = (int)$p['stok_awal'] + ($m['Masuk'] ?? 0) - ($m['Keluar'] ?? 0) - $a['keluar'];
        $hari = $a['last'] ? (int)((strtotime($today) - strtotime($a['last'])) / 86400) : null;
        if ($sisa <= 0) $s = 'Habis';
        elseif ($sisa <= (int)$c['batas_menipis']) $s = 'Menipis';
        elseif ($hari === null) $s = 'Belum terjual';
        elseif ($hari >= (int)$c['hari_mati']) $s = 'Mati';
        else $s = 'Aman';
        $kec = $a['periode'] / max(1, (int)$c['periode']);
        $p += [
            'masuk' => $m['Masuk'] ?? 0, 'keluar_lain' => $m['Keluar'] ?? 0, 'keluar_pesanan' => $a['keluar'], 'sisa' => $sisa,
            'nilai_stok' => $sisa * (int)$p['hpp'], 'terjual' => $a['terjual'], 'terakhir' => $a['last'], 'hari_sejak' => $hari,
            'status_stok' => $s, 'kecepatan' => round($kec, 2),
            'saran_restock' => max(0, (int)ceil($kec * ((int)$c['lead_time'] + (int)$c['cadangan']) - $sisa)),
            'omzet' => $a['omzet'], 'laba' => round($a['laba']),
        ];
        $out[] = $p;
    }
    return $out;
}

function laporanBulanan(int $tahun, string $mp): array
{
    $m = [];
    for ($i = 1; $i <= 12; $i++) $m[$i] = ['omzet' => 0, 'hpp' => 0, 'komisi' => 0, 'layanan' => 0, 'ongkir' => 0, 'voucher' => 0, 'iklan' => 0];
    foreach (buildOrders() as $o) {
        if ((int)substr($o['tanggal'], 0, 4) !== $tahun || !$o['hitung']) continue;
        if ($mp !== 'Semua' && $o['mp'] !== $mp) continue;
        $i = (int)substr($o['tanggal'], 5, 2);
        $m[$i]['omzet'] += $o['omzet'];
        $m[$i]['hpp'] += $o['hpp'];
        foreach ($o['pot'] as $k => $v) $m[$i][$k] += $v;
    }
    $col = fn(string $k) => array_map(fn($i) => $m[$i][$k], range(1, 12));
    $sum = fn(array ...$arrs) => array_map(fn(...$v) => array_sum($v), ...$arrs);
    $sub = fn(array $a, array $b) => array_map(fn($x, $y) => $x - $y, $a, $b);
    $row = fn(string $label, array $v, string $kind = 'n', string $fmt = 'rp') => ['label' => $label, 'vals' => $v, 'total' => $fmt === 'pct' ? null : array_sum($v), 'kind' => $kind, 'fmt' => $fmt];
    $head = fn(string $label) => ['label' => $label, 'vals' => array_fill(0, 12, null), 'total' => null, 'kind' => 'head', 'fmt' => 'rp'];

    $omzet = $col('omzet');
    $hpp = $col('hpp');
    $kotor = $sub($omzet, $hpp);
    $potK = ['komisi' => 'Komisi', 'layanan' => 'Biaya layanan', 'ongkir' => 'Ongkir (ditanggung penjual)', 'voucher' => 'Voucher', 'iklan' => 'Biaya iklan marketplace'];
    $rows = [$row('Omzet (penjualan kotor)', $omzet, 'b'), $row('HPP (harga pokok barang terjual)', $hpp), $row('Laba kotor', $kotor, 'tot'), $head('Potongan marketplace')];
    foreach ($potK as $k => $lab) $rows[] = $row($lab, $col($k));
    $potTot = $sum(...array_map($col, array_keys($potK)));
    $rows[] = $row('Total potongan marketplace', $potTot, 'b');
    $lbPot = $sub($kotor, $potTot);
    $rows[] = $row('Laba setelah potongan marketplace', $lbPot, 'tot');
    $rows[] = $head("Biaya usaha (hanya kategori 'masuk laba rugi')");

    $bk = [];
    foreach (q("SELECT CAST(substr(tanggal,6,2) AS INTEGER) m, kategori, SUM(nominal) s FROM biaya WHERE substr(tanggal,1,4)=? GROUP BY 1,2", [(string)$tahun]) as $r) $bk[$r['kategori']][(int)$r['m']] = (int)$r['s'];
    $biayaLR = array_fill(0, 12, 0);
    $biayaAll = array_fill(0, 12, 0);
    $katNames = array_column(cfg()['kategori'], 'nama');
    foreach ($bk as $kn => $_) if (!in_array($kn, $katNames, true)) $katNames[] = $kn;
    $lrMap = [];
    foreach (cfg()['kategori'] as $k) $lrMap[$k['nama']] = !empty($k['lr']);
    foreach ($katNames as $kn) {
        $lr = $lrMap[$kn] ?? true;
        $v = array_map(fn($i) => $bk[$kn][$i] ?? 0, range(1, 12));
        foreach ($v as $i => $x) {
            $biayaAll[$i] += $x;
            if ($lr) $biayaLR[$i] += $x;
        }
        $rows[] = $row($kn . ($lr ? '' : ' (sudah di HPP)'), $lr ? $v : array_fill(0, 12, 0));
    }
    $rows[] = $row('Total biaya usaha', $biayaLR, 'b');
    $bersih = $sub($lbPot, $biayaLR);
    $rows[] = $row('LABA BERSIH', $bersih, 'tot');
    $rows[] = ['label' => 'Margin laba bersih', 'vals' => array_map(fn($b, $o) => $o > 0 ? $b / $o : null, $bersih, $omzet), 'total' => array_sum($omzet) > 0 ? array_sum($bersih) / array_sum($omzet) : null, 'kind' => 'n', 'fmt' => 'pct'];

    $cairQ = $mp === 'Semua'
        ? q("SELECT CAST(substr(tanggal,6,2) AS INTEGER) m, SUM(nominal) s FROM pencairan WHERE substr(tanggal,1,4)=? GROUP BY 1", [(string)$tahun])
        : q("SELECT CAST(substr(tanggal,6,2) AS INTEGER) m, SUM(nominal) s FROM pencairan WHERE substr(tanggal,1,4)=? AND marketplace=? GROUP BY 1", [(string)$tahun, $mp]);
    $cair = array_fill(0, 12, 0);
    foreach ($cairQ as $r) $cair[(int)$r['m'] - 1] = (int)$r['s'];
    $keu = [];
    foreach (q("SELECT CAST(substr(tanggal,6,2) AS INTEGER) m, jenis, SUM(nominal) s FROM keuangan WHERE substr(tanggal,1,4)=? GROUP BY 1,2", [(string)$tahun]) as $r) $keu[$r['jenis']][(int)$r['m'] - 1] = (int)$r['s'];
    $kv = fn(string $j) => array_map(fn($i) => $keu[$j][$i] ?? 0, range(0, 11));
    $modal = $kv('Modal masuk');
    $utangB = $kv('Utang supplier baru');
    $prive = $kv('Prive');
    $bayarU = $kv('Bayar utang supplier');
    $rows[] = $head('Arus kas (filter marketplace hanya berlaku untuk pencairan)');
    $rows[] = $row('Pencairan dana marketplace (masuk)', $cair);
    $rows[] = $row('Modal masuk', $modal);
    $rows[] = $row('Utang supplier baru (belum dibayar tunai)', $utangB);
    $rows[] = $row('Biaya usaha dibayar (semua kategori)', $biayaAll);
    $rows[] = $row('Prive (diambil pemilik)', $prive);
    $rows[] = $row('Bayar utang supplier', $bayarU);
    $kas = array_map(fn($i) => $cair[$i] + $modal[$i] + $utangB[$i] - $biayaAll[$i] - $prive[$i] - $bayarU[$i], range(0, 11));
    $rows[] = $row('ARUS KAS BERSIH', $kas, 'tot');
    return ['tahun' => $tahun, 'marketplace' => $mp, 'bulan' => BULAN, 'rows' => $rows, 'omzet' => $omzet, 'laba_bersih' => $bersih];
}

function labaProduk(): array
{
    $stok = stokReport();
    $grp = function (string $key) use ($stok) {
        $g = [];
        foreach ($stok as $p) {
            $k = $p[$key];
            if ($k === '') continue;
            $g[$k] ??= ['nama' => $k, 'band' => $p['band'], 'unit' => 0, 'omzet' => 0, 'laba' => 0];
            $g[$k]['unit'] += $p['terjual'];
            $g[$k]['omzet'] += $p['omzet'];
            $g[$k]['laba'] += $p['laba'];
        }
        $g = array_values($g);
        usort($g, fn($a, $b) => $b['laba'] <=> $a['laba']);
        foreach ($g as &$x) $x['margin'] = $x['omzet'] > 0 ? $x['laba'] / $x['omzet'] : null;
        return $g;
    };
    $sku = array_map(fn($p) => ['nama' => $p['sku'], 'band' => $p['band'], 'desain' => $p['desain'], 'ukuran' => $p['ukuran'], 'unit' => $p['terjual'], 'omzet' => $p['omzet'], 'laba' => $p['laba'], 'margin' => $p['omzet'] > 0 ? $p['laba'] / $p['omzet'] : null], $stok);
    usort($sku, fn($a, $b) => $b['laba'] <=> $a['laba']);
    return ['desain' => $grp('desain'), 'band' => $grp('band'), 'ukuran' => $grp('ukuran'), 'sku' => $sku];
}

function rekon(int $tahun): array
{
    $bulan = [];
    for ($i = 1; $i <= 12; $i++) $bulan[$i] = ['bulan' => BULAN[$i - 1], 'key' => sprintf('%04d-%02d', $tahun, $i), 'bersih' => 0, 'cair' => 0, 'sistem' => 0, 'mutasi' => null];
    $masalah = [];
    foreach (buildOrders() as $o) {
        if (!$o['hitung']) continue;
        if ((int)substr($o['tanggal'], 0, 4) === $tahun) {
            $i = (int)substr($o['tanggal'], 5, 2);
            $bulan[$i]['bersih'] += $o['bersih'];
            $bulan[$i]['cair'] += $o['cair'];
        }
        if ($o['status_cair'] !== 'Cair') $masalah[] = ['no' => $o['no'], 'mp' => $o['mp'], 'tanggal' => $o['tanggal'], 'bersih' => $o['bersih'], 'cair' => $o['cair'], 'selisih' => $o['selisih'], 'status' => $o['status_cair'], 'ada_potongan' => $o['ada_potongan']];
    }
    foreach (q("SELECT CAST(substr(tanggal,6,2) AS INTEGER) m, SUM(nominal) s FROM pencairan WHERE substr(tanggal,1,4)=? GROUP BY 1", [(string)$tahun]) as $r) $bulan[(int)$r['m']]['sistem'] = (int)$r['s'];
    foreach (q('SELECT bulan, nominal FROM mutasi WHERE substr(bulan,1,4)=?', [(string)$tahun]) as $r) $bulan[(int)substr($r['bulan'], 5, 2)]['mutasi'] = (int)$r['nominal'];
    foreach ($bulan as &$b) {
        $b['tertahan'] = $b['bersih'] - $b['cair'];
        $b['selisih'] = $b['mutasi'] === null ? null : $b['mutasi'] - $b['sistem'];
        $b['pct'] = ($b['mutasi'] === null || $b['mutasi'] == 0) ? null : abs($b['selisih']) / $b['mutasi'];
        $b['status'] = $b['pct'] === null ? '' : ($b['pct'] < 0.02 ? 'OK' : 'Cek');
    }
    unset($b);
    usort($masalah, fn($a, $b) => strcmp($a['tanggal'], $b['tanggal']));
    return ['tahun' => $tahun, 'bulan' => array_values($bulan), 'masalah' => array_slice($masalah, 0, 300), 'total_masalah' => count($masalah)];
}

function ringkasan(string $bulanKey): array
{
    if (!preg_match('/^(\d{4})-(\d{2})$/', $bulanKey, $mm)) $bulanKey = date('Y-m');
    preg_match('/^(\d{4})-(\d{2})$/', $bulanKey, $mm);
    $tahun = (int)$mm[1];
    $i = (int)$mm[2] - 1;
    $lap = laporanBulanan($tahun, 'Semua');
    $get = function (string $label) use ($lap, $i) {
        foreach ($lap['rows'] as $r) if ($r['label'] === $label) return $r['vals'][$i];
        return 0;
    };
    $stok = stokReport();
    $pick = fn(array $a) => array_slice(array_values($a), 0, 10);
    $orders = buildOrders();
    $belum = 0;
    $tertahan = 0;
    $tanpaPot = 0;
    foreach ($orders as $o) {
        if (!$o['hitung']) continue;
        if ($o['status_cair'] !== 'Cair') $belum++;
        if (in_array($o['status_cair'], ['Belum cair', 'Kurang cair'], true)) $tertahan += $o['selisih'];
        if (!$o['ada_potongan']) $tanpaPot++;
    }
    return [
        'bulan' => $bulanKey, 'label' => BULAN[$i] . ' ' . $tahun,
        'kpi' => [
            'omzet' => $get('Omzet (penjualan kotor)'), 'hpp' => $get('HPP (harga pokok barang terjual)'), 'laba_kotor' => $get('Laba kotor'),
            'potongan' => $get('Total potongan marketplace'), 'biaya' => $get('Total biaya usaha'), 'laba_bersih' => $get('LABA BERSIH'), 'margin' => $get('Margin laba bersih'),
        ],
        'kontrol' => [
            'nilai_stok' => array_sum(array_column($stok, 'nilai_stok')),
            'menipis' => count(array_filter($stok, fn($p) => in_array($p['status_stok'], ['Menipis', 'Habis'], true))),
            'mati' => count(array_filter($stok, fn($p) => $p['status_stok'] === 'Mati')),
            'belum_cair' => $belum, 'tertahan' => $tertahan, 'tanpa_potongan' => $tanpaPot,
            'utang' => (int)(q("SELECT COALESCE(SUM(CASE jenis WHEN 'Utang supplier baru' THEN nominal WHEN 'Bayar utang supplier' THEN -nominal ELSE 0 END),0) s FROM keuangan")[0]['s']),
            'jumlah_produk' => count($stok), 'jumlah_pesanan' => count($orders),
        ],
        'menipis' => $pick(array_filter($stok, fn($p) => in_array($p['status_stok'], ['Menipis', 'Habis'], true))),
        'mati' => $pick(array_filter($stok, fn($p) => $p['status_stok'] === 'Mati')),
        'restock' => $pick(array_filter($stok, fn($p) => $p['saran_restock'] > 0)),
        'tren' => ['bulan' => BULAN, 'omzet' => $lap['omzet'], 'laba_bersih' => $lap['laba_bersih'], 'tahun' => $tahun],
    ];
}

// ------------------------------------------------------------------ CRUD
$ENT = [
    'produk' => ['pk' => 'sku', 'cols' => ['sku' => 's', 'band' => 's', 'desain' => 's', 'ukuran' => 's', 'warna' => 's', 'harga_jual' => 'i', 'hpp' => 'i', 'stok_awal' => 'i'], 'req' => ['sku', 'desain', 'hpp']],
    'pesanan' => ['pk' => 'id', 'cols' => ['no_pesanan' => 's', 'tanggal' => 'd', 'marketplace' => 's', 'sku' => 's', 'jumlah' => 'i', 'harga' => 'i', 'status' => 's', 'hpp_satuan' => 'i'], 'req' => ['no_pesanan', 'tanggal', 'marketplace', 'sku', 'jumlah', 'harga', 'status']],
    'potongan' => ['pk' => 'id', 'cols' => ['no_pesanan' => 's', 'komisi' => 'i', 'layanan' => 'i', 'ongkir' => 'i', 'voucher' => 'i', 'iklan' => 'i'], 'req' => ['no_pesanan']],
    'pencairan' => ['pk' => 'id', 'cols' => ['tanggal' => 'd', 'marketplace' => 's', 'no_pesanan' => 's', 'nominal' => 'i'], 'req' => ['tanggal', 'nominal']],
    'biaya' => ['pk' => 'id', 'cols' => ['tanggal' => 'd', 'kategori' => 's', 'nominal' => 'i', 'catatan' => 's', 'bukti' => 's'], 'req' => ['tanggal', 'kategori', 'nominal']],
    'stok' => ['pk' => 'id', 'cols' => ['tanggal' => 'd', 'sku' => 's', 'jenis' => 's', 'alasan' => 's', 'jumlah' => 'i', 'catatan' => 's'], 'req' => ['tanggal', 'sku', 'jenis', 'jumlah']],
    'keuangan' => ['pk' => 'id', 'cols' => ['tanggal' => 'd', 'jenis' => 's', 'nominal' => 'i', 'catatan' => 's'], 'req' => ['tanggal', 'jenis', 'nominal']],
];

function skuExists(string $sku): bool
{
    return (bool)q('SELECT 1 FROM produk WHERE sku=?', [$sku]);
}
function validDate(string $d): bool
{
    return (bool)preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && checkdate((int)substr($d, 5, 2), (int)substr($d, 8, 2), (int)substr($d, 0, 4));
}
function clean(string $e, array $b): array
{
    global $ENT;
    $d = [];
    foreach ($ENT[$e]['cols'] as $c => $t) {
        if (!array_key_exists($c, $b)) continue;
        $v = $b[$c];
        if ($t === 'i') $v = (int)round((float)$v);
        else $v = trim((string)$v);
        if ($t === 'd' && !validDate($v)) bad("Tanggal tidak valid ($c).");
        $d[$c] = $v;
    }
    foreach ($ENT[$e]['req'] as $c) if (!isset($d[$c]) || $d[$c] === '') bad("Kolom '$c' wajib diisi.");
    if ($e === 'produk') {
        $d['sku'] = strtoupper($d['sku']);
        if ($d['hpp'] <= 0) bad('HPP wajib diisi dan lebih dari 0.');
    }
    if (in_array($e, ['pesanan', 'stok'], true)) {
        if ($d['jumlah'] <= 0) bad('Jumlah harus lebih dari 0.');
        $d['sku'] = strtoupper($d['sku']);
        if (!skuExists($d['sku'])) bad("SKU {$d['sku']} belum ada di Produk.");
    }
    if ($e === 'pesanan') {
        if (!isset(statusMap()[$d['status']])) bad("Status '{$d['status']}' tidak dikenal (lihat Pengaturan).");
        if ($d['harga'] < 0) bad('Harga tidak boleh negatif.');
    }
    if ($e === 'stok' && !in_array($d['jenis'], ['Masuk', 'Keluar'], true)) bad('Jenis stok harus Masuk atau Keluar.');
    if ($e === 'keuangan' && !in_array($d['jenis'], JENIS_KEU, true)) bad('Jenis keuangan tidak dikenal.');
    foreach (['nominal', 'komisi', 'layanan', 'ongkir', 'voucher', 'iklan'] as $c) if (isset($d[$c]) && $d[$c] < 0) bad("$c tidak boleh negatif.");
    return $d;
}
function upsertPotongan(string $no, array $b): void
{
    $v = ['komisi' => 0, 'layanan' => 0, 'ongkir' => 0, 'voucher' => 0, 'iklan' => 0];
    foreach ($v as $k => $_) $v[$k] = max(0, (int)round((float)($b[$k] ?? 0)));
    ex('INSERT INTO potongan(no_pesanan,komisi,layanan,ongkir,voucher,iklan) VALUES(?,?,?,?,?,?) ON CONFLICT(no_pesanan) DO UPDATE SET komisi=excluded.komisi, layanan=excluded.layanan, ongkir=excluded.ongkir, voucher=excluded.voucher, iklan=excluded.iklan', [$no, $v['komisi'], $v['layanan'], $v['ongkir'], $v['voucher'], $v['iklan']]);
}

function crudList(string $e): array
{
    global $ENT;
    $qs = trim((string)($_GET['q'] ?? ''));
    $bulan = (string)($_GET['bulan'] ?? '');
    if ($e === 'produk') {
        $rows = stokReport();
        if ($qs !== '') $rows = array_values(array_filter($rows, fn($r) => stripos(implode(' ', [$r['sku'], $r['band'], $r['desain'], $r['ukuran'], $r['warna']]), $qs) !== false));
        return ['rows' => $rows, 'total' => count($rows)];
    }
    $cols = array_keys($ENT[$e]['cols']);
    $where = [];
    $p = [];
    if ($qs !== '') {
        $txt = array_keys(array_filter($ENT[$e]['cols'], fn($t) => $t === 's'));
        $where[] = '(' . implode(' OR ', array_map(fn($c) => "$c LIKE ?", $txt)) . ')';
        foreach ($txt as $_) $p[] = "%$qs%";
    }
    if ($bulan !== '' && in_array('tanggal', $cols, true)) {
        $where[] = 'substr(tanggal,1,7)=?';
        $p[] = $bulan;
    }
    $w = $where ? 'WHERE ' . implode(' AND ', $where) : '';
    $order = in_array('tanggal', $cols, true) ? 'tanggal DESC, id DESC' : 'id DESC';
    $extra = $e === 'pesanan' ? ', (SELECT COUNT(1) FROM potongan x WHERE x.no_pesanan = pesanan.no_pesanan) AS ada_potongan' : '';
    $total = (int)q("SELECT COUNT(*) c FROM $e $w", $p)[0]['c'];
    $rows = q("SELECT *$extra FROM $e $w ORDER BY $order LIMIT 500", $p);
    $res = ['rows' => $rows, 'total' => $total];
    if ($e === 'keuangan') {
        $s = [];
        foreach (q('SELECT jenis, SUM(nominal) s FROM keuangan GROUP BY jenis') as $r) $s[$r['jenis']] = (int)$r['s'];
        $res['ringkasan'] = ['modal' => $s['Modal masuk'] ?? 0, 'prive' => $s['Prive'] ?? 0, 'utang' => ($s['Utang supplier baru'] ?? 0) - ($s['Bayar utang supplier'] ?? 0)];
    }
    return $res;
}

function crudWrite(string $e, string $method, string $id, array $body): array
{
    global $ENT, $pdo;
    if (!isset($ENT[$e])) bad('Entitas tidak dikenal.');
    $pk = $ENT[$e]['pk'];
    if ($method === 'DELETE') {
        if ($e === 'produk') {
            if (q('SELECT 1 FROM pesanan WHERE sku=? UNION SELECT 1 FROM stok WHERE sku=?', [$id, $id])) bad('SKU ini sudah dipakai di pesanan/stok, tidak bisa dihapus.');
        }
        ex("DELETE FROM $e WHERE $pk=?", [$id]);
        return ['ok' => true];
    }
    $d = clean($e, $body);
    if ($method === 'POST') {
        if ($e === 'pesanan' && empty($d['hpp_satuan'])) $d['hpp_satuan'] = (int)q('SELECT hpp FROM produk WHERE sku=?', [$d['sku']])[0]['hpp'];
        if ($e === 'produk' && skuExists($d['sku'])) bad('SKU sudah ada.');
        if ($e === 'pesanan' && q('SELECT 1 FROM pesanan WHERE no_pesanan=? AND sku=?', [$d['no_pesanan'], $d['sku']])) bad('Baris pesanan dengan No. Pesanan dan SKU yang sama sudah ada.');
        if ($e === 'potongan' && q('SELECT 1 FROM potongan WHERE no_pesanan=?', [$d['no_pesanan']])) bad('Potongan untuk pesanan ini sudah ada. Edit baris yang ada.');
        $pdo->beginTransaction();
        try {
            $cols = array_keys($d);
            ex("INSERT INTO $e(" . implode(',', $cols) . ') VALUES(' . implode(',', array_fill(0, count($cols), '?')) . ')', array_values($d));
            if ($e === 'pesanan' && !empty($body['potongan']) && is_array($body['potongan'])) {
                $any = array_sum(array_map('floatval', $body['potongan'])) > 0;
                if ($any) upsertPotongan($d['no_pesanan'], $body['potongan']);
            }
            $pdo->commit();
        } catch (Throwable $x) {
            $pdo->rollBack();
            throw $x;
        }
        return ['ok' => true];
    }
    // PUT
    if ($e === 'produk') {
        $old = q('SELECT hpp FROM produk WHERE sku=?', [$id]);
        if (!$old) bad('SKU tidak ditemukan.');
        unset($d['sku']);
        if ((int)$old[0]['hpp'] !== $d['hpp']) ex('INSERT INTO riwayat_hpp(tanggal,sku,hpp_lama,hpp_baru) VALUES(?,?,?,?)', [date('Y-m-d'), $id, (int)$old[0]['hpp'], $d['hpp']]);
    }
    if ($e === 'pesanan' && empty($d['hpp_satuan'])) unset($d['hpp_satuan']);
    $set = implode(',', array_map(fn($c) => "$c=?", array_keys($d)));
    ex("UPDATE $e SET $set WHERE $pk=?", [...array_values($d), $id]);
    return ['ok' => true];
}

// ------------------------------------------------------------------ impor
function doImport(array $b): array
{
    global $pdo;
    $mp = trim((string)($b['marketplace'] ?? ''));
    if ($mp === '') bad('Pilih marketplace.');
    $rows = $b['rows'] ?? [];
    if (!is_array($rows) || !$rows) bad('Tidak ada baris untuk diimpor.');
    $st = statusMap();
    $baru = $upd = $potN = 0;
    $skuHilang = [];
    $gagal = [];
    $seenPot = [];
    $pdo->beginTransaction();
    try {
        foreach ($rows as $i => $r) {
            $no = trim((string)($r['no_pesanan'] ?? ''));
            $sku = strtoupper(trim((string)($r['sku'] ?? '')));
            $tgl = (string)($r['tanggal'] ?? '');
            $jml = (int)round((float)($r['jumlah'] ?? 0));
            $hrg = (int)round((float)($r['harga'] ?? 0));
            $sts = (string)($r['status'] ?? '');
            $baris = $i + 1;
            if ($no === '' || $sku === '') { $gagal[] = "Baris $baris: No. Pesanan/SKU kosong"; continue; }
            if (!validDate($tgl)) { $gagal[] = "Baris $baris ($no): tanggal tidak terbaca"; continue; }
            if ($jml <= 0) { $gagal[] = "Baris $baris ($no): jumlah tidak valid"; continue; }
            if (!isset($st[$sts])) { $gagal[] = "Baris $baris ($no): status '$sts' tidak dikenal"; continue; }
            $pr = q('SELECT hpp FROM produk WHERE sku=?', [$sku]);
            if (!$pr) { $skuHilang[$sku] = true; continue; }
            $ex = q('SELECT id FROM pesanan WHERE no_pesanan=? AND sku=?', [$no, $sku]);
            if ($ex) {
                ex('UPDATE pesanan SET tanggal=?, marketplace=?, jumlah=?, harga=?, status=? WHERE id=?', [$tgl, $mp, $jml, $hrg, $sts, $ex[0]['id']]);
                $upd++;
            } else {
                ex('INSERT INTO pesanan(no_pesanan,tanggal,marketplace,sku,jumlah,harga,status,hpp_satuan) VALUES(?,?,?,?,?,?,?,?)', [$no, $tgl, $mp, $sku, $jml, $hrg, $sts, (int)$pr[0]['hpp']]);
                $baru++;
            }
            if (!isset($seenPot[$no])) {
                $seenPot[$no] = true;
                $has = false;
                foreach (['komisi', 'layanan', 'ongkir', 'voucher', 'iklan'] as $k) if (!empty($r[$k])) $has = true;
                if ($has) { upsertPotongan($no, $r); $potN++; }
            }
        }
        $pdo->commit();
    } catch (Throwable $x) {
        $pdo->rollBack();
        throw $x;
    }
    return ['baru' => $baru, 'diperbarui' => $upd, 'potongan' => $potN, 'sku_hilang' => array_keys($skuHilang), 'gagal' => array_slice($gagal, 0, 50), 'jumlah_gagal' => count($gagal)];
}

// ------------------------------------------------------------------ data contoh
function seedDemo(): void
{
    global $pdo;
    if ((int)q('SELECT COUNT(*) c FROM produk')[0]['c'] > 0) bad('Data produk sudah ada. Kosongkan semua data dulu bila ingin memuat contoh.');
    mt_srand(7);
    $today = new DateTimeImmutable('today');
    $dd = fn(int $ago) => $today->modify("-$ago days")->format('Y-m-d');
    $prods = [['MET-MP-M', 'Metallica', 'Master of Puppets', 'M', 149000, 65000, 20, 3], ['MET-MP-L', 'Metallica', 'Master of Puppets', 'L', 149000, 65000, 25, 4], ['MET-MP-XL', 'Metallica', 'Master of Puppets', 'XL', 149000, 65000, 15, 2],
        ['NIR-SM-M', 'Nirvana', 'Smiley Logo', 'M', 139000, 60000, 15, 3], ['NIR-SM-L', 'Nirvana', 'Smiley Logo', 'L', 139000, 60000, 20, 3], ['LP-HT-L', 'Linkin Park', 'Hybrid Theory', 'L', 145000, 62000, 10, 3],
        ['LP-HT-XL', 'Linkin Park', 'Hybrid Theory', 'XL', 145000, 62000, 10, 2], ['SLP-IW-L', 'Slipknot', 'Iowa', 'L', 155000, 70000, 8, 1], ['IM-ED-M', 'Iron Maiden', 'Eddie Trooper', 'M', 149000, 66000, 12, 2], ['IM-ED-L', 'Iron Maiden', 'Eddie Trooper', 'L', 149000, 66000, 12, 2]];
    $pdo->beginTransaction();
    foreach ($prods as $p) ex("INSERT INTO produk VALUES(?,?,?,?,'Hitam',?,?,?)", [$p[0], $p[1], $p[2], $p[3], $p[4], $p[5], $p[6]]);
    $mps = ['Shopee', 'Shopee', 'Shopee', 'Shopee', 'Shopee', 'Shopee', 'Tokopedia', 'Tokopedia', 'TikTok Shop', 'TikTok Shop'];
    $codes = ['Shopee' => 'SHP', 'Tokopedia' => 'TKP', 'TikTok Shop' => 'TTS'];
    $n = 0;
    $cairPerBulan = [];
    ex("INSERT INTO pesanan(no_pesanan,tanggal,marketplace,sku,jumlah,harga,status,hpp_satuan) VALUES(?,?,?,?,?,?,?,?)", ['SHP-' . str_replace('-', '', $dd(75)) . '-000', $dd(75), 'Shopee', 'IM-ED-L', 2, 149000, 'Selesai', 66000]);
    for ($ago = 74; $ago >= 1; $ago--) {
        for ($k = 0, $cnt = [0, 1, 1, 1, 2][mt_rand(0, 4)]; $k < $cnt; $k++) {
            $n++;
            $mp = $mps[mt_rand(0, 9)];
            $no = $codes[$mp] . '-' . str_replace('-', '', $dd($ago)) . '-' . sprintf('%03d', $n);
            $stt = $ago > 7 ? 'Selesai' : ($ago > 3 ? 'Dikirim' : 'Diproses');
            $rr = mt_rand(0, 99);
            if ($rr < 5) $stt = 'Batal';
            elseif ($rr < 8 && $ago > 7) $stt = 'Retur';
            $omzet = 0;
            $used = [];
            for ($l = 0, $nl = mt_rand(0, 99) < 12 ? 2 : 1; $l < $nl; $l++) {
                $cand = array_values(array_filter($prods, fn($p) => !in_array($p[0], $used, true) && !($p[0] === 'IM-ED-L')));
                $wsum = array_sum(array_column($cand, 7));
                $x = mt_rand(1, $wsum);
                foreach ($cand as $c) { $x -= $c[7]; if ($x <= 0) { $p = $c; break; } }
                $used[] = $p[0];
                $q_ = [1, 1, 1, 2][mt_rand(0, 3)];
                $hrg = $p[4] - [0, 0, 5000, 10000][mt_rand(0, 3)];
                $omzet += $q_ * $hrg;
                ex('INSERT INTO pesanan(no_pesanan,tanggal,marketplace,sku,jumlah,harga,status,hpp_satuan) VALUES(?,?,?,?,?,?,?,?)', [$no, $dd($ago), $mp, $p[0], $q_, $hrg, $stt, $p[5]]);
            }
            $kom = (int)(round($omzet * 0.08 / 100) * 100);
            $lay = (int)(round($omzet * 0.04 / 100) * 100);
            $ong = [9000, 12000, 15000][mt_rand(0, 2)];
            $vou = [0, 0, 3000, 5000][mt_rand(0, 3)];
            $ikl = [0, 1500, 2500][mt_rand(0, 2)];
            ex('INSERT INTO potongan(no_pesanan,komisi,layanan,ongkir,voucher,iklan) VALUES(?,?,?,?,?,?)', [$no, $kom, $lay, $ong, $vou, $ikl]);
            if ($stt === 'Selesai' && $ago > 12 && $n % 17 !== 5) {
                $amt = $omzet - ($kom + $lay + $ong + $vou + $ikl) - ($n % 13 === 4 ? 5000 : 0);
                $tc = $dd($ago - 7);
                ex('INSERT INTO pencairan(tanggal,marketplace,no_pesanan,nominal) VALUES(?,?,?,?)', [$tc, $mp, $no, $amt]);
                $cairPerBulan[substr($tc, 0, 7)] = ($cairPerBulan[substr($tc, 0, 7)] ?? 0) + $amt;
            }
        }
    }
    $prev = $today->modify('first day of last month')->format('Y-m');
    if (isset($cairPerBulan[$prev])) ex('INSERT INTO mutasi VALUES(?,?)', [$prev, $cairPerBulan[$prev] + 3000]);
    $K = ['Bahan baku / blanko', 'Sablon / produksi', 'Kemasan', 'Iklan (di luar potongan marketplace)', 'Operasional'];
    foreach ([2, 1, 0] as $back) {
        $base = $today->modify("first day of -$back month");
        foreach ([[2, 0, 1800000, 'Blanko kaos'], [3, 1, 1000000, 'Ongkos sablon'], [15, 2, 250000, 'Polybag & lakban'], [20, 3, 400000, 'Iklan toko'], [28, 4, 300000, 'Listrik & internet']] as $b) {
            $tgl = $base->modify('+' . ($b[0] - 1) . ' days');
            if ($tgl <= $today) ex('INSERT INTO biaya(tanggal,kategori,nominal,catatan,bukti) VALUES(?,?,?,?,?)', [$tgl->format('Y-m-d'), $K[$b[1]], $b[2], $b[3], '']);
        }
    }
    foreach ([[40, 'MET-MP-L', 30, 'Produksi', 'Batch sablon 2'], [30, 'NIR-SM-M', 20, 'Produksi', 'Batch sablon 2'], [20, 'LP-HT-L', 15, 'Pembelian supplier', 'Supplier Bandung']] as $s) ex("INSERT INTO stok(tanggal,sku,jenis,alasan,jumlah,catatan) VALUES(?,?,'Masuk',?,?,?)", [$dd($s[0]), $s[1], $s[3], $s[2], $s[4]]);
    foreach ([[100, 'Modal masuk', 15000000, 'Modal awal'], [30, 'Utang supplier baru', 1500000, 'Supplier Bandung'], [10, 'Bayar utang supplier', 500000, 'Cicilan 1'], [35, 'Prive', 1000000, 'Ambil pribadi']] as $k) ex('INSERT INTO keuangan(tanggal,jenis,nominal,catatan) VALUES(?,?,?,?)', [$dd($k[0]), $k[1], $k[2], $k[3]]);
    $pdo->commit();
}

// ------------------------------------------------------------------ router
try {
    $a = $_GET['a'] ?? '';
    $method = $_SERVER['REQUEST_METHOD'];
    $body = json_decode((string)file_get_contents('php://input'), true) ?: [];
    switch ($a) {
        case 'meta':
            $prod = q('SELECT sku, band, desain, ukuran FROM produk ORDER BY sku');
            $out = ['settings' => cfg(), 'produk' => $prod, 'jenis_keuangan' => JENIS_KEU, 'bulan' => BULAN, 'today' => date('Y-m-d')];
            break;
        case 'settings':
            if ($method === 'POST') saveCfg($body);
            $out = ['ok' => true];
            break;
        case 'crud':
            $e = (string)($_GET['e'] ?? '');
            if (!isset($ENT[$e])) bad('Entitas tidak dikenal.');
            $out = $method === 'GET' ? crudList($e) : crudWrite($e, $method, (string)($_GET['id'] ?? ''), $body);
            break;
        case 'ringkasan': $out = ringkasan((string)($_GET['bulan'] ?? date('Y-m'))); break;
        case 'bulanan': $out = laporanBulanan((int)($_GET['tahun'] ?? date('Y')), (string)($_GET['mp'] ?? 'Semua')); break;
        case 'labaproduk': $out = labaProduk(); break;
        case 'rekon': $out = rekon((int)($_GET['tahun'] ?? date('Y'))); break;
        case 'mutasi':
            $bk = (string)($body['bulan'] ?? '');
            if (!preg_match('/^\d{4}-\d{2}$/', $bk)) bad('Bulan tidak valid.');
            if (($body['nominal'] ?? '') === '' || $body['nominal'] === null) ex('DELETE FROM mutasi WHERE bulan=?', [$bk]);
            else ex('INSERT INTO mutasi(bulan,nominal) VALUES(?,?) ON CONFLICT(bulan) DO UPDATE SET nominal=excluded.nominal', [$bk, (int)round((float)$body['nominal'])]);
            $out = ['ok' => true];
            break;
        case 'import': $out = doImport($body); break;
        case 'seed': seedDemo(); $out = ['ok' => true]; break;
        case 'reset':
            if (($body['konfirmasi'] ?? '') !== 'HAPUS') bad("Ketik HAPUS untuk konfirmasi.");
            foreach (['produk', 'pesanan', 'potongan', 'pencairan', 'biaya', 'stok', 'keuangan', 'riwayat_hpp', 'mutasi'] as $t) ex("DELETE FROM $t");
            $out = ['ok' => true];
            break;
        default: bad('Aksi tidak dikenal.');
    }
    echo json_encode($out, JSON_UNESCAPED_UNICODE | JSON_PARTIAL_OUTPUT_ON_ERROR);
} catch (InvalidArgumentException $x) {
    http_response_code(422);
    echo json_encode(['error' => $x->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (Throwable $x) {
    http_response_code(500);
    echo json_encode(['error' => 'Kesalahan server: ' . $x->getMessage()], JSON_UNESCAPED_UNICODE);
}
