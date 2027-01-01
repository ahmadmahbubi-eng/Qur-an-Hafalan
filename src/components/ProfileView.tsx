import React, {lazy, Suspense, useCallback, useEffect, useState} from 'react';
import {
  CheckCircle2,
  Database,
  Download,
  HardDrive,
  History,
  Lock,
  RotateCw,
  Settings2,
  ShieldCheck,
  Smartphone,
  Trash2,
  WifiOff,
} from 'lucide-react';
import {VERIFIED_RECITERS, VERIFIED_TRANSLATIONS} from '../data/reciters';
import {clearAllUserData, exportUserDataJSON} from '../db/sakitaDb';
import {
  clearOfflineAudioCache,
  DATASET_MANIFEST,
  getOfflineStorageStats,
  type IntegrityCheckResult,
  verifyDatasetIntegrity,
} from '../services/quranApi';
import {trackAppEvent} from '../services/usageTracker';
import type {AppLanguage, ScreenOrientationMode, UserPreferences} from '../types/quran';
import {PWAInstallButton} from './PWAInstallButton';
import {ThemeSwatchPicker} from './ThemeSwatchPicker';

const AppHistorySection = lazy(() =>
  import('./AppHistorySection').then((m) => ({default: m.AppHistorySection})),
);
const OfflineCenterSection = lazy(() =>
  import('./OfflineCenterSection').then((m) => ({default: m.OfflineCenterSection})),
);
const OwnerAnalyticsPanel = lazy(() =>
  import('./OwnerAnalyticsPanel').then((m) => ({default: m.OwnerAnalyticsPanel})),
);

interface ProfileViewProps {
  prefs: UserPreferences;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onResetAllData: () => void;
  onOpenMushaf: () => void;
  physicalOrientation?: 'portrait' | 'landscape';
  onChangeOrientation?: (mode: ScreenOrientationMode) => void;
  initialSubTab?: 'settings' | 'offline' | 'history' | 'owner';
  subTabNonce?: number;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  prefs,
  onUpdatePrefs,
  onResetAllData,
  onOpenMushaf,
  physicalOrientation = 'portrait',
  onChangeOrientation,
  initialSubTab = 'settings',
  subTabNonce = 0,
}) => {
  const [subTab, setSubTab] = useState<'settings' | 'offline' | 'history' | 'owner'>(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab, subTabNonce]);
  const [storage, setStorage] = useState({
    cachedVersesCount: 0,
    cachedChaptersCount: 0,
    cachedAudioCount: 0,
    cachedAudioBytes: 0,
    cachedTafsirsCount: 0,
  });
  const [integrity, setIntegrity] = useState<IntegrityCheckResult | null>(null);
  const [confirmClearData, setConfirmClearData] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const refreshStorage = useCallback(async () => {
    const s = await getOfflineStorageStats();
    setStorage(s);
  }, []);

  useEffect(() => {
    void refreshStorage();
    verifyDatasetIntegrity().then(setIntegrity).catch(() => {});
  }, [refreshStorage]);

  const handleExport = async () => {
    const json = await exportUserDataJSON();
    const blob = new Blob([json], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quran-hafalan-para-sahabat-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    void trackAppEvent({
      eventType: 'offline_download',
      detail: 'Ekspor Cadangan Data Hafalan (JSON)',
      locationLabel: prefs.prayerLocation?.label,
      language: prefs.language,
    });
    setStatusMessage('Cadangan data lokal berhasil diekspor ke berkas JSON.');
  };

  const handleClearAudio = async () => {
    await clearOfflineAudioCache();
    await refreshStorage();
    setStatusMessage('Cache audio murattal offline telah dibersihkan.');
  };

  const handleClearAllUser = async () => {
    await clearAllUserData();
    setConfirmClearData(false);
    onResetAllData();
    setStatusMessage('Seluruh data pengguna lokal telah dihapus.');
  };

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 pt-6 pb-28 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900 dark:text-stone-100">
            {subTab === 'history'
              ? 'Riwayat Aplikasi & Infaq Pondok'
              : subTab === 'offline'
                ? 'Pusat Unduhan Offline Penuh'
                : subTab === 'owner'
                  ? 'Panel Pemilik Aplikasi'
                  : 'Profil, Pengaturan & Sumber Data'}
          </h1>
          <p className="text-sm text-stone-500 dark:text-stone-400 mt-0.5">
            {subTab === 'history'
              ? "Identitas resmi QUR'AN HAFALAN PARA SAHABAT, perancang aplikasi, motivasi, dan infaq pondok."
              : subTab === 'offline'
                ? "Al-Qur'an 30 Juz & Tafsir Al-Jalalain sudah siap offline bawaan; kelola unduhan audio & kitab lainnya."
                : subTab === 'owner'
                  ? 'Pemantauan statistik pengunjung & unduhan khusus untuk akun pemilik aplikasi.'
                  : 'Seluruh preferensi dan progres hafalan disimpan lokal di perangkat Anda (Local-First).'}
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-1 shrink-0 self-start overflow-x-auto max-w-full">
          <button
            type="button"
            onClick={() => setSubTab('settings')}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              subTab === 'settings'
                ? 'bg-emerald-800 text-white dark:bg-emerald-700'
                : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Pengaturan</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('offline')}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              subTab === 'offline'
                ? 'bg-emerald-800 text-white dark:bg-emerald-700'
                : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <WifiOff className="w-3.5 h-3.5" />
            <span>Pusat Offline</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('history')}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              subTab === 'history'
                ? 'bg-emerald-800 text-white dark:bg-emerald-700'
                : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Riwayat &amp; Infaq</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('owner')}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              subTab === 'owner'
                ? 'bg-emerald-800 text-white dark:bg-emerald-700'
                : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Pemilik</span>
          </button>
        </div>
      </div>

      {subTab === 'history' ? (
        <Suspense fallback={<div className="py-12 text-center text-xs text-stone-500">Memuat riwayat aplikasi...</div>}>
          <AppHistorySection onOpenMushaf={onOpenMushaf} />
        </Suspense>
      ) : subTab === 'offline' ? (
        <Suspense fallback={<div className="py-12 text-center text-xs text-stone-500">Memuat pusat offline...</div>}>
          <OfflineCenterSection prefs={prefs} onStorageChanged={refreshStorage} />
        </Suspense>
      ) : subTab === 'owner' ? (
        <Suspense fallback={<div className="py-12 text-center text-xs text-stone-500">Memuat panel pemilik...</div>}>
          <OwnerAnalyticsPanel locationLabel={prefs.prayerLocation?.label} />
        </Suspense>
      ) : (
        <>

      {statusMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-medium text-emerald-900 dark:text-emerald-200"
        >
          {statusMessage}
        </div>
      )}

      {/* Display, Language & Typography */}
      <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-6">
        <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
          Tampilan, Bahasa & Tipografi Mushaf
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          {/* Language */}
          <div>
            <label htmlFor="pref-lang" className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
              Bahasa Antarmuka (i18n)
            </label>
            <select
              id="pref-lang"
              value={prefs.language}
              onChange={(e) => onUpdatePrefs({language: e.target.value as AppLanguage})}
              className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
            >
              <option value="id">Bahasa Indonesia (Utama)</option>
              <option value="en">English</option>
              <option value="ar">العربية</option>
            </select>
          </div>

          {/* Eye-Comfort Background Theme Grid (7 Palettes) */}
          <div className="sm:col-span-2">
            <span className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-2">
              Warna Latar Belakang (Sesuai Kenyamanan Mata)
            </span>
            <ThemeSwatchPicker
              value={prefs.theme}
              onChange={(theme) => onUpdatePrefs({theme})}
              variant="grid"
            />
          </div>

          {/* Screen Rotation Control (Auto & Manual — Works in Installed App & Web Browser) */}
          <div className="sm:col-span-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="block text-xs font-semibold text-stone-800 dark:text-stone-100">
                  Rotasi Layar (Otomatis &amp; Manual)
                </span>
                <span className="block text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                  Berfungsi baik di aplikasi terinstal maupun browser web. Tombol cepat juga tersedia di bar atas.
                </span>
              </div>
              <span className="text-[11px] font-medium px-2.5 py-1 rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-600 dark:text-stone-300 whitespace-nowrap">
                Posisi layar: {physicalOrientation === 'landscape' ? 'Mendatar' : 'Tegak'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  {
                    id: 'auto' as ScreenOrientationMode,
                    title: 'Otomatis',
                    desc: 'Ikuti rotasi layar perangkat',
                    Icon: RotateCw,
                    rotateIcon: false,
                  },
                  {
                    id: 'portrait' as ScreenOrientationMode,
                    title: 'Manual: Tegak',
                    desc: 'Kunci tampilan vertikal (Portrait)',
                    Icon: Smartphone,
                    rotateIcon: false,
                  },
                  {
                    id: 'landscape' as ScreenOrientationMode,
                    title: 'Manual: Mendatar',
                    desc: 'Kunci tampilan lebar (Landscape)',
                    Icon: Smartphone,
                    rotateIcon: true,
                  },
                ] as const
              ).map(({id, title, desc, Icon, rotateIcon}) => {
                const currentMode = prefs.screenOrientation || 'auto';
                const active = currentMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      if (onChangeOrientation) {
                        onChangeOrientation(id);
                      } else {
                        onUpdatePrefs({screenOrientation: id});
                      }
                    }}
                    className={`min-h-[54px] px-3 py-2.5 rounded-xl border text-left flex items-center gap-2.5 transition-colors ${
                      active
                        ? 'border-emerald-700 bg-emerald-800 text-white dark:bg-emerald-700 dark:border-emerald-600'
                        : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:border-emerald-400 dark:hover:border-emerald-700'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${rotateIcon ? '-rotate-90' : ''} ${
                        active ? 'text-white' : 'text-emerald-700 dark:text-emerald-400'
                      }`}
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold leading-tight">{title}</span>
                      <span
                        className={`block text-[10px] leading-snug mt-0.5 ${
                          active ? 'text-emerald-100' : 'text-stone-500 dark:text-stone-400'
                        }`}
                      >
                        {desc}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Arabic Font Size */}
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="arabic-size" className="font-medium text-stone-600 dark:text-stone-400">
                Ukuran Tulisan Arab
              </label>
              <span className="font-mono-num text-emerald-800 dark:text-emerald-400">
                {prefs.arabicFontSize}px
              </span>
            </div>
            <input
              id="arabic-size"
              type="range"
              min={24}
              max={48}
              value={prefs.arabicFontSize}
              onChange={(e) => onUpdatePrefs({arabicFontSize: Number(e.target.value)})}
              className="w-full accent-emerald-700"
            />
          </div>

          {/* Translation Font Size */}
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <label htmlFor="trans-size" className="font-medium text-stone-600 dark:text-stone-400">
                Ukuran Terjemahan
              </label>
              <span className="font-mono-num text-emerald-800 dark:text-emerald-400">
                {prefs.translationFontSize}px
              </span>
            </div>
            <input
              id="trans-size"
              type="range"
              min={13}
              max={22}
              value={prefs.translationFontSize}
              onChange={(e) => onUpdatePrefs({translationFontSize: Number(e.target.value)})}
              className="w-full accent-emerald-700"
            />
          </div>
        </div>

        {/* Live Authentic Preview */}
        <div className="mushaf-canvas rounded-xl border border-[#D8CEB8] dark:border-stone-800 p-4 text-center space-y-2">
          <div className="font-quran leading-[2.2]" style={{fontSize: `${prefs.arabicFontSize}px`}}>
            بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ
          </div>
          {prefs.showTranslation && (
            <div
              className="font-editorial text-stone-600 dark:text-stone-300"
              style={{fontSize: `${prefs.translationFontSize}px`}}
            >
              Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.
            </div>
          )}
        </div>

        {/* Checkboxes & Sources */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
          <div>
            <label htmlFor="pref-trans" className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
              Sumber Terjemahan
            </label>
            <select
              id="pref-trans"
              value={prefs.translationId}
              onChange={(e) => onUpdatePrefs({translationId: Number(e.target.value)})}
              className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
            >
              {VERIFIED_TRANSLATIONS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pref-reciter" className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
              Qari Favorit
            </label>
            <select
              id="pref-reciter"
              value={prefs.reciterId}
              onChange={(e) => onUpdatePrefs({reciterId: e.target.value})}
              className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
            >
              {VERIFIED_RECITERS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.bitrate})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pref-daily-target" className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
              Target Hafalan Harian
            </label>
            <input
              id="pref-daily-target"
              type="text"
              value={prefs.dailyTargetLabel}
              onChange={(e) => onUpdatePrefs({dailyTargetLabel: e.target.value})}
              className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
            />
          </div>

          <div>
            <label htmlFor="pref-reminder" className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1.5">
              Jadwal Pengingat Murajaah
            </label>
            <div className="flex items-center gap-3">
              <input
                id="pref-reminder"
                type="time"
                value={prefs.reminderTime}
                onChange={(e) => onUpdatePrefs({reminderTime: e.target.value})}
                className="min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs font-mono-num"
              />
              <label className="flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prefs.reminderEnabled}
                  onChange={(e) => onUpdatePrefs({reminderEnabled: e.target.checked})}
                  className="h-4 w-4 accent-emerald-700"
                />
                Aktifkan pengingat
              </label>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-5 pt-2 text-xs text-stone-700 dark:text-stone-300">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.showTranslation}
              onChange={(e) => onUpdatePrefs({showTranslation: e.target.checked})}
              className="h-4 w-4 accent-emerald-700"
            />
            Tampilkan terjemahan di Mushaf
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.showWordMeaningInline}
              onChange={(e) => onUpdatePrefs({showWordMeaningInline: e.target.checked})}
              className="h-4 w-4 accent-emerald-700"
            />
            Tampilkan makna per kata di bawah setiap kata
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={prefs.dataSaverMode}
              onChange={(e) => onUpdatePrefs({dataSaverMode: e.target.checked})}
              className="h-4 w-4 accent-emerald-700"
            />
            Mode Hemat Kuota (tidak memutar audio kata otomatis)
          </label>
        </div>

        <div className="pt-3 border-t border-stone-200/70 dark:border-stone-800 grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <div>
            <label htmlFor="pref-lite-mode" className="block text-xs font-medium text-stone-700 dark:text-stone-300">
              Mode Ringan &amp; Performa HP
            </label>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
              Otomatis menyesuaikan animasi, blur, dan RAM agar lancar di semua tipe HP tanpa mengurangi fitur.
            </p>
          </div>
          <select
            id="pref-lite-mode"
            value={prefs.liteMode ?? 'auto'}
            onChange={(e) => onUpdatePrefs({liteMode: e.target.value as 'auto' | 'on' | 'off'})}
            className="w-full min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
          >
            <option value="auto">Otomatis (Disarankan untuk semua HP)</option>
            <option value="on">Selalu Ringan (HP RAM Kecil / Hemat Baterai)</option>
            <option value="off">Standar (Efek Visual Penuh)</option>
          </select>
        </div>
      </section>

      {/* PWA & Offline Storage Management */}
      <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <HardDrive className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              Penyimpanan Offline & Instalasi PWA
            </h2>
          </div>
          <PWAInstallButton language={prefs.language} variant="compact" />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          <div className="rounded-xl bg-stone-50 dark:bg-stone-900/60 p-3">
            <div className="text-lg font-bold font-mono-num text-stone-900 dark:text-stone-100">
              {storage.cachedChaptersCount}
            </div>
            <div className="text-[11px] text-stone-500">Surah Offline</div>
          </div>
          <div className="rounded-xl bg-stone-50 dark:bg-stone-900/60 p-3">
            <div className="text-lg font-bold font-mono-num text-stone-900 dark:text-stone-100">
              {storage.cachedVersesCount}
            </div>
            <div className="text-[11px] text-stone-500">Ayat Tersimpan</div>
          </div>
          <div className="rounded-xl bg-stone-50 dark:bg-stone-900/60 p-3">
            <div className="text-lg font-bold font-mono-num text-stone-900 dark:text-stone-100">
              {storage.cachedAudioCount}
            </div>
            <div className="text-[11px] text-stone-500">Audio Ayat</div>
          </div>
          <div className="rounded-xl bg-stone-50 dark:bg-stone-900/60 p-3">
            <div className="text-lg font-bold font-mono-num text-stone-900 dark:text-stone-100">
              {formatBytes(storage.cachedAudioBytes)}
            </div>
            <div className="text-[11px] text-stone-500">Ukuran Audio</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            onClick={handleClearAudio}
            className="min-h-[40px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            Bersihkan Cache Audio ({formatBytes(storage.cachedAudioBytes)})
          </button>
          <button
            type="button"
            onClick={handleExport}
            className="min-h-[40px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor Data Pengguna (JSON)
          </button>

          {!confirmClearData ? (
            <button
              type="button"
              onClick={() => setConfirmClearData(true)}
              className="min-h-[40px] px-4 rounded-xl border border-red-300 dark:border-red-900 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Hapus Data Lokal
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleClearAllUser}
                className="min-h-[40px] px-4 rounded-xl bg-red-700 text-white text-xs font-semibold"
              >
                Konfirmasi Hapus Semua Data
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearData(false)}
                className="min-h-[40px] px-3 rounded-xl border border-stone-300 text-xs"
              >
                Batal
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Quran Dataset Sources & Integrity Check (Section B.10 & B.11) */}
      <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
            Sumber Data Al-Qur'an & Validasi Integritas
          </h2>
        </div>

        <div className="space-y-1.5 text-xs text-stone-600 dark:text-stone-400">
          <p><strong>Versi Dataset:</strong> <span className="font-mono-num">{DATASET_MANIFEST.datasetVersion}</span> (Terverifikasi {DATASET_MANIFEST.verifiedAt})</p>
          <p><strong>Teks Mushaf:</strong> {DATASET_MANIFEST.source}</p>
          <p><strong>Terjemahan Utama:</strong> {DATASET_MANIFEST.translationSource}</p>
          <p><strong>Kitab Tafsir:</strong> Quran Foundation API v4 (Al-Muyassar, As-Sa&apos;di, Ibnu Katsir, Ath-Thabari, Al-Baghawi) &amp; Tafsir Al-Jalalain (QUL / Tanzil / AlTafsir)</p>
          <p><strong>Audio Murattal:</strong> EveryAyah.com (13 Qari terverifikasi) &amp; QuranCDN Word-by-Word Audio</p>
          <p><strong>Font Al-Qur'an:</strong> Amiri Quran & Scheherazade New (SIL Open Font License 1.1)</p>
          <p className="font-mono-num text-[11px] break-all pt-1 text-stone-500">
            SHA-256 Surah: {DATASET_MANIFEST.checksums.surahsSha256}
          </p>
        </div>

        {integrity && (
          <div className="pt-3 border-t border-stone-200 dark:border-stone-800 space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800 dark:text-emerald-400">
              <ShieldCheck className="w-4 h-4" />
              <span>
                Status Validasi Otomatis: {integrity.passed ? 'SELURUH PEMERIKSAAN LOLOS' : 'PERLU PERHATIAN'}
              </span>
            </div>
            <ul className="space-y-1.5 text-xs">
              {integrity.checks.map((c) => (
                <li key={c.name} className="flex items-start gap-2 text-stone-700 dark:text-stone-300">
                  <CheckCircle2
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      c.passed ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'
                    }`}
                  />
                  <span>
                    <strong>{c.name}:</strong> {c.detail}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
};
