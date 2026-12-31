import type {Reciter, Verse} from '../types/quran';

export interface WaqafWordSegment {
  index: number; // 1-based segment index in verse
  total: number;
  startWordPos: number; // 1-based actual word index
  endWordPos: number; // 1-based actual word index
  waqfMark: string | null;
  previewArabic: string;
}

export interface WordTimeRange {
  startSec: number;
  endSec: number;
}

export interface VerseWordTimings {
  source: 'verified_segments' | 'estimated';
  words: Map<number, WordTimeRange>; // 1-based wordPos -> {startSec, endSec}
}

/**
 * Authentic Tajwid waqf stop marks where pausing is permissible/recommended:
 * - ۖ (U+06D6): Al-Washlu Aula (صلى)
 * - ۗ (U+06D7): Al-Waqfu Aula (قلى)
 * - ۘ (U+06D8): Waqaf Lazim (مـ)
 * - ۚ (U+06DA): Waqaf Jaiz (ج)
 * - ۛ (U+06DB): Waqaf Mu'anaqah (؞)
 * Intentionally excludes ۙ (U+06D9 / لا = La Waqfa) so children are not trained to stop where waqf is discouraged.
 */
const TAJWID_WAQF_BREAK_RE = /([\u06D6\u06D7\u06D8\u06DA\u06DB])/;

export function getActualWords(verse: Verse) {
  return verse.words.filter((w) => w.char_type_name === 'word');
}

/**
 * Splits a verse into Tajwid-proper waqaf segments based on canonical Mushaf Madinah waqf signs.
 * Short verses without internal waqf marks return a single full-verse segment.
 */
export function extractWaqafSegments(verse: Verse): WaqafWordSegment[] {
  const actualWords = getActualWords(verse);
  if (actualWords.length === 0) return [];

  const rawSegments: Array<{
    startWordPos: number;
    endWordPos: number;
    waqfMark: string | null;
    texts: string[];
  }> = [];

  let segStart = 1;
  let segTexts: string[] = [];

  for (let i = 0; i < actualWords.length; i++) {
    const pos = i + 1;
    const text = actualWords[i].text_uthmani || '';
    segTexts.push(text);
    const match = text.match(TAJWID_WAQF_BREAK_RE);
    const isLastWord = i === actualWords.length - 1;

    if (match && !isLastWord) {
      rawSegments.push({
        startWordPos: segStart,
        endWordPos: pos,
        waqfMark: match[1],
        texts: segTexts,
      });
      segStart = pos + 1;
      segTexts = [];
    } else if (isLastWord) {
      rawSegments.push({
        startWordPos: segStart,
        endWordPos: pos,
        waqfMark: null,
        texts: segTexts,
      });
    }
  }

  const total = rawSegments.length;
  return rawSegments.map((seg, idx) => ({
    index: idx + 1,
    total,
    startWordPos: seg.startWordPos,
    endWordPos: seg.endWordPos,
    waqfMark: seg.waqfMark,
    previewArabic: seg.texts.slice(0, 4).join(' ') + (seg.texts.length > 4 ? ' ...' : ''),
  }));
}

interface RawChapterTimestamp {
  verse_key: string;
  timestamp_from: number;
  timestamp_to: number;
  duration?: number;
  segments?: number[][];
}

// Session cache: `${recitationId}:${surahId}` -> Map<verseKey, RawChapterTimestamp>
const chapterTimestampCache = new Map<string, Map<string, RawChapterTimestamp>>();
const chapterTimestampPending = new Map<string, Promise<Map<string, RawChapterTimestamp> | null>>();

async function loadChapterTimestamps(
  recitationId: number,
  surahId: number,
): Promise<Map<string, RawChapterTimestamp> | null> {
  const cacheKey = `${recitationId}:${surahId}`;
  const cached = chapterTimestampCache.get(cacheKey);
  if (cached) return cached;

  const inflight = chapterTimestampPending.get(cacheKey);
  if (inflight) return inflight;

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return null;
  }

  const promise = (async () => {
    try {
      const controller = new AbortController();
      const timeout = globalThis.setTimeout(() => controller.abort(), 7000);
      const res = await fetch(
        `https://api.quran.com/api/v4/chapter_recitations/${recitationId}/${surahId}?segments=true`,
        {signal: controller.signal},
      );
      globalThis.clearTimeout(timeout);
      if (!res.ok) return null;

      const data = (await res.json()) as {
        audio_file?: {timestamps?: RawChapterTimestamp[]};
      };
      const list = data.audio_file?.timestamps;
      if (!Array.isArray(list) || list.length === 0) return null;

      const map = new Map<string, RawChapterTimestamp>();
      for (const item of list) {
        if (item && item.verse_key) {
          map.set(item.verse_key, item);
        }
      }
      chapterTimestampCache.set(cacheKey, map);
      return map;
    } catch {
      return null;
    } finally {
      chapterTimestampPending.delete(cacheKey);
    }
  })();

  chapterTimestampPending.set(cacheKey, promise);
  return promise;
}

/**
 * Estimates word time ranges from Arabic phonetic weight (letters, madd, shaddah, waqf pause)
 * as an instant offline / unsegmented-reciter fallback.
 */
function estimateWordTimings(verse: Verse, audioDurationSec: number): VerseWordTimings {
  const words = getActualWords(verse);
  const map = new Map<number, WordTimeRange>();
  if (words.length === 0 || !Number.isFinite(audioDurationSec) || audioDurationSec <= 0) {
    return {source: 'estimated', words: map};
  }

  const weights = words.map((w) => {
    const t = w.text_uthmani || '';
    const baseLetters = (t.match(/[\u0621-\u064A]/g) || []).length;
    const maddCount = (t.match(/[\u0653\u0670\u06E5\u06E6]/g) || []).length;
    const shaddahCount = (t.match(/\u0651/g) || []).length;
    const hasWaqf = TAJWID_WAQF_BREAK_RE.test(t) ? 1.8 : 0;
    return Math.max(1.5, baseLetters + maddCount * 2.2 + shaddahCount * 0.7 + hasWaqf);
  });

  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = 0;

  for (let i = 0; i < words.length; i++) {
    const slice = (weights[i] / totalWeight) * audioDurationSec;
    const startSec = cursor;
    const endSec = i === words.length - 1 ? audioDurationSec : Math.min(audioDurationSec, cursor + slice);
    map.set(i + 1, {startSec, endSec});
    cursor = endSec;
  }

  return {source: 'estimated', words: map};
}

/**
 * Resolves per-word start/end timestamps (in seconds) within the single-verse audio file.
 * Uses verified Quran.com millisecond segments when available for the reciter,
 * and gracefully falls back to phonetic estimation when offline or unmapped.
 */
export async function resolveVerseWordTimings(
  reciter: Reciter,
  verse: Verse,
  audioDurationSec: number,
): Promise<VerseWordTimings> {
  const safeDur = Number.isFinite(audioDurationSec) && audioDurationSec > 0 ? audioDurationSec : 0;

  if (reciter.quranComRecitationId) {
    const chapterMap = await loadChapterTimestamps(reciter.quranComRecitationId, verse.surahId);
    const entry = chapterMap?.get(verse.verse_key);
    const rawSegs = entry?.segments;

    if (entry && Array.isArray(rawSegs) && rawSegs.length > 0) {
      // Collect valid 3-element tuples: [wordPos, startMs, endMs]
      const validTuples = rawSegs.filter(
        (s) => Array.isArray(s) && s.length >= 3 && Number.isFinite(s[0]) && Number.isFinite(s[1]) && Number.isFinite(s[2]),
      );

      if (validTuples.length > 0) {
        const minSegMs = Math.min(...validTuples.map((s) => s[1]));
        const maxSegMs = Math.max(...validTuples.map((s) => s[2]));
        const entryStartMs = Number.isFinite(entry.timestamp_from) ? Math.min(entry.timestamp_from, minSegMs) : minSegMs;
        const entryEndMs =
          Number.isFinite(entry.timestamp_to) && entry.timestamp_to > entryStartMs
            ? Math.max(entry.timestamp_to, maxSegMs)
            : maxSegMs;
        const apiDurSec = Math.max(0.5, (entryEndMs - entryStartMs) / 1000);

        // Scale smoothly only if EveryAyah MP3 duration differs noticeably from Quran.com chapter segment
        const scale =
          safeDur > 0 && Math.abs(safeDur - apiDurSec) > 1.2 ? safeDur / apiDurSec : 1;

        const wordMap = new Map<number, WordTimeRange>();
        for (const tuple of validTuples) {
          const wordPos = Math.round(tuple[0]);
          if (wordPos < 1) continue;
          const startSec = Math.max(0, ((tuple[1] - entryStartMs) / 1000) * scale);
          const endSec = Math.max(startSec + 0.05, ((tuple[2] - entryStartMs) / 1000) * scale);
          const existing = wordMap.get(wordPos);
          if (existing) {
            existing.startSec = Math.min(existing.startSec, startSec);
            existing.endSec = Math.max(existing.endSec, endSec);
          } else {
            wordMap.set(wordPos, {startSec, endSec});
          }
        }

        if (wordMap.size > 0) {
          return {source: 'verified_segments', words: wordMap};
        }
      }
    }
  }

  return estimateWordTimings(verse, safeDur);
}

/**
 * Resolves exact [startSec, endSec] bounds for a word range [startWordPos..endWordPos]
 * within a verse audio file, leaving a tiny natural tail so final consonants are not clipped.
 */
export function getWordRangeTimeBounds(
  timings: VerseWordTimings,
  startWordPos: number,
  endWordPos: number,
  totalWordsInVerse: number,
  audioDurationSec: number,
): {startSec: number; endSec: number} {
  const safeDur = Number.isFinite(audioDurationSec) && audioDurationSec > 0 ? audioDurationSec : 0;
  const clampedStart = Math.max(1, Math.min(totalWordsInVerse, startWordPos));
  const clampedEnd = Math.max(clampedStart, Math.min(totalWordsInVerse, endWordPos));

  // Find startSec from startWordPos (or nearest available word at/after it)
  let startSec = 0;
  if (clampedStart > 1) {
    for (let w = clampedStart; w <= clampedEnd; w++) {
      const r = timings.words.get(w);
      if (r) {
        startSec = Math.max(0, r.startSec - 0.04);
        break;
      }
    }
  }

  // Find endSec from endWordPos (or nearest available word at/before it)
  let endSec = safeDur;
  if (clampedEnd < totalWordsInVerse) {
    for (let w = clampedEnd; w >= clampedStart; w--) {
      const r = timings.words.get(w);
      if (r) {
        const nextWord = timings.words.get(clampedEnd + 1);
        const naturalTail = nextWord
          ? Math.min(r.endSec + 0.12, (r.endSec + nextWord.startSec) / 2 + 0.04)
          : r.endSec + 0.12;
        endSec = safeDur > 0 ? Math.min(safeDur, naturalTail) : naturalTail;
        break;
      }
    }
  }

  if (safeDur > 0) {
    startSec = Math.max(0, Math.min(safeDur - 0.2, startSec));
    endSec = Math.max(startSec + 0.25, Math.min(safeDur, endSec));
  }

  return {startSec, endSec};
}
