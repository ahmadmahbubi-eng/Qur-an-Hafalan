import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  BookOpen,
  CheckCircle2,
  Download,
  HardDrive,
  Headphones,
  Loader2,
  PauseCircle,
  ShieldCheck,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import {VERIFIED_RECITERS, VERIFIED_TAFSIRS} from '../data/reciters';
import {
  downloadAudioVerseListOffline,
  getAllVerseKeys30Juz,
  getBundledOfflineManifest,
  getOfflineAudioCoverageByReciter,
  getOfflineTafsirCoverageByBook,
  getVerseKeysInJuz,
  type OfflineManifest,
  requestPersistentBrowserStorage,
} from '../services/offlinePackService';
import {
  downloadTafsirForVerseList,
  downloadWordByWordForJuz,
  SURAHS,
} from '../services/quranApi';
import {trackAppEvent} from '../services/usageTracker';
import type {UserPreferences} from '../types/quran';
import {PWAInstallButton} from './PWAInstallButton';

interface OfflineCenterSectionProps {
  prefs: UserPreferences;
  onStorageChanged?: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const OfflineCenterSection: React.FC<OfflineCenterSectionProps> = ({
  prefs,
  onStorageChanged,
}) => {
  const [manifest, setManifest] = useState<OfflineManifest | null>(null);
  const [storageInfo, setStorageInfo] = useState({
    persisted: false,
    usageBytes: 0,
    quotaBytes: 0,
  });

  // Audio downloader state
  const [selectedReciterId, setSelectedReciterId] = useState(prefs.reciterId);
  const [selectedAudioJuz, setSelectedAudioJuz] = useState(30);
  const [audioCoverage, setAudioCoverage] = useState({cachedCount: 0, cachedBytes: 0});

  // Tafsir downloader state
  const [selectedTafsirId, setSelectedTafsirId] = useState(16); // Al-Muyassar (Jalalain is already 100% bundled!)
  const [selectedTafsirSurah, setSelectedTafsirSurah] = useState(1);
  const [includeHarakatAndTrans, setIncludeHarakatAndTrans] = useState(true);
  const [tafsirCoverage, setTafsirCoverage] = useState<
    Array<{tafsirId: number; name: string; cachedCount: number; bundledFull: boolean}>
  >([]);

  // Word-by-word downloader state
  const [selectedWbwJuz, setSelectedWbwJuz] = useState(30);

  // Active download job
  const [activeJob, setActiveJob] = useState<{
    title: string;
    done: number;
    total: number;
    detail: string;
  } | null>(null);
  const [jobMessage, setJobMessage] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const refreshStats = useCallback(async () => {
    const [m, st, aud, tafs] = await Promise.all([
      getBundledOfflineManifest(),
      requestPersistentBrowserStorage(),
      getOfflineAudioCoverageByReciter(selectedReciterId),
      getOfflineTafsirCoverageByBook(),
    ]);
    setManifest(m);
    setStorageInfo(st);
    setAudioCoverage(aud);
    setTafsirCoverage(tafs);
    onStorageChanged?.();
  }, [onStorageChanged, selectedReciterId]);

  useEffect(() => {
    void refreshStats();
  }, [refreshStats]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const cancelActiveJob = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setActiveJob(null);
    setJobMessage('Unduhan dijeda. Ayat yang sudah terunduh tetap tersimpan aman dan dapat dilanjutkan kapan saja.');
    void refreshStats();
  };

  const runAudioDownload = async (scope: 'juz30' | 'juz' | 'all30') => {
    if (activeJob) return;
    setJobMessage(null);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await requestPersistentBrowserStorage();
      const targetJuz = scope === 'juz30' ? 30 : selectedAudioJuz;
      const verseList =
        scope === 'all30' ? await getAllVerseKeys30Juz() : await getVerseKeysInJuz(targetJuz);
      const label =
        scope === 'all30' ? 'Audio Murattal 30 Juz Lengkap' : `Audio Murattal Juz ${targetJuz}`;

      void trackAppEvent({
        eventType: 'offline_download',
        detail: `Unduh ${label}`,
        locationLabel: prefs.prayerLocation?.label,
        language: prefs.language,
      });

      setActiveJob({title: label, done: 0, total: verseList.length, detail: 'Memulai unduhan...'});
      const res = await downloadAudioVerseListOffline(
        selectedReciterId,
        verseList,
        (done, total, currentLabel) => {
          setActiveJob({title: label, done, total, detail: currentLabel});
        },
        controller.signal,
      );

      if (!controller.signal.aborted) {
        setJobMessage(
          `${label} selesai: ${res.downloaded} ayat baru diunduh, ${res.skipped} sudah tersimpan${
            res.failed > 0 ? `, ${res.failed} gagal (coba ulang saat koneksi stabil)` : ''
          }.`,
        );
      }
    } catch (err) {
      setJobMessage(err instanceof Error ? err.message : 'Gagal mengunduh audio offline.');
    } finally {
      abortRef.current = null;
      setActiveJob(null);
      void refreshStats();
    }
  };

  const runTafsirSurahDownload = async () => {
    if (activeJob) return;
    setJobMessage(null);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await requestPersistentBrowserStorage();
      const surah = SURAHS.find((s) => s.id === selectedTafsirSurah) || SURAHS[0];
      const book = VERIFIED_TAFSIRS.find((t) => t.id === selectedTafsirId) || VERIFIED_TAFSIRS[0];
      const verseKeys = Array.from({length: surah.verses_count}, (_, idx) => `${surah.id}:${idx + 1}`);
      const label = `${book.name} · QS. ${surah.name_simple}`;

      void trackAppEvent({
        eventType: 'offline_download',
        detail: `Unduh Tafsir ${label}`,
        locationLabel: prefs.prayerLocation?.label,
        language: prefs.language,
      });

      setActiveJob({title: label, done: 0, total: verseKeys.length, detail: 'Menyiapkan naskah kitab...'});
      const res = await downloadTafsirForVerseList(
        book.id,
        verseKeys,
        includeHarakatAndTrans,
        (done, total, currentKey) => {
          setActiveJob({
            title: label,
            done,
            total,
            detail: includeHarakatAndTrans
              ? `Menyimpan naskah, harakat & terjemahan QS. ${currentKey}`
              : `Menyimpan naskah kitab QS. ${currentKey}`,
          });
        },
        controller.signal,
      );

      if (!controller.signal.aborted) {
        setJobMessage(
          `${label} tersimpan offline (${res.downloaded} ayat${
            res.enhanced > 0 ? `, ${res.enhanced} dilengkapi harakat & terjemahan ID/EN` : ''
          }).`,
        );
      }
    } catch (err) {
      setJobMessage(err instanceof Error ? err.message : 'Gagal mengunduh tafsir offline.');
    } finally {
      abortRef.current = null;
      setActiveJob(null);
      void refreshStats();
    }
  };

  const runWordByWordDownload = async (all30: boolean) => {
    if (activeJob) return;
    setJobMessage(null);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await requestPersistentBrowserStorage();
      const juzList = all30 ? Array.from({length: 30}, (_, i) => i + 1) : [selectedWbwJuz];
      const label = all30
        ? 'Makna Per Kata & Baris Mushaf 30 Juz'
        : `Makna Per Kata & Baris Mushaf Juz ${selectedWbwJuz}`;

      void trackAppEvent({
        eventType: 'offline_download',
        detail: `Unduh ${label}`,
        locationLabel: prefs.prayerLocation?.label,
        language: prefs.language,
      });

      setActiveJob({title: label, done: 0, total: juzList.length, detail: 'Menghubungkan...'});
      let totalVerses = 0;
      for (let i = 0; i < juzList.length; i++) {
        if (controller.signal.aborted) break;
        const j = juzList[i];
        setActiveJob({title: label, done: i, total: juzList.length, detail: `Mengunduh Juz ${j}...`});
        const count = await downloadWordByWordForJuz(j, prefs.translationId);
        totalVerses += count;
        setActiveJob({title: label, done: i + 1, total: juzList.length, detail: `Juz ${j} tersimpan`});
      }

      if (!controller.signal.aborted) {
        setJobMessage(`${label} selesai tersimpan offline (${totalVerses} ayat lengkap dengan makna per kata & 15 baris Mushaf).`);
      }
    } catch (err) {
      setJobMessage(err instanceof Error ? err.message : 'Gagal mengunduh paket makna per kata.');
    } finally {
      abortRef.current = null;
      setActiveJob(null);
      void refreshStats();
    }
  };

  const progressPercent =
    activeJob && activeJob.total > 0 ? Math.min(100, Math.round((activeJob.done / activeJob.total) * 100)) : 0;

  return (
    <div className="space-y-6">
      {/* Bundled Built-In Offline Packs (Always Ready — Zero Internet Needed) */}
      <section className="rounded-3xl border border-[#D8CEB8] dark:border-stone-800 bg-[#FBF7EC] dark:bg-[#131C19] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <WifiOff className="w-6 h-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
                Paket Offline Utuh Bawaan Aplikasi (Siap Tanpa Internet)
              </h2>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                Begitu aplikasi ini dibuka atau diinstal sebagai PWA, paket inti berikut otomatis
                tersimpan penuh di perangkat sehingga langsung dapat digunakan tanpa koneksi internet.
              </p>
            </div>
          </div>
          <PWAInstallButton language={prefs.language} variant="compact" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-[#101815] p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-400 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Al-Qur&apos;an 30 Juz Lengkap</span>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              114 Surah, 604 Halaman, <strong>6.236 Ayat Rasm Utsmani</strong> + Terjemahan Kemenag
              RI (Indonesia) &amp; Saheeh International (English) + Pencarian 30 Juz.
            </p>
            {manifest && (
              <p className="text-[11px] font-mono-num text-stone-500">
                Terpasang bawaan · {formatBytes(manifest.quranFull.bytes)}
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-[#101815] p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-400 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Tafsir Al-Jalalain 30 Juz Utuh</span>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              <strong>6.236 Ayat</strong> Naskah Arab Berharakat Lengkap + Terjemahan Resmi Bahasa
              Indonesia (Tanzil) + Terjemahan Resmi Bahasa Inggris (AlTafsir).
            </p>
            {manifest && (
              <p className="text-[11px] font-mono-num text-stone-500">
                Terpasang bawaan · {formatBytes(manifest.tafsirJalalainFull.bytes)}
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-[#101815] p-4 space-y-1.5">
            <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-400 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Audio Murattal Pembuka</span>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
              Surah Al-Fatihah, Al-Ikhlas, Al-Falaq, dan An-Nas (Syaikh Mishary Alafasy · 22 berkas
              MP3) langsung dapat diputar tanpa internet.
            </p>
            {manifest && (
              <p className="text-[11px] font-mono-num text-stone-500">
                Terpasang bawaan · {formatBytes(manifest.starterAudio.bytes)}
              </p>
            )}
          </div>
        </div>

        {/* Device Persistent Storage Meter */}
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#101815] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2.5 text-stone-700 dark:text-stone-300">
            <HardDrive className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
            <span>
              Penyimpanan Lokal Digunakan:{' '}
              <strong className="font-mono-num">{formatBytes(storageInfo.usageBytes)}</strong>
              {storageInfo.quotaBytes > 0 && (
                <span className="text-stone-500">
                  {' '}
                  dari kuota {formatBytes(storageInfo.quotaBytes)}
                </span>
              )}
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-emerald-800 dark:text-emerald-400 font-medium">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>
              {storageInfo.persisted
                ? 'Penyimpanan Permanen Aktif (Terlindungi)'
                : 'Data Tersimpan di IndexedDB & Cache PWA'}
            </span>
          </div>
        </div>
      </section>

      {/* Active Download Progress Banner */}
      {activeJob && (
        <section className="rounded-2xl border border-emerald-400 dark:border-emerald-700 bg-emerald-50/90 dark:bg-emerald-950/50 p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <Loader2 className="w-5 h-5 animate-spin text-emerald-800 dark:text-emerald-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-sm font-bold text-emerald-950 dark:text-emerald-100 truncate">
                  {activeJob.title}
                </div>
                <div className="text-xs text-emerald-800 dark:text-emerald-300 truncate">
                  {activeJob.detail} ({activeJob.done}/{activeJob.total} · {progressPercent}%)
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={cancelActiveJob}
              className="min-h-[38px] px-3.5 rounded-xl bg-white dark:bg-stone-900 border border-emerald-300 dark:border-emerald-700 text-xs font-semibold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5 shrink-0"
            >
              <PauseCircle className="w-4 h-4" />
              <span>Jeda</span>
            </button>
          </div>
          <div className="w-full h-2.5 rounded-full bg-emerald-200/80 dark:bg-emerald-900 overflow-hidden">
            <div
              className="h-full bg-emerald-700 dark:bg-emerald-400 transition-all duration-200"
              style={{width: `${progressPercent}%`}}
            />
          </div>
        </section>
      )}

      {jobMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-900 dark:text-emerald-200"
        >
          {jobMessage}
        </div>
      )}

      {/* 1. Full Audio Murattal Offline Downloader */}
      <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <Headphones className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
              Unduh Audio Murattal Offline (Per Juz atau 30 Juz Penuh)
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Unduhan dapat dijeda kapan saja dan dilanjutkan otomatis tanpa mengulang ayat yang
              sudah tersimpan.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="off-reciter" className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
              Pilih Qari
            </label>
            <select
              id="off-reciter"
              value={selectedReciterId}
              onChange={(e) => setSelectedReciterId(e.target.value)}
              disabled={Boolean(activeJob)}
              className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
            >
              {VERIFIED_RECITERS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.bitrate})
                </option>
              ))}
            </select>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-1.5 font-mono-num">
              Tersimpan untuk qari ini: {audioCoverage.cachedCount} / 6.236 ayat (
              {formatBytes(audioCoverage.cachedBytes)})
            </p>
          </div>

          <div>
            <label htmlFor="off-audio-juz" className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
              Pilih Juz Spesifik (1–30)
            </label>
            <div className="flex gap-2">
              <select
                id="off-audio-juz"
                value={selectedAudioJuz}
                onChange={(e) => setSelectedAudioJuz(Number(e.target.value))}
                disabled={Boolean(activeJob)}
                className="flex-1 min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
              >
                {Array.from({length: 30}, (_, i) => i + 1).map((j) => (
                  <option key={j} value={j}>
                    Juz {j} {j === 30 ? "(Juz 'Amma)" : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={Boolean(activeJob)}
                onClick={() => void runAudioDownload('juz')}
                className="min-h-[42px] px-4 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh Juz {selectedAudioJuz}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            disabled={Boolean(activeJob)}
            onClick={() => void runAudioDownload('juz30')}
            className="min-h-[40px] px-4 rounded-xl border border-emerald-700/60 text-emerald-900 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/40 text-xs font-semibold hover:bg-emerald-100/70 disabled:opacity-50 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Cepat Juz 30 (564 Ayat)</span>
          </button>
          <button
            type="button"
            disabled={Boolean(activeJob)}
            onClick={() => void runAudioDownload('all30')}
            className="min-h-[40px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh Penuh 30 Juz (6.236 Ayat · ±500 MB)</span>
          </button>
        </div>
      </section>

      {/* 2. Additional Tafsir Books + Harakat & Dual Translation Offline */}
      <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <Sparkles className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
              Simpan Kitab Tafsir Tambahan + Harakat &amp; Terjemahan ID/EN Offline
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Tafsir Al-Jalalain (6.236 ayat, Arab berharakat + ID + EN) sudah otomatis offline. Di
              sini Anda dapat menyimpan kitab tafsir lain per surah agar terbuka instan tanpa internet.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="off-tafsir-book" className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
              Pilih Kitab Tafsir
            </label>
            <select
              id="off-tafsir-book"
              value={selectedTafsirId}
              onChange={(e) => setSelectedTafsirId(Number(e.target.value))}
              disabled={Boolean(activeJob)}
              className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
            >
              {VERIFIED_TAFSIRS.filter((t) => t.id !== 74).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} — {t.author}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="off-tafsir-surah" className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
              Pilih Surah
            </label>
            <select
              id="off-tafsir-surah"
              value={selectedTafsirSurah}
              onChange={(e) => setSelectedTafsirSurah(Number(e.target.value))}
              disabled={Boolean(activeJob)}
              className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
            >
              {SURAHS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.id}. {s.name_simple} ({s.verses_count} ayat)
                </option>
              ))}
            </select>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
          <input
            type="checkbox"
            checked={includeHarakatAndTrans}
            onChange={(e) => setIncludeHarakatAndTrans(e.target.checked)}
            disabled={Boolean(activeJob)}
            className="h-4 w-4 accent-emerald-700"
          />
          <span>
            Sekaligus susun &amp; simpan Harakat Nahwu/Sharaf serta terjemahan Bahasa Indonesia &amp;
            Inggris ke perangkat
          </span>
        </label>

        <button
          type="button"
          disabled={Boolean(activeJob)}
          onClick={() => void runTafsirSurahDownload()}
          className="min-h-[42px] px-4 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50 inline-flex items-center gap-1.5"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Simpan Tafsir Surah Ini ke Offline</span>
        </button>

        {/* Live Coverage Table per Tafsir Book */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
          {tafsirCoverage.map((item) => (
            <div
              key={item.tafsirId}
              className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40 px-3 py-2"
            >
              <div className="text-[11px] font-semibold text-stone-800 dark:text-stone-200 truncate">
                {item.name}
              </div>
              <div className="text-[11px] font-mono-num text-emerald-800 dark:text-emerald-400 mt-0.5">
                {item.bundledFull ? '6.236 / 6.236 (Utuh)' : `${item.cachedCount} ayat offline`}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Word-by-Word Meanings & Exact 15-Line Mushaf Madinah Pack */}
      <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <BookOpen className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-base font-bold text-stone-900 dark:text-stone-100">
              Makna Per Kata &amp; Pemetaan 15 Baris Mushaf Madinah Offline
            </h3>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Teks 30 Juz &amp; terjemahan sudah 100% offline. Unduh paket ini jika ingin makna per
              kata (ketuk kata Arab) dan tata letak baris Mushaf Madinah penuh juga tersedia tanpa
              internet.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Pilih Juz untuk makna per kata"
            value={selectedWbwJuz}
            onChange={(e) => setSelectedWbwJuz(Number(e.target.value))}
            disabled={Boolean(activeJob)}
            className="min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
          >
            {Array.from({length: 30}, (_, i) => i + 1).map((j) => (
              <option key={j} value={j}>
                Juz {j}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={Boolean(activeJob)}
            onClick={() => void runWordByWordDownload(false)}
            className="min-h-[42px] px-4 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Simpan Juz {selectedWbwJuz}</span>
          </button>
          <button
            type="button"
            disabled={Boolean(activeJob)}
            onClick={() => void runWordByWordDownload(true)}
            className="min-h-[42px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-stone-800 dark:text-stone-200 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 disabled:opacity-50 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Simpan Semua 30 Juz (604 Halaman)</span>
          </button>
        </div>
      </section>
    </div>
  );
};
