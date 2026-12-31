import {buildVerseAudioUrl, getReciterById, VERIFIED_TAFSIRS} from '../data/reciters';
import {db} from '../db/sakitaDb';
import type {QuranWord, TafsirBundle, Verse} from '../types/quran';

/**
 * Compact tuple format saved in /public/offline/quran-full-30juz.json.gz:
 * [id, surahId, verseNum, page, juz, hizb, rub, ruku, sajdah, text_uthmani, trans_id, trans_en]
 */
type CompactQuranRow = [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number | null,
  string,
  string,
  string,
];

/**
 * Compact tuple format saved in /public/offline/jalalain/juz-XX.json.gz:
 * Record<verse_key, [arVocalized, idText, enText]>
 */
type CompactJalalainMap = Record<string, [string, string, string]>;

export interface OfflineManifest {
  version: string;
  generatedAt: string;
  quranFull: {
    verses: number;
    bytes: number;
    uncompressedBytes?: number;
    compressed?: boolean;
    sha256: string;
  };
  tafsirJalalainFull: {
    verses: number;
    shards?: number;
    bytes: number;
    compressed?: boolean;
    sha256: string;
  };
  starterAudio: {reciterId: string; surahs: number[]; files: number; bytes: number};
}

interface IndexedQuranPack {
  rows: CompactQuranRow[];
  bySurah: Map<number, CompactQuranRow[]>;
  byPage: Map<number, CompactQuranRow[]>;
  byRuku: Map<number, CompactQuranRow[]>;
  byJuz: Map<number, CompactQuranRow[]>;
  byHizb: Map<number, CompactQuranRow[]>;
  byRub: Map<number, CompactQuranRow[]>;
  byKey: Map<string, CompactQuranRow>;
}

const STARTER_AUDIO_SURAHS = new Set([1, 112, 113, 114]);

let indexedQuranPromise: Promise<IndexedQuranPack> | null = null;
let manifestPromise: Promise<OfflineManifest | null> | null = null;

// Low-RAM LRU cache for per-Juz Tafsir Al-Jalalain shards (~85 KB compressed each)
let maxJalalainJuzInRam = 2;
const jalalainJuzCache = new Map<number, CompactJalalainMap>();
const jalalainInFlight = new Map<number, Promise<CompactJalalainMap>>();

export function setOfflineMemoryProfile(liteMode: boolean): void {
  maxJalalainJuzInRam = liteMode ? 1 : 2;
  while (jalalainJuzCache.size > maxJalalainJuzInRam) {
    const oldestKey = jalalainJuzCache.keys().next().value;
    if (oldestKey === undefined) break;
    jalalainJuzCache.delete(oldestKey);
  }
}

export function clearInMemoryOfflineCaches(): void {
  jalalainJuzCache.clear();
}

/**
 * Fetches and decodes a Gzip-compressed JSON asset with universal phone support:
 * - Modern browsers (97%+): zero-overhead native DecompressionStream('gzip')
 * - Older Android WebView / iOS < 16.4: lazy-loaded fflate gunzipSync fallback
 * - Also gracefully handles proxies/servers that transparently decompress JSON
 */
async function fetchGzipJson<T>(url: string, errorLabel: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`${errorLabel} (HTTP ${res.status})`);
  }

  const buf = new Uint8Array(await res.arrayBuffer());

  // Check Gzip magic header (0x1f 0x8b); if already plain JSON, decode directly
  const isGzip = buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b;
  if (!isGzip) {
    const text = new TextDecoder('utf-8').decode(buf);
    return JSON.parse(text) as T;
  }

  if (typeof DecompressionStream !== 'undefined') {
    try {
      const ds = new DecompressionStream('gzip');
      const stream = new Blob([buf]).stream().pipeThrough(ds);
      const text = await new Response(stream).text();
      return JSON.parse(text) as T;
    } catch {
      // Fall through to pure-JS fflate decoder if stream API fails on quirk WebViews
    }
  }

  const {gunzipSync} = await import('fflate');
  const unzipped = gunzipSync(buf);
  const text = new TextDecoder('utf-8').decode(unzipped);
  return JSON.parse(text) as T;
}

export function getBundledOfflineManifest(): Promise<OfflineManifest | null> {
  if (!manifestPromise) {
    manifestPromise = fetch('/offline/offline-manifest.json')
      .then((r) => (r.ok ? (r.json() as Promise<OfflineManifest>) : null))
      .catch(() => null);
  }
  return manifestPromise;
}

function buildQuranIndex(rows: CompactQuranRow[]): IndexedQuranPack {
  const bySurah = new Map<number, CompactQuranRow[]>();
  const byPage = new Map<number, CompactQuranRow[]>();
  const byRuku = new Map<number, CompactQuranRow[]>();
  const byJuz = new Map<number, CompactQuranRow[]>();
  const byHizb = new Map<number, CompactQuranRow[]>();
  const byRub = new Map<number, CompactQuranRow[]>();
  const byKey = new Map<string, CompactQuranRow>();

  const pushTo = (map: Map<number, CompactQuranRow[]>, key: number, row: CompactQuranRow) => {
    let arr = map.get(key);
    if (!arr) {
      arr = [];
      map.set(key, arr);
    }
    arr.push(row);
  };

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    pushTo(bySurah, row[1], row);
    pushTo(byPage, row[3], row);
    pushTo(byJuz, row[4], row);
    pushTo(byHizb, row[5], row);
    pushTo(byRub, row[6], row);
    pushTo(byRuku, row[7], row);
    byKey.set(`${row[1]}:${row[2]}`, row);
  }

  return {rows, bySurah, byPage, byRuku, byJuz, byHizb, byRub, byKey};
}

function loadIndexedQuranPack(): Promise<IndexedQuranPack> {
  if (!indexedQuranPromise) {
    indexedQuranPromise = fetchGzipJson<CompactQuranRow[]>(
      '/offline/quran-full-30juz.json.gz',
      "Gagal memuat paket Al-Qur'an offline",
    )
      .then((rows) => buildQuranIndex(rows))
      .catch((err) => {
        indexedQuranPromise = null;
        throw err;
      });
  }
  return indexedQuranPromise;
}

export async function loadBundledQuranPack(): Promise<CompactQuranRow[]> {
  const pack = await loadIndexedQuranPack();
  return pack.rows;
}

async function loadBundledJalalainJuz(juzNumber: number): Promise<CompactJalalainMap> {
  const juz = Math.max(1, Math.min(30, Math.round(juzNumber)));
  const cached = jalalainJuzCache.get(juz);
  if (cached) {
    // Refresh LRU recency
    jalalainJuzCache.delete(juz);
    jalalainJuzCache.set(juz, cached);
    return cached;
  }

  const pending = jalalainInFlight.get(juz);
  if (pending) return pending;

  const shardName = `juz-${String(juz).padStart(2, '0')}.json.gz`;
  const promise = fetchGzipJson<CompactJalalainMap>(
    `/offline/jalalain/${shardName}`,
    `Gagal memuat Tafsir Al-Jalalain Juz ${juz}`,
  )
    .then((data) => {
      jalalainInFlight.delete(juz);
      while (jalalainJuzCache.size >= maxJalalainJuzInRam) {
        const oldestKey = jalalainJuzCache.keys().next().value;
        if (oldestKey === undefined) break;
        jalalainJuzCache.delete(oldestKey);
      }
      jalalainJuzCache.set(juz, data);
      return data;
    })
    .catch((err) => {
      jalalainInFlight.delete(juz);
      throw err;
    });

  jalalainInFlight.set(juz, promise);
  return promise;
}

function toArabicIndic(num: number): string {
  const digits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  return String(num)
    .split('')
    .map((ch) => (ch >= '0' && ch <= '9' ? digits[Number(ch)] : ch))
    .join('');
}

const STANDALONE_WAQF_OR_SAJDAH_RE = /^[\u06D6-\u06ED]+$/;
const STANDALONE_HIZB_RE = /^\u06DE$/;

function tokenizeUthmaniWords(textUthmani: string): string[] {
  const rawTokens = textUthmani.trim().split(/\s+/).filter(Boolean);
  const words: string[] = [];
  let pendingPrefix = '';

  for (const token of rawTokens) {
    if (STANDALONE_HIZB_RE.test(token)) {
      pendingPrefix = pendingPrefix ? `${pendingPrefix} ${token}` : token;
    } else if (STANDALONE_WAQF_OR_SAJDAH_RE.test(token)) {
      if (words.length > 0) {
        words[words.length - 1] = `${words[words.length - 1]} ${token}`;
      } else {
        pendingPrefix = pendingPrefix ? `${pendingPrefix} ${token}` : token;
      }
    } else {
      words.push(pendingPrefix ? `${pendingPrefix} ${token}` : token);
      pendingPrefix = '';
    }
  }

  if (pendingPrefix && words.length > 0) {
    words[words.length - 1] = `${words[words.length - 1]} ${pendingPrefix}`;
  }
  return words;
}

function synthesizeWordsFromUthmani(row: CompactQuranRow): QuranWord[] {
  const [id, surahId, verseNum, page, , , , , , textUthmani] = row;
  const tokens = tokenizeUthmaniWords(textUthmani);
  const s = String(surahId).padStart(3, '0');
  const v = String(verseNum).padStart(3, '0');
  const words: QuranWord[] = tokens.map((token, idx) => {
    const pos = idx + 1;
    const w = String(pos).padStart(3, '0');
    return {
      id: id * 100 + pos,
      position: pos,
      audio_url: `wbw/${s}_${v}_${w}.mp3`,
      char_type_name: 'word',
      text_uthmani: token,
      line_number: ((verseNum - 1) % 15) + 1,
      page_number: page,
      location: `${surahId}:${verseNum}:${pos}`,
    };
  });
  words.push({
    id: id * 100 + tokens.length + 1,
    position: tokens.length + 1,
    audio_url: null,
    char_type_name: 'end',
    text_uthmani: toArabicIndic(verseNum),
    line_number: ((verseNum - 1) % 15) + 1,
    page_number: page,
    location: `${surahId}:${verseNum}:${tokens.length + 1}`,
  });
  return words;
}

function compactRowToVerse(row: CompactQuranRow, translationId: number): Verse {
  const [id, surahId, verseNum, page, juz, hizb, rub, ruku, sajdah, textUthmani, transId, transEn] = row;
  const chosenTranslation = translationId === 20 ? transEn : transId;
  return {
    id,
    verse_number: verseNum,
    verse_key: `${surahId}:${verseNum}`,
    surahId,
    text_uthmani: textUthmani,
    page_number: page,
    juz_number: juz,
    hizb_number: hizb,
    rub_el_hizb_number: rub,
    ruku_number: ruku,
    sajdah_number: sajdah,
    words: synthesizeWordsFromUthmani(row),
    translations: [
      {
        id,
        resource_id: translationId === 20 ? 20 : 33,
        text: chosenTranslation,
      },
    ],
    translationId,
  };
}

export async function getBundledVersesByChapter(surahId: number, translationId: number): Promise<Verse[]> {
  const pack = await loadIndexedQuranPack();
  const rows = pack.bySurah.get(surahId) || [];
  return rows.map((r) => compactRowToVerse(r, translationId));
}

export async function getBundledVersesByPage(pageNumber: number, translationId: number): Promise<Verse[]> {
  const pack = await loadIndexedQuranPack();
  const rows = pack.byPage.get(pageNumber) || [];
  return rows.map((r) => compactRowToVerse(r, translationId));
}

export async function getBundledVersesByRuku(rukuNumber: number, translationId: number): Promise<Verse[]> {
  const pack = await loadIndexedQuranPack();
  const rows = pack.byRuku.get(rukuNumber) || [];
  return rows.map((r) => compactRowToVerse(r, translationId));
}

export async function getBundledVersesByDivision(
  kind: 'juz' | 'hizb' | 'rub',
  num: number,
  translationId: number,
): Promise<Verse[]> {
  const pack = await loadIndexedQuranPack();
  const map = kind === 'juz' ? pack.byJuz : kind === 'hizb' ? pack.byHizb : pack.byRub;
  const rows = map.get(num) || [];
  return rows.map((r) => compactRowToVerse(r, translationId));
}

export async function getBundledVerseByKey(verseKey: string, translationId: number): Promise<Verse | null> {
  const pack = await loadIndexedQuranPack();
  const found = pack.byKey.get(verseKey);
  return found ? compactRowToVerse(found, translationId) : null;
}

export async function getBundledJalalainBundle(verseKey: string): Promise<TafsirBundle | null> {
  try {
    const pack = await loadIndexedQuranPack();
    const row = pack.byKey.get(verseKey);
    const juzNum = row ? row[4] : 1;
    const shard = await loadBundledJalalainJuz(juzNum);
    const entry = shard[verseKey];
    if (!entry) return null;
    const [arVocalized, idText, enText] = entry;
    if (!arVocalized && !idText && !enText) return null;
    return {
      tafsirId: 74,
      verseKey,
      rawText: arVocalized || '',
      sourceLanguage: 'ar',
      vocalizedArabic: arVocalized || undefined,
      translationId: idText || undefined,
      translationIdSource: idText ? 'Tafsir Al-Jalalain Indonesia (Tanzil · Offline Bawaan)' : undefined,
      translationEn: enText || undefined,
      translationEnSource: enText ? 'Tafsir al-Jalalayn English (AlTafsir · Offline Bawaan)' : undefined,
      enhancedAt: Date.now(),
    };
  } catch {
    return null;
  }
}

export async function searchBundledFullQuran(
  query: string,
  normalizeArabic: (s: string) => string,
  limit = 25,
): Promise<Verse[]> {
  const q = query.trim();
  if (!q) return [];
  const qLower = q.toLowerCase();
  const qArabic = normalizeArabic(q);
  const pack = await loadIndexedQuranPack();

  // Instant O(1) exact verse_key match (e.g., "2:255")
  const exact = pack.byKey.get(q);
  if (exact) {
    return [compactRowToVerse(exact, 33)];
  }

  const rows = pack.rows;
  const matches: Verse[] = [];

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const matchId = row[10].toLowerCase().includes(qLower);
    const matchEn = !matchId && row[11].toLowerCase().includes(qLower);
    const matchAr = !matchId && !matchEn && qArabic.length >= 2 && normalizeArabic(row[9]).includes(qArabic);
    if (matchId || matchEn || matchAr) {
      matches.push(compactRowToVerse(row, 33));
      if (matches.length >= limit) break;
    }
  }
  return matches;
}

/**
 * Returns local bundled MP3 path for starter surahs (Al-Fatihah, Al-Ikhlas, Al-Falaq, An-Nas)
 * so first-time completely offline playback works immediately without internet.
 */
export function getBundledStarterAudioUrl(
  reciterId: string,
  surahId: number,
  verseNumber: number,
  allowOfflineFallback = false,
): string | null {
  if (!STARTER_AUDIO_SURAHS.has(surahId)) return null;
  if (reciterId !== 'alafasy' && !allowOfflineFallback) return null;
  const code = `${String(surahId).padStart(3, '0')}${String(verseNumber).padStart(3, '0')}`;
  return `/offline/audio/alafasy/${code}.mp3`;
}

export async function requestPersistentBrowserStorage(): Promise<{
  persisted: boolean;
  usageBytes: number;
  quotaBytes: number;
}> {
  let persisted = false;
  let usageBytes = 0;
  let quotaBytes = 0;
  try {
    if (navigator.storage?.persisted) {
      persisted = await navigator.storage.persisted();
      if (!persisted && navigator.storage.persist) {
        persisted = await navigator.storage.persist();
      }
    }
    if (navigator.storage?.estimate) {
      const est = await navigator.storage.estimate();
      usageBytes = est.usage || 0;
      quotaBytes = est.quota || 0;
    }
  } catch {
    // Ignore unsupported StorageManager API
  }
  return {persisted, usageBytes, quotaBytes};
}

export async function getVerseKeysInJuz(juzNumber: number): Promise<Array<{surahId: number; verseNumber: number; verseKey: string}>> {
  const pack = await loadIndexedQuranPack();
  const rows = pack.byJuz.get(juzNumber) || [];
  return rows.map((r) => ({surahId: r[1], verseNumber: r[2], verseKey: `${r[1]}:${r[2]}`}));
}

export async function getAllVerseKeys30Juz(): Promise<Array<{surahId: number; verseNumber: number; verseKey: string}>> {
  const pack = await loadIndexedQuranPack();
  return pack.rows.map((r) => ({surahId: r[1], verseNumber: r[2], verseKey: `${r[1]}:${r[2]}`}));
}

export async function downloadAudioVerseListOffline(
  reciterId: string,
  verses: Array<{surahId: number; verseNumber: number; verseKey: string}>,
  onProgress: (done: number, total: number, currentLabel: string) => void,
  signal?: AbortSignal,
): Promise<{downloaded: number; skipped: number; failed: number}> {
  const reciter = getReciterById(reciterId);
  let downloaded = 0;
  let skipped = 0;
  let failed = 0;

  const existingRows = await db.cachedAudio.where('reciterId').equals(reciter.id).toArray();
  const existingKeys = new Set(existingRows.map((r) => r.verse_key));

  for (let i = 0; i < verses.length; i++) {
    if (signal?.aborted) break;
    const item = verses[i];
    if (existingKeys.has(item.verseKey)) {
      skipped += 1;
      onProgress(i + 1, verses.length, `QS. ${item.verseKey} (tersimpan)`);
      continue;
    }

    try {
      const url = buildVerseAudioUrl(reciter, item.surahId, item.verseNumber);
      const res = await fetch(url, {signal});
      if (!res.ok) {
        failed += 1;
      } else {
        const blob = await res.blob();
        await db.cachedAudio.put({
          key: `${reciter.id}:${item.verseKey}`,
          reciterId: reciter.id,
          surahId: item.surahId,
          verse_key: item.verseKey,
          blob,
          sizeBytes: blob.size,
          cachedAt: Date.now(),
        });
        downloaded += 1;
      }
    } catch {
      if (signal?.aborted) break;
      failed += 1;
    }
    onProgress(i + 1, verses.length, `QS. ${item.verseKey}`);
  }

  return {downloaded, skipped, failed};
}

export async function getOfflineTafsirCoverageByBook(): Promise<
  Array<{tafsirId: number; name: string; cachedCount: number; bundledFull: boolean}>
> {
  const allRows = await db.cachedTafsirs.toArray();
  const counts = new Map<number, number>();
  for (const row of allRows) {
    counts.set(row.tafsirId, (counts.get(row.tafsirId) || 0) + 1);
  }
  return VERIFIED_TAFSIRS.map((tf) => ({
    tafsirId: tf.id,
    name: tf.name,
    cachedCount: tf.id === 74 ? 6236 : counts.get(tf.id) || 0,
    bundledFull: tf.id === 74,
  }));
}

export async function getOfflineAudioCoverageByReciter(reciterId: string): Promise<{
  cachedCount: number;
  cachedBytes: number;
}> {
  const rows = await db.cachedAudio.where('reciterId').equals(reciterId).toArray();
  const cachedBytes = rows.reduce((sum, r) => sum + r.sizeBytes, 0);
  return {cachedCount: rows.length, cachedBytes};
}
