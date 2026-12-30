import type {TikrarConfig, Verse} from '../types/quran';

export interface TikrarStep {
  verse: Verse;
  stageLabel: string;
  verseRepIndex: number;
  verseRepTotal: number; // 0 = unlimited
  rangeRepIndex: number;
  rangeRepTotal: number; // 0 = unlimited
  phase: 'per_verse' | 'range_pass' | 'cumulative_new' | 'cumulative_link';
}

/**
 * Generates an explicit step-by-step playback queue implementing:
 * 1) Standard 2-level Tikrar (repeat each verse N times, then repeat full range M times)
 * 2) Cumulative Sambung Ayat (Ayah 1 -> Ayah 2 -> 1+2 -> Ayah 3 -> 1+2+3 ...)
 */
export function buildTikrarQueue(verses: Verse[], config: TikrarConfig): TikrarStep[] {
  if (verses.length === 0) return [];
  const steps: TikrarStep[] = [];
  const vRep = config.verseRepeat === 0 ? 1 : Math.max(1, config.verseRepeat);
  const rRep = config.rangeRepeat === 0 ? 1 : Math.max(1, config.rangeRepeat);

  if (config.cumulativeSambung) {
    for (let i = 0; i < verses.length; i++) {
      // Repeat newly added verse
      for (let r = 1; r <= vRep; r++) {
        steps.push({
          verse: verses[i],
          stageLabel: `Ayat ${verses[i].verse_number} (${r}/${config.verseRepeat === 0 ? '∞' : vRep})`,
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
              stageLabel: `Sambung Ayat ${verses[0].verse_number}–${verses[i].verse_number} (${lr}/${config.rangeRepeat === 0 ? '∞' : rRep})`,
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

  // Standard 2-Level Tikrar
  // Level 1: Repeat each verse individually (when verseRepeat > 1 or single verse)
  if (config.verseRepeat !== 1 || verses.length === 1) {
    for (const v of verses) {
      for (let r = 1; r <= vRep; r++) {
        steps.push({
          verse: v,
          stageLabel: `Ulang Ayat ${v.verse_number} (${r}/${config.verseRepeat === 0 ? '∞' : vRep})`,
          verseRepIndex: r,
          verseRepTotal: config.verseRepeat,
          rangeRepIndex: 0,
          rangeRepTotal: config.rangeRepeat,
          phase: 'per_verse',
        });
      }
    }
  }

  // Level 2: Repeat whole range connected
  if (verses.length > 1 || config.verseRepeat === 1) {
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
