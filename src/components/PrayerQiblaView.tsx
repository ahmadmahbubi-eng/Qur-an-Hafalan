import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Compass,
  Crosshair,
  Loader2,
  MapPin,
  Navigation,
  Search,
  Settings2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  computeQiblaInfo,
  type DailyPrayerSchedule,
  detectGpsPrayerLocation,
  formatClockHHMM,
  formatCountdownHMS,
  type LocationSearchResult,
  type ObligatoryPrayerKey,
  OFFLINE_LOCATIONS,
  PRAYER_METHOD_OPTIONS,
  PRAYER_NAMES_ID,
  searchWorldwideLocations,
} from '../services/prayerService';
import type {PrayerCalcMethodId, PrayerLocation, PrayerSettings} from '../types/quran';
import type {ActiveAdhanState} from '../hooks/useAdhanReminder';

interface PrayerQiblaViewProps {
  location: PrayerLocation;
  settings: PrayerSettings;
  schedule: DailyPrayerSchedule;
  activeAdhan: ActiveAdhanState;
  onUpdateLocation: (loc: PrayerLocation) => void;
  onUpdateSettings: (patch: Partial<PrayerSettings>) => void;
  onTestAdhan: (prayerKey: ObligatoryPrayerKey) => void;
  onStopAdhan: () => void;
}

function normalizeDeg(d: number): number {
  return ((d % 360) + 360) % 360;
}

function shortestAngularDiff(target: number, current: number): number {
  return ((target - current + 540) % 360) - 180;
}

export const PrayerQiblaView: React.FC<PrayerQiblaViewProps> = ({
  location,
  settings,
  schedule,
  activeAdhan,
  onUpdateLocation,
  onUpdateSettings,
  onTestAdhan,
  onStopAdhan,
}) => {
  // Location Search & GPS State
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<LocationSearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [showLocationPanel, setShowLocationPanel] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [manualLat, setManualLat] = useState(String(location.lat));
  const [manualLng, setManualLng] = useState(String(location.lng));

  // Compass Sensor State
  const [sensorHeading, setSensorHeading] = useState<number | null>(null);
  const [sensorActive, setSensorActive] = useState(false);
  const [sensorMessage, setSensorMessage] = useState<string | null>(null);
  const [manualHeading, setManualHeading] = useState(0);
  const smoothedHeadingRef = useRef<number | null>(null);
  const wasAlignedRef = useRef(false);

  // Notification permission state
  const [notifPermission, setNotifPermission] = useState<string>(() =>
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported',
  );

  const qibla = useMemo(
    () => computeQiblaInfo(location.lat, location.lng),
    [location.lat, location.lng],
  );

  // Effective heading (live device magnetometer if active, else manual dial)
  const effectiveHeading = sensorHeading !== null ? sensorHeading : manualHeading;
  const qiblaOffsetFromTop = shortestAngularDiff(qibla.bearing, effectiveHeading);
  const isAlignedToQibla = Math.abs(qiblaOffsetFromTop) <= 3.5;

  // Subtle haptic confirmation when user aligns phone directly toward Ka'bah
  useEffect(() => {
    if (sensorActive && isAlignedToQibla && !wasAlignedRef.current) {
      wasAlignedRef.current = true;
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try {
          navigator.vibrate(35);
        } catch {
          // ignore
        }
      }
    } else if (!isAlignedToQibla) {
      wasAlignedRef.current = false;
    }
  }, [sensorActive, isAlignedToQibla]);

  // Device orientation compass handler
  const handleOrientation = useCallback((event: DeviceOrientationEvent) => {
    const ev = event as DeviceOrientationEvent & {webkitCompassHeading?: number};
    let rawHeading: number | null = null;

    if (typeof ev.webkitCompassHeading === 'number' && Number.isFinite(ev.webkitCompassHeading)) {
      rawHeading = ev.webkitCompassHeading;
    } else if (typeof ev.alpha === 'number' && Number.isFinite(ev.alpha)) {
      // Standard W3C compass heading from absolute alpha
      rawHeading = normalizeDeg(360 - ev.alpha);
    }

    if (rawHeading === null) return;

    if (smoothedHeadingRef.current === null) {
      smoothedHeadingRef.current = rawHeading;
    } else {
      const diff = shortestAngularDiff(rawHeading, smoothedHeadingRef.current);
      smoothedHeadingRef.current = normalizeDeg(smoothedHeadingRef.current + diff * 0.22);
    }
    setSensorHeading(smoothedHeadingRef.current);
  }, []);

  const activateCompassSensor = async () => {
    setSensorMessage(null);
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) {
      setSensorMessage('Perangkat ini tidak memiliki sensor kompas. Gunakan penggeser kompas manual di bawah.');
      return;
    }

    const DOE = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };

    if (typeof DOE.requestPermission === 'function') {
      try {
        const perm = await DOE.requestPermission();
        if (perm !== 'granted') {
          setSensorMessage('Izin sensor kompas ditolak. Anda tetap dapat menggunakan penggeser kompas manual.');
          return;
        }
      } catch {
        setSensorMessage('Gagal meminta izin sensor kompas pada perangkat iOS ini.');
        return;
      }
    }

    setSensorActive(true);
    setSensorMessage('Sensor kompas aktif. Pegang HP mendatar dan gerakkan membentuk angka 8 bila perlu kalibrasi.');
  };

  useEffect(() => {
    if (!sensorActive) return;
    window.addEventListener('deviceorientationabsolute', handleOrientation as EventListener, true);
    window.addEventListener('deviceorientation', handleOrientation as EventListener, true);

    const fallbackTimer = window.setTimeout(() => {
      if (smoothedHeadingRef.current === null) {
        setSensorMessage(
          'Sensor magnetik tidak mengirim data (mis. di laptop/PC). Gunakan penggeser kompas manual di bawah.',
        );
      }
    }, 2500);

    return () => {
      window.clearTimeout(fallbackTimer);
      window.removeEventListener('deviceorientationabsolute', handleOrientation as EventListener, true);
      window.removeEventListener('deviceorientation', handleOrientation as EventListener, true);
    };
  }, [sensorActive, handleOrientation]);

  // Debounced village / worldwide search
  useEffect(() => {
    if (!showLocationPanel) return;
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults(OFFLINE_LOCATIONS.slice(0, 12));
      setSearching(false);
      return;
    }
    let cancelled = false;
    setSearching(true);
    const timer = window.setTimeout(() => {
      searchWorldwideLocations(q)
        .then((res) => {
          if (!cancelled) setSearchResults(res);
        })
        .finally(() => {
          if (!cancelled) setSearching(false);
        });
    }, 320);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, showLocationPanel]);

  const handleDetectGps = async () => {
    setGpsLoading(true);
    setStatusMessage(null);
    try {
      const detected = await detectGpsPrayerLocation();
      onUpdateLocation(detected);
      setManualLat(detected.lat.toFixed(5));
      setManualLng(detected.lng.toFixed(5));
      setStatusMessage(
        `Lokasi GPS aktif: ${detected.label}${detected.subLabel ? ` (${detected.subLabel})` : ''}.`,
      );
      setShowLocationPanel(false);
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? err.message
          : 'Gagal membaca GPS. Pastikan izin lokasi aktif atau cari nama desa/kota Anda.',
      );
    } finally {
      setGpsLoading(false);
    }
  };

  const handlePickLocation = (item: LocationSearchResult) => {
    onUpdateLocation({
      ...item,
      source: 'search',
      updatedAt: Date.now(),
    });
    setManualLat(item.lat.toFixed(5));
    setManualLng(item.lng.toFixed(5));
    setStatusMessage(`Wilayah diatur ke ${item.label}${item.subLabel ? `, ${item.subLabel}` : ''}.`);
    setShowLocationPanel(false);
  };

  const handleApplyManualCoords = () => {
    const lat = Number(manualLat);
    const lng = Number(manualLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      setStatusMessage('Koordinat tidak valid. Lintang harus -90..90 dan Bujur -180..180.');
      return;
    }
    onUpdateLocation({
      label: `Koordinat (${lat.toFixed(4)}°, ${lng.toFixed(4)}°)`,
      subLabel: 'Pengaturan Manual Offline',
      lat,
      lng,
      source: 'manual',
      updatedAt: Date.now(),
    });
    setStatusMessage('Koordinat wilayah berhasil diperbarui.');
    setShowLocationPanel(false);
  };

  const handleRequestNotificationPermission = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const res = await Notification.requestPermission();
      setNotifPermission(res);
    } catch {
      // ignore
    }
  };

  const togglePrayerAlert = (key: ObligatoryPrayerKey) => {
    onUpdateSettings({
      enabledPrayers: {
        ...settings.enabledPrayers,
        [key]: !settings.enabledPrayers[key],
      },
    });
  };

  const prayerRows: Array<{
    key?: ObligatoryPrayerKey;
    label: string;
    arabic: string;
    time: Date;
    isObligatory: boolean;
  }> = [
    {label: 'Imsak', arabic: 'الإمساك', time: schedule.imsak, isObligatory: false},
    {key: 'fajr', label: 'Subuh', arabic: 'الفجر', time: schedule.fajr, isObligatory: true},
    {label: 'Syuruq / Terbit', arabic: 'الشروق', time: schedule.sunrise, isObligatory: false},
    {label: 'Dhuha', arabic: 'الضحى', time: schedule.dhuha, isObligatory: false},
    {key: 'dhuhr', label: 'Dzuhur', arabic: 'الظهر', time: schedule.dhuhr, isObligatory: true},
    {key: 'asr', label: 'Ashar', arabic: 'العصر', time: schedule.asr, isObligatory: true},
    {key: 'maghrib', label: 'Maghrib', arabic: 'المغرب', time: schedule.maghrib, isObligatory: true},
    {key: 'isha', label: 'Isya', arabic: 'العشاء', time: schedule.isha, isObligatory: true},
  ];

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 pb-28 space-y-6">
      {/* Header & Location Control Bar */}
      <section className="rounded-3xl border border-[#D8CEB8] dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-emerald-800 dark:text-emerald-400">
              {schedule.hijriDate ? `${schedule.hijriDate} · ` : ''}
              {schedule.gregorianDate}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-stone-900 dark:text-stone-100">
              Waktu Shalat &amp; Kompas Kiblat
            </h1>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-stone-600 dark:text-stone-300">
              <MapPin className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
              <span className="font-semibold text-stone-900 dark:text-stone-100">
                {location.label}
              </span>
              {location.subLabel && (
                <span className="text-stone-500 dark:text-stone-400">· {location.subLabel}</span>
              )}
              <span className="font-mono-num text-[11px] text-stone-400">
                ({location.lat.toFixed(4)}°, {location.lng.toFixed(4)}°)
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleDetectGps}
              disabled={gpsLoading}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 disabled:opacity-60 flex items-center gap-2"
            >
              {gpsLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Crosshair className="w-4 h-4" />
              )}
              <span>Deteksi GPS Desa/Lokasi Saya</span>
            </button>
            <button
              type="button"
              onClick={() => setShowLocationPanel((v) => !v)}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-800 dark:text-stone-200 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-2"
            >
              <Search className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
              <span>Cari Desa / Kota Dunia</span>
            </button>
          </div>
        </div>

        {statusMessage && (
          <div
            role="status"
            className="rounded-xl border border-emerald-300/80 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-900 dark:text-emerald-200"
          >
            {statusMessage}
          </div>
        )}

        {/* Village / Worldwide Location Search Drawer */}
        {showLocationPanel && (
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-900/50 p-4 sm:p-5 space-y-4">
            <div className="space-y-1">
              <label htmlFor="village-search-input" className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                Cari Desa, Kelurahan, Kecamatan, Kabupaten, atau Kota di Seluruh Dunia
              </label>
              <p className="text-[11px] text-stone-500 dark:text-stone-400">
                Contoh: <em>Desa Sumberagung Bantul</em>, <em>Kecamatan Cibiru</em>, <em>Martapura</em>, <em>Tokyo</em>, atau <em>Makkah</em>. Saat offline tetap mendukung 55+ kota utama &amp; koordinat GPS.
              </p>
              <div className="relative pt-1">
                <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 mt-0.5" />
                <input
                  id="village-search-input"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Ketik nama desa / kelurahan / kecamatan / kota..."
                  className="w-full min-h-[44px] pl-10 pr-10 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] text-sm"
                />
                {searching && (
                  <Loader2 className="w-4 h-4 animate-spin text-emerald-700 absolute right-3.5 top-1/2 -translate-y-1/2 mt-0.5" />
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto pr-1">
              {searchResults.map((item, idx) => (
                <button
                  key={`${item.lat}-${item.lng}-${idx}`}
                  type="button"
                  onClick={() => handlePickLocation(item)}
                  className="text-left rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-3 hover:border-emerald-700 transition-colors"
                >
                  <div className="text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                    {item.label}
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate mt-0.5">
                    {item.subLabel || `${item.lat.toFixed(3)}°, ${item.lng.toFixed(3)}°`}
                  </div>
                </button>
              ))}
              {!searching && searchResults.length === 0 && (
                <p className="text-xs text-stone-500 col-span-full py-2">
                  Wilayah tidak ditemukan. Coba tambahkan nama kecamatan/kabupaten atau gunakan tombol GPS.
                </p>
              )}
            </div>

            {/* Manual Coordinate Entry (100% Offline Fallback for Any Remote Village) */}
            <div className="pt-3 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-end gap-2">
              <div>
                <label htmlFor="manual-lat" className="block text-[11px] text-stone-500 mb-1">
                  Lintang (Latitude)
                </label>
                <input
                  id="manual-lat"
                  type="number"
                  step="0.0001"
                  value={manualLat}
                  onChange={(e) => setManualLat(e.target.value)}
                  className="w-32 min-h-[38px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] text-xs font-mono-num"
                />
              </div>
              <div>
                <label htmlFor="manual-lng" className="block text-[11px] text-stone-500 mb-1">
                  Bujur (Longitude)
                </label>
                <input
                  id="manual-lng"
                  type="number"
                  step="0.0001"
                  value={manualLng}
                  onChange={(e) => setManualLng(e.target.value)}
                  className="w-32 min-h-[38px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] text-xs font-mono-num"
                />
              </div>
              <button
                type="button"
                onClick={handleApplyManualCoords}
                className="min-h-[38px] px-3.5 rounded-lg border border-emerald-700 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
              >
                Terapkan Koordinat
              </button>
            </div>
          </div>
        )}

        {/* Next Prayer Hero Countdown Banner */}
        <div className="mushaf-canvas rounded-2xl border border-[#C9A84C]/50 dark:border-stone-800 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-xs font-medium text-emerald-800 dark:text-emerald-400">
              Menuju Waktu Shalat {schedule.nextPrayerName} · {schedule.effectiveMethodLabel}
            </div>
            <div className="flex items-baseline gap-3">
              <span className="text-3xl sm:text-4xl font-bold font-mono-num text-stone-900 dark:text-stone-100">
                {formatClockHHMM(schedule.nextPrayerTime)}
              </span>
              <span className="text-sm font-mono-num font-semibold text-emerald-800 dark:text-emerald-400">
                (-{formatCountdownHMS(schedule.nextPrayerCountdownMs)})
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeAdhan.isPlaying ? (
              <button
                type="button"
                onClick={onStopAdhan}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-semibold flex items-center gap-2"
              >
                <VolumeX className="w-4 h-4" />
                <span>Hentikan Azan</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onTestAdhan(schedule.nextPrayerKey)}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 flex items-center gap-2"
              >
                <Volume2 className="w-4 h-4" />
                <span>Uji Suara Azan (Sentuh Layar untuk Matikan)</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Main 2-Column Workspace: Prayer Schedule + Real-Time Qibla Compass */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Column 1: Complete Daily Prayer Times */}
        <section className="lg:col-span-6 rounded-3xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Clock className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                Jadwal Shalat Hari Ini
              </h2>
            </div>
            <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
              Ihtiyat {settings.ihtiyatMinutes >= 0 ? `+${settings.ihtiyatMinutes}` : settings.ihtiyatMinutes} mnt
            </span>
          </div>

          <div className="divide-y divide-stone-200/70 dark:divide-stone-800/80">
            {prayerRows.map((row) => {
              const isNext = row.key === schedule.nextPrayerKey;
              const alertEnabled = row.key ? settings.enabledPrayers[row.key] && settings.adhanEnabled : false;
              return (
                <div
                  key={row.label}
                  className={`py-3 px-3 -mx-3 rounded-xl flex items-center justify-between gap-3 ${
                    isNext ? 'bg-emerald-50/90 dark:bg-emerald-950/40' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            isNext
                              ? 'text-emerald-900 dark:text-emerald-300'
                              : row.isObligatory
                                ? 'text-stone-900 dark:text-stone-100'
                                : 'text-stone-500 dark:text-stone-400'
                          }`}
                        >
                          {row.label}
                        </span>
                        <span className="font-quran text-base text-stone-500 dark:text-stone-400">
                          {row.arabic}
                        </span>
                        {isNext && (
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300">
                            · Berikutnya
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`text-base font-mono-num font-bold ${
                        isNext
                          ? 'text-emerald-900 dark:text-emerald-300'
                          : row.isObligatory
                            ? 'text-stone-900 dark:text-stone-100'
                            : 'text-stone-500 dark:text-stone-400'
                      }`}
                    >
                      {formatClockHHMM(row.time)}
                    </span>

                    {row.key ? (
                      <button
                        type="button"
                        onClick={() => togglePrayerAlert(row.key!)}
                        aria-label={`Pengingat azan ${row.label}: ${alertEnabled ? 'Aktif' : 'Nonaktif'}`}
                        title={alertEnabled ? `Azan ${row.label} aktif` : `Azan ${row.label} dimatikan`}
                        className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center border transition-colors ${
                          alertEnabled
                            ? 'border-emerald-700/40 bg-emerald-100/70 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300'
                            : 'border-stone-200 dark:border-stone-700 text-stone-400 hover:text-stone-600'
                        }`}
                      >
                        {alertEnabled ? <Bell className="w-4 h-4" /> : <BellOff className="w-4 h-4" />}
                      </button>
                    ) : (
                      <span className="w-9" aria-hidden="true" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Column 2: Real-Time Qibla Compass */}
        <section className="lg:col-span-6 rounded-3xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 sm:p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <Compass className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                  Kompas &amp; Pencari Arah Kiblat
                </h2>
              </div>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Arah Ka&apos;bah dari {location.label}:{' '}
                <strong className="font-mono-num text-stone-800 dark:text-stone-200">
                  {qibla.bearing.toFixed(1)}° ({qibla.cardinalLabel})
                </strong>
              </p>
            </div>
            <span className="text-[11px] font-mono-num text-stone-500 dark:text-stone-400 shrink-0">
              {qibla.distanceKm.toLocaleString('id-ID')} km
            </span>
          </div>

          {/* Crisp SVG Compass Rose */}
          <div className="flex flex-col items-center justify-center py-2 space-y-4">
            <div
              className={`relative w-64 h-64 sm:w-72 sm:h-72 rounded-full flex items-center justify-center border-2 transition-colors ${
                isAlignedToQibla
                  ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35 ring-4 ring-emerald-500/20'
                  : 'border-[#D8CEB8] dark:border-stone-700 mushaf-canvas'
              }`}
            >
              {/* Fixed Phone-Top Reference Pointer */}
              <div
                aria-hidden="true"
                className="absolute -top-2.5 left-1/2 -translate-x-1/2 w-0 h-0 border-l-[7px] border-r-[7px] border-b-[11px] border-l-transparent border-r-transparent border-b-emerald-800 dark:border-b-emerald-400"
              />

              {/* Rotating Compass Dial (rotates opposite to device heading so N always points true North) */}
              <svg
                viewBox="0 0 240 240"
                className="w-full h-full p-2"
                style={{
                  transform: `rotate(${-effectiveHeading}deg)`,
                  transition: sensorActive ? 'transform 90ms linear' : 'transform 160ms ease-out',
                }}
                role="img"
                aria-label={`Kompas Kiblat menunjukkan ${qibla.bearing.toFixed(1)} derajat ${qibla.cardinalLabel}`}
              >
                {/* Outer Ring & Degree Ticks */}
                <circle
                  cx="120"
                  cy="120"
                  r="106"
                  fill="none"
                  stroke="currentColor"
                  strokeOpacity="0.16"
                  strokeWidth="1.5"
                />
                {Array.from({length: 36}, (_, idx) => {
                  const deg = idx * 10;
                  const major = deg % 90 === 0;
                  const medium = deg % 30 === 0;
                  return (
                    <line
                      key={deg}
                      x1="120"
                      y1={major ? 14 : medium ? 18 : 22}
                      x2="120"
                      y2="28"
                      stroke="currentColor"
                      strokeOpacity={major ? 0.65 : medium ? 0.35 : 0.18}
                      strokeWidth={major ? 2 : 1}
                      transform={`rotate(${deg} 120 120)`}
                    />
                  );
                })}

                {/* Cardinal Labels (U / T / S / B) */}
                <text
                  x="120"
                  y="44"
                  textAnchor="middle"
                  className="fill-red-700 dark:fill-red-400 font-bold text-[14px]"
                >
                  U
                </text>
                <text
                  x="198"
                  y="125"
                  textAnchor="middle"
                  className="fill-stone-600 dark:fill-stone-300 font-semibold text-[13px]"
                >
                  T
                </text>
                <text
                  x="120"
                  y="206"
                  textAnchor="middle"
                  className="fill-stone-600 dark:fill-stone-300 font-semibold text-[13px]"
                >
                  S
                </text>
                <text
                  x="42"
                  y="125"
                  textAnchor="middle"
                  className="fill-stone-600 dark:fill-stone-300 font-semibold text-[13px]"
                >
                  B
                </text>

                {/* Inner Subtle Circle */}
                <circle
                  cx="120"
                  cy="120"
                  r="64"
                  fill="none"
                  stroke="#C9A84C"
                  strokeOpacity="0.35"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />

                {/* Exact Qibla Needle + Ka'bah Marker rotated to qibla.bearing */}
                <g transform={`rotate(${qibla.bearing} 120 120)`}>
                  <line
                    x1="120"
                    y1="120"
                    x2="120"
                    y2="38"
                    stroke={isAlignedToQibla ? '#059669' : '#065f46'}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <polygon
                    points="120,24 112,42 128,42"
                    fill={isAlignedToQibla ? '#059669' : '#C9A84C'}
                  />
                  {/* Minimalist Ka'bah Icon at Tip */}
                  <rect
                    x="111"
                    y="45"
                    width="18"
                    height="18"
                    rx="2.5"
                    fill="#1C1915"
                    stroke="#C9A84C"
                    strokeWidth="1.6"
                  />
                  <line x1="111" y1="51" x2="129" y2="51" stroke="#C9A84C" strokeWidth="1.8" />
                </g>

                {/* Center Pivot */}
                <circle cx="120" cy="120" r="6" fill="#065f46" stroke="#C9A84C" strokeWidth="2" />
              </svg>
            </div>

            {/* Alignment Status Readout */}
            <div className="text-center space-y-1">
              {isAlignedToQibla ? (
                <div className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-800 dark:text-emerald-400">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Menghadap Kiblat Tepat ({qibla.bearing.toFixed(1)}°)</span>
                </div>
              ) : (
                <div className="text-xs font-medium text-stone-700 dark:text-stone-300">
                  Putar perangkat{' '}
                  <strong className="font-mono-num text-emerald-800 dark:text-emerald-400">
                    {Math.abs(Math.round(qiblaOffsetFromTop))}° ke{' '}
                    {qiblaOffsetFromTop > 0 ? 'Kanan' : 'Kiri'}
                  </strong>{' '}
                  menuju arah Ka&apos;bah
                </div>
              )}
              <div className="text-[11px] font-mono-num text-stone-500 dark:text-stone-400">
                Arah HP: {Math.round(effectiveHeading)}° · Kiblat: {qibla.bearing.toFixed(1)}°
              </div>
            </div>

            {/* Compass Sensor Activation + Universal Manual Dial */}
            <div className="w-full space-y-3 pt-2 border-t border-stone-200/70 dark:border-stone-800">
              <button
                type="button"
                onClick={activateCompassSensor}
                className="w-full min-h-[42px] px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 flex items-center justify-center gap-2"
              >
                <Navigation className="w-4 h-4" />
                <span>
                  {sensorActive ? 'Sensor Kompas Aktif (Kalibrasi Ulang)' : 'Aktifkan Sensor Kompas Real-Time'}
                </span>
              </button>

              {sensorMessage && (
                <p className="text-[11px] text-center text-stone-500 dark:text-stone-400">
                  {sensorMessage}
                </p>
              )}

              {sensorHeading === null && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-stone-500 dark:text-stone-400">
                    <label htmlFor="manual-compass-dial">Simulasi / Kompas Manual (Arah Utara HP)</label>
                    <span className="font-mono-num">{manualHeading}°</span>
                  </div>
                  <input
                    id="manual-compass-dial"
                    type="range"
                    min={0}
                    max={359}
                    value={manualHeading}
                    onChange={(e) => setManualHeading(Number(e.target.value))}
                    className="w-full accent-emerald-700"
                  />
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Adhan Audio & Calculation Method Settings */}
      <section className="rounded-3xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-5 sm:p-6 space-y-5">
        <div className="flex items-center gap-2">
          <Settings2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
            Pengaturan Azan (Mati Saat Disentuh) &amp; Metode Hisab Dunia
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Master Adhan Toggle */}
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40 p-4 space-y-3">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-xs font-semibold text-stone-800 dark:text-stone-200">
                Pengingat Suara Azan Otomatis
              </span>
              <input
                type="checkbox"
                checked={settings.adhanEnabled}
                onChange={(e) => onUpdateSettings({adhanEnabled: e.target.checked})}
                className="h-4 w-4 accent-emerald-700"
              />
            </label>
            <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-relaxed">
              Saat suara azan berkumandang, cukup <strong>sentuh layar di mana saja sedikit saja</strong> untuk langsung mematikannya seketika.
            </p>
            {notifPermission !== 'unsupported' && notifPermission !== 'granted' && (
              <button
                type="button"
                onClick={handleRequestNotificationPermission}
                className="w-full min-h-[36px] px-3 rounded-lg border border-emerald-700/50 text-emerald-800 dark:text-emerald-300 text-xs font-semibold hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
              >
                Izinkan Notifikasi Pengingat Shalat
              </button>
            )}
          </div>

          {/* Sound Choice & Volume */}
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40 p-4 space-y-3">
            <div>
              <label htmlFor="adhan-sound-select" className="block text-xs font-semibold text-stone-800 dark:text-stone-200 mb-1.5">
                Jenis Suara Pengingat (100% Offline)
              </label>
              <select
                id="adhan-sound-select"
                value={settings.adhanSound}
                onChange={(e) =>
                  onUpdateSettings({adhanSound: e.target.value as 'adhan_full' | 'soft_chime'})
                }
                className="w-full min-h-[40px] rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] px-3 text-xs"
              >
                <option value="adhan_full">Suara Azan Penuh (Offline Bawaan)</option>
                <option value="soft_chime">Nada Pengingat Lembut</option>
              </select>
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-stone-600 dark:text-stone-400 mb-1">
                <label htmlFor="adhan-volume">Volume Azan</label>
                <span className="font-mono-num">{Math.round(settings.adhanVolume * 100)}%</span>
              </div>
              <input
                id="adhan-volume"
                type="range"
                min={20}
                max={100}
                value={Math.round(settings.adhanVolume * 100)}
                onChange={(e) => onUpdateSettings({adhanVolume: Number(e.target.value) / 100})}
                className="w-full accent-emerald-700"
              />
            </div>
          </div>

          {/* Calculation Method & Madhab */}
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40 p-4 space-y-3">
            <div>
              <label htmlFor="prayer-method" className="block text-xs font-semibold text-stone-800 dark:text-stone-200 mb-1.5">
                Metode Hisab Waktu Shalat
              </label>
              <select
                id="prayer-method"
                value={settings.method}
                onChange={(e) => onUpdateSettings({method: e.target.value as PrayerCalcMethodId})}
                className="w-full min-h-[40px] rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] px-3 text-xs"
              >
                {PRAYER_METHOD_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="prayer-madhab" className="block text-[11px] text-stone-500 mb-1">
                  Madzhab Ashar
                </label>
                <select
                  id="prayer-madhab"
                  value={settings.madhab}
                  onChange={(e) => onUpdateSettings({madhab: e.target.value as 'shafi' | 'hanafi'})}
                  className="w-full min-h-[36px] rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] px-2 text-xs"
                >
                  <option value="shafi">Syafi&apos;i / Jumhur</option>
                  <option value="hanafi">Hanafi</option>
                </select>
              </div>
              <div>
                <label htmlFor="prayer-ihtiyat" className="block text-[11px] text-stone-500 mb-1">
                  Ihtiyat ({settings.ihtiyatMinutes >= 0 ? `+${settings.ihtiyatMinutes}` : settings.ihtiyatMinutes} mnt)
                </label>
                <input
                  id="prayer-ihtiyat"
                  type="range"
                  min={-5}
                  max={5}
                  value={settings.ihtiyatMinutes}
                  onChange={(e) => onUpdateSettings({ihtiyatMinutes: Number(e.target.value)})}
                  className="w-full accent-emerald-700 mt-2"
                />
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
