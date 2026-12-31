import type {CustomTikrarMarker, TikrarConfig, Verse} from '../types/quran';
import {extractWaqafSegments, getActualWords} from './waqafTiming';

export interface TikrarStep {
  verse: Verse;
  stageLabel: string;
  verseRepIndex: number;
  verseRepTotal: number; // 0 = unlimited
  rangeRepIndex: number;
  rangeRepTotal: number; // 0 = unlimited
  phase: 'per_waqaf' | 'per_custom_marker' | 'per_verse' | 'range_pass' | 'cumulative_new' | 'cumulative_link';
  waqafSegmentIndex?: number; // 1-based segment / marker index
  waqafSegmentTotal?: number;
  startWordPos?: number; // 1-based actual word index in verse
  endWordPos?: number; // 1-based actual word index in verse
}

function pushWaqafStepsForVerse(steps: TikrarStep[], verse: Verse, config: TikrarConfig): boolean {
  if (config.waqafMode !== 'waqaf') return false;
  const waqafSegments = extractWaqafSegments(verse);
  if (waqafSegments.length <= 1) return false;

  const rawWRep = config.waqafRepeat ?? 3;
  const wRep = rawWRep === 0 ? 1 : Math.max(1, rawWRep);
  const wTotalLabel = rawWRep === 0 ? '∞' : String(wRep);

  for (const seg of waqafSegments) {
    for (let r = 1; r <= wRep; r++) {
      steps.push({
        verse,
        stageLabel: `Ayat ${verse.verse_number} · Waqaf ${seg.index}/${seg.total} (${r}/${wTotalLabel})`,
        verseRepIndex: r,
        verseRepTotal: rawWRep,
        rangeRepIndex: 0,
        rangeRepTotal: config.rangeRepeat,
        phase: 'per_waqaf',
        waqafSegmentIndex: seg.index,
        waqafSegmentTotal: seg.total,
        startWordPos: seg.startWordPos,
        endWordPos: seg.endWordPos,
      });
    }
  }
  return true;
}

function pushCustomMarkerStepsForVerse(
  steps: TikrarStep[],
  verse: Verse,
  markers: CustomTikrarMarker[],
  config: TikrarConfig,
): boolean {
  if (markers.length === 0) return false;
  const totalWords = Math.max(1, getActualWords(verse).length);
  const rawRep = config.waqafRepeat ?? 3;
  const repCount = rawRep === 0 ? 1 : Math.max(1, rawRep);
  const totalLabel = rawRep === 0 ? '∞' : String(repCount);

  markers.forEach((marker, idx) => {
    const safeStart = Math.max(1, Math.min(totalWords, Math.floor(marker.startWordPos)));
    const safeEnd = Math.max(safeStart, Math.min(totalWords, Math.floor(marker.endWordPos)));
    const markerNum = idx + 1;

    for (let r = 1; r <= repCount; r++) {
      steps.push({
        verse,
        stageLabel: `Ayat ${verse.verse_number} · Pilihan ${markerNum}/${markers.length} (Kata ${safeStart}–${safeEnd}) · ${r}/${totalLabel}`,
        verseRepIndex: r,
        verseRepTotal: rawRep,
        rangeRepIndex: 0,
        rangeRepTotal: config.rangeRepeat,
        phase: 'per_custom_marker',
        waqafSegmentIndex: markerNum,
        waqafSegmentTotal: markers.length,
        startWordPos: safeStart,
        endWordPos: safeEnd,
      });
    }
  });

  return true;
}

/**
 * Builds a dedicated sequential queue for a single verse's user-chosen markers:
 * Pilihan 1 (×N) -> Pilihan 2 (×N) -> Pilihan 3 (×N) ..., never repeating earlier markers.
 */
export function buildCustomMarkerSequenceQueue(
  verse: Verse,
  markers: CustomTikrarMarker[],
  config: TikrarConfig,
): TikrarStep[] {
  const steps: TikrarStep[] = [];
  pushCustomMarkerStepsForVerse(steps, verse, markers, config);
  return steps;
}

/**
 * Generates an explicit step-by-step playback queue implementing:
 * 1) Standard 2-level Tikrar (repeat each verse N times, then repeat full range M times)
 * 2) Cumulative Sambung Ayat (Ayah 1 -> Ayah 2 -> 1+2 -> Ayah 3 -> 1+2+3 ...)
 * 3) Optional Per-Waqaf Tikrar (repeats each Tajwid waqf chunk before connecting full verse)
 * 4) Optional Custom User Multi-Marker Tikrar (Pilihan 1 -> Pilihan 2 -> Pilihan 3 ... sequentially without repeating previous markers)
 */
export function buildTikrarQueue(verses: Verse[], config: TikrarConfig): TikrarStep[] {
  if (verses.length === 0) return [];
  const steps: TikrarStep[] = [];
  const vRep = config.verseRepeat === 0 ? 1 : Math.max(1, config.verseRepeat);
  const rRep = config.rangeRepeat === 0 ? 1 : Math.max(1, config.rangeRepeat);
  const isCustomMode = config.waqafMode === 'custom';
  const customMap = isCustomMode ? config.customVerseMarkers || {} : {};

  if (config.cumulativeSambung) {
    for (let i = 0; i < verses.length; i++) {
      const verse = verses[i];
      const customMarkers = customMap[verse.verse_key];
      if (isCustomMode && customMarkers && customMarkers.length > 0) {
        // Strictly play Pilihan 1 -> Pilihan 2 -> Pilihan 3 without replaying earlier markers
        pushCustomMarkerStepsForVerse(steps, verse, customMarkers, config);
        continue;
      }

      // Optional waqaf-by-waqaf drill before repeating the full new verse
      pushWaqafStepsForVerse(steps, verse, config);

      // Repeat newly added verse
      for (let r = 1; r <= vRep; r++) {
        steps.push({
          verse,
          stageLabel: `Ayat ${verse.verse_number} (${r}/${config.verseRepeat === 0 ? '∞' : vRep})`,
          verseRepIndex: r,
          verseRepTotal: config.verseRepeat,
          rangeRepIndex: 1,
          rangeRepTotal: rRep,
          phase: 'cumulative_new',
        });
      }
      // Link from first verse up to current verse i
      if (i > 0) {
        for (let lr = 1; lr <= rRep; lr++) {
          for (let k = 0; k <= i; k++) {
            steps.push({
              verse: verses[k],
              stageLabel: `Sambung Ayat ${verses[0].verse_number}–${verse.verse_number} (${lr}/${config.rangeRepeat === 0 ? '∞' : rRep})`,
              verseRepIndex: 1,
              verseRepTotal: 1,
              rangeRepIndex: lr,
              rangeRepTotal: config.rangeRepeat,
              phase: 'cumulative_link',
            });
          }
        }
      }
    }
    return steps;
  }

  // Standard 2-Level Tikrar (+ Level 3 Per-Waqaf or Custom Multi-Marker)
  const useWaqaf = config.waqafMode === 'waqaf';
  const hasAnyCustomMarkers =
    isCustomMode && verses.some((v) => (customMap[v.verse_key]?.length || 0) > 0);

  if (useWaqaf || hasAnyCustomMarkers || config.verseRepeat !== 1 || verses.length === 1) {
    for (const v of verses) {
      const customMarkers = customMap[v.verse_key];
      if (isCustomMode && customMarkers && customMarkers.length > 0) {
        // Play each user-marked segment in order (1 -> 2 -> 3...) without going back to earlier markers
        pushCustomMarkerStepsForVerse(steps, v, customMarkers, config);
        continue;
      }

      const hadWaqaf = pushWaqafStepsForVerse(steps, v, config);

      // After repeating each waqaf chunk, repeat the full verse if configured (or when verse had no waqafs)
      const shouldAddFullVerse =
        config.verseRepeat !== 1 || verses.length === 1 || (!hadWaqaf && config.verseRepeat >= 1);

      if (shouldAddFullVerse && (config.verseRepeat !== 1 || verses.length === 1)) {
        for (let r = 1; r <= vRep; r++) {
          steps.push({
            verse: v,
            stageLabel: hadWaqaf
              ? `Gabung Ayat ${v.verse_number} (${r}/${config.verseRepeat === 0 ? '∞' : vRep})`
              : `Ulang Ayat ${v.verse_number} (${r}/${config.verseRepeat === 0 ? '∞' : vRep})`,
            verseRepIndex: r,
            verseRepTotal: config.verseRepeat,
            rangeRepIndex: 0,
            rangeRepTotal: config.rangeRepeat,
            phase: 'per_verse',
          });
        }
      }
    }
  }

  // Level 2: Repeat whole range connected (skip for single verse or when user specifically ran custom markers on a single verse)
  if ((verses.length > 1 && !hasAnyCustomMarkers) || (config.verseRepeat === 1 && !useWaqaf && !hasAnyCustomMarkers)) {
    for (let rr = 1; rr <= rRep; rr++) {
      for (const v of verses) {
        steps.push({
          verse: v,
          stageLabel:
            verses.length > 1
              ? `Ulang Rentang ${verses[0].verse_number}–${verses[verses.length - 1].verse_number} (${rr}/${config.rangeRepeat === 0 ? '∞' : rRep})`
              : `Ayat ${v.verse_number}`,
          verseRepIndex: 1,
          verseRepTotal: 1,
          rangeRepIndex: rr,
          rangeRepTotal: config.rangeRepeat,
          phase: 'range_pass',
        });
      }
    }
  }

  return steps;
}
