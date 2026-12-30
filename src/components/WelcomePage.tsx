import React, {useMemo, useState} from 'react';
import {
  ArrowRight,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Clock,
  Compass,
  MapPin,
} from 'lucide-react';
import {
  computeQiblaInfo,
  type DailyPrayerSchedule,
  formatClockHHMM,
  formatCountdownHMS,
} from '../services/prayerService';
import {getSurahById} from '../services/quranApi';
import type {MushafMode, PrayerLocation, UserPreferences} from '../types/quran';
import {AppLogo} from './AppLogo';
import {ThemeSwatchPicker} from './ThemeSwatchPicker';

interface WelcomePageProps {
  prefs: UserPreferences;
  prayerLocation: PrayerLocation;
  prayerSchedule: DailyPrayerSchedule;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onEnterDashboard: () => void;
  onOpenMushaf: (surahId: number, pageNumber: number, mode: MushafMode, startMemo?: boolean) => void;
  onOpenPrayerQibla: () => void;
}

interface DailyInspiration {
  arabic: string;
  translation: string;
  source: string;
  reflection: string;
}

const DAILY_INSPIRATIONS: DailyInspiration[] = [
  {
    arabic: 'خَيْرُكُمْ مَنْ تَعَلَّمَ الْقُرْآنَ وَعَلَّمَهُ',
    translation: 'Sebaik-baik kalian adalah orang yang mempelajari Al-Qur’an dan mengajarkannya.',
    source: 'HR. Al-Bukhari no. 5027',
    reflection:
      'Setiap ayat yang engkau ulangi hari ini bukan sekadar hafalan di ingatan, melainkan cahaya yang menenangkan hati, menuntun langkah, dan menjadi syafaat di hari kelak.',
  },
  {
    arabic: 'وَلَقَدْ يَسَّرْنَا ٱلْقُرْءَانَ لِلذِّكْرِ فَهَلْ مِن مُّدَّكِرٍ',
    translation: 'Dan sungguh, telah Kami mudahkan Al-Qur’an untuk peringatan, maka adakah orang yang mau mengambil pelajaran?',
    source: 'QS. Al-Qamar: 17',
    reflection:
      'Allah sendiri yang menjamin kemudahan menghafal firman-Nya. Mulailah dari beberapa ayat dengan istiqamah, niscaya keberkahan akan mengalir dalam waktu dan kehidupanmu.',
  },
  {
    arabic: 'إِنَّ هَـٰذَا ٱلْقُرْءَانَ يَهْدِى لِلَّتِى هِىَ أَقْوَمُ',
    translation: 'Sungguh, Al-Qur’an ini memberi petunjuk ke (jalan) yang paling lurus.',
    source: 'QS. Al-Isra’: 9',
    reflection:
      'Ketika urusan terasa berat dan arah hidup kabur, dekatilah Al-Qur’an. Hati yang akrab dengan kalamullah senantiasa dilapangkan dan dijaga dari kegelisahan.',
  },
  {
    arabic: 'اقْرَءُوا الْقُرْآنَ فَإِنَّهُ يَأْتِي يَوْمَ الْقِيَامَةِ شَفِيعًا لِأَصْحَابِهِ',
    translation: 'Bacalah Al-Qur’an, karena sesungguhnya ia akan datang pada hari kiamat sebagai pemberi syafaat bagi para sahabatnya.',
    source: 'HR. Muslim no. 804',
    reflection:
      'Jadilah sahabat Al-Qur’an di waktu lapang maupun sempit. Sedikit namun rutin setiap hari jauh lebih dicintai dan lebih mengokohkan hafalan.',
  },
  {
    arabic: 'أَلَا بِذِكْرِ ٱللَّهِ تَطْمَئِنُّ ٱلْقُلُوبُ',
    translation: 'Ingatlah, hanya dengan mengingat Allah hati menjadi tenteram.',
    source: 'QS. Ar-Ra’d: 28',
    reflection:
      'Luangkan waktu terbaikmu sebelum fajar atau selepas shalat untuk membaca, memurajaah, dan merenungi maknanya—sebab ketenangan sejati lahir dari ayat-ayat-Nya.',
  },
];

export const WelcomePage: React.FC<WelcomePageProps> = ({
  prefs,
  prayerLocation,
  prayerSchedule,
  onUpdatePrefs,
  onEnterDashboard,
  onOpenMushaf,
  onOpenPrayerQibla,
}) => {
  const initialIndex = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 0);
    const dayOfYear = Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    return dayOfYear % DAILY_INSPIRATIONS.length;
  }, []);

  const [quoteIdx, setQuoteIdx] = useState(initialIndex);
  const quote = DAILY_INSPIRATIONS[quoteIdx];

  const qibla = useMemo(
    () => computeQiblaInfo(prayerLocation.lat, prayerLocation.lng),
    [prayerLocation.lat, prayerLocation.lng],
  );

  const lastRead = prefs.lastRead || {
    surahId: 1,
    verseNumber: 1,
    pageNumber: 1,
    mode: 'ayah' as MushafMode,
  };
  const lastReadSurah = getSurahById(lastRead.surahId);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pt-5 sm:pt-7 pb-28 space-y-6">
      {/* Top Page Indicator & Eye-Comfort Theme Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-xl border border-[#D8CEB8] dark:border-stone-800 bg-white/80 dark:bg-[#131C19] p-1 text-xs">
          <span className="px-3 py-1.5 rounded-lg bg-emerald-800 text-white dark:bg-emerald-700 font-semibold">
            Halaman 1 · Sambutan
          </span>
          <button
            type="button"
            onClick={onEnterDashboard}
            className="px-3 py-1.5 rounded-lg text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 font-medium transition-colors"
          >
            Halaman 2 · Beranda Utama
          </button>
        </div>

        <ThemeSwatchPicker
          value={prefs.theme}
          onChange={(theme) => onUpdatePrefs({theme})}
          variant="compact"
        />
      </div>

      {/* Illuminated Serene Frontispiece Card */}
      <section className="relative overflow-hidden mushaf-canvas rounded-3xl border border-[#C9A84C]/55 dark:border-stone-800 px-5 py-8 sm:px-10 sm:py-11 shadow-xs">
        {/* Subtle Islamic Corner Flourishes (Lightweight Pure SVG, < 1KB) */}
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="pointer-events-none absolute top-3 left-3 w-16 h-16 sm:w-20 sm:h-20 text-[#C9A84C]/35 dark:text-[#C9A84C]/20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        >
          <path d="M8 8 H72 M8 8 V72" />
          <path d="M18 18 H54 M18 18 V54" />
          <rect x="14" y="14" width="12" height="12" transform="rotate(45 20 20)" />
        </svg>
        <svg
          aria-hidden="true"
          viewBox="0 0 120 120"
          className="pointer-events-none absolute bottom-3 right-3 w-16 h-16 sm:w-20 sm:h-20 text-[#C9A84C]/35 dark:text-[#C9A84C]/20 rotate-180"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.2"
        >
          <path d="M8 8 H72 M8 8 V72" />
          <path d="M18 18 H54 M18 18 V54" />
          <rect x="14" y="14" width="12" height="12" transform="rotate(45 20 20)" />
        </svg>

        <div className="relative z-10 max-w-3xl mx-auto text-center space-y-6">
          {/* Date & Bismillah */}
          <div className="space-y-1.5">
            <p className="text-[11px] sm:text-xs font-medium tracking-wide text-emerald-800 dark:text-emerald-400">
              {prayerSchedule.hijriDate ? `${prayerSchedule.hijriDate} · ` : ''}
              {prayerSchedule.gregorianDate}
            </p>
            <div className="font-quran text-2xl sm:text-3xl text-emerald-950 dark:text-emerald-200 leading-relaxed">
              بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
            </div>
          </div>

          {/* Official Emblem & Title */}
          <div className="flex flex-col items-center gap-3">
            <AppLogo size="lg" className="ring-4 ring-[#C9A84C]/20" />
            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
                QUR&apos;AN HAFALAN PARA SAHABAT
              </h1>
              <p className="text-xs sm:text-sm font-semibold tracking-widest uppercase text-[#8A6D23] dark:text-[#D4AF37]">
                Baca &bull; Hafalkan &bull; Pahami &bull; Murajaah
              </p>
            </div>
          </div>

          {/* Editorial Divider */}
          <div className="flex items-center justify-center gap-3" aria-hidden="true">
            <span className="h-px w-16 sm:w-24 bg-[#C9A84C]/50" />
            <span className="w-2 h-2 rotate-45 border border-[#C9A84C]" />
            <span className="h-px w-16 sm:w-24 bg-[#C9A84C]/50" />
          </div>

          {/* Daily Curated Motivational Pearl */}
          <div className="rounded-2xl border border-[#D8CEB8]/90 dark:border-stone-800 bg-white/80 dark:bg-[#111A17]/85 px-5 py-6 sm:px-8 sm:py-7 space-y-3.5 text-center">
            <div
              dir="rtl"
              className="font-quran text-2xl sm:text-3xl leading-[2.05] text-stone-900 dark:text-stone-100"
            >
              {quote.arabic}
            </div>
            <p className="font-editorial italic text-sm sm:text-base text-stone-800 dark:text-stone-200 leading-relaxed">
              &ldquo;{quote.translation}&rdquo;
            </p>
            <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-400">
              — {quote.source}
            </p>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed max-w-2xl mx-auto pt-1">
              {quote.reflection}
            </p>

            {/* Calm Quote Navigation */}
            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() =>
                  setQuoteIdx((i) => (i - 1 + DAILY_INSPIRATIONS.length) % DAILY_INSPIRATIONS.length)
                }
                aria-label="Motivasi sebelumnya"
                className="min-h-[36px] min-w-[36px] rounded-xl border border-stone-200 dark:border-stone-700 flex items-center justify-center text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-mono-num text-stone-500 dark:text-stone-400">
                Hikmah {quoteIdx + 1} / {DAILY_INSPIRATIONS.length}
              </span>
              <button
                type="button"
                onClick={() => setQuoteIdx((i) => (i + 1) % DAILY_INSPIRATIONS.length)}
                aria-label="Motivasi berikutnya"
                className="min-h-[36px] min-w-[36px] rounded-xl border border-stone-200 dark:border-stone-700 flex items-center justify-center text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={onEnterDashboard}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 flex items-center justify-center gap-2 transition-colors"
            >
              <span>Masuk ke Beranda Utama</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() =>
                onOpenMushaf(lastRead.surahId, lastRead.pageNumber, lastRead.mode, false)
              }
              className="min-h-[48px] px-5 py-3 rounded-xl border border-emerald-800/40 dark:border-emerald-600/50 bg-white/80 dark:bg-[#131C19] text-emerald-900 dark:text-emerald-300 text-sm font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-center gap-2 transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              <span>Lanjut {lastReadSurah.name_simple} · Hal. {lastRead.pageNumber}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Live Prayer Time & Qibla Companion Strip */}
      <section className="grid grid-cols-1 md:grid-cols-12 gap-4">
        <button
          type="button"
          onClick={onOpenPrayerQibla}
          className="md:col-span-7 text-left rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 hover:border-emerald-700/60 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-400">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>Waktu Shalat Berikutnya</span>
              </div>
              <div className="text-xl font-bold text-stone-900 dark:text-stone-100">
                {prayerSchedule.nextPrayerName}{' '}
                <span className="font-mono-num text-emerald-800 dark:text-emerald-400">
                  {formatClockHHMM(prayerSchedule.nextPrayerTime)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-stone-500 dark:text-stone-400 truncate">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  {prayerLocation.label}
                  {prayerLocation.subLabel ? ` · ${prayerLocation.subLabel}` : ''}
                </span>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div className="text-[11px] text-stone-500 dark:text-stone-400">Menuju Azan</div>
              <div className="text-lg sm:text-xl font-bold font-mono-num text-stone-900 dark:text-stone-100">
                -{formatCountdownHMS(prayerSchedule.nextPrayerCountdownMs)}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-stone-200/70 dark:border-stone-800 text-xs">
            <span className="text-stone-500 dark:text-stone-400">
              {prayerSchedule.effectiveMethodLabel}
            </span>
            <span className="font-semibold text-emerald-800 dark:text-emerald-400 flex items-center gap-1">
              <span>Buka Jadwal &amp; Azan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenPrayerQibla}
          className="md:col-span-5 text-left rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 hover:border-emerald-700/60 transition-colors flex flex-col justify-between gap-3"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-400">
                <Compass className="w-3.5 h-3.5 shrink-0" />
                <span>Pencari Arah Kiblat</span>
              </div>
              <div className="text-xl font-bold font-mono-num text-stone-900 dark:text-stone-100">
                {qibla.bearing.toFixed(1)}°
              </div>
              <div className="text-xs text-stone-500 dark:text-stone-400">
                {qibla.cardinalLabel} · {qibla.distanceKm.toLocaleString('id-ID')} km ke Ka&apos;bah
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800 flex items-center justify-center shrink-0">
              <Compass className="w-5 h-5 text-emerald-800 dark:text-emerald-400" />
            </div>
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-stone-200/70 dark:border-stone-800 text-xs">
            <span className="text-stone-500 dark:text-stone-400">Kompas Sensor Real-Time</span>
            <span className="font-semibold text-emerald-800 dark:text-emerald-400 flex items-center gap-1">
              <span>Buka Kompas</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </div>
        </button>
      </section>

      {/* Dignified Footer Credit */}
      <footer className="text-center text-xs text-stone-500 dark:text-stone-400 pt-1">
        Dirancang oleh <strong className="text-stone-700 dark:text-stone-300">Ahmad Mahbubi Ansori, S.H, M.Pd</strong> · Mushaf Madinah Rasm Utsmani · 100% Siap Offline
      </footer>
    </div>
  );
};
