export type AppLanguage = 'id' | 'en' | 'ar';
export type AppTheme = 'mushaf' | 'light' | 'sepia' | 'sage' | 'slate' | 'dark' | 'amoled';
export type MainTab = 'home' | 'quran' | 'hafalan' | 'latihan' | 'prayer' | 'history' | 'profile';

export type MushafMode =
  | 'ayah'
  | 'page'
  | 'maqra'
  | 'juz_surah'
  | 'line'
  | 'range';

export type MemorizationMode =
  | 'read_listen'
  | 'listen_imitate'
  | 'assist_25'
  | 'assist_50'
  | 'assist_75'
  | 'assist_first_word'
  | 'assist_last_word'
  | 'blind'
  | 'word_by_word'
  | 'sambung_ayat';

export type MemorizationActivityType =
  | 'ziyadah'
  | 'murajaah_qarib'
  | 'murajaah_baid';

export type MemorizationStatus =
  | 'belum_dihafal'
  | 'sedang_dihafal'
  | 'sudah_dihafal'
  | 'perlu_penguatan'
  | 'sudah_setor_guru';

export interface Surah {
  id: number;
  revelation_place: 'makkah' | 'madinah' | string;
  revelation_order: number;
  bismillah_pre: boolean;
  name_simple: string;
  name_complex: string;
  name_arabic: string;
  verses_count: number;
  pages: [number, number];
  translated_name_id: string;
}

export interface JuzInfo {
  juz_number: number;
  verse_mapping: Record<string, string>;
  first_verse_id: number;
  last_verse_id: number;
  verses_count: number;
}

export interface QuranWord {
  id: number;
  position: number;
  audio_url: string | null;
  char_type_name: 'word' | 'end' | 'pause' | string;
  text_uthmani: string;
  line_number: number;
  page_number: number;
  location: string;
  translation?: {
    text: string | null;
    language_name?: string;
  };
  transliteration?: {
    text: string | null;
    language_name?: string;
  };
}

export interface VerseTranslation {
  id: number;
  resource_id: number;
  text: string;
}

export interface Verse {
  id: number;
  verse_number: number;
  verse_key: string;
  surahId: number;
  text_uthmani: string;
  page_number: number;
  juz_number: number;
  hizb_number: number;
  rub_el_hizb_number: number;
  ruku_number: number;
  sajdah_number: number | null;
  words: QuranWord[];
  translations: VerseTranslation[];
  translationId: number;
}

export interface Reciter {
  id: string;
  name: string;
  arabicName: string;
  style: 'Murattal' | 'Mujawwad' | 'Muallim';
  everyAyahFolder: string;
  bitrate: string;
  verifiedSource: string;
  quranComRecitationId?: number;
}

export interface TranslationSource {
  id: number;
  name: string;
  language: 'id' | 'en';
  author: string;
}

export interface TafsirSource {
  id: number;
  name: string;
  arabicName?: string;
  language: 'ar' | 'en';
  author: string;
  sourceProvider: 'quran_com' | 'spa5k_jalalayn' | 'quranpedia';
  quranpediaBookId?: number;
  spa5kArabicSlug?: string;
  verifiedIdSlug?: string;
  verifiedIdLabel?: string;
  verifiedEnSlug?: string;
  verifiedEnLabel?: string;
}

export interface TafsirBundle {
  tafsirId: number;
  verseKey: string;
  rawText: string;
  sourceLanguage: 'ar' | 'en';
  vocalizedArabic?: string;
  translationId?: string;
  translationIdSource?: string;
  translationEn?: string;
  translationEnSource?: string;
  partialNotice?: boolean;
  enhancedAt?: number;
}

export type PauseMode = 'none' | 'fixed' | 'match_verse';
export type WaqafRepeatMode = 'off' | 'waqaf' | 'custom';

export interface CustomTikrarMarker {
  id: string;
  startWordPos: number; // 1-based actual word index in verse
  endWordPos: number; // 1-based actual word index in verse
}

export interface TikrarConfig {
  verseRepeat: number; // 0 = unlimited
  rangeRepeat: number; // 0 = unlimited
  waqafMode?: WaqafRepeatMode; // 'off' | 'waqaf' | 'custom'
  waqafRepeat?: number; // 0 = unlimited
  customVerseMarkers?: Record<string, CustomTikrarMarker[]>;
  pauseMode: PauseMode;
  pauseSeconds: number;
  cumulativeSambung: boolean;
  imitationPrompt: boolean;
  playbackRate: number;
}

export interface TikrarPreset {
  id?: number;
  name: string;
  config: TikrarConfig;
  createdAt: number;
}

export interface BookmarkItem {
  id?: number;
  verse_key: string;
  surahId: number;
  verseNumber: number;
  page_number: number;
  label?: string;
  createdAt: number;
}

export interface DifficultVerseItem {
  verse_key: string;
  surahId: number;
  verseNumber: number;
  note: string;
  errorCount: number;
  updatedAt: number;
}

export interface MemorizationTarget {
  id?: number;
  title: string;
  activityType: MemorizationActivityType;
  unitType: 'ayat' | 'baris' | 'half_page' | 'page' | 'two_pages' | 'maqra' | 'surah' | 'juz';
  surahId: number;
  startVerse: number;
  endVerse: number;
  pageNumber?: number;
  status: MemorizationStatus;
  completedCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface JuzProgressItem {
  juzNumber: number;
  status: MemorizationStatus;
  memorizedPages: number[];
  notes?: string;
  updatedAt: number;
}

export interface ReviewScheduleItem {
  id?: number;
  label: string;
  activityType: MemorizationActivityType;
  surahId: number;
  startVerse: number;
  endVerse: number;
  intervalDays: number;
  nextReviewDate: string; // YYYY-MM-DD
  lastReviewedAt?: number;
  reviewCount: number;
  easeFactor: number;
  status: MemorizationStatus;
}

export interface RecitationSessionRecord {
  id?: number;
  surahId: number;
  surahName: string;
  startVerse: number;
  endVerse: number;
  durationSec: number;
  completedVerses: number;
  recognizedWords: number;
  totalWords: number;
  possibleErrors: number;
  repeatCount: number;
  hintsUsed: number;
  providerName: string;
  createdAt: number;
}

export interface QuizAttemptRecord {
  id?: number;
  gameType: string;
  scopeLabel: string;
  difficulty: 'pemula' | 'menengah' | 'lanjutan';
  totalQuestions: number;
  correctCount: number;
  createdAt: number;
}

export interface LastPosition {
  surahId: number;
  verseNumber: number;
  pageNumber: number;
  mode: MushafMode;
  updatedAt: number;
}

export type PrayerCalcMethodId =
  | 'auto'
  | 'kemenag_ri'
  | 'singapore'
  | 'mwl'
  | 'umm_al_qura'
  | 'egyptian'
  | 'karachi'
  | 'isna'
  | 'turkey'
  | 'dubai'
  | 'qatar'
  | 'kuwait';

export interface PrayerLocation {
  label: string; // e.g. "Desa Sumberagung, Kec. Jetis, Bantul"
  subLabel?: string; // e.g. "DI Yogyakarta, Indonesia"
  village?: string;
  district?: string;
  city?: string;
  state?: string;
  country?: string;
  countryCode?: string;
  lat: number;
  lng: number;
  source: 'gps' | 'search' | 'preset' | 'manual';
  updatedAt: number;
}

export interface PrayerSettings {
  method: PrayerCalcMethodId;
  madhab: 'shafi' | 'hanafi';
  ihtiyatMinutes: number; // -5..+5 (default +2 for Kemenag RI)
  adhanEnabled: boolean;
  adhanVolume: number; // 0.2..1.0
  adhanSound: 'adhan_full' | 'soft_chime';
  enabledPrayers: {
    fajr: boolean;
    dhuhr: boolean;
    asr: boolean;
    maghrib: boolean;
    isha: boolean;
  };
}

export type ScreenOrientationMode = 'auto' | 'portrait' | 'landscape';

export interface UserPreferences {
  language: AppLanguage;
  theme: AppTheme;
  arabicFontSize: number; // px, 24..48
  translationFontSize: number; // px, 13..22
  showTranslation: boolean;
  showWordMeaningInline: boolean;
  translationId: number;
  reciterId: string;
  dataSaverMode: boolean;
  liteMode?: 'auto' | 'on' | 'off';
  screenOrientation?: ScreenOrientationMode;
  dailyTargetLabel: string;
  reminderTime: string;
  reminderEnabled: boolean;
  storeTasmiAudio: boolean;
  defaultTikrar: TikrarConfig;
  prayerLocation?: PrayerLocation;
  prayerSettings?: PrayerSettings;
  lastRead?: LastPosition;
  lastMemorized?: LastPosition;
}

export interface DatasetManifest {
  datasetVersion: string;
  source: string;
  translationSource: string;
  verifiedAt: string;
  counts: {
    surahs: number;
    totalVerses: number;
    juzs: number;
    pages: number;
    hizbs: number;
    rubHizbs: number;
  };
  checksums: {
    surahsSha256: string;
    juzsSha256: string;
    seedVersesSha256: string;
  };
}
