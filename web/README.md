# Keuangan Baju Band: versi web (lokal)

Aplikasi web untuk mencatat penjualan, biaya, stok, dan laba usaha baju band. Jalan di komputer sendiri (`localhost`), data disimpan di database SQLite lokal. Tidak perlu internet dan tidak ada langganan.

## Cara menjalankan
1. Klik dua kali **`start.bat`** (butuh PHP 8.1+; otomatis memakai PHP Laragon bila `php` belum ada di PATH).
2. Browser terbuka di **http://localhost:8765**. Biarkan jendela hitam tetap terbuka; tutup untuk berhenti.
3. Pertama kali: buka **Pengaturan** > *Muat data contoh* untuk mencoba, atau langsung isi **Produk & stok**.

Server hanya menerima koneksi dari komputer ini (127.0.0.1) dan belum memakai login. Jangan dibuka ke jaringan/internet tanpa menambah autentikasi.

## Menu
| Menu | Fungsi | Fitur PRD |
|---|---|---|
| Ringkasan | Laba bulan terpilih, kontrol, grafik tren, stok menipis/mati, saran restock | F6, F9, F12, F14 |
| Pesanan / Potongan / Pencairan / Biaya / Mutasi stok / Modal-prive-utang | Pencatatan manual | F2-F5, F8, F10 |
| Impor laporan | Unggah CSV marketplace + pemetaan kolom (disimpan per marketplace) | F2 |
| Produk & stok | Master SKU, HPP, stok awal, stok sisa otomatis, riwayat HPP otomatis | F1, F5 |
| Katalog baju | Etalase interaktif (rel baju yang bisa digeser/diputar) dari data Produk, per band | - |
| Laporan bulanan | Laba rugi + arus kas, filter marketplace, unduh CSV/cetak PDF | F6, F11 |
| Laba per produk | Per desain, band, ukuran, SKU; urut paling untung | F7 |
| Rekonsiliasi | Pencairan vs mutasi rekening, daftar pesanan belum cair | F8 |
| Pengaturan | Parameter, status, kategori, cadangan database | |

## Aturan hitung
- **Omzet** = jumlah x harga satuan untuk status yang "dihitung sebagai penjualan" (default Selesai dan Dikirim).
- **Laba pesanan** = omzet - potongan marketplace (dibagi ke tiap baris sesuai porsi omzet) - HPP. HPP **disimpan saat pesanan dicatat**, jadi perubahan HPP berikutnya tidak mengubah laba pesanan lama.
- Kategori biaya bahan/sablon/beli supplier tidak masuk laba rugi (sudah di HPP); tetap muncul di arus kas.
- Pesanan berstatus **Retur** mengurangi stok; catat barang yang kembali di Mutasi stok (Masuk, alasan Retur).
- Impor aman diulang: baris dengan No. Pesanan + SKU yang sama hanya diperbarui, tidak digandakan. Potongan diambil dari baris pertama tiap pesanan.

## Cadangan & pindah komputer
Database ada di `data/keuangan.sqlite`. Unduh cadangan rutin lewat **Pengaturan > Unduh cadangan database**. Untuk memulihkan, hentikan server dan timpa file `data/keuangan.sqlite`.

## Struktur
```
web/
  start.bat          peluncur
  public/            index.html, style.css, app.js (tampilan) dan api.php (backend)
  data/              database SQLite (dibuat otomatis)
```

## Katalog baju (React + Tailwind + TypeScript)
Menu **Katalog baju** memakai komponen `ClothingRailHero` (`ui/src/components/ui/product-rail-gallery.tsx`). Karena aplikasi utama memakai PHP + JS biasa, komponen ini hidup di subproject terpisah `ui/` (Vite, React 19, Tailwind v4, TypeScript, struktur shadcn dengan alias `@/` dan folder `src/components/ui`). Hasil build dilayani server PHP dari `public/katalog/` dan ditampilkan lewat iframe, sehingga CSS Tailwind tidak bentrok dengan tampilan utama.

- Data dari `api.php?a=crud&e=produk`; satu rel = satu band (maks 12 SKU per rel). Warna baju diambil dari kolom *warna* (hitam, putih, merah, dst.), jenis baju ditebak dari nama desain (hoodie/jaket/kemeja/sweater, selain itu kaos).
- Foto produk belum didukung (memakai ilustrasi bawaan komponen). Untuk foto, tambahkan kolom gambar di Produk lalu isi `image`, `backImage`, `sideImage` di `ui/src/main.tsx`.
- **Hanya perlu build ulang bila Anda mengubah isi `ui/src`**: `cd ui && npm install && npm run build` (Node 18+; dipakai Vite 6 karena Node 21.4). Hasilnya menimpa `public/katalog/`. Pemakaian sehari-hari tidak butuh Node.
- Pengembangan: `npm run dev` (proxy `/api.php` ke port 8765, jalankan `start.bat` dulu).

## Demo online (GitHub Pages, tanpa PHP)
Folder `docs/` di root repo adalah versi **statis** aplikasi ini untuk GitHub Pages. GitHub Pages tidak bisa menjalankan PHP, jadi `web/demo/static-api.js` menggantikan `api.php` di browser (logika hitung sama; hasilnya sudah dibandingkan dengan versi PHP pada data yang sama).

- Data demo fiktif dimuat otomatis saat pertama dibuka, lalu disimpan di **localStorage browser pengunjung** (tidak dibagikan ke siapa pun, tidak ada server). Tombol **Reset demo** di pojok kiri bawah mengembalikannya.
- "Unduh cadangan" pada demo menghasilkan file JSON dari data browser.
- Aktifkan: GitHub repo > **Settings > Pages > Build and deployment > Deploy from a branch > Branch `main`, folder `/docs`**. Alamatnya `https://<username>.github.io/<nama-repo>/`.
- Bangun ulang `docs/` setelah mengubah `public/` atau `demo/`: `python web/build_demo.py`. Untuk pemakaian sungguhan tetap gunakan versi lokal (`start.bat`) agar data tersimpan di SQLite.

## Tampilan toko untuk pelanggan
`public/toko.html` (di demo: `.../toko.html`, juga ada tautan di menu admin) adalah halaman depan pemesanan: hero, filter band, pencarian, kartu produk per desain dengan pilihan ukuran, keranjang, dan form data pengiriman. Stok habis tidak bisa dipesan. Saat pesanan dikirim, tiap baris dicatat ke sistem sebagai pesanan **marketplace "Lainnya", status Diproses** (nomor `WEB-tanggal-jam`), lalu muncul teks pesanan atau tombol WhatsApp. Nomor WhatsApp dan email penerima diisi di `public/kontak.local.js` (tidak ikut git; contoh isi ada di komentar atas skrip `toko.html`); setelah pesan dikirim muncul tombol WhatsApp dan tombol email (mailto).html` (mis. `6281234567890`) agar tombol langsung membuka WhatsApp penjual. Data pelanggan (nama, alamat) tidak disimpan di database, hanya ada di teks WhatsApp.
