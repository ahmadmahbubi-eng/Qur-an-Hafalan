# TEST REPORT — SAKITA QURAN HAFIZH (v1.0.0)

**Tanggal Pengujian:** 2026-12-30  
**Lingkungan:** Node.js + Vite + TypeScript + Quran Foundation API v4 + EveryAyah CDN  

## 1. Hasil Pengujian Terverifikasi (17/17 Lulus)

| No | Skenario Pengujian | Status | Hasil Aktual |
| :- | :----------------- | :----- | :----------- |
| 1 | SHA-256 Checksum `surahs.json` | PASS | `febc112014ab51e3...` cocok dengan manifest |
| 2 | SHA-256 Checksum `juzs.json` | PASS | `9907d9cfbd6bf19f...` cocok dengan manifest |
| 3 | SHA-256 Checksum `seedVerses.json` | PASS | `680351331360a0c5...` cocok dengan manifest |
| 4 | Jumlah Surah, Ayat & Juz (Standar Kufah / Mushaf Madinah) | PASS | 114 surah, 6.236 ayat, 30 juz |
| 5 | Aturan Basmallah Surah At-Taubah | PASS | `bismillah_pre = false` (tidak menampilkan Basmallah) |
| 6 | Cakupan Halaman Awal & Akhir Mushaf | PASS | Al-Fatihah 7 ayat (Hal. 1) hingga An-Nas (Hal. 604) |
| 7 | Ayat Terpanjang (Al-Baqarah 2:282) & Pemetaan Kata/Baris | PASS | 1.208 karakter Utsmani, 129 kata, Halaman 48 |
| 8 | Ayat Kursi (2:255) & Keutuhan Harakat Utsmani | PASS | Halaman 42, Juz 3, harakat & alif washal utuh |
| 9 | Penanda Ayat Sajdah (As-Sajdah 32:15) | PASS | `sajdah_number = 9` terdeteksi |
| 10 | Halaman Akhir Mushaf (Hal. 604: Al-Ikhlas, Al-Falaq, An-Nas) | PASS | 15 ayat terpetakan pada halaman 604 |
| 11 | Tikrar 2-Tingkat (3 ayat × 10 ulang + 5 ulang rentang) | PASS | 45 langkah pemutaran berurutan |
| 12 | Tikrar Kumulatif Sambung Ayat | PASS | 19 langkah kumulatif (1 → 2 → 1–2 → 3 → 1–3) |
| 13 | Tasmi' Word Aligner: Bacaan Benar | PASS | 4/4 kata cocok, 0 error |
| 14 | Tasmi' Word Aligner: Deteksi Kata Terlewat (`الرحمن`) | PASS | `skippedCount = 1`, `possibleErrors = 1` |
| 15 | Tasmi' Word Aligner: Toleransi Pengulangan Kata (Ibtida') | PASS | 4/4 kata cocok, `repeatedWordsCount = 1` |
| 16 | Spaced Repetition Progresif | PASS | Interval 1 hari → 3 hari saat dinilai lancar |
| 17 | Ketersediaan Audio Multi-Qari EveryAyah (13 Qari + sampel 112:1) | PASS | HTTP 200 pada seluruh 13 Qari & QuranCDN word audio |

## 2. Fitur yang Belum Berfungsi / Menunggu Tahap Lanjutan (Transparansi)
1. **Validasi Tajwid, Makhraj, Harakat & Panjang Mad pada AI Tasmi'**: Belum diaktifkan. Modul Tasmi' Beta saat ini hanya memverifikasi urutan kata menggunakan Web Speech API bahasa Arab di browser. Deteksi tingkat fonem/tajwid menunggu model Quran-ASR server yang divalidasi oleh guru Al-Qur'an (mengukur false positive & false negative).
2. **AI Tasmi' Offline**: Belum dapat berjalan offline karena Web Speech API browser bergantung pada koneksi jaringan.
3. **Syaikh Bandar Baleelah**: Belum diaktifkan pada katalog qari sampai sumber mirror per-ayat terbuka dengan status HTTP 200 dan izin penggunaan yang jelas terverifikasi.
4. **Panel Administrator & Sinkronisasi Akun Cloud (Phase 4)**: Belum diimplementasikan pada rilis local-first ini; aplikasi sengaja berjalan penuh tanpa login dan tanpa ketergantungan backend.
5. **Pengujian Perangkat Fisik (iOS Safari / Android PWA Install / Uji Lapangan Guru Al-Qur'an)**: Memerlukan pengujian langsung pada perangkat fisik setelah deployment HTTPS.

## 3. Ketergantungan Eksternal & Estimasi Biaya
- **Quran Foundation API v4** (`api.quran.com/api/v4`) — publik/gratis, dicache permanen per surah/halaman di IndexedDB.
- **EveryAyah CDN** (`everyayah.com/data/`) & **QuranCDN** (`audio.qurancdn.com`) — streaming publik/gratis, opsional diunduh lokal per surah.
- **Biaya Operasional Saat Ini**: **$0 / bulan** pada hosting statis (Vercel / Cloudflare Pages / GitHub Pages).
- **Estimasi Biaya AI Tasmi' Server (Phase 3 Produksi)**: ~$0.006–$0.016/menit audio (managed STT) atau ~$0.15–$0.40/pengguna aktif/bulan pada GPU self-hosted dengan pemotongan jeda hening VAD.
