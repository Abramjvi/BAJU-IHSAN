# Task Plan: Sistem Pencatatan Keuangan Usaha Baju Band

Berdasarkan PRD 15 Des 2026. Alat tahap 1: `Sistem Keuangan Baju Band.xlsx` (sudah dibangun; daftar tugas yang sama ada di sheet `Rencana_Tugas`).

**Asumsi jadwal (usulan):** minggu 1 mulai Senin 21 Des 2026, total 12 minggu. Geser seluruh tanggal bila tanggal mulai berubah.
**Pemilik tugas:** I = Ihsan (pemilik), A = admin/packing (bila ada), C = Claude/pembuat sistem.
**Status:** ✅ sudah tersedia di workbook (belum diuji data nyata) · ⬜ belum.

---

## Fase 0: Persiapan (minggu 1: 21-27 Des 2026)

| # | Tugas | Pemilik | Fitur | Status | Selesai bila |
|---|---|---|---|---|---|
| 0.1 | Jawab 7 pertanyaan terbuka (sheet `Pertanyaan`) | I | - | ⬜ | Semua baris berstatus "Terjawab" |
| 0.2 | Daftar semua desain, ukuran, warna menjadi kode SKU | I | F1 | ⬜ | Daftar SKU final (format mis. `MET-MP-L`) |
| 0.3 | Hitung HPP tiap SKU (sablon, bahan, atau harga beli supplier) | I | F1 | ⬜ | Setiap SKU punya HPP |
| 0.4 | Unduh contoh laporan pesanan dan laporan penghasilan tiap marketplace | I | F2 | ⬜ | 1 file contoh per marketplace, bulan terakhir |
| 0.5 | Tetapkan kategori biaya | I + C | F4 | ✅ | 8 kategori di sheet `Pengaturan`; sesuaikan bila perlu |
| 0.6 | Hitung stok fisik awal per SKU (stok opname) | I / A | F5 | ⬜ | Angka stok awal tiap SKU |

**Gerbang ke Fase 1:** 0.1-0.4 dan 0.6 selesai. Tanpa HPP dan contoh laporan, impor dan laba tidak bisa diuji.

## Fase 1: MVP (minggu 2-4: 28 Des 2026 - 17 Jan 2027)

| # | Tugas | Pemilik | Fitur | Status | Selesai bila |
|---|---|---|---|---|---|
| 1.1 | Template enam tabel (Produk, Pesanan, Potongan, Stok, Biaya, Pencairan) | C | F1 | ✅ | Sheet tersedia, rumus tanpa error |
| 1.2 | Isi master produk, HPP, stok awal | I / A | F1, F5 | ⬜ | Semua SKU terisi di sheet `Produk` |
| 1.3 | Impor laporan pesanan dengan pemetaan kolom + input manual | C + I | F2 | ✅ (pemetaan ⬜) | Laporan nyata dari tiap marketplace masuk lewat `Impor`; pemetaan kolom diisi Ihsan |
| 1.4 | Rumus penghasilan bersih per pesanan | C | F3 | ✅ | Bersih = harga - komisi - layanan - ongkir - voucher - iklan |
| 1.5 | Form biaya usaha dengan kategori | C | F4 | ✅ | Sheet `Biaya` dengan dropdown |
| 1.6 | Stok keluar otomatis dari pesanan + catat retur | C | F5 | ✅ | Stok sisa sesuai mutasi |
| 1.7 | Laporan bulanan laba rugi | C | F6 | ✅ | `Laporan_Bulanan` terisi dan bisa diekspor PDF/Excel |
| 1.8 | Laporan laba per desain, band, ukuran | C | F7 | ✅ | `Laba_Produk` urut paling untung ke rugi |
| 1.9 | **Uji dengan data 1 bulan lalu**, cocokkan dengan saldo rekening | I + C | - | ⬜ | Selisih laba vs pencairan nyata < 2% |
| 1.10 | Panduan rutinitas mingguan | C | - | ✅ | Sheet `Panduan` |

**Gerbang ke Fase 2:** 1.9 lolos, lalu Ihsan memakai MVP untuk data nyata (tahap berikutnya hanya dimulai setelah dipakai nyata, sesuai PRD bagian 7).

## Fase 2: Kontrol dan akurasi (minggu 5-8: 18 Jan - 14 Feb 2027)

| # | Tugas | Pemilik | Fitur | Status | Selesai bila |
|---|---|---|---|---|---|
| 2.1 | Pakai MVP 4 minggu penuh, catat kendala | I / A | - | ⬜ | Daftar kendala tertulis |
| 2.2 | Rekonsiliasi pencairan dengan mutasi rekening | C + I | F8 | ✅ (uji ⬜) | Pesanan belum cair/selisih tertandai; mutasi bulanan diisi |
| 2.3 | Peringatan stok menipis dan stok mati | C | F9 | ✅ | Daftar muncul di `Ringkasan`; sesuaikan batas di `Pengaturan` |
| 2.4 | Catatan modal, prive, utang supplier | C | F10 | ✅ | Sheet `Keuangan` dan arus kas |
| 2.5 | Tambah marketplace kedua dan gabungkan laporan | C + I | F11 | ✅ (uji ⬜) | Filter marketplace di `Laporan_Bulanan` cocok dengan total |
| 2.6 | Evaluasi metrik bagian 2, perbaiki yang belum tercapai | I + C | - | ⬜ | Sheet `Metrik`: status per target |

## Fase 3: Pengembangan (minggu 9-12: 15 Feb - 14 Mar 2027)

| # | Tugas | Pemilik | Fitur | Status | Selesai bila |
|---|---|---|---|---|---|
| 3.1 | Dashboard grafik tren penjualan dan laba | C | F12 | ✅ (cek tampilan ⬜) | Grafik di `Ringkasan` terbaca |
| 3.2 | Atur akses pengguna dan peran | I | F13 | ⬜ | Admin = Editor, akuntan = Hanya lihat (lewat berbagi file) |
| 3.3 | Saran restock berdasar kecepatan jual | C | F14 | ✅ | Kolom saran di `Produk` dan daftar di `Ringkasan` |
| 3.4 | **Putuskan: lanjut spreadsheet atau pindah ke aplikasi web** | I | - | ⬜ | Keputusan tertulis berdasar kendala Fase 2 |

## Tugas berulang setelah rilis

| Frekuensi | Tugas | Pemilik |
|---|---|---|
| Mingguan | Unduh laporan, impor, cek kolom `Cek` = OK, catat pencairan dan biaya (target < 30 menit) | I / A |
| Bulanan | Rekonsiliasi pencairan dengan mutasi rekening, baca laporan laba, opname stok sampel | I |
| Per kuartal | Tinjau HPP, kategori biaya, dan target | I |

---

## Ketergantungan utama
`0.2 + 0.3 + 0.6` -> `1.2` -> `1.9` -> Fase 2. `0.4` -> `1.3` (pemetaan kolom). Tugas `3.4` bergantung pada hasil `2.1` dan `2.6`.

## Risiko jadwal
- Jawaban pertanyaan terbuka (terutama marketplace dan siapa pengisi data) bisa menggeser Fase 1-2.
- HPP belum lengkap menahan 1.2 dan 1.9; laba akan salah bila HPP kosong.
- Format laporan marketplace berubah: perbarui pemetaan di sheet `Impor`; input manual jadi cadangan.
- Status pajak usaha perlu dipastikan dengan konsultan pajak sebelum fitur pajak dibuat (di luar rencana ini).
