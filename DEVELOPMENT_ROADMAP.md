# DEVELOPMENT ROADMAP — SAKITA QURAN HAFIZH

## Phase 1 — Quran Core (Implemented & Verified)
- [x] Core UI shell (5 main navigations: Beranda, Al-Qur'an, Hafalan, Latihan, Profil)
- [x] Emerald / Ivory / Minimal Gold theme system (Light, Dark, Mushaf Ivory)
- [x] Verified Quran dataset (114 surahs, 6,236 verses, 30 juz, 604 pages, SHA-256 checksums)
- [x] 6 Mushaf display modes (Per Ayat, Per Halaman with verified line_number, Per Maqra'/Ruku', Per Juz/Hizb/Rub'/Surah, Per Baris, Rentang Ayat Bebas)
- [x] Multi-Qari murattal player (13 verified EveryAyah reciters, Media Session API, active highlight, offline verse audio cache)
- [x] Smart 2-level Tikrar engine (1–100/manual/unlimited, per-ayat + range loop, auto-imitation pause, cumulative Sambung Ayat, saved presets)
- [x] Bookmarks, difficult-verse markers, Indonesian Kemenag RI + alternative translations, word-by-word meanings & word audio, verified classical Tafsirs
- [x] PWA manifest, service worker, PNG/maskable icons, offline indicator, in-app install UI, IndexedDB (Dexie)

## Phase 2 — Memorization Engine (Implemented — Local-First)
- [x] 6 progressive memorization modes (Baca & Dengarkan, Dengarkan & Tirukan, Sembunyikan 25/50/75%/Awal/Akhir, Tanpa Melihat, Per Kata, Sambung Ayat)
- [x] Memorization targets (ayat, baris, half-page, page, surah, juz)
- [x] Separation of Ziyadah, Murajaah Qarib, Murajaah Ba'id
- [x] Adaptive Spaced Repetition scheduler (0, 1, 3, 7, 14, 30 days)
- [x] Interactive 30-Juz memorization map with 5 mastery statuses
- [x] 10 Qur'an quiz & game modes powered strictly by verified Qur'anic verses + curated Mutasyabihat

## Phase 3 — AI Tasmi' Engine (Beta Foundation Implemented; Quran-ASR Server Validation Pending)
- [x] MediaDevices microphone capture with explicit user permission & active indicator
- [x] Web Audio RMS Voice Activity Detection (VAD)
- [x] Modular `TasmiASRProvider` abstraction (zero vendor lock-in)
- [x] Baseline browser Arabic SpeechRecognition word-sequence aligner (insertion/deletion/substitution detection)
- [x] Non-destructive color overlay (Hijau/Merah/Kuning/Abu-abu/Biru) separate from Uthmani text
- [x] Progressive hint system (huruf pertama, kata pertama, kata berikutnya, satu ayat, murattal audio)
- [x] Evaluation report with mandatory Talaqqi disclaimer
- [ ] Fine-tuned server-side Quran ASR model (e.g., Whisper-Quran / Wav2Vec2-Quran) with teacher-validated precision/recall benchmark
- [ ] Phoneme/harakat/tajwid error detection (explicitly withheld until clinically validated by Qur'an teachers)

## Phase 4 — Production Readiness (Planned)
- [ ] Optional authenticated cloud sync (PostgreSQL / Supabase with Row Level Security)
- [ ] Dedicated authenticated Admin Panel (feature flags, reciter catalog, AI quota controls, checksum dataset release approval/rollback)
- [ ] Cross-device QA & Qur'an teacher evaluation study (measuring false positive & false negative rates)
- [ ] Server-side rate limiting and AI cost monitoring dashboard
