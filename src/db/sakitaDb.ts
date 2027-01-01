import Dexie, {type Table} from 'dexie';
import type {
  BookmarkItem,
  DifficultVerseItem,
  JuzProgressItem,
  MemorizationTarget,
  PrayerLocation,
  PrayerSettings,
  QuizAttemptRecord,
  RecitationSessionRecord,
  ReviewScheduleItem,
  TikrarConfig,
  TikrarPreset,
  UserPreferences,
  Verse,
} from '../types/quran';

export interface CachedVerseRow extends Verse {
  cacheId: string; // `${translationId}:${verse_key}`
}

export interface CachedChunkMeta {
  key: string; // e.g. `chapter:1:33` or `page:1:33` or `ruku:1:33`
  cachedAt: number;
  verseCount: number;
}

export interface CachedAudioRow {
  key: string; // `${reciterId}:${verse_key}`
  reciterId: string;
  surahId: number;
  verse_key: string;
  blob: Blob;
  sizeBytes: number;
  cachedAt: number;
}

export interface CachedTafsirRow {
  key: string; // `${tafsirId}:${verse_key}`
  tafsirId: number;
  verse_key: string;
  text: string;
  vocalizedArabic?: string;
  translationId?: string;
  translationIdSource?: string;
  translationEn?: string;
  translationEnSource?: string;
  partialNotice?: boolean;
  enhancedAt?: number;
  cachedAt: number;
}

export interface PrefRow {
  key: string;
  value: UserPreferences;
}

export const DEFAULT_TIKRAR_CONFIG: TikrarConfig = {
  verseRepeat: 3,
  rangeRepeat: 1,
  waqafMode: 'off',
  waqafRepeat: 3,
  pauseMode: 'none',
  pauseSeconds: 2,
  cumulativeSambung: false,
  imitationPrompt: false,
  playbackRate: 1.0,
};

export const DEFAULT_PRAYER_LOCATION: PrayerLocation = {
  label: 'Jakarta Pusat',
  subLabel: 'DKI Jakarta, Indonesia',
  city: 'Jakarta Pusat',
  state: 'DKI Jakarta',
  country: 'Indonesia',
  countryCode: 'id',
  lat: -6.1862,
  lng: 106.8341,
  source: 'preset',
  updatedAt: 0,
};

export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  method: 'auto',
  madhab: 'shafi',
  ihtiyatMinutes: 2,
  adhanEnabled: true,
  adhanVolume: 0.85,
  adhanSound: 'adhan_full',
  enabledPrayers: {
    fajr: true,
    dhuhr: true,
    asr: true,
    maghrib: true,
    isha: true,
  },
};

export const DEFAULT_PREFERENCES: UserPreferences = {
  language: 'id',
  theme: 'mushaf',
  arabicFontSize: 32,
  translationFontSize: 15,
  showTranslation: true,
  showWordMeaningInline: false,
  translationId: 33,
  reciterId: 'alafasy',
  dataSaverMode: false,
  liteMode: 'auto',
  screenOrientation: 'auto',
  dailyTargetLabel: '5 Ayat / Hari (Ziyadah)',
  reminderTime: '05:30',
  reminderEnabled: false,
  storeTasmiAudio: false,
  defaultTikrar: DEFAULT_TIKRAR_CONFIG,
  prayerLocation: DEFAULT_PRAYER_LOCATION,
  prayerSettings: DEFAULT_PRAYER_SETTINGS,
  lastRead: {
    surahId: 1,
    verseNumber: 1,
    pageNumber: 1,
    mode: 'ayah',
    updatedAt: Date.now(),
  },
};

export class SakitaDatabase extends Dexie {
  cachedVerses!: Table<CachedVerseRow, string>;
  cachedChunks!: Table<CachedChunkMeta, string>;
  cachedAudio!: Table<CachedAudioRow, string>;
  cachedTafsirs!: Table<CachedTafsirRow, string>;
  bookmarks!: Table<BookmarkItem, number>;
  difficultVerses!: Table<DifficultVerseItem, string>;
  memorizationTargets!: Table<MemorizationTarget, number>;
  juzProgress!: Table<JuzProgressItem, number>;
  reviewSchedules!: Table<ReviewScheduleItem, number>;
  recitationSessions!: Table<RecitationSessionRecord, number>;
  quizAttempts!: Table<QuizAttemptRecord, number>;
  tikrarPresets!: Table<TikrarPreset, number>;
  preferences!: Table<PrefRow, string>;

  constructor() {
    super('SakitaQuranHafizhDB');
    this.version(1).stores({
      cachedVerses: 'cacheId, verse_key, surahId, page_number, juz_number, hizb_number, rub_el_hizb_number, ruku_number, translationId, [translationId+surahId], [translationId+page_number]',
      cachedChunks: 'key, cachedAt',
      cachedAudio: 'key, reciterId, surahId, verse_key, cachedAt',
      cachedTafsirs: 'key, tafsirId, verse_key',
      bookmarks: '++id, verse_key, surahId, page_number, createdAt',
      difficultVerses: 'verse_key, surahId, updatedAt',
      memorizationTargets: '++id, activityType, surahId, status, updatedAt',
      juzProgress: 'juzNumber, status, updatedAt',
      reviewSchedules: '++id, activityType, surahId, nextReviewDate, status',
      recitationSessions: '++id, surahId, createdAt',
      quizAttempts: '++id, gameType, createdAt',
      tikrarPresets: '++id, name, createdAt',
      preferences: 'key',
    });
  }
}

export const db = new SakitaDatabase();

export async function loadPreferences(): Promise<UserPreferences> {
  const row = await db.preferences.get('user');
  if (!row) {
    await db.preferences.put({key: 'user', value: DEFAULT_PREFERENCES});
    return DEFAULT_PREFERENCES;
  }
  return {
    ...DEFAULT_PREFERENCES,
    ...row.value,
    defaultTikrar: {
      ...DEFAULT_TIKRAR_CONFIG,
      ...(row.value.defaultTikrar || {}),
    },
    prayerLocation: row.value.prayerLocation || DEFAULT_PRAYER_LOCATION,
    prayerSettings: {
      ...DEFAULT_PRAYER_SETTINGS,
      ...(row.value.prayerSettings || {}),
      enabledPrayers: {
        ...DEFAULT_PRAYER_SETTINGS.enabledPrayers,
        ...(row.value.prayerSettings?.enabledPrayers || {}),
      },
    },
  };
}

export async function savePreferences(prefs: UserPreferences): Promise<void> {
  await db.preferences.put({key: 'user', value: prefs});
}

export async function exportUserDataJSON(): Promise<string> {
  const [
    bookmarks,
    difficultVerses,
    memorizationTargets,
    juzProgress,
    reviewSchedules,
    recitationSessions,
    quizAttempts,
    tikrarPresets,
    prefs,
  ] = await Promise.all([
    db.bookmarks.toArray(),
    db.difficultVerses.toArray(),
    db.memorizationTargets.toArray(),
    db.juzProgress.toArray(),
    db.reviewSchedules.toArray(),
    db.recitationSessions.toArray(),
    db.quizAttempts.toArray(),
    db.tikrarPresets.toArray(),
    loadPreferences(),
  ]);

  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      app: "QUR'AN HAFALAN PARA SAHABAT",
      version: '1.1.0',
      preferences: prefs,
      bookmarks,
      difficultVerses,
      memorizationTargets,
      juzProgress,
      reviewSchedules,
      recitationSessions,
      quizAttempts,
      tikrarPresets,
    },
    null,
    2,
  );
}

export async function clearAllUserData(): Promise<void> {
  await Promise.all([
    db.bookmarks.clear(),
    db.difficultVerses.clear(),
    db.memorizationTargets.clear(),
    db.juzProgress.clear(),
    db.reviewSchedules.clear(),
    db.recitationSessions.clear(),
    db.quizAttempts.clear(),
    db.tikrarPresets.clear(),
    db.preferences.clear(),
  ]);
}
