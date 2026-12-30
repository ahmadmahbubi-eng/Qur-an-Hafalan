# QURAN DATA SOURCES & LICENSING — SAKITA QURAN HAFIZH

All Qur'anic texts, structural mappings, translations, tafsirs, and murattal audio used in SAKITA QURAN HAFIZH are sourced exclusively from verified public Islamic digital repositories. No generative AI is used to generate or alter Qur'anic text.

## 1. Qur'anic Text & Structural Mapping
- **Source**: Quran Foundation / Quran.com API v4 (`https://api.quran.com/api/v4`)
- **Script Standard**: Rasm Utsmani — Mushaf Madinah (King Fahd Glorious Quran Printing Complex / KFGQPC), Riwayat Hafsh 'an 'Ashim, Kufan verse numbering.
- **Verified Scope**:
  - 114 Surahs
  - 6,236 Verses
  - 30 Juz, 60 Hizb, 240 Rub' al-Hizb
  - 604 Mushaf Madinah Pages
  - Verified `line_number` (1–15) per word on each Mushaf page
  - Verified `ruku_number` (556 Ruku' / 'Ain divisions — explicitly separated from Hizb and Rub' Hizb)
  - Verified `bismillah_pre` flags (correctly `false` for Surah 1 Al-Fatihah where Bismillah is Ayah 1, and Surah 9 At-Taubah)
- **Attribution**: Quran Foundation Open API & Tanzil / KFGQPC Uthmani text standards.

## 2. Translations
- **Indonesian (Primary)**: Kementerian Agama Republik Indonesia — Quran Foundation Resource ID `33` (*Indonesian Islamic Affairs Ministry*).
- **Indonesian (Alternative)**: Kompleks Percetakan Al-Qur'an Raja Fahd — Resource ID `134`.
- **English**: Saheeh International — Resource ID `20`.
- **Word-by-Word Indonesian**: Quran Foundation Word-by-Word Indonesian dataset (`language=id`).

## 3. Tafsir Sources
Fetched on-demand with source attribution clearly separated from translation:
- **Tafsir Al-Muyassar** (Arabic — Resource ID `16`)
- **Tafsir As-Sa'di** (Arabic — Resource ID `91`)
- **Tafsir Ibnu Katsir** (Arabic — Resource ID `14`; English Abridged — Resource ID `169`)
- **Tafsir Ath-Thabari** (Arabic — Resource ID `15`)
- **Tafsir Al-Baghawi** (Arabic — Resource ID `94`)

## 4. Murattal Multi-Qari Audio
Streamed on-demand (and optionally cached per surah/verse by user action only) from **EveryAyah** (`https://everyayah.com/data/`) — non-commercial educational Quran audio distribution:
1. Syaikh Mishary Rashid Alafasy (`Alafasy_128kbps`)
2. Syaikh Abdurrahman As-Sudais (`Abdurrahmaan_As-Sudais_192kbps`)
3. Syaikh Saud Asy-Syuraim (`Saood_ash-Shuraym_192kbps` / `128kbps` verified `Saood_ash-Shuraym_128kbps`)
4. Syaikh Maher Al-Muaiqly (`MaherAlMuaiqly128kbps`)
5. Syaikh Abdul Basith Abdush Shamad — Murattal (`Abdul_Basit_Murattal_192kbps`)
6. Syaikh Mahmoud Khalil Al-Husary (`Husary_128kbps`)
7. Syaikh Muhammad Siddiq Al-Minshawi — Murattal (`Minshawy_Murattal_128kbps`)
8. Syaikh Abdullah Basfar (`Abdullah_Basfar_192kbps`)
9. Syaikh Yasser Ad-Dosari (`Yasser_Ad-Dussary_128kbps`)
10. Syaikh Abdullah Al-Juhany (`Abdullaah_3awwaad_Al-Juhaynee_128kbps`)
11. Syaikh Muhammad Ayyub (`Muhammad_Ayyoub_128kbps`)
12. Syaikh Ali Al-Hudhaify (`Hudhaify_128kbps`)
13. Syaikh Hani Ar-Rifai (`Hani_Rifai_192kbps`)

*Note: Syaikh Bandar Baleelah is omitted from active selection until a verified per-ayah open audio mirror with HTTP 200 availability is confirmed, per Principle F ("Aktifkan qari hanya apabila tersedia sumber audio yang valid").*

- **Word-by-Word Audio**: QuranCDN (`https://audio.qurancdn.com/wbw/{surah}_{ayah}_{word}.mp3`).

## 5. Typography Licenses
- **Amiri Quran** — SIL Open Font License 1.1 (designed specifically for Qur'anic Naskhi typesetting with accurate Uthmani diacritics and waqaf marks).
- **Scheherazade New** — SIL Open Font License 1.1 (SIL International).
- **Plus Jakarta Sans**, **Lora**, **JetBrains Mono** — SIL Open Font License 1.1.
