import React, {useEffect, useState} from 'react';
import {ArrowRight, BookOpen, CalendarClock, Compass, Download, HeartHandshake, History, Mic, Play, Target} from 'lucide-react';
import {tr} from '../data/i18n';
import {db} from '../db/sakitaDb';
import {getSurahById} from '../services/quranApi';
import {isDueTodayOrOverdue} from '../services/spacedRepetition';
import type {
  MushafMode,
  ReviewScheduleItem,
  UserPreferences,
} from '../types/quran';
import {AppLogo} from './AppLogo';
import {PWAInstallButton} from './PWAInstallButton';
import {ThemeSwatchPicker} from './ThemeSwatchPicker';

interface HomeViewProps {
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onOpenMushaf: (surahId: number, pageNumber: number, mode: MushafMode, startMemo?: boolean) => void;
  onOpenTasmi: () => void;
  onOpenHafalan: () => void;
  onOpenHistory: () => void;
  onOpenInfaq: () => void;
  onOpenOfflineCenter: () => void;
  onOpenWelcomePage: () => void;
  onOpenPrayerQibla: () => void;
}

const QUICK_SURAHS = [
  {id: 1, note: 'Pembukaan · Hal. 1'},
  {id: 18, note: 'Al-Kahfi · Hal. 293'},
  {id: 36, note: 'Yasin · Hal. 440'},
  {id: 67, note: 'Al-Mulk · Hal. 562'},
  {id: 78, note: 'An-Naba · Juz 30'},
  {id: 112, note: 'Al-Ikhlas · Offline'},
];

export const HomeView: React.FC<HomeViewProps> = ({
  prefs,
  onUpdatePrefs,
  onOpenMushaf,
  onOpenTasmi,
  onOpenHafalan,
  onOpenHistory,
  onOpenInfaq,
  onOpenOfflineCenter,
  onOpenWelcomePage,
  onOpenPrayerQibla,
}) => {
  const [dueReviews, setDueReviews] = useState<ReviewScheduleItem[]>([]);
  const [stats, setStats] = useState({
    bookmarks: 0,
    activeTargets: 0,
    juzMemorized: 0,
    sessions: 0,
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      const [reviews, bookmarks, targets, juzs, sessions] = await Promise.all([
        db.reviewSchedules.toArray(),
        db.bookmarks.count(),
        db.memorizationTargets.count(),
        db.juzProgress.toArray(),
        db.recitationSessions.count(),
      ]);
      if (!active) return;
      setDueReviews(reviews.filter((r) => isDueTodayOrOverdue(r.nextReviewDate)));
      setStats({
        bookmarks,
        activeTargets: targets,
        juzMemorized: juzs.filter((j) => j.status === 'sudah_dihafal' || j.status === 'sudah_setor_guru').length,
        sessions,
      });
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const lastRead = prefs.lastRead || {surahId: 1, verseNumber: 1, pageNumber: 1, mode: 'ayah' as MushafMode};
  const lastReadSurah = getSurahById(lastRead.surahId);
  const lastMemo = prefs.lastMemorized;
  const lastMemoSurah = lastMemo ? getSurahById(lastMemo.surahId) : null;

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-5 sm:pt-6 pb-28 space-y-6">
      {/* Page 1 / Page 2 Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-xl border border-[#D8CEB8] dark:border-stone-800 bg-white/80 dark:bg-[#131C19] p-1 text-xs">
          <button
            type="button"
            onClick={onOpenWelcomePage}
            className="px-3 py-1.5 rounded-lg text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 font-medium transition-colors"
          >
            Halaman 1 · Sambutan
          </button>
          <span className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white dark:bg-emerald-700 font-semibold">
            Halaman 2 · Beranda Utama
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenPrayerQibla}
          className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-[#D8CEB8] dark:border-stone-800 bg-white/90 dark:bg-[#131C19] text-xs font-semibold text-emerald-900 dark:text-emerald-300 hover:border-emerald-700 flex items-center gap-1.5 transition-colors"
        >
          <Compass className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          <span>Waktu Shalat &amp; Kompas Kiblat</span>
        </button>
      </div>

      {/* Greeting & Focal Action Section */}
      <section className="rounded-3xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 sm:p-8 lg:p-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-xs font-medium text-emerald-800 dark:text-emerald-400">
              {tr(prefs.language, 'tagline')}
            </p>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-stone-900 dark:text-stone-100 [text-wrap:balance]">
              {tr(prefs.language, 'salam')}
            </h1>
            <p className="text-sm sm:text-base text-stone-600 dark:text-stone-400 max-w-xl leading-relaxed">
              {tr(prefs.language, 'salamSub')}
            </p>

            {/* Primary Actions — One dominant CTA + calm secondary */}
            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenMushaf(lastRead.surahId, lastRead.pageNumber, 'ayah', true)}
                className="min-h-[48px] px-6 py-3 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 flex items-center gap-2 transition-colors"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>{tr(prefs.language, 'startMemorizing')}</span>
              </button>

              <button
                type="button"
                onClick={onOpenTasmi}
                className="min-h-[48px] px-5 py-3 rounded-xl border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-sm font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-2 transition-colors"
              >
                <Mic className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span>{tr(prefs.language, 'startTasmi')}</span>
              </button>

              <PWAInstallButton language={prefs.language} variant="compact" />
              <button
                type="button"
                onClick={onOpenOfflineCenter}
                className="min-h-[40px] flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-300 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/40 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 shrink-0" />
                <span>Paket Offline 30 Juz</span>
              </button>
            </div>

            {/* Quick Eye-Comfort Background Switcher */}
            <div className="pt-2">
              <ThemeSwatchPicker
                value={prefs.theme}
                onChange={(theme) => onUpdatePrefs({theme})}
                variant="compact"
              />
            </div>
          </div>

          {/* Right Continue Reading & Memorizing Cards */}
          <div className="lg:col-span-5 space-y-3">
            <button
              type="button"
              onClick={() => onOpenMushaf(lastRead.surahId, lastRead.pageNumber, lastRead.mode)}
              className="w-full text-left rounded-2xl border mushaf-canvas p-5 hover:border-emerald-700/70 transition-colors flex items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
                  {tr(prefs.language, 'continueRead')}
                </div>
                <div className="text-base font-bold text-stone-900 dark:text-stone-100 truncate">
                  {lastReadSurah.id}. {lastReadSurah.name_simple}
                </div>
                <div className="text-xs text-stone-600 dark:text-stone-400">
                  Ayat {lastRead.verseNumber} · Halaman {lastRead.pageNumber}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-quran text-2xl text-emerald-900 dark:text-emerald-300">
                  {lastReadSurah.name_arabic}
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 dark:text-emerald-400 mt-1">
                  Lanjutkan <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                lastMemo
                  ? onOpenMushaf(lastMemo.surahId, lastMemo.pageNumber, 'ayah', true)
                  : onOpenMushaf(1, 1, 'ayah', true)
              }
              className="w-full text-left rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/50 p-4 hover:border-emerald-700/60 transition-colors flex items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
                  {tr(prefs.language, 'continueMemo')}
                </div>
                <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate mt-0.5">
                  {lastMemoSurah
                    ? `${lastMemoSurah.name_simple} · Ayat ${lastMemo?.verseNumber}`
                    : 'Mulai sesi hafalan pertama (Al-Fatihah)'}
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-stone-400 shrink-0" />
            </button>
          </div>
        </div>
      </section>

      {/* Daily Target & Today's Murajaah */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Target Hafalan Hari Ini */}
        <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Target className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                {tr(prefs.language, 'todayTarget')}
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenHafalan}
              className="text-xs font-medium text-emerald-800 dark:text-emerald-400 hover:underline"
            >
              Atur Target
            </button>
          </div>

          <div className="py-2">
            <div className="text-lg font-bold text-stone-900 dark:text-stone-100">
              {prefs.dailyTargetLabel}
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
              Istiqamah menghafal sedikit demi sedikit setiap hari lebih utama dan lebih kuat melekat.
            </p>
          </div>

          {/* Quiet Progress Summary Row */}
          <div className="pt-4 border-t border-stone-200/70 dark:border-stone-800 grid grid-cols-3 gap-4 text-center">
            <div>
              <div className="text-xl font-bold font-mono-num text-stone-900 dark:text-stone-100">
                {stats.juzMemorized}
                <span className="text-xs font-normal text-stone-400">/30</span>
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">Juz Terjaga</div>
            </div>
            <div>
              <div className="text-xl font-bold font-mono-num text-stone-900 dark:text-stone-100">
                {stats.activeTargets}
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">Target Aktif</div>
            </div>
            <div>
              <div className="text-xl font-bold font-mono-num text-stone-900 dark:text-stone-100">
                {stats.bookmarks}
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">Bookmark</div>
            </div>
          </div>
        </div>

        {/* Jadwal Murajaah Hari Ini */}
        <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <CalendarClock className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                {tr(prefs.language, 'todayMurajaah')}
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenHafalan}
              className="text-xs font-medium text-emerald-800 dark:text-emerald-400 hover:underline"
            >
              Lihat Semua
            </button>
          </div>

          {dueReviews.length === 0 ? (
            <div className="py-6 text-center space-y-3">
              <p className="text-sm text-stone-500 dark:text-stone-400">
                {tr(prefs.language, 'noMurajaahToday')}
              </p>
              <button
                type="button"
                onClick={onOpenHafalan}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                Buat Jadwal Murajaah
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {dueReviews.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenMushaf(item.surahId, getSurahById(item.surahId).pages[0], 'ayah', true)}
                  className="w-full min-h-[54px] flex items-center justify-between gap-3 rounded-xl border border-stone-200 dark:border-stone-800 px-4 py-2.5 text-left hover:border-emerald-700/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                      {item.label}
                    </div>
                    <div className="text-xs text-stone-500 dark:text-stone-400">
                      {item.activityType === 'murajaah_qarib' ? 'Murajaah Qarib' : 'Murajaah Ba\'id'} · Interval{' '}
                      {item.intervalDays} hari
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Instant Reading Access — Zero Login Required */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
            Akses Cepat Mushaf (Tanpa Akun)
          </h2>
          <button
            type="button"
            onClick={() => onOpenMushaf(1, 1, 'page')}
            className="text-xs font-medium text-emerald-800 dark:text-emerald-400 hover:underline flex items-center gap-1"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Buka Mode Halaman 604
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {QUICK_SURAHS.map((q) => {
            const s = getSurahById(q.id);
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => onOpenMushaf(s.id, s.pages[0], 'ayah')}
                className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#131C19] p-4 text-left hover:border-emerald-700/60 transition-colors space-y-2"
              >
                <div className="font-quran text-2xl text-right text-emerald-900 dark:text-emerald-300">
                  {s.name_arabic}
                </div>
                <div>
                  <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                    {s.name_simple}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                    {q.note}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Riwayat Aplikasi & Infaq Pembangunan Pondok Qur'an Para Sahabat */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <button
          type="button"
          onClick={onOpenHistory}
          className="w-full text-left rounded-2xl border border-[#D8CEB8] dark:border-stone-800 bg-[#FBF7EC] dark:bg-[#131C19] p-5 hover:border-emerald-700/70 transition-colors flex flex-col justify-between gap-4"
        >
          <div className="flex items-start gap-4 min-w-0">
            <AppLogo size="md" />
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-400">
                <History className="w-3.5 h-3.5 shrink-0" />
                <span>{tr(prefs.language, 'navHistory')}</span>
              </div>
              <div className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
                QUR&apos;AN HAFALAN PARA SAHABAT
              </div>
              <div className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                Dirancang Oleh Ahmad Mahbubi Ansori, S.H, M.Pd · Baca motivasi menghafal Al-Qur&apos;an &amp; keberkahannya
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
            Buka Riwayat Aplikasi
            <ArrowRight className="w-4 h-4" />
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenInfaq}
          className="w-full text-left rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 hover:border-emerald-700/70 transition-colors flex flex-col justify-between gap-4"
        >
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center shrink-0">
              <HeartHandshake className="w-5 h-5 text-emerald-800 dark:text-emerald-400" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="text-xs font-medium text-emerald-800 dark:text-emerald-400">
                Ladang Amal Jariyah · Sukarela
              </div>
              <div className="text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
                Infaq Pembangunan Pondok Qur&apos;an Para Sahabat
              </div>
              <div className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
                Transfer BSI <span className="font-mono-num font-semibold">7197712982</span> a.n. Pondok Qur&apos;an Para Sahabat atau pindai QRIS resmi.
              </div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
            Lihat Rekening BSI &amp; QRIS
            <ArrowRight className="w-4 h-4" />
          </span>
        </button>
      </section>
    </div>
  );
};
