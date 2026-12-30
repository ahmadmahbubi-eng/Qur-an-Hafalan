# SYSTEM ARCHITECTURE — SAKITA QURAN HAFIZH

## 1. Local-First PWA Architecture
SAKITA QURAN HAFIZH is designed to run with minimal operational cost and high resilience:
- **Zero-Login Core**: Reading, audio streaming/caching, Tikrar, bookmarks, memorization tracking, spaced repetition, and local quizzes run 100% locally in the browser using **IndexedDB (Dexie.js)**.
- **Static & Cached Qur'an Dataset**: Core structural metadata (114 surahs, 30 juzs, and opening/closing seed surahs) are bundled statically with SHA-256 verification. Additional surahs, pages (1–604), rukus, and tafsirs are lazily fetched from Quran Foundation API v4 and persisted in IndexedDB so each chapter/page is downloaded once.
- **Portable Hosting**: Pure Vite + React + TypeScript SPA with zero lock-in to Google AI Studio runtime; deployable directly to GitHub Pages, Vercel, Cloudflare Pages, or Netlify.

## 2. Module Breakdown
```
src/
├── data/
│   ├── surahs.json              # Verified 114 surah metadata (Kufan/Madinah)
│   ├── juzs.json                # Verified 30 juz verse mappings
│   ├── seedVerses.json          # Bundled Al-Fatihah, Al-Ikhlas, Al-Falaq, An-Nas
│   ├── datasetManifest.json     # Version & SHA-256 checksums
│   ├── reciters.ts              # 13 HTTP-verified EveryAyah murattal reciters
│   ├── mutasyabihat.ts          # Curated verified similar-verse pairs
│   └── i18n.ts                  # ID (primary), EN, AR translations
├── db/
│   └── sakitaDb.ts              # Dexie IndexedDB schema (all local tables)
├── services/
│   ├── quranApi.ts              # Lazy fetch + IndexedDB cache + non-mutating search normalizer
│   ├── audioEngine.ts           # Multi-qari Audio + Media Session + 2-level Tikrar + Sambung Ayat
│   ├── tasmiEngine.ts           # Modular ASR Provider interface + WebAudio VAD + Word Aligner
│   └── spacedRepetition.ts      # Adaptive SM-style intervals (0, 1, 3, 7, 14, 30d)
├── hooks/
│   ├── usePWAInstall.ts         # beforeinstallprompt + standalone + iOS detection
│   └── useOnlineStatus.ts       # Real-time connectivity detection
├── types/
│   └── quran.ts                 # Canonical unified TypeScript types (Surah, Verse, Word, etc.)
└── components/
    ├── Navigation.tsx           # Responsive desktop header + mobile bottom thumb bar
    ├── HomeView.tsx             # Serene dashboard (Salam, continue, daily target, murajaah)
    ├── MushafView.tsx           # 6 Mushaf modes, word popover, tafsir drawer, 6 memo modes
    ├── AudioTikrarBar.tsx       # Compact sticky player + full Tikrar configuration sheet
    ├── HafalanView.tsx          # Ziyadah/Murajaah Qarib/Ba'id, Spaced Rep, 30-Juz Map
    ├── LatihanView.tsx          # 10 Qur'an quiz games + Modular Tasmi' Beta
    ├── ProfileView.tsx          # Settings, themes, i18n, offline cache, sources, export/reset
    └── PWAInstallButton.tsx     # In-app install & iOS guide
```

## 3. Data Integrity & Separation of Concerns
- **Original vs Normalized Text**: `Verse.text_uthmani` and `Word.text_uthmani` are immutable. Normalization (stripping diacritics/alef variants for Arabic search or ASR alignment) is computed strictly by pure functions in `normalizeArabicForMatching()` without ever writing back to verse records.
- **Modular ASR Provider Pattern**: `TasmiASRProvider` decouples the microphone/VAD/alignment UI from any single speech vendor. Future server-side Quran-specific ASR (e.g., fine-tuned Whisper-Quran / Wav2Vec2-Quran) plugs into `TasmiASRProvider` without modifying the Mushaf overlay or evaluation engine.

## 4. Operational Cost Estimate
- **Core Reading, Audio, Tikrar, Memorization, Quizzes**: **$0 / active user / month** (static hosting + public verified Qur'an APIs + browser IndexedDB caching).
- **Optional Future Server-Side AI Tasmi' (Self-hosted Whisper-small / GPU or managed STT)**:
  - Estimated managed STT cost: ~$0.006–$0.016 / audio minute ($0.36–$0.96 / audio hour).
  - For an average user reciting 15 minutes/day (7.5 hours/month): ~$2.70–$7.20/month if using commercial per-minute API, or ~$0.15–$0.40/user/month on batched self-hosted GPU inference with VAD silence trimming (reducing transmitted audio by ~35–45%).
  - Current Phase 1–3 Beta uses client-side browser speech recognition ($0 server cost) with explicit accuracy disclaimers until a validated Quran-specific ASR endpoint is provisioned and budgeted.
