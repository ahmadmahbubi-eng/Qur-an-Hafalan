# PROJECT SPECIFICATION — SAKITA QURAN HAFIZH

**Tagline:** Baca • Hafalkan • Pahami • Murajaah  
**Version:** 1.0.0 (Phase 1 Core + Phase 2 Memorization Foundation + Phase 3 Modular Tasmi' Beta)  
**Architecture:** Local-First Progressive Web App (React + TypeScript + Vite + Tailwind CSS + Dexie IndexedDB)

## 1. Mission & Target Audience
SAKITA QURAN HAFIZH is a serene, accurate, lightweight digital assistant for memorizing, strengthening, understanding, and reviewing the Noble Qur'an. Designed for children, santri, Qur'an teachers, adults, seniors, and general learners worldwide without requiring an account to read, listen, bookmark, or memorize.

## 2. Absolute Qur'an Accuracy Principles
1. **Verified Uthmani Script**: All Qur'anic text uses authentic Rasm Utsmani (Mushaf Madinah, riwayat Hafsh 'an 'Ashim, Kufan numbering: 114 surahs, 30 juz, 60 hizb, 240 rub' hizb, 604 pages, 6,236 verses) retrieved strictly from verified Quran Foundation API v4 (KFGQPC Uthmani).
2. **Zero AI-Generated Qur'an Text**: Generative AI is never invoked to write, complete, modify, or fabricate Qur'anic verses or quiz distractors.
3. **Immutable Original Script**: Original `text_uthmani` preserves full harakat, waqaf signs, mad marks, sajdah indicators, and Rasm Utsmani glyphs. Search and speech-alignment normalization operate strictly on derived shadow strings in memory.
4. **Checksum & Versioning**: Bundled metadata (`surahs.json`, `juzs.json`, `seedVerses.json`) is SHA-256 checksummed and version-tracked in `datasetManifest.json`.
5. **Honest Layout Claims**: Page mode (`Per Halaman`) uses verified Mushaf Madinah `line_number` (1–15) per word from Quran Foundation API v4 with zoom controls that scale proportionally without re-wrapping line boundaries, clearly noting it uses Unicode Uthmani Naskhi (`Amiri Quran`) mapped to verified Mushaf Madinah line breaks rather than proprietary page-glyph bitmap fonts.

## 3. Core Functional Scope Implemented
- **Five Primary Navigations**: Beranda, Al-Qur'an, Hafalan, Latihan, Profil.
- **Six Mushaf Reading Modes**: Per Ayat, Per Halaman (604 pages with verified `line_number` layout, swipe/jump/fullscreen/zoom), Per Maqra'/Ruku' ('Ain — clearly distinguished from Hizb/Rub' Hizb), Per Juz/Hizb/Rub'/Surah, Per Baris (line-by-line memorization), and Rentang Ayat Bebas (custom verse range).
- **Multi-Qari Murattal Player**: 13 verified reciters streamed from EveryAyah (HTTP 200 verified) with Play/Pause/Stop/Prev/Next, progress bar, Media Session API lock-screen controls, active verse highlight, and on-demand offline caching in IndexedDB.
- **Smart Tikrar Engine**: 1/3/5/10/15/20/30/50/100/manual/unlimited repetitions; two-level loop (per-ayat repeat + whole-range repeat); pause intervals (0s, 2s, 5s, 10s, manual, or auto-match verse audio duration for imitation); cumulative *Sambung Ayat* mode; saved Tikrar presets.
- **Progressive Memorization Modes**: Baca & Dengarkan, Dengarkan & Tirukan, Hafalan dengan Bantuan (hide 25%/50%/75%, first word only, last word only), Hafalan Tanpa Melihat (layout preserved), Hafalan Per Kata, and Sambung Ayat.
- **Meaning & Tafsir**: Kemenag RI translation (Resource 33), King Fahad Indonesian (134), Saheeh International English (20); word-by-word tap inspection with Indonesian meaning and word audio; verified classical Tafsirs (Al-Muyassar, As-Sa'di, Ibnu Katsir, Ath-Thabari, Al-Baghawi, Ibn Kathir English) clearly attributed.
- **Memorization Management**: Targets by ayat/baris/half-page/page/surah/juz; separated Ziyadah, Murajaah Qarib, Murajaah Ba'id; customizable Spaced Repetition schedule (0, 1, 3, 7, 14, 30 days); 5-tier mastery statuses; interactive 30-Juz map.
- **Authentic Qur'an Quizzes & Games**: Sambung Ayat, Tebak Nama Surah, Tebak Ayat Sebelumnya, Tebak Ayat Berikutnya, Lengkapi Kata, Tebak Makna Kata, Cocokkan Ayat & Terjemahan, Tebak Halaman, Tebak Posisi Ayat, and curated Mutasyabihat — all using strictly authentic Qur'an verses with zero fabricated text.
- **Modular Tasmi' (Beta)**: Real MediaDevices microphone capture, Web Audio RMS Voice Activity Detection, modular `TasmiASRProvider` abstraction (using browser Web Speech Arabic baseline with honest accuracy disclaimers), word-level sequence alignment (green/red/amber/gray/blue visual overlay separate from Uthmani text), progressive hint counter, privacy controls (no audio stored by default), and evaluation summary explicitly noting AI does not replace talaqqi with a qualified teacher.
- **PWA & Offline-First**: Web App Manifest, Service Worker (Workbox via `vite-plugin-pwa`), PNG icons (180/192/512/maskable), offline status banner, in-app install prompt + iOS guide, data saver mode, storage manager, export/delete local user data.
