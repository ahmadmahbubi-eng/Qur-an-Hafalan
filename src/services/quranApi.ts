import datasetManifestJson from '../data/datasetManifest.json';
import juzsJson from '../data/juzs.json';
import seedVersesJson from '../data/seedVerses.json';
import surahsJson from '../data/surahs.json';
import {buildCanonicalWordAudioPath, buildVerseAudioUrl, getReciterById, VERIFIED_TAFSIRS} from '../data/reciters';
import {db, type CachedVerseRow} from '../db/sakitaDb';
import type {DatasetManifest, JuzInfo, QuranWord, Surah, TafsirBundle, Verse} from '../types/quran';
import {
  getBundledJalalainBundle,
  getBundledVerseByKey,
  getBundledVersesByChapter,
  getBundledVersesByDivision,
  getBundledVersesByPage,
  getBundledVersesByRuku,
  searchBundledFullQuran,
} from './offlinePackService';

const API_BASE = 'https://api.quran.com/api/v4';
const SPA5K_TAFSIR_CDN = 'https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir';

export const SURAHS: Surah[] = surahsJson as Surah[];
export const JUZS: JuzInfo[] = juzsJson as unknown as JuzInfo[];
export const DATASET_MANIFEST: DatasetManifest = datasetManifestJson as DatasetManifest;

export function getSurahById(surahId: number): Surah {
  return SURAHS.find((s) => s.id === surahId) || SURAHS[0];
}

export function getSurahByPage(pageNumber: number): Surah {
  const match = SURAHS.find((s) => pageNumber >= s.pages[0] && pageNumber <= s.pages[1]);
  return match || SURAHS[0];
}

/**
 * Pure non-mutating normalizer used ONLY for search queries and speech recognition alignment.
 * NEVER modifies or overwrites the canonical Rasm Utsmani text_uthmani.
 */
export function normalizeArabicForMatching(input: string): string {
  return input
    .normalize('NFKD')
    // Remove Quranic annotation signs, tashkeel, harakat, tatweel, dagger alef, waqaf signs
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u08D3-\u08FF]/g, '')
    // Normalize alef variants (including alef wasla \u0671) to bare alef
    .replace(/[\u0622\u0623\u0625\u0671\u0672\u0673]/g, 'ا')
    // Normalize Farsi/Urdu/IndoPak Arabic variants emitted by ASR models to Standard Arabic
    .replace(/[\u06CC\u06D2\u06D3\u0649]/g, 'ي')
    .replace(/[\u06C1\u06C2\u06C3\u06BE\u0629]/g, 'ه')
    .replace(/[\u06A9\u06AA]/g, 'ك')
    .replace(/\u06BA/g, 'ن')
    // Remove non-Arabic punctuation and digits
    .replace(/[^\u0621-\u064A\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function stripHtmlTags(text: string): string {
  return text.replace(/<sup[^>]*>.*?<\/sup>/gi, '').replace(/<[^>]+>/g, '').trim();
}

interface RawApiVerse {
  id: number;
  verse_number: number;
  verse_key: string;
  text_uthmani: string;
  page_number: number;
  juz_number: number;
  hizb_number: number;
  rub_el_hizb_number: number;
  ruku_number: number;
  sajdah_number: number | null;
  words?: QuranWord[];
  translations?: Array<{id: number; resource_id: number; text: string}>;
}

function mapRawVerse(raw: RawApiVerse, translationId: number): CachedVerseRow {
  const [surahStr] = raw.verse_key.split(':');
  const surahId = Number(surahStr);
  return {
    cacheId: `${translationId}:${raw.verse_key}`,
    id: raw.id,
    verse_number: raw.verse_number,
    verse_key: raw.verse_key,
    surahId,
    text_uthmani: raw.text_uthmani,
    page_number: raw.page_number,
    juz_number: raw.juz_number,
    hizb_number: raw.hizb_number,
    rub_el_hizb_number: raw.rub_el_hizb_number,
    ruku_number: raw.ruku_number,
    sajdah_number: raw.sajdah_number ?? null,
    words: (() => {
      let actualWordPos = 0;
      return (raw.words || []).map((w) => {
        if (w.char_type_name === 'word') {
          actualWordPos += 1;
          const pos = actualWordPos;
          return {
            id: w.id,
            position: pos,
            audio_url: buildCanonicalWordAudioPath(surahId, raw.verse_number, pos),
            char_type_name: w.char_type_name,
            text_uthmani: w.text_uthmani,
            line_number: w.line_number,
            page_number: w.page_number,
            location: `${raw.verse_key}:${pos}`,
            translation: w.translation,
            transliteration: w.transliteration,
          };
        }
        return {
          id: w.id,
          position: w.position,
          audio_url: null,
          char_type_name: w.char_type_name,
          text_uthmani: w.text_uthmani,
          line_number: w.line_number,
          page_number: w.page_number,
          location: w.location,
          translation: w.translation,
          transliteration: w.transliteration,
        };
      });
    })(),
    translations: (raw.translations || []).map((t) => ({
      id: t.id,
      resource_id: t.resource_id,
      text: stripHtmlTags(t.text),
    })),
    translationId,
  };
}

let seedPromise: Promise<void> | null = null;

/**
 * Populates IndexedDB with bundled verified seed chapters (Al-Fatihah, Al-Ikhlas, Al-Falaq, An-Nas)
 * so first-time and offline users have immediate verified Mushaf access.
 */
export function ensureSeedVersesCached(): Promise<void> {
  if (!seedPromise) {
    seedPromise = (async () => {
      const existing = await db.cachedChunks.get('chapter:1:33');
      if (existing) return;
      const seedMap = seedVersesJson as Record<string, RawApiVerse[]>;
      const rows: CachedVerseRow[] = [];
      const chunks: Array<{key: string; cachedAt: number; verseCount: number}> = [];
      const now = Date.now();
      for (const [surahIdStr, verses] of Object.entries(seedMap)) {
        for (const raw of verses) {
          rows.push(mapRawVerse(raw, 33));
        }
        chunks.push({
          key: `chapter:${surahIdStr}:33`,
          cachedAt: now,
          verseCount: verses.length,
        });
      }
      await db.cachedVerses.bulkPut(rows);
      await db.cachedChunks.bulkPut(chunks);
    })();
  }
  return seedPromise;
}

async function fetchPaginatedVerses(endpoint: string, translationId: number, languageCode = 'id'): Promise<CachedVerseRow[]> {
  const results: CachedVerseRow[] = [];
  let page = 1;
  let totalPages = 1;
  const wordLang = languageCode === 'en' ? 'en' : 'id';

  while (page <= totalPages) {
    const url = `${API_BASE}${endpoint}?words=true&word_fields=text_uthmani,line_number,page_number,position,location&fields=text_uthmani,page_number,juz_number,hizb_number,rub_el_hizb_number,ruku_number,sajdah_number&translations=${translationId}&language=${wordLang}&per_page=50&page=${page}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Gagal memuat data Al-Qur'an (HTTP ${res.status}). Periksa koneksi internet Anda.`);
    }
    const data = await res.json();
    const rawVerses: RawApiVerse[] = data.verses || [];
    for (const rv of rawVerses) {
      results.push(mapRawVerse(rv, translationId));
    }
    totalPages = data.pagination?.total_pages || 1;
    page += 1;
  }

  return results;
}

export async function getVersesByChapter(surahId: number, translationId = 33): Promise<Verse[]> {
  await ensureSeedVersesCached();
  const chunkKey = `chapter:${surahId}:${translationId}`;
  const chunk = await db.cachedChunks.get(chunkKey);
  const expectedCount = getSurahById(surahId).verses_count;

  if (chunk && chunk.verseCount === expectedCount) {
    const cached = await db.cachedVerses
      .where('[translationId+surahId]')
      .equals([translationId, surahId])
      .toArray();
    if (cached.length === expectedCount) {
      return cached.sort((a, b) => a.verse_number - b.verse_number);
    }
  }

  // If offline, immediately serve from bundled 30-Juz verified offline pack
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return getBundledVersesByChapter(surahId, translationId);
  }

  try {
    const langCode = translationId === 20 ? 'en' : 'id';
    const fetched = await fetchPaginatedVerses(`/verses/by_chapter/${surahId}`, translationId, langCode);
    if (fetched.length !== expectedCount) {
      throw new Error(`Validasi jumlah ayat gagal untuk Surah ${surahId}: diharapkan ${expectedCount}, diterima ${fetched.length}.`);
    }
    await db.cachedVerses.bulkPut(fetched);
    await db.cachedChunks.put({key: chunkKey, cachedAt: Date.now(), verseCount: fetched.length});
    return fetched.sort((a, b) => a.verse_number - b.verse_number);
  } catch {
    return getBundledVersesByChapter(surahId, translationId);
  }
}

export async function getVersesByPage(pageNumber: number, translationId = 33): Promise<Verse[]> {
  await ensureSeedVersesCached();
  const clamped = Math.max(1, Math.min(604, Math.floor(pageNumber)));
  const chunkKey = `page:${clamped}:${translationId}`;
  const chunk = await db.cachedChunks.get(chunkKey);

  if (chunk) {
    const cached = await db.cachedVerses
      .where('[translationId+page_number]')
      .equals([translationId, clamped])
      .toArray();
    if (cached.length >= chunk.verseCount && cached.length > 0) {
      return cached.sort((a, b) => a.id - b.id);
    }
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return getBundledVersesByPage(clamped, translationId);
  }

  try {
    const langCode = translationId === 20 ? 'en' : 'id';
    const fetched = await fetchPaginatedVerses(`/verses/by_page/${clamped}`, translationId, langCode);
    await db.cachedVerses.bulkPut(fetched);
    await db.cachedChunks.put({key: chunkKey, cachedAt: Date.now(), verseCount: fetched.length});
    return fetched.sort((a, b) => a.id - b.id);
  } catch {
    return getBundledVersesByPage(clamped, translationId);
  }
}

export async function getVersesByRuku(rukuNumber: number, translationId = 33): Promise<Verse[]> {
  await ensureSeedVersesCached();
  const clamped = Math.max(1, Math.min(556, Math.floor(rukuNumber)));
  const chunkKey = `ruku:${clamped}:${translationId}`;
  const chunk = await db.cachedChunks.get(chunkKey);

  if (chunk) {
    const cached = await db.cachedVerses
      .where('ruku_number')
      .equals(clamped)
      .filter((v) => v.translationId === translationId)
      .toArray();
    if (cached.length >= chunk.verseCount && cached.length > 0) {
      return cached.sort((a, b) => a.id - b.id);
    }
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return getBundledVersesByRuku(clamped, translationId);
  }

  try {
    const langCode = translationId === 20 ? 'en' : 'id';
    const fetched = await fetchPaginatedVerses(`/verses/by_ruku/${clamped}`, translationId, langCode);
    await db.cachedVerses.bulkPut(fetched);
    await db.cachedChunks.put({key: chunkKey, cachedAt: Date.now(), verseCount: fetched.length});
    return fetched.sort((a, b) => a.id - b.id);
  } catch {
    return getBundledVersesByRuku(clamped, translationId);
  }
}

export async function getVersesByHizbOrRub(
  kind: 'juz' | 'hizb' | 'rub',
  num: number,
  translationId = 33,
): Promise<Verse[]> {
  await ensureSeedVersesCached();
  const chunkKey = `${kind}:${num}:${translationId}`;
  const chunk = await db.cachedChunks.get(chunkKey);

  if (chunk) {
    const field = kind === 'juz' ? 'juz_number' : kind === 'hizb' ? 'hizb_number' : 'rub_el_hizb_number';
    const cached = await db.cachedVerses
      .where(field)
      .equals(num)
      .filter((v) => v.translationId === translationId)
      .toArray();
    if (cached.length >= chunk.verseCount && cached.length > 0) {
      return cached.sort((a, b) => a.id - b.id);
    }
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return getBundledVersesByDivision(kind, num, translationId);
  }

  try {
    const langCode = translationId === 20 ? 'en' : 'id';
    const fetched = await fetchPaginatedVerses(`/verses/by_${kind}/${num}`, translationId, langCode);
    await db.cachedVerses.bulkPut(fetched);
    await db.cachedChunks.put({key: chunkKey, cachedAt: Date.now(), verseCount: fetched.length});
    return fetched.sort((a, b) => a.id - b.id);
  } catch {
    return getBundledVersesByDivision(kind, num, translationId);
  }
}

export async function getVerseByKey(verseKey: string, translationId = 33): Promise<Verse> {
  await ensureSeedVersesCached();
  const cacheId = `${translationId}:${verseKey}`;
  const cached = await db.cachedVerses.get(cacheId);
  if (cached) return cached;

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const bundled = await getBundledVerseByKey(verseKey, translationId);
    if (bundled) return bundled;
  }

  try {
    const langCode = translationId === 20 ? 'en' : 'id';
    const url = `${API_BASE}/verses/by_key/${verseKey}?words=true&word_fields=text_uthmani,line_number,page_number,position,location&fields=text_uthmani,page_number,juz_number,hizb_number,rub_el_hizb_number,ruku_number,sajdah_number&translations=${translationId}&language=${langCode}`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Gagal memuat ayat ${verseKey} (HTTP ${res.status})`);
    }
    const data = await res.json();
    const mapped = mapRawVerse(data.verse, translationId);
    await db.cachedVerses.put(mapped);
    return mapped;
  } catch {
    const bundled = await getBundledVerseByKey(verseKey, translationId);
    if (bundled) return bundled;
    throw new Error(`Gagal memuat ayat ${verseKey}.`);
  }
}

const ARABIC_HARAKAT_REGEX = /[\u064B-\u0652\u0670]/g;
const ARABIC_LETTER_REGEX = /[\u0621-\u064A]/g;

function hasAdequateArabicHarakat(text: string): boolean {
  const letters = (text.match(ARABIC_LETTER_REGEX) || []).length;
  if (letters < 10) return false;
  const harakat = (text.match(ARABIC_HARAKAT_REGEX) || []).length;
  return harakat / letters >= 0.42;
}

function splitForClientFallback(
  text: string,
  maxChunkLen: number,
  maxChunks: number,
): {chunks: string[]; truncated: boolean} {
  const cleaned = text.trim();
  if (!cleaned) return {chunks: [], truncated: false};
  if (cleaned.length <= maxChunkLen) return {chunks: [cleaned], truncated: false};

  const segments = cleaned.split(/(?<=[.۔؟!،\n])\s+/);
  const chunks: string[] = [];
  let current = '';

  for (const seg of segments) {
    if (!seg.trim()) continue;
    if (current.length + seg.length + 1 <= maxChunkLen) {
      current = current ? `${current} ${seg}` : seg;
    } else {
      if (current) {
        chunks.push(current);
        if (chunks.length >= maxChunks) {
          return {chunks, truncated: true};
        }
      }
      if (seg.length > maxChunkLen) {
        const words = seg.split(/\s+/);
        let sub = '';
        for (const w of words) {
          if (sub.length + w.length + 1 <= maxChunkLen) {
            sub = sub ? `${sub} ${w}` : w;
          } else {
            if (sub) {
              chunks.push(sub);
              if (chunks.length >= maxChunks) {
                return {chunks, truncated: true};
              }
            }
            sub = w.slice(0, maxChunkLen);
          }
        }
        current = sub;
      } else {
        current = seg;
      }
    }
  }

  if (current && chunks.length < maxChunks) {
    chunks.push(current);
  }

  return {chunks, truncated: false};
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let nextIndex = 0;

  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      results[idx] = await worker(items[idx], idx);
    }
  }

  const workers = Array.from({length: Math.min(limit, items.length)}, () => runWorker());
  await Promise.all(workers);
  return results;
}

async function vocalizeArabicClientFallback(
  rawText: string,
): Promise<{text?: string; truncated: boolean}> {
  if (hasAdequateArabicHarakat(rawText)) {
    return {text: rawText, truncated: false};
  }
  const {chunks, truncated} = splitForClientFallback(rawText, 460, 14);
  if (chunks.length === 0) return {truncated: false};

  const vocalizedChunks = await runWithConcurrency(chunks, 3, async (chunk) => {
    try {
      const res = await fetch(
        `https://tahadz.com/mishkal/ajaxGet?action=TashkeelText&text=${encodeURIComponent(chunk)}`,
        {signal: AbortSignal.timeout(12000)},
      );
      if (!res.ok) return '';
      const data = (await res.json()) as {result?: string};
      const out = (data.result || '').replace(/\s{2,}/g, ' ').trim();
      return out;
    } catch {
      return '';
    }
  });

  const nonEmpty = vocalizedChunks.filter(Boolean);
  if (nonEmpty.length === 0) {
    return {truncated};
  }
  return {
    text: vocalizedChunks.map((v, i) => v || chunks[i]).join('\n\n'),
    truncated,
  };
}

async function translateTextClientFallback(
  rawText: string,
  sourceLang: 'ar' | 'en',
  targetLang: 'id' | 'en',
): Promise<{text?: string; truncated: boolean}> {
  // MyMemory enforces a 500-char limit per query; keep chunks safely under 380 chars
  const {chunks, truncated} = splitForClientFallback(rawText, 380, 16);
  if (chunks.length === 0) return {truncated: false};

  const translatedChunks = await runWithConcurrency(chunks, 3, async (chunk) => {
    try {
      const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(chunk)}&langpair=${sourceLang}|${targetLang}`;
      const res = await fetch(url, {signal: AbortSignal.timeout(12000)});
      if (!res.ok) return '';
      const data = (await res.json()) as {
        responseStatus?: number;
        responseData?: {translatedText?: string};
      };
      const out = (data.responseData?.translatedText || '').trim();
      if (!out || /MYMEMORY WARNING/i.test(out)) return '';
      return out;
    } catch {
      return '';
    }
  });

  const nonEmpty = translatedChunks.filter(Boolean);
  if (nonEmpty.length === 0) {
    return {truncated};
  }
  return {
    text: nonEmpty.join('\n\n'),
    truncated,
  };
}

async function fetchSpa5kTafsirText(slug: string, surahId: number, ayahNum: number): Promise<string | null> {
  try {
    const res = await fetch(`${SPA5K_TAFSIR_CDN}/${slug}/${surahId}/${ayahNum}.json`);
    if (!res.ok) return null;
    const data = (await res.json()) as {text?: string};
    const cleaned = stripHtmlTags(data.text || '');
    return cleaned || null;
  } catch {
    return null;
  }
}

export async function getTafsirBundleForVerse(tafsirId: number, verseKey: string): Promise<TafsirBundle> {
  const source = VERIFIED_TAFSIRS.find((t) => t.id === tafsirId) || VERIFIED_TAFSIRS[0];
  const key = `${source.id}:${verseKey}`;
  const cached = await db.cachedTafsirs.get(key);

  if (cached && cached.text) {
    const autoVocalized =
      cached.vocalizedArabic ||
      (source.language === 'ar' && hasAdequateArabicHarakat(cached.text) ? cached.text : undefined);
    return {
      tafsirId: source.id,
      verseKey,
      rawText: cached.text,
      sourceLanguage: source.language,
      vocalizedArabic: autoVocalized,
      translationId: cached.translationId,
      translationIdSource: cached.translationIdSource,
      translationEn: cached.translationEn,
      translationEnSource: cached.translationEnSource,
      partialNotice: cached.partialNotice,
      enhancedAt: cached.enhancedAt,
    };
  }

  // Instant 100% offline path for bundled 6,236-verse Tafsir Al-Jalalain (AR vocalized + ID + EN)
  if (source.id === 74) {
    const bundledJalalain = await getBundledJalalainBundle(verseKey);
    if (bundledJalalain) {
      return bundledJalalain;
    }
  }

  const [surahStr, ayahStr] = verseKey.split(':');
  const surahId = Number(surahStr);
  const ayahNum = Number(ayahStr);

  // 1. Fetch verified primary tafsir text
  let rawText = '';
  if (source.sourceProvider === 'spa5k_jalalayn') {
    const fromSpa5k = source.spa5kArabicSlug
      ? await fetchSpa5kTafsirText(source.spa5kArabicSlug, surahId, ayahNum)
      : null;
    if (fromSpa5k) {
      rawText = fromSpa5k;
    } else {
      const fallbackRes = await fetch(`https://api.alquran.cloud/v1/ayah/${verseKey}/ar.jalalayn`);
      if (!fallbackRes.ok) {
        throw new Error(`Tafsir Al-Jalalain tidak dapat dimuat saat ini (HTTP ${fallbackRes.status}).`);
      }
      const fbJson = (await fallbackRes.json()) as {data?: {text?: string}};
      rawText = stripHtmlTags(fbJson.data?.text || 'Teks tafsir tidak tersedia untuk ayat ini.');
    }
  } else if (source.sourceProvider === 'quranpedia') {
    const bookId = source.quranpediaBookId ?? source.id;
    const res = await fetch(`https://api.quranpedia.net/v2/ayahs/${verseKey}/books/${bookId}`);
    if (!res.ok) {
      throw new Error(`Tafsir ${source.name} tidak dapat dimuat saat ini (HTTP ${res.status}).`);
    }
    const json = (await res.json()) as {data?: Array<{text?: string}>};
    const seen = new Set<string>();
    const passages = (Array.isArray(json.data) ? json.data : [])
      .map((item) => stripHtmlTags(item.text || ''))
      .filter((txt) => {
        if (!txt || seen.has(txt)) return false;
        seen.add(txt);
        return true;
      });
    if (passages.length === 0) {
      throw new Error(`Teks ${source.name} belum tersedia untuk QS. ${verseKey}.`);
    }
    rawText = passages.join('\n\n');
  } else {
    let loadedText = '';
    try {
      const res = await fetch(`${API_BASE}/tafsirs/${source.id}/by_ayah/${verseKey}`);
      if (res.ok) {
        const data = await res.json();
        loadedText = stripHtmlTags(data.tafsir?.text || '');
      }
    } catch {
      // Fall through to spa5k backup if configured
    }
    if (!loadedText && source.spa5kArabicSlug) {
      loadedText = (await fetchSpa5kTafsirText(source.spa5kArabicSlug, surahId, ayahNum)) || '';
    }
    if (!loadedText) {
      throw new Error(`Tafsir ${source.name} tidak dapat dimuat saat ini. Periksa koneksi internet Anda.`);
    }
    rawText = loadedText;
  }

  // 2. Fetch verified official companion Indonesian / English editions in parallel if available
  const [verifiedIdText, verifiedEnText] = await Promise.all([
    source.verifiedIdSlug ? fetchSpa5kTafsirText(source.verifiedIdSlug, surahId, ayahNum) : Promise.resolve(null),
    source.verifiedEnSlug ? fetchSpa5kTafsirText(source.verifiedEnSlug, surahId, ayahNum) : Promise.resolve(null),
  ]);

  const initialVocalized =
    source.language === 'ar' && hasAdequateArabicHarakat(rawText) ? rawText : undefined;

  const bundle: TafsirBundle = {
    tafsirId: source.id,
    verseKey,
    rawText,
    sourceLanguage: source.language,
    vocalizedArabic: initialVocalized,
    translationId: verifiedIdText || undefined,
    translationIdSource: verifiedIdText ? source.verifiedIdLabel : undefined,
    translationEn: source.language === 'en' ? rawText : verifiedEnText || undefined,
    translationEnSource:
      source.language === 'en'
        ? `${source.name} (${source.author})`
        : verifiedEnText
          ? source.verifiedEnLabel
          : undefined,
  };

  await db.cachedTafsirs.put({
    key,
    tafsirId: source.id,
    verse_key: verseKey,
    text: rawText,
    vocalizedArabic: bundle.vocalizedArabic,
    translationId: bundle.translationId,
    translationIdSource: bundle.translationIdSource,
    translationEn: bundle.translationEn,
    translationEnSource: bundle.translationEnSource,
    cachedAt: Date.now(),
  });

  return bundle;
}

export async function enhanceTafsirBundle(bundle: TafsirBundle): Promise<TafsirBundle> {
  const source = VERIFIED_TAFSIRS.find((t) => t.id === bundle.tafsirId) || VERIFIED_TAFSIRS[0];
  const autoVocalized =
    bundle.vocalizedArabic ||
    (source.language === 'ar' && hasAdequateArabicHarakat(bundle.rawText) ? bundle.rawText : undefined);

  const needVocalizedArabic = source.language === 'ar' && !autoVocalized;
  const needIndonesian = !bundle.translationId;
  const needEnglish = source.language === 'ar' && !bundle.translationEn;

  if (!needVocalizedArabic && !needIndonesian && !needEnglish) {
    return autoVocalized !== bundle.vocalizedArabic
      ? {...bundle, vocalizedArabic: autoVocalized}
      : bundle;
  }

  let vocalizedArabic = autoVocalized;
  let indonesian = bundle.translationId;
  let english = bundle.translationEn;
  let partialNotice = Boolean(bundle.partialNotice);
  let usedClientFallback = false;

  // 1. Primary path: full-stack server endpoint (Nahwu/Sharaf harakat + scholarly ID/EN)
  const MAX_SERVER_SOURCE_CHARS = 12000;
  const serverSourceText =
    bundle.rawText.length > MAX_SERVER_SOURCE_CHARS
      ? bundle.rawText.slice(0, MAX_SERVER_SOURCE_CHARS)
      : bundle.rawText;
  if (bundle.rawText.length > MAX_SERVER_SOURCE_CHARS) {
    partialNotice = true;
  }

  let serverFailed = false;
  try {
    const res = await fetch('/api/tafsir/enhance', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        tafsirId: source.id,
        verseKey: bundle.verseKey,
        tafsirName: source.name,
        sourceText: serverSourceText,
        sourceLanguage: source.language,
        needVocalizedArabic,
        needIndonesian,
        needEnglish,
      }),
      signal: AbortSignal.timeout(45000),
    });

    if (res.ok) {
      const payload = (await res.json().catch(() => ({}))) as {
        vocalizedArabic?: string;
        indonesian?: string;
        english?: string;
        partialNotice?: boolean;
      };
      if (payload.vocalizedArabic) vocalizedArabic = payload.vocalizedArabic;
      if (payload.indonesian) indonesian = payload.indonesian;
      if (payload.english) english = payload.english;
      if (payload.partialNotice) partialNotice = true;
    } else {
      serverFailed = true;
    }
  } catch {
    serverFailed = true;
  }

  // 2. Universal static-host / fallback path (works on GitHub Pages, Vercel/Netlify static, or server hiccups)
  const stillNeedVocalized = source.language === 'ar' && !vocalizedArabic;
  const stillNeedIndonesian = !indonesian;
  const stillNeedEnglish = source.language === 'ar' && !english;

  if (serverFailed || stillNeedVocalized || stillNeedIndonesian || stillNeedEnglish) {
    const emptyFallback: {text?: string; truncated: boolean} = {truncated: false};
    const [vocRes, idRes, enRes] = await Promise.all([
      stillNeedVocalized ? vocalizeArabicClientFallback(bundle.rawText) : Promise.resolve(emptyFallback),
      stillNeedIndonesian
        ? translateTextClientFallback(bundle.rawText, source.language, 'id')
        : Promise.resolve(emptyFallback),
      stillNeedEnglish
        ? translateTextClientFallback(bundle.rawText, 'ar', 'en')
        : Promise.resolve(emptyFallback),
    ]);

    if (vocRes.text) {
      vocalizedArabic = vocRes.text;
      usedClientFallback = true;
    }
    if (idRes.text) {
      indonesian = idRes.text;
      usedClientFallback = true;
    }
    if (enRes.text) {
      english = enRes.text;
      usedClientFallback = true;
    }
    if (vocRes.truncated || idRes.truncated || enRes.truncated) {
      partialNotice = true;
    }
  }

  const madeProgress =
    (needVocalizedArabic && Boolean(vocalizedArabic)) ||
    (needIndonesian && Boolean(indonesian)) ||
    (needEnglish && Boolean(english));

  if (!madeProgress) {
    throw new Error(
      'Tidak dapat memproses harakat & terjemahan kitab tafsir saat ini. Periksa koneksi internet lalu tekan Coba Lagi.',
    );
  }

  const updated: TafsirBundle = {
    ...bundle,
    vocalizedArabic,
    translationId: indonesian,
    translationIdSource:
      bundle.translationIdSource ||
      (indonesian
        ? usedClientFallback
          ? 'Terjemahan Bahasa Indonesia (Otomatis dari Naskah Asli)'
          : 'Terjemahan Bahasa Indonesia (Disesuaikan dari Naskah Asli)'
        : undefined),
    translationEn: english,
    translationEnSource:
      bundle.translationEnSource ||
      (english
        ? usedClientFallback
          ? 'English Translation (Auto-Translated from Original Tafsir)'
          : 'English Translation (Translated from Original Tafsir)'
        : undefined),
    partialNotice,
    enhancedAt: Date.now(),
  };

  await db.cachedTafsirs.put({
    key: `${source.id}:${bundle.verseKey}`,
    tafsirId: source.id,
    verse_key: bundle.verseKey,
    text: updated.rawText,
    vocalizedArabic: updated.vocalizedArabic,
    translationId: updated.translationId,
    translationIdSource: updated.translationIdSource,
    translationEn: updated.translationEn,
    translationEnSource: updated.translationEnSource,
    partialNotice: updated.partialNotice,
    enhancedAt: updated.enhancedAt,
    cachedAt: Date.now(),
  });

  return updated;
}

export async function getTafsirForVerse(tafsirId: number, verseKey: string): Promise<string> {
  const bundle = await getTafsirBundleForVerse(tafsirId, verseKey);
  return bundle.rawText;
}

export async function downloadTafsirForVerseList(
  tafsirId: number,
  verseKeys: string[],
  includeAiHarakatAndTranslations: boolean,
  onProgress: (done: number, total: number, currentKey: string) => void,
  signal?: AbortSignal,
): Promise<{downloaded: number; enhanced: number; failed: number}> {
  let downloaded = 0;
  let enhanced = 0;
  let failed = 0;

  for (let i = 0; i < verseKeys.length; i++) {
    if (signal?.aborted) break;
    const vk = verseKeys[i];
    try {
      const base = await getTafsirBundleForVerse(tafsirId, vk);
      downloaded += 1;
      if (includeAiHarakatAndTranslations && !base.enhancedAt && tafsirId !== 74) {
        await enhanceTafsirBundle(base);
        enhanced += 1;
      }
    } catch {
      if (signal?.aborted) break;
      failed += 1;
    }
    onProgress(i + 1, verseKeys.length, vk);
  }
  return {downloaded, enhanced, failed};
}

export async function downloadWordByWordForJuz(
  juzNumber: number,
  translationId = 33,
  onProgress?: (label: string) => void,
): Promise<number> {
  onProgress?.(`Mengunduh makna per kata & baris Mushaf Juz ${juzNumber}...`);
  const verses = await getVersesByHizbOrRub('juz', juzNumber, translationId);
  return verses.length;
}

export async function downloadSurahAudioOffline(
  surahId: number,
  reciterId: string,
  onProgress?: (done: number, total: number) => void,
): Promise<number> {
  const surah = getSurahById(surahId);
  const reciter = getReciterById(reciterId);
  let downloaded = 0;

  for (let ayah = 1; ayah <= surah.verses_count; ayah++) {
    const verseKey = `${surahId}:${ayah}`;
    const key = `${reciter.id}:${verseKey}`;
    const exists = await db.cachedAudio.get(key);
    if (!exists) {
      const url = buildVerseAudioUrl(reciter, surahId, ayah);
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`Gagal mengunduh audio ayat ${verseKey} (HTTP ${res.status})`);
      }
      const blob = await res.blob();
      await db.cachedAudio.put({
        key,
        reciterId: reciter.id,
        surahId,
        verse_key: verseKey,
        blob,
        sizeBytes: blob.size,
        cachedAt: Date.now(),
      });
    }
    downloaded += 1;
    onProgress?.(downloaded, surah.verses_count);
  }
  return downloaded;
}

export async function getCachedAudioUrl(reciterId: string, verseKey: string): Promise<string | null> {
  const row = await db.cachedAudio.get(`${reciterId}:${verseKey}`);
  if (!row) return null;
  return URL.createObjectURL(row.blob);
}

export async function getOfflineStorageStats(): Promise<{
  cachedVersesCount: number;
  cachedChaptersCount: number;
  cachedAudioCount: number;
  cachedAudioBytes: number;
  cachedTafsirsCount: number;
}> {
  const [cachedVersesCount, chunks, audioRows, cachedTafsirsCount] = await Promise.all([
    db.cachedVerses.count(),
    db.cachedChunks.toArray(),
    db.cachedAudio.toArray(),
    db.cachedTafsirs.count(),
  ]);
  const cachedChaptersCount = chunks.filter((c) => c.key.startsWith('chapter:')).length;
  const cachedAudioBytes = audioRows.reduce((sum, r) => sum + r.sizeBytes, 0);
  return {
    cachedVersesCount,
    cachedChaptersCount,
    cachedAudioCount: audioRows.length,
    cachedAudioBytes,
    cachedTafsirsCount,
  };
}

export async function clearOfflineAudioCache(): Promise<void> {
  await db.cachedAudio.clear();
}

export async function searchCachedAndSurahs(query: string): Promise<{
  surahs: Surah[];
  verses: Verse[];
}> {
  const q = query.trim();
  if (!q) return {surahs: [], verses: []};
  const qLower = q.toLowerCase();
  const qArabic = normalizeArabicForMatching(q);

  const surahs = SURAHS.filter(
    (s) =>
      s.name_simple.toLowerCase().includes(qLower) ||
      s.translated_name_id.toLowerCase().includes(qLower) ||
      String(s.id) === qLower ||
      (qArabic && normalizeArabicForMatching(s.name_arabic).includes(qArabic)),
  ).slice(0, 10);

  const verses = await searchBundledFullQuran(q, normalizeArabicForMatching, 25);
  return {surahs, verses};
}

export interface IntegrityCheckResult {
  passed: boolean;
  checks: Array<{name: string; passed: boolean; detail: string}>;
}

export async function verifyDatasetIntegrity(): Promise<IntegrityCheckResult> {
  const checks: Array<{name: string; passed: boolean; detail: string}> = [];

  const totalVerses = SURAHS.reduce((sum, s) => sum + s.verses_count, 0);
  checks.push({
    name: 'Jumlah Surah & Ayat (Penomoran Kufah / Mushaf Madinah)',
    passed: SURAHS.length === 114 && totalVerses === 6236,
    detail: `${SURAHS.length} surah, ${totalVerses} ayat`,
  });

  const taubah = getSurahById(9);
  const fatihah = getSurahById(1);
  const baqarah = getSurahById(2);
  const nas = getSurahById(114);
  checks.push({
    name: 'Aturan Basmallah (Al-Fatihah & At-Taubah)',
    passed: fatihah.bismillah_pre === false && taubah.bismillah_pre === false && baqarah.bismillah_pre === true,
    detail: `Al-Fatihah bismillah_pre=${fatihah.bismillah_pre} (Ayat 1), At-Taubah=${taubah.bismillah_pre}, Al-Baqarah=${baqarah.bismillah_pre}`,
  });

  checks.push({
    name: 'Cakupan Juz & Halaman Mushaf Madinah',
    passed: JUZS.length === 30 && fatihah.pages[0] === 1 && nas.pages[1] === 604,
    detail: `${JUZS.length} juz, halaman ${fatihah.pages[0]}–${nas.pages[1]}`,
  });

  await ensureSeedVersesCached();
  const fatihahVerses = await db.cachedVerses
    .where('[translationId+surahId]')
    .equals([33, 1])
    .toArray();
  const hasHarakat = fatihahVerses.length === 7 && /[\u064B-\u0652]/.test(fatihahVerses[0]?.text_uthmani || '');
  checks.push({
    name: 'Integritas Rasm Utsmani & Harakat (Al-Fatihah)',
    passed: hasHarakat,
    detail: hasHarakat
      ? `7 ayat terverifikasi dengan harakat utuh (${DATASET_MANIFEST.datasetVersion})`
      : 'Data Al-Fatihah belum lengkap',
  });

  return {
    passed: checks.every((c) => c.passed),
    checks,
  };
}
