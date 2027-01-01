import {lazy, Suspense, useCallback, useEffect, useState} from 'react';
import {AdhanOverlay} from './components/AdhanOverlay';
import {AppLogo} from './components/AppLogo';
import {AudioTikrarBar} from './components/AudioTikrarBar';
import {Navigation} from './components/Navigation';
import {OfflineIndicator} from './components/PWAInstallButton';
import {WelcomePage} from './components/WelcomePage';
import {EYE_COMFORT_THEMES, getThemeOption} from './data/themes';
import {
  db,
  DEFAULT_PRAYER_LOCATION,
  DEFAULT_PRAYER_SETTINGS,
  DEFAULT_PREFERENCES,
  loadPreferences,
  savePreferences,
} from './db/sakitaDb';
import {useAdhanReminder} from './hooks/useAdhanReminder';
import {useQuranAudio} from './hooks/useQuranAudio';
import {useScreenOrientation} from './hooks/useScreenOrientation';
import {OWNER_REDIRECT_PENDING_KEY} from './services/firebaseClient';
import {setOfflineMemoryProfile} from './services/offlinePackService';
import {ensureSeedVersesCached, getSurahById} from './services/quranApi';
import {getTodayISO} from './services/spacedRepetition';
import {detectDeviceEnvironment, trackAppEvent} from './services/usageTracker';
import type {
  MainTab,
  MemorizationMode,
  MushafMode,
  PrayerLocation,
  PrayerSettings,
  ScreenOrientationMode,
  TikrarConfig,
  UserPreferences,
  Verse,
} from './types/quran';

// Lazy-load secondary views & Home Page 2 so Page 1 Welcome opens instantaneously on any phone
const HomeView = lazy(() =>
  import('./components/HomeView').then((m) => ({default: m.HomeView})),
);
const MushafView = lazy(() =>
  import('./components/MushafView').then((m) => ({default: m.MushafView})),
);
const HafalanView = lazy(() =>
  import('./components/HafalanView').then((m) => ({default: m.HafalanView})),
);
const LatihanView = lazy(() =>
  import('./components/LatihanView').then((m) => ({default: m.LatihanView})),
);
const PrayerQiblaView = lazy(() =>
  import('./components/PrayerQiblaView').then((m) => ({default: m.PrayerQiblaView})),
);
const ProfileView = lazy(() =>
  import('./components/ProfileView').then((m) => ({default: m.ProfileView})),
);
const AppHistorySection = lazy(() =>
  import('./components/AppHistorySection').then((m) => ({default: m.AppHistorySection})),
);

function detectLowSpecDevice(): boolean {
  try {
    const nav = navigator as Navigator & {
      deviceMemory?: number;
      connection?: {saveData?: boolean; effectiveType?: string};
    };
    const lowRam = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2;
    const lowCpu = typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4;
    const saveData = Boolean(nav.connection?.saveData);
    const slowNet = nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g';
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return lowRam || lowCpu || saveData || slowNet || reduceMotion;
  } catch {
    return false;
  }
}

const TabLoadingFallback = () => (
  <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pt-8 pb-28 space-y-4" aria-busy="true">
    <div className="h-7 w-48 rounded-lg bg-stone-200/80 dark:bg-stone-800/80" />
    <div className="h-36 w-full rounded-2xl bg-stone-200/60 dark:bg-stone-800/60" />
    <div className="h-28 w-full rounded-2xl bg-stone-200/50 dark:bg-stone-800/50" />
  </div>
);

export default function App() {
  const [prefs, setPrefs] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [prefsReady, setPrefsReady] = useState(false);
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  // Page 1 = Illuminated Welcome Page; Page 2 = Classic Beranda Utama (HomeView)
  const [homePage, setHomePage] = useState<1 | 2>(1);

  // Mushaf Navigation State
  const [mushafTarget, setMushafTarget] = useState<{
    surahId: number;
    pageNumber: number;
    mode: MushafMode;
    memoMode: MemorizationMode;
    navNonce: number;
  }>({
    surahId: 1,
    pageNumber: 1,
    mode: 'ayah',
    memoMode: 'read_listen',
    navNonce: 0,
  });

  // Latihan / Tasmi' Navigation State
  const [latihanInit, setLatihanInit] = useState<{
    mode: 'quiz' | 'tasmi';
    range: {surahId: number; startVerse: number; endVerse: number} | null;
  }>({mode: 'quiz', range: null});
  const [tikrarModalOpen, setTikrarModalOpen] = useState(false);
  const [orientationToast, setOrientationToast] = useState<string | null>(null);
  const [focusInfaqNonce, setFocusInfaqNonce] = useState(0);
  const [profileSubTab, setProfileSubTab] = useState<{
    tab: 'settings' | 'offline' | 'history' | 'owner';
    nonce: number;
  }>({tab: 'settings', nonce: 0});

  // Initialize seed verses & saved IndexedDB preferences
  useEffect(() => {
    void ensureSeedVersesCached();
    loadPreferences()
      .then((loaded) => {
        setPrefs(loaded);
        if (loaded.lastRead) {
          setMushafTarget((prev) => ({
            ...prev,
            surahId: loaded.lastRead!.surahId,
            pageNumber: loaded.lastRead!.pageNumber,
            mode: loaded.lastRead!.mode,
          }));
        }
        const env = detectDeviceEnvironment();
        void trackAppEvent({
          eventType: 'app_open',
          detail: env.isStandalone
            ? 'Membuka Aplikasi Terinstal (PWA)'
            : 'Membuka Aplikasi via Browser',
          locationLabel: loaded.prayerLocation?.label,
          language: loaded.language,
        });
      })
      .finally(() => setPrefsReady(true));

    // Allow owner direct entry via #admin, ?admin=1, or after Google redirect sign-in
    try {
      const params = new URLSearchParams(window.location.search);
      const hasRedirectPending =
        window.sessionStorage.getItem(OWNER_REDIRECT_PENDING_KEY) === '1';
      if (
        window.location.hash === '#admin' ||
        params.get('admin') === '1' ||
        hasRedirectPending
      ) {
        setProfileSubTab({tab: 'owner', nonce: 1});
        setActiveTab('profile');
      }
    } catch {
      // ignore
    }
  }, []);

  // Apply Eye-Comfort Theme (7 palettes), Mode Ringan (auto/on/off), & RTL language direction to <html>
  useEffect(() => {
    const root = document.documentElement;
    const allThemeClasses = EYE_COMFORT_THEMES.map((t) => `theme-${t.id}`);
    root.classList.remove('dark', ...allThemeClasses);

    const activeTheme = getThemeOption(prefs.theme);
    root.classList.add(`theme-${activeTheme.id}`);
    if (activeTheme.isDark) {
      root.classList.add('dark');
    }

    const modePref = prefs.liteMode ?? 'auto';
    const isLiteEffective =
      modePref === 'on' ? true : modePref === 'off' ? false : detectLowSpecDevice();
    root.classList.toggle('lite-mode', isLiteEffective);
    setOfflineMemoryProfile(isLiteEffective);

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', activeTheme.metaThemeColor);
    }

    root.lang = prefs.language;
    root.dir = prefs.language === 'ar' ? 'rtl' : 'ltr';
  }, [prefs.theme, prefs.language, prefs.liteMode]);

  const handleUpdatePrefs = useCallback((patch: Partial<UserPreferences>) => {
    setPrefs((prev) => {
      const next: UserPreferences = {
        ...prev,
        ...patch,
      };
      void savePreferences(next);
      return next;
    });
  }, []);

  const handleUpdatePrayerLocation = useCallback(
    (loc: PrayerLocation) => {
      handleUpdatePrefs({prayerLocation: loc});
    },
    [handleUpdatePrefs],
  );

  const handleUpdatePrayerSettings = useCallback(
    (patch: Partial<PrayerSettings>) => {
      setPrefs((prev) => {
        const current = prev.prayerSettings || DEFAULT_PRAYER_SETTINGS;
        const nextSettings: PrayerSettings = {
          ...current,
          ...patch,
          enabledPrayers: {
            ...current.enabledPrayers,
            ...(patch.enabledPrayers || {}),
          },
        };
        const next: UserPreferences = {...prev, prayerSettings: nextSettings};
        void savePreferences(next);
        return next;
      });
    },
    [],
  );

  const handleChangeTikrar = useCallback(
    (cfg: TikrarConfig) => {
      handleUpdatePrefs({defaultTikrar: cfg});
    },
    [handleUpdatePrefs],
  );

  const prayerLocation = prefs.prayerLocation || DEFAULT_PRAYER_LOCATION;
  const prayerSettings = prefs.prayerSettings || DEFAULT_PRAYER_SETTINGS;
  const adhan = useAdhanReminder(prayerLocation, prayerSettings);

  const audio = useQuranAudio(prefs.reciterId, prefs.defaultTikrar);

  const orientationMode: ScreenOrientationMode = prefs.screenOrientation || 'auto';
  const orientation = useScreenOrientation(orientationMode);

  useEffect(() => {
    if (!orientationToast) return;
    const timer = window.setTimeout(() => setOrientationToast(null), 2400);
    return () => window.clearTimeout(timer);
  }, [orientationToast]);

  const handleChangeOrientation = useCallback(
    (nextMode: ScreenOrientationMode) => {
      void orientation.applyOrientation(nextMode);
      handleUpdatePrefs({screenOrientation: nextMode});
      const label =
        nextMode === 'auto'
          ? 'Rotasi Otomatis — Mengikuti posisi layar'
          : nextMode === 'landscape'
            ? 'Rotasi Manual — Tampilan Mendatar (Landscape)'
            : 'Rotasi Manual — Tampilan Tegak (Portrait)';
      setOrientationToast(label);
    },
    [orientation, handleUpdatePrefs],
  );

  const handleCycleOrientation = useCallback(() => {
    const nextMode: ScreenOrientationMode =
      orientationMode === 'auto'
        ? 'landscape'
        : orientationMode === 'landscape'
          ? 'portrait'
          : 'auto';
    handleChangeOrientation(nextMode);
  }, [orientationMode, handleChangeOrientation]);

  const openMushaf = useCallback(
    (surahId: number, pageNumber: number, mode: MushafMode, startMemo = false) => {
      setMushafTarget((prev) => ({
        surahId,
        pageNumber,
        mode,
        memoMode: startMemo ? 'assist_25' : 'read_listen',
        navNonce: prev.navNonce + 1,
      }));
      setActiveTab('quran');
    },
    [],
  );

  const handleSelectNavTab = useCallback(
    (tab: MainTab) => {
      if (tab === 'home' && activeTab === 'home') {
        // Clicking Beranda while already on Beranda toggles back to Page 1 Welcome gracefully
        setHomePage((p) => (p === 1 ? 2 : 1));
      } else {
        setActiveTab(tab);
      }
    },
    [activeTab],
  );

  const handleAddTargetFromVerse = useCallback(async (verse: Verse) => {
    const surah = getSurahById(verse.surahId);
    const endVerse = Math.min(surah.verses_count, verse.verse_number + 4);
    const title = `QS. ${surah.name_simple} : ${verse.verse_number}–${endVerse}`;
    const now = Date.now();
    await db.memorizationTargets.add({
      title,
      activityType: 'ziyadah',
      unitType: 'ayat',
      surahId: verse.surahId,
      startVerse: verse.verse_number,
      endVerse,
      pageNumber: verse.page_number,
      status: 'sedang_dihafal',
      completedCount: 0,
      createdAt: now,
      updatedAt: now,
    });
    await db.reviewSchedules.add({
      label: title,
      activityType: 'murajaah_qarib',
      surahId: verse.surahId,
      startVerse: verse.verse_number,
      endVerse,
      intervalDays: 0,
      nextReviewDate: getTodayISO(),
      reviewCount: 0,
      easeFactor: 2.5,
      status: 'sedang_dihafal',
    });
    setActiveTab('hafalan');
  }, []);

  const handleOpenTasmiForRange = useCallback((surahId: number, startVerse: number, endVerse: number) => {
    setLatihanInit({mode: 'tasmi', range: {surahId, startVerse, endVerse}});
    setActiveTab('latihan');
  }, []);

  const handleResetAllData = useCallback(() => {
    setPrefs(DEFAULT_PREFERENCES);
    void savePreferences(DEFAULT_PREFERENCES);
  }, []);

  if (!prefsReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 app-shell-bg text-stone-700 dark:text-stone-200 text-sm font-medium">
        <AppLogo size="md" />
        <span>Memuat QUR&apos;AN HAFALAN PARA SAHABAT...</span>
      </div>
    );
  }

  const orientationStageClass =
    orientation.simulatedStage === 'to-landscape'
      ? 'orientation-stage-landscape'
      : orientation.simulatedStage === 'to-portrait'
        ? 'orientation-stage-portrait'
        : orientation.simulatedStage === 'desktop-portrait'
          ? 'orientation-desktop-portrait'
          : '';

  return (
    <div
      className={`min-h-screen flex flex-col app-shell-bg text-stone-900 dark:text-stone-100 transition-colors ${orientationStageClass}`}
    >
      <Navigation
        activeTab={activeTab}
        onSelectTab={handleSelectNavTab}
        language={prefs.language}
        orientationMode={orientationMode}
        onCycleOrientation={handleCycleOrientation}
        onQuickOpenMushaf={() =>
          openMushaf(
            prefs.lastRead?.surahId || 1,
            prefs.lastRead?.pageNumber || 1,
            prefs.lastRead?.mode || 'ayah',
          )
        }
      />

      {orientationToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-3.5 py-2 rounded-lg bg-stone-900/95 dark:bg-emerald-950/95 text-white text-xs font-medium shadow-lg border border-emerald-500/40 whitespace-nowrap pointer-events-none"
        >
          {orientationToast}
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'home' && homePage === 1 && (
          <WelcomePage
            prefs={prefs}
            prayerLocation={prayerLocation}
            prayerSchedule={adhan.schedule}
            onUpdatePrefs={handleUpdatePrefs}
            onEnterDashboard={() => setHomePage(2)}
            onOpenMushaf={openMushaf}
            onOpenPrayerQibla={() => setActiveTab('prayer')}
          />
        )}

        <Suspense fallback={<TabLoadingFallback />}>
          {activeTab === 'home' && homePage === 2 && (
            <HomeView
              prefs={prefs}
              onUpdatePrefs={handleUpdatePrefs}
              onOpenMushaf={openMushaf}
              onOpenTasmi={() => {
                setLatihanInit({mode: 'tasmi', range: null});
                setActiveTab('latihan');
              }}
              onOpenHafalan={() => setActiveTab('hafalan')}
              onOpenHistory={() => {
                setFocusInfaqNonce(0);
                setActiveTab('history');
              }}
              onOpenInfaq={() => {
                setFocusInfaqNonce((n) => n + 1);
                setActiveTab('history');
              }}
              onOpenOfflineCenter={() => {
                setProfileSubTab((prev) => ({tab: 'offline', nonce: prev.nonce + 1}));
                setActiveTab('profile');
              }}
              onOpenWelcomePage={() => setHomePage(1)}
              onOpenPrayerQibla={() => setActiveTab('prayer')}
            />
          )}

          {activeTab === 'quran' && (
            <MushafView
              key={mushafTarget.navNonce}
              prefs={prefs}
              onUpdatePrefs={handleUpdatePrefs}
              initialSurahId={mushafTarget.surahId}
              initialPage={mushafTarget.pageNumber}
              initialMode={mushafTarget.mode}
              initialMemoMode={mushafTarget.memoMode}
              activePlayingVerseKey={audio.state.activeVerse?.verse_key || null}
              activeWordRange={audio.state.activeWordRange}
              onPlayVerses={audio.playVerses}
              onPlaySingleVerse={audio.playSingleVerse}
              onPlayCustomMarkerSequence={audio.playCustomMarkerSequence}
              onPlayCustomWordSegment={audio.playCustomWordSegment}
              onAddTargetFromVerse={handleAddTargetFromVerse}
              onOpenTasmiForRange={handleOpenTasmiForRange}
              onOpenTikrarSettings={() => setTikrarModalOpen(true)}
            />
          )}

          {activeTab === 'hafalan' && (
            <HafalanView onOpenInMushaf={openMushaf} />
          )}

          {activeTab === 'latihan' && (
            <LatihanView
              prefs={prefs}
              initialMode={latihanInit.mode}
              initialTasmiRange={latihanInit.range}
              onPlaySingleVerse={audio.playSingleVerse}
              onPlayVerses={(verses) => audio.playVerses(verses)}
            />
          )}

          {activeTab === 'prayer' && (
            <PrayerQiblaView
              location={prayerLocation}
              settings={prayerSettings}
              schedule={adhan.schedule}
              activeAdhan={adhan.activeAdhan}
              onUpdateLocation={handleUpdatePrayerLocation}
              onUpdateSettings={handleUpdatePrayerSettings}
              onTestAdhan={adhan.testAdhan}
              onStopAdhan={adhan.stopAdhan}
            />
          )}

          {activeTab === 'history' && (
            <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pt-6 pb-28">
              <AppHistorySection
                focusInfaqNonce={focusInfaqNonce}
                onOpenMushaf={() =>
                  openMushaf(
                    prefs.lastRead?.surahId || 1,
                    prefs.lastRead?.pageNumber || 1,
                    prefs.lastRead?.mode || 'ayah',
                  )
                }
              />
            </div>
          )}

          {activeTab === 'profile' && (
            <ProfileView
              prefs={prefs}
              onUpdatePrefs={handleUpdatePrefs}
              onResetAllData={handleResetAllData}
              physicalOrientation={orientation.physicalOrientation}
              onChangeOrientation={handleChangeOrientation}
              initialSubTab={profileSubTab.tab}
              subTabNonce={profileSubTab.nonce}
              onOpenMushaf={() =>
                openMushaf(
                  prefs.lastRead?.surahId || 1,
                  prefs.lastRead?.pageNumber || 1,
                  prefs.lastRead?.mode || 'ayah',
                )
              }
            />
          )}
        </Suspense>
      </main>

      <AudioTikrarBar
        audioState={audio.state}
        reciterId={prefs.reciterId}
        onChangeReciter={(id) => handleUpdatePrefs({reciterId: id})}
        tikrarConfig={prefs.defaultTikrar}
        onChangeTikrar={handleChangeTikrar}
        onTogglePlayPause={audio.togglePlayPause}
        onStop={audio.stop}
        onPrev={audio.prev}
        onNext={audio.next}
        onSeek={audio.seek}
        onSetCustomStartNow={audio.setCustomStartNow}
        onSetCustomStopNow={audio.setCustomStopNow}
        onPlayCustomMarkerSequence={audio.playCustomMarkerSequence}
        onPlayCustomWordSegment={audio.playCustomWordSegment}
        onClearCustomLoop={audio.clearCustomLoop}
        externalModalOpen={tikrarModalOpen}
        onExternalModalClose={() => setTikrarModalOpen(false)}
      />

      <AdhanOverlay activeAdhan={adhan.activeAdhan} onSilence={adhan.stopAdhan} />

      <OfflineIndicator language={prefs.language} />
    </div>
  );
}
