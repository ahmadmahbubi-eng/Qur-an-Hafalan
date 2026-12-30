import type {MemorizationStatus, ReviewScheduleItem} from '../types/quran';

export const DEFAULT_SR_INTERVALS = [0, 1, 3, 7, 14, 30];

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(baseDateISO: string, days: number): string {
  const [y, m, d] = baseDateISO.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + days);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export type ReviewQuality = 'sulit' | 'sedang' | 'lancar';

/**
 * Adaptive Spaced Repetition calculator following the recommended schedule:
 * Same day (0), 1 day, 3 days, 7 days, 14 days, 30 days — adjusting dynamically
 * according to recall quality and error frequency.
 */
export function computeNextReview(
  item: ReviewScheduleItem,
  quality: ReviewQuality,
): {
  intervalDays: number;
  nextReviewDate: string;
  reviewCount: number;
  easeFactor: number;
  status: MemorizationStatus;
  lastReviewedAt: number;
} {
  const today = getTodayISO();
  let nextInterval = item.intervalDays;
  let ease = item.easeFactor || 2.5;
  let status: MemorizationStatus = item.status;

  if (quality === 'sulit') {
    nextInterval = 1;
    ease = Math.max(1.3, ease - 0.25);
    status = 'perlu_penguatan';
  } else if (quality === 'sedang') {
    const idx = DEFAULT_SR_INTERVALS.findIndex((d) => d > item.intervalDays);
    nextInterval = idx >= 0 ? DEFAULT_SR_INTERVALS[idx] : Math.round(item.intervalDays * 1.4);
    status = item.reviewCount >= 2 ? 'sudah_dihafal' : 'sedang_dihafal';
  } else {
    // lancar
    const idx = DEFAULT_SR_INTERVALS.findIndex((d) => d > item.intervalDays);
    if (idx >= 0) {
      nextInterval = DEFAULT_SR_INTERVALS[idx];
    } else {
      nextInterval = Math.min(90, Math.round(item.intervalDays * ease));
    }
    ease = Math.min(3.0, ease + 0.1);
    status = item.reviewCount >= 1 ? 'sudah_dihafal' : 'sedang_dihafal';
  }

  return {
    intervalDays: nextInterval,
    nextReviewDate: addDaysISO(today, nextInterval),
    reviewCount: (item.reviewCount || 0) + 1,
    easeFactor: Number(ease.toFixed(2)),
    status,
    lastReviewedAt: Date.now(),
  };
}

export function isDueTodayOrOverdue(nextReviewDate: string): boolean {
  return nextReviewDate <= getTodayISO();
}
