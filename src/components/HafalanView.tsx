import React, {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Plus,
  Trash2,
} from 'lucide-react';
import {db} from '../db/sakitaDb';
import {getSurahById, JUZS, SURAHS} from '../services/quranApi';
import {
  computeNextReview,
  getTodayISO,
  isDueTodayOrOverdue,
  type ReviewQuality,
} from '../services/spacedRepetition';
import type {
  BookmarkItem,
  DifficultVerseItem,
  JuzProgressItem,
  MemorizationActivityType,
  MemorizationStatus,
  MemorizationTarget,
  MushafMode,
  ReviewScheduleItem,
} from '../types/quran';

interface HafalanViewProps {
  onOpenInMushaf: (surahId: number, pageNumber: number, mode: MushafMode, memoStart?: boolean) => void;
}

const STATUS_LABELS: Record<MemorizationStatus, string> = {
  belum_dihafal: 'Belum dihafal',
  sedang_dihafal: 'Sedang dihafal',
  sudah_dihafal: 'Sudah dihafal',
  perlu_penguatan: 'Perlu penguatan',
  sudah_setor_guru: 'Sudah disetorkan ke guru',
};

const UNIT_OPTIONS: Array<{id: MemorizationTarget['unitType']; label: string}> = [
  {id: 'ayat', label: 'Jumlah Ayat'},
  {id: 'baris', label: 'Jumlah Baris'},
  {id: 'half_page', label: 'Setengah Halaman'},
  {id: 'page', label: 'Satu Halaman'},
  {id: 'two_pages', label: 'Dua Halaman'},
  {id: 'maqra', label: 'Per Maqra\''},
  {id: 'surah', label: 'Satu Surah'},
  {id: 'juz', label: 'Satu Juz'},
];

export const HafalanView: React.FC<HafalanViewProps> = ({onOpenInMushaf}) => {
  const [subTab, setSubTab] = useState<'targets' | 'murajaah' | 'juz_map' | 'bookmarks'>('targets');
  const [activityFilter, setActivityFilter] = useState<'all' | MemorizationActivityType>('all');

  const [targets, setTargets] = useState<MemorizationTarget[]>([]);
  const [reviews, setReviews] = useState<ReviewScheduleItem[]>([]);
  const [juzMap, setJuzMap] = useState<Record<number, JuzProgressItem>>({});
  const [bookmarks, setBookmarks] = useState<BookmarkItem[]>([]);
  const [difficultVerses, setDifficultVerses] = useState<DifficultVerseItem[]>([]);

  // New Target Form
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSurahId, setNewSurahId] = useState(78);
  const [newStartVerse, setNewStartVerse] = useState(1);
  const [newEndVerse, setNewEndVerse] = useState(10);
  const [newActivity, setNewActivity] = useState<MemorizationActivityType>('ziyadah');
  const [newUnit, setNewUnit] = useState<MemorizationTarget['unitType']>('ayat');
  const [selectedJuzDetail, setSelectedJuzDetail] = useState<number | null>(null);

  const loadAll = useCallback(async () => {
    const [t, r, j, b, d] = await Promise.all([
      db.memorizationTargets.orderBy('updatedAt').reverse().toArray(),
      db.reviewSchedules.orderBy('nextReviewDate').toArray(),
      db.juzProgress.toArray(),
      db.bookmarks.orderBy('createdAt').reverse().toArray(),
      db.difficultVerses.orderBy('updatedAt').reverse().toArray(),
    ]);
    setTargets(t);
    setReviews(r);
    const map: Record<number, JuzProgressItem> = {};
    for (const item of j) map[item.juzNumber] = item;
    setJuzMap(map);
    setBookmarks(b);
    setDifficultVerses(d);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleAddTarget = async (e: React.FormEvent) => {
    e.preventDefault();
    const surah = getSurahById(newSurahId);
    const clampedStart = Math.max(1, Math.min(surah.verses_count, newStartVerse));
    const clampedEnd = Math.max(clampedStart, Math.min(surah.verses_count, newEndVerse));
    const title = `QS. ${surah.name_simple} : ${clampedStart}–${clampedEnd}`;
    const now = Date.now();

    await db.memorizationTargets.add({
      title,
      activityType: newActivity,
      unitType: newUnit,
      surahId: surah.id,
      startVerse: clampedStart,
      endVerse: clampedEnd,
      pageNumber: surah.pages[0],
      status: 'sedang_dihafal',
      completedCount: 0,
      createdAt: now,
      updatedAt: now,
    });

    // Also enroll in spaced repetition review schedule automatically
    await db.reviewSchedules.add({
      label: title,
      activityType: newActivity === 'ziyadah' ? 'murajaah_qarib' : newActivity,
      surahId: surah.id,
      startVerse: clampedStart,
      endVerse: clampedEnd,
      intervalDays: 0,
      nextReviewDate: getTodayISO(),
      reviewCount: 0,
      easeFactor: 2.5,
      status: 'sedang_dihafal',
    });

    setShowAddForm(false);
    await loadAll();
  };

  const handleUpdateTargetStatus = async (id: number | undefined, status: MemorizationStatus) => {
    if (!id) return;
    await db.memorizationTargets.update(id, {status, updatedAt: Date.now()});
    await loadAll();
  };

  const handleDeleteTarget = async (id?: number) => {
    if (!id) return;
    await db.memorizationTargets.delete(id);
    await loadAll();
  };

  const handleGradeReview = async (item: ReviewScheduleItem, quality: ReviewQuality) => {
    if (!item.id) return;
    const next = computeNextReview(item, quality);
    await db.reviewSchedules.update(item.id, next);
    await loadAll();
  };

  const handleUpdateJuzStatus = async (juzNumber: number, status: MemorizationStatus) => {
    const existing = juzMap[juzNumber];
    await db.juzProgress.put({
      juzNumber,
      status,
      memorizedPages: existing?.memorizedPages || [],
      updatedAt: Date.now(),
    });
    await loadAll();
  };

  const filteredTargets =
    activityFilter === 'all' ? targets : targets.filter((t) => t.activityType === activityFilter);

  const selectedSurahMeta = getSurahById(newSurahId);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 pb-28 space-y-6">
      {/* Header & Action */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            Manajemen Hafalan & Murajaah
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">
            Kelola Ziyadah, Murajaah Qarib, Murajaah Ba'id, Spaced Repetition, dan Peta 30 Juz.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 dark:bg-emerald-700 flex items-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          Tambah Target Hafalan
        </button>
      </div>

      {/* Add Target Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddTarget}
          className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-4"
        >
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
            Buat Target Hafalan Baru
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Jenis Aktivitas
              </label>
              <select
                value={newActivity}
                onChange={(e) => setNewActivity(e.target.value as MemorizationActivityType)}
                className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
              >
                <option value="ziyadah">1. Ziyadah (Hafalan Baru)</option>
                <option value="murajaah_qarib">2. Murajaah Qarib (Baru Selesai)</option>
                <option value="murajaah_baid">3. Murajaah Ba'id (Hafalan Lama)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Satuan Target
              </label>
              <select
                value={newUnit}
                onChange={(e) => setNewUnit(e.target.value as MemorizationTarget['unitType'])}
                className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
              >
                {UNIT_OPTIONS.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Surah
              </label>
              <select
                value={newSurahId}
                onChange={(e) => {
                  const id = Number(e.target.value);
                  setNewSurahId(id);
                  setNewStartVerse(1);
                  setNewEndVerse(Math.min(10, getSurahById(id).verses_count));
                }}
                className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
              >
                {SURAHS.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.id}. {s.name_simple} ({s.verses_count} ayat)
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                  Ayat Awal
                </label>
                <input
                  type="number"
                  min={1}
                  max={selectedSurahMeta.verses_count}
                  value={newStartVerse}
                  onChange={(e) => setNewStartVerse(Number(e.target.value) || 1)}
                  className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                  Ayat Akhir
                </label>
                <input
                  type="number"
                  min={1}
                  max={selectedSurahMeta.verses_count}
                  value={newEndVerse}
                  onChange={(e) => setNewEndVerse(Number(e.target.value) || 1)}
                  className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs font-mono-num"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="min-h-[40px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium"
            >
              Batal
            </button>
            <button
              type="submit"
              className="min-h-[40px] px-5 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900"
            >
              Simpan Target & Jadwalkan Murajaah
            </button>
          </div>
        </form>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-stone-900 overflow-x-auto">
        {[
          {id: 'targets', label: `Target (${targets.length})`},
          {id: 'murajaah', label: `Jadwal Spaced Repetition (${reviews.length})`},
          {id: 'juz_map', label: 'Peta Hafalan 30 Juz'},
          {id: 'bookmarks', label: `Bookmark & Ayat Sulit (${bookmarks.length + difficultVerses.length})`},
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id as typeof subTab)}
            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              subTab === tab.id
                ? 'bg-white dark:bg-[#1A2622] text-emerald-900 dark:text-emerald-300 font-semibold shadow-xs'
                : 'text-stone-600 dark:text-stone-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: TARGETS (ZIYADAH / QARIB / BA'ID) */}
      {subTab === 'targets' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              {id: 'all', label: 'Semua Aktivitas'},
              {id: 'ziyadah', label: 'Ziyadah (Baru)'},
              {id: 'murajaah_qarib', label: 'Murajaah Qarib'},
              {id: 'murajaah_baid', label: 'Murajaah Ba\'id'},
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setActivityFilter(f.id as typeof activityFilter)}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium border ${
                  activityFilter === f.id
                    ? 'border-emerald-700 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-300'
                    : 'border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-400'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          {filteredTargets.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-10 text-center space-y-3">
              <p className="text-sm text-stone-600 dark:text-stone-400">
                Belum ada target hafalan pada kategori ini.
              </p>
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="min-h-[42px] px-4 rounded-xl bg-emerald-800 text-white text-xs font-medium"
              >
                Buat Target Pertama
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTargets.map((t) => (
                <div
                  key={t.id}
                  className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-stone-500 dark:text-stone-400">
                        {t.activityType === 'ziyadah'
                          ? 'Ziyadah'
                          : t.activityType === 'murajaah_qarib'
                            ? 'Murajaah Qarib'
                            : 'Murajaah Ba\'id'}{' '}
                        · Satuan {UNIT_OPTIONS.find((u) => u.id === t.unitType)?.label || t.unitType}
                      </div>
                      <h3 className="text-base font-bold text-stone-900 dark:text-stone-100 mt-0.5">
                        {t.title}
                      </h3>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteTarget(t.id)}
                      aria-label={`Hapus target ${t.title}`}
                      className="p-2 text-stone-400 hover:text-red-600 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-stone-200/70 dark:border-stone-800">
                    <select
                      value={t.status}
                      onChange={(e) => handleUpdateTargetStatus(t.id, e.target.value as MemorizationStatus)}
                      aria-label={`Status hafalan ${t.title}`}
                      className="min-h-[38px] rounded-lg border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-2.5 text-xs"
                    >
                      {(Object.keys(STATUS_LABELS) as MemorizationStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => onOpenInMushaf(t.surahId, t.pageNumber || 1, 'ayah', true)}
                      className="min-h-[38px] px-3.5 rounded-lg bg-emerald-800 text-white text-xs font-medium flex items-center gap-1.5"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      Hafalkan
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: SPACED REPETITION MURAJAAH */}
      {subTab === 'murajaah' && (
        <div className="space-y-4">
          <p className="text-xs text-stone-600 dark:text-stone-400">
            Jadwal pengulangan adaptif mengikuti interval <strong>Hari sama → 1 hari → 3 hari → 7 hari → 14 hari → 30 hari</strong> dan menyesuaikan otomatis berdasarkan kelancaran bacaan Anda.
          </p>

          {reviews.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-10 text-center text-sm text-stone-500">
              Belum ada jadwal murajaah. Tambahkan target hafalan untuk memulai jadwal otomatis.
            </div>
          ) : (
            <div className="space-y-3">
              {reviews.map((r) => {
                const due = isDueTodayOrOverdue(r.nextReviewDate);
                return (
                  <div
                    key={r.id}
                    className={`rounded-2xl border bg-white dark:bg-[#131C19] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      due
                        ? 'border-emerald-700/70 dark:border-emerald-600/70'
                        : 'border-stone-200 dark:border-stone-800'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-2">
                        <CalendarClock className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                        <span>
                          {due ? 'Waktunya Murajaah Hari Ini' : `Jadwal berikutnya: ${r.nextReviewDate}`}
                        </span>
                        <span>·</span>
                        <span>Diulang {r.reviewCount}×</span>
                      </div>
                      <div className="text-base font-bold text-stone-900 dark:text-stone-100">
                        {r.label}
                      </div>
                      <div className="text-xs text-stone-500 dark:text-stone-400">
                        Status: {STATUS_LABELS[r.status]} · Interval saat ini: {r.intervalDays} hari
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenInMushaf(r.surahId, getSurahById(r.surahId).pages[0], 'ayah', true)}
                        className="min-h-[38px] px-3 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-medium"
                      >
                        Buka Ayat
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGradeReview(r, 'sulit')}
                        className="min-h-[38px] px-3 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 text-xs font-medium"
                      >
                        Sulit (1h)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGradeReview(r, 'sedang')}
                        className="min-h-[38px] px-3 rounded-lg bg-stone-200 dark:bg-stone-800 text-stone-800 dark:text-stone-200 text-xs font-medium"
                      >
                        Sedang
                      </button>
                      <button
                        type="button"
                        onClick={() => handleGradeReview(r, 'lancar')}
                        className="min-h-[38px] px-3 rounded-lg bg-emerald-800 text-white text-xs font-medium flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Lancar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: 30-JUZ INTERACTIVE MEMORIZATION MAP */}
      {subTab === 'juz_map' && (
        <div className="space-y-6">
          <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-6 gap-3">
            {JUZS.map((j) => {
              const prog = juzMap[j.juz_number];
              const status: MemorizationStatus = prog?.status || 'belum_dihafal';
              const surahIds = Object.keys(j.verse_mapping).map(Number);
              const firstSurah = getSurahById(surahIds[0] || 1);

              const cardStyle =
                status === 'sudah_setor_guru' || status === 'sudah_dihafal'
                  ? 'border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/40'
                  : status === 'sedang_dihafal'
                    ? 'border-emerald-500/50 bg-white dark:bg-[#131C19]'
                    : status === 'perlu_penguatan'
                      ? 'border-amber-600/60 bg-amber-50/40 dark:bg-amber-950/20'
                      : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19]';

              return (
                <button
                  key={j.juz_number}
                  type="button"
                  onClick={() => setSelectedJuzDetail(j.juz_number)}
                  className={`rounded-2xl border p-3.5 text-left transition-colors hover:border-emerald-700 ${cardStyle}`}
                >
                  <div className="text-xs font-mono-num font-bold text-emerald-800 dark:text-emerald-400">
                    Juz {j.juz_number}
                  </div>
                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate mt-1">
                    {firstSurah.name_simple}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                    {STATUS_LABELS[status]}
                  </div>
                </button>
              );
            })}
          </div>

          {selectedJuzDetail && (() => {
            const juzInfo = JUZS.find((j) => j.juz_number === selectedJuzDetail)!;
            const currentStatus = juzMap[selectedJuzDetail]?.status || 'belum_dihafal';
            const entries = Object.entries(juzInfo.verse_mapping);

            return (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-200 dark:border-stone-800 pb-4">
                  <div>
                    <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                      Detail Juz {selectedJuzDetail}
                    </h3>
                    <p className="text-xs text-stone-500 dark:text-stone-400">
                      {juzInfo.verses_count} ayat · {entries.length} surah tercakup
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={currentStatus}
                      onChange={(e) =>
                        handleUpdateJuzStatus(selectedJuzDetail, e.target.value as MemorizationStatus)
                      }
                      aria-label={`Status Juz ${selectedJuzDetail}`}
                      className="min-h-[40px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs font-medium"
                    >
                      {(Object.keys(STATUS_LABELS) as MemorizationStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {entries.map(([sId, rangeStr]) => {
                    const s = getSurahById(Number(sId));
                    return (
                      <button
                        key={sId}
                        type="button"
                        onClick={() => onOpenInMushaf(s.id, s.pages[0], 'ayah')}
                        className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 dark:border-stone-800 px-3.5 py-2.5 text-left hover:border-emerald-700"
                      >
                        <div>
                          <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                            {s.id}. {s.name_simple}
                          </div>
                          <div className="text-[11px] text-stone-500 dark:text-stone-400">
                            Ayat {rangeStr} · Hal. {s.pages[0]}
                          </div>
                        </div>
                        <span className="font-quran text-lg text-emerald-800 dark:text-emerald-400">
                          {s.name_arabic}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* TAB 4: BOOKMARKS & DIFFICULT VERSES */}
      {subTab === 'bookmarks' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
              <Bookmark className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              Bookmark Tersimpan ({bookmarks.length})
            </div>
            {bookmarks.length === 0 ? (
              <p className="text-xs text-stone-500 py-4">Belum ada ayat yang ditandai sebagai bookmark.</p>
            ) : (
              <div className="space-y-2">
                {bookmarks.map((bm) => (
                  <div
                    key={bm.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-800 px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenInMushaf(bm.surahId, bm.page_number, 'ayah')}
                      className="text-left flex-1"
                    >
                      <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                        QS. {getSurahById(bm.surahId).name_simple} : {bm.verseNumber}
                      </div>
                      <div className="text-xs text-stone-500">Halaman {bm.page_number}</div>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (bm.id) await db.bookmarks.delete(bm.id);
                        await loadAll();
                      }}
                      className="p-2 text-stone-400 hover:text-red-600"
                      aria-label={`Hapus bookmark ${bm.verse_key}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-stone-900 dark:text-stone-100">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              Ayat Sulit untuk Penguatan ({difficultVerses.length})
            </div>
            {difficultVerses.length === 0 ? (
              <p className="text-xs text-stone-500 py-4">Belum ada ayat sulit yang ditandai dari Mushaf.</p>
            ) : (
              <div className="space-y-2">
                {difficultVerses.map((dv) => (
                  <div
                    key={dv.verse_key}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-800 px-3.5 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenInMushaf(dv.surahId, getSurahById(dv.surahId).pages[0], 'ayah', true)}
                      className="text-left flex-1"
                    >
                      <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                        QS. {getSurahById(dv.surahId).name_simple} : {dv.verseNumber}
                      </div>
                      <div className="text-xs text-stone-500">{dv.note}</div>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await db.difficultVerses.delete(dv.verse_key);
                        await loadAll();
                      }}
                      className="p-2 text-stone-400 hover:text-red-600"
                      aria-label={`Hapus tanda sulit ${dv.verse_key}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
