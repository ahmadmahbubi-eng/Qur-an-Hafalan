# QUR'AN HAFALAN PARA SAHABAT

**Baca • Hafalkan • Pahami • Murajaah**

*Dirancang Oleh Ahmad Mahbubi Ansori, S.H, M.Pd*

Aplikasi Progressive Web App (PWA) penghafal Al-Qur'an profesional yang ringan, akurat, berbasis *local-first*, dan mendukung Mushaf Madinah Rasm Utsmani (Hafsh 'an 'Ashim).

## Fitur Utama
- **Mushaf Digital 6 Mode**: Per Ayat, Per Halaman (604 halaman dengan pemetaan baris terverifikasi), Per Maqra'/Ruku' ('Ain), Per Juz/Hizb/Rub'/Surah, Per Baris, dan Rentang Ayat Bebas.
- **Murattal 13 Qari Terverifikasi & Tikrar Cerdas**: Pengulangan 2 tingkat (per ayat & rentang), jeda tirukan otomatis mengikuti durasi ayat, metode kumulatif *Sambung Ayat*, preset tikrar, serta unduhan audio offline pilihan.
- **6 Metode Hafalan Bertahap**: Baca & Dengarkan, Dengarkan & Tirukan, Sembunyikan 25%/50%/75%/Kata Pertama/Terakhir, Tanpa Melihat, Per Kata, dan Sambung Ayat.
- **Pemahaman Makna**: Terjemahan Kemenag RI, makna per kata + audio kata (ketuk kata Arab), dan Tafsir terverifikasi (Al-Muyassar, As-Sa'di, Ibnu Katsir, Ath-Thabari, Al-Baghawi).
- **Manajemen Hafalan & Peta 30 Juz**: Pemisahan Ziyadah, Murajaah Qarib, Murajaah Ba'id, dan jadwal *spaced repetition*.
- **10 Mode Latihan & Mutasyabihat**: Kuis berbasis ayat Al-Qur'an asli tanpa ayat palsu.
- **Tasmi' Mikrofon (Beta)**: Arsitektur ASR modular dengan pencocokan urutan kata dan sistem bantuan hafalan.
- **PWA Offline-First**: Dapat diinstal di Android, iPhone/iPad, Windows, macOS, dan Linux; data tersimpan di IndexedDB (Dexie).

## Pengembangan Lokal
```bash
npm install
npm run dev
```

## Build Produksi
```bash
npm run build
npm run preview
```

## Dokumentasi
- `PROJECT_SPEC.md` — Spesifikasi lengkap produk
- `ARCHITECTURE.md` — Arsitektur teknis & estimasi biaya
- `QURAN_DATA_SOURCES.md` — Sumber data Al-Qur'an, audio, terjemahan, tafsir & lisensi
- `DEVELOPMENT_ROADMAP.md` — Peta jalan pengembangan bertahap
- `TEST_REPORT.md` — Laporan pengujian QA
