import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  Madhab,
  PrayerTimes,
  Qibla,
} from 'adhan';
import type {PrayerCalcMethodId, PrayerLocation, PrayerSettings} from '../types/quran';

export type ObligatoryPrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface DailyPrayerSchedule {
  date: Date;
  hijriDate: string;
  gregorianDate: string;
  effectiveMethodId: Exclude<PrayerCalcMethodId, 'auto'>;
  effectiveMethodLabel: string;
  imsak: Date;
  fajr: Date;
  sunrise: Date;
  dhuha: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
  nextPrayerKey: ObligatoryPrayerKey;
  nextPrayerName: string;
  nextPrayerTime: Date;
  nextPrayerCountdownMs: number;
  currentPrayerName: string;
}

export interface QiblaInfo {
  bearing: number; // 0..360 degrees clockwise from True North
  cardinalLabel: string;
  distanceKm: number;
}

export interface LocationSearchResult {
  label: string;
  subLabel: string;
  village?: string;
  district?: string;
  city?: string;
  state?: string;
  country?: string;
  countryCode?: string;
  lat: number;
  lng: number;
}

export const PRAYER_METHOD_OPTIONS: Array<{
  id: PrayerCalcMethodId;
  label: string;
  note: string;
}> = [
  {id: 'auto', label: 'Otomatis Sesuai Wilayah', note: 'Kemenag RI di Indonesia, standar lokal di luar negeri'},
  {id: 'kemenag_ri', label: 'Kementerian Agama RI', note: 'Subuh 20° · Isya 18° · Standar Resmi Indonesia'},
  {id: 'singapore', label: 'MUIS Singapura / MABIMS', note: 'Subuh 20° · Isya 18° (Malaysia, Singapura, Brunei)'},
  {id: 'mwl', label: 'Muslim World League (MWL)', note: 'Subuh 18° · Isya 17° (Eropa & Internasional)'},
  {id: 'umm_al_qura', label: 'Umm al-Qura (Makkah)', note: 'Arab Saudi & Jazirah Arab'},
  {id: 'egyptian', label: 'Egyptian General Authority', note: 'Mesir, Afrika & Timur Tengah'},
  {id: 'karachi', label: 'Universitas Karachi', note: 'Pakistan, India, Bangladesh, Asia Selatan'},
  {id: 'isna', label: 'ISNA (Amerika Utara)', note: 'Amerika Serikat & Kanada'},
  {id: 'turkey', label: 'Diyanet Turki', note: 'Turki & Eropa Timur'},
  {id: 'dubai', label: 'Dubai / UEA', note: 'Uni Emirat Arab'},
  {id: 'qatar', label: 'Qatar', note: 'Qatar'},
  {id: 'kuwait', label: 'Kuwait', note: 'Kuwait'},
];

export const PRAYER_NAMES_ID: Record<ObligatoryPrayerKey, {name: string; arabic: string}> = {
  fajr: {name: 'Subuh', arabic: 'الفجر'},
  dhuhr: {name: 'Dzuhur', arabic: 'الظهر'},
  asr: {name: 'Ashar', arabic: 'العصر'},
  maghrib: {name: 'Maghrib', arabic: 'المغرب'},
  isha: {name: 'Isya', arabic: 'العشاء'},
};

// Curated offline directory covering Indonesian provinces/cities + major worldwide destinations
export const OFFLINE_LOCATIONS: LocationSearchResult[] = [
  // Jawa
  {label: 'Jakarta Pusat', subLabel: 'DKI Jakarta, Indonesia', city: 'Jakarta Pusat', state: 'DKI Jakarta', country: 'Indonesia', countryCode: 'id', lat: -6.1862, lng: 106.8341},
  {label: 'Bandung', subLabel: 'Jawa Barat, Indonesia', city: 'Bandung', state: 'Jawa Barat', country: 'Indonesia', countryCode: 'id', lat: -6.9175, lng: 107.6191},
  {label: 'Bogor', subLabel: 'Jawa Barat, Indonesia', city: 'Bogor', state: 'Jawa Barat', country: 'Indonesia', countryCode: 'id', lat: -6.5971, lng: 106.806},
  {label: 'Bekasi', subLabel: 'Jawa Barat, Indonesia', city: 'Bekasi', state: 'Jawa Barat', country: 'Indonesia', countryCode: 'id', lat: -6.2383, lng: 106.9756},
  {label: 'Cirebon', subLabel: 'Jawa Barat, Indonesia', city: 'Cirebon', state: 'Jawa Barat', country: 'Indonesia', countryCode: 'id', lat: -6.732, lng: 108.5523},
  {label: 'Serang', subLabel: 'Banten, Indonesia', city: 'Serang', state: 'Banten', country: 'Indonesia', countryCode: 'id', lat: -6.12, lng: 106.1503},
  {label: 'Semarang', subLabel: 'Jawa Tengah, Indonesia', city: 'Semarang', state: 'Jawa Tengah', country: 'Indonesia', countryCode: 'id', lat: -6.9667, lng: 110.4167},
  {label: 'Surakarta (Solo)', subLabel: 'Jawa Tengah, Indonesia', city: 'Surakarta', state: 'Jawa Tengah', country: 'Indonesia', countryCode: 'id', lat: -7.5755, lng: 110.8243},
  {label: 'Kudus', subLabel: 'Jawa Tengah, Indonesia', city: 'Kudus', state: 'Jawa Tengah', country: 'Indonesia', countryCode: 'id', lat: -6.8048, lng: 110.8405},
  {label: 'Purwokerto', subLabel: 'Jawa Tengah, Indonesia', city: 'Purwokerto', state: 'Jawa Tengah', country: 'Indonesia', countryCode: 'id', lat: -7.4243, lng: 109.2396},
  {label: 'Yogyakarta', subLabel: 'DI Yogyakarta, Indonesia', city: 'Yogyakarta', state: 'DI Yogyakarta', country: 'Indonesia', countryCode: 'id', lat: -7.7956, lng: 110.3695},
  {label: 'Surabaya', subLabel: 'Jawa Timur, Indonesia', city: 'Surabaya', state: 'Jawa Timur', country: 'Indonesia', countryCode: 'id', lat: -7.2575, lng: 112.7521},
  {label: 'Malang', subLabel: 'Jawa Timur, Indonesia', city: 'Malang', state: 'Jawa Timur', country: 'Indonesia', countryCode: 'id', lat: -7.9666, lng: 112.6326},
  {label: 'Jombang', subLabel: 'Jawa Timur, Indonesia', city: 'Jombang', state: 'Jawa Timur', country: 'Indonesia', countryCode: 'id', lat: -7.5459, lng: 112.2331},
  {label: 'Kediri', subLabel: 'Jawa Timur, Indonesia', city: 'Kediri', state: 'Jawa Timur', country: 'Indonesia', countryCode: 'id', lat: -7.848, lng: 112.0178},
  {label: 'Banyuwangi', subLabel: 'Jawa Timur, Indonesia', city: 'Banyuwangi', state: 'Jawa Timur', country: 'Indonesia', countryCode: 'id', lat: -8.2192, lng: 114.3691},
  {label: 'Sumenep (Madura)', subLabel: 'Jawa Timur, Indonesia', city: 'Sumenep', state: 'Jawa Timur', country: 'Indonesia', countryCode: 'id', lat: -7.0083, lng: 113.8597},
  // Sumatra
  {label: 'Banda Aceh', subLabel: 'Aceh, Indonesia', city: 'Banda Aceh', state: 'Aceh', country: 'Indonesia', countryCode: 'id', lat: 5.5483, lng: 95.3238},
  {label: 'Medan', subLabel: 'Sumatera Utara, Indonesia', city: 'Medan', state: 'Sumatera Utara', country: 'Indonesia', countryCode: 'id', lat: 3.5952, lng: 98.6722},
  {label: 'Padang', subLabel: 'Sumatera Barat, Indonesia', city: 'Padang', state: 'Sumatera Barat', country: 'Indonesia', countryCode: 'id', lat: -0.9471, lng: 100.4172},
  {label: 'Pekanbaru', subLabel: 'Riau, Indonesia', city: 'Pekanbaru', state: 'Riau', country: 'Indonesia', countryCode: 'id', lat: 0.5071, lng: 101.4478},
  {label: 'Batam', subLabel: 'Kepulauan Riau, Indonesia', city: 'Batam', state: 'Kepulauan Riau', country: 'Indonesia', countryCode: 'id', lat: 1.0456, lng: 104.0305},
  {label: 'Jambi', subLabel: 'Jambi, Indonesia', city: 'Jambi', state: 'Jambi', country: 'Indonesia', countryCode: 'id', lat: -1.6101, lng: 103.6131},
  {label: 'Palembang', subLabel: 'Sumatera Selatan, Indonesia', city: 'Palembang', state: 'Sumatera Selatan', country: 'Indonesia', countryCode: 'id', lat: -2.9761, lng: 104.7754},
  {label: 'Bengkulu', subLabel: 'Bengkulu, Indonesia', city: 'Bengkulu', state: 'Bengkulu', country: 'Indonesia', countryCode: 'id', lat: -3.7928, lng: 102.2608},
  {label: 'Bandar Lampung', subLabel: 'Lampung, Indonesia', city: 'Bandar Lampung', state: 'Lampung', country: 'Indonesia', countryCode: 'id', lat: -5.4292, lng: 105.261},
  {label: 'Pangkalpinang', subLabel: 'Bangka Belitung, Indonesia', city: 'Pangkalpinang', state: 'Bangka Belitung', country: 'Indonesia', countryCode: 'id', lat: -2.1316, lng: 106.1169},
  // Kalimantan
  {label: 'Pontianak', subLabel: 'Kalimantan Barat, Indonesia', city: 'Pontianak', state: 'Kalimantan Barat', country: 'Indonesia', countryCode: 'id', lat: -0.0263, lng: 109.3425},
  {label: 'Palangka Raya', subLabel: 'Kalimantan Tengah, Indonesia', city: 'Palangka Raya', state: 'Kalimantan Tengah', country: 'Indonesia', countryCode: 'id', lat: -2.2136, lng: 113.9108},
  {label: 'Banjarmasin', subLabel: 'Kalimantan Selatan, Indonesia', city: 'Banjarmasin', state: 'Kalimantan Selatan', country: 'Indonesia', countryCode: 'id', lat: -3.3194, lng: 114.5908},
  {label: 'Martapura', subLabel: 'Kalimantan Selatan, Indonesia', city: 'Martapura', state: 'Kalimantan Selatan', country: 'Indonesia', countryCode: 'id', lat: -3.4105, lng: 114.8492},
  {label: 'Samarinda', subLabel: 'Kalimantan Timur, Indonesia', city: 'Samarinda', state: 'Kalimantan Timur', country: 'Indonesia', countryCode: 'id', lat: -0.5022, lng: 117.1536},
  {label: 'Balikpapan', subLabel: 'Kalimantan Timur, Indonesia', city: 'Balikpapan', state: 'Kalimantan Timur', country: 'Indonesia', countryCode: 'id', lat: -1.2379, lng: 116.8529},
  {label: 'Tarakan', subLabel: 'Kalimantan Utara, Indonesia', city: 'Tarakan', state: 'Kalimantan Utara', country: 'Indonesia', countryCode: 'id', lat: 3.3274, lng: 117.5785},
  // Bali, Nusa Tenggara, Sulawesi, Maluku, Papua
  {label: 'Denpasar', subLabel: 'Bali, Indonesia', city: 'Denpasar', state: 'Bali', country: 'Indonesia', countryCode: 'id', lat: -8.6705, lng: 115.2126},
  {label: 'Mataram (Lombok)', subLabel: 'Nusa Tenggara Barat, Indonesia', city: 'Mataram', state: 'Nusa Tenggara Barat', country: 'Indonesia', countryCode: 'id', lat: -8.5833, lng: 116.1167},
  {label: 'Kupang', subLabel: 'Nusa Tenggara Timur, Indonesia', city: 'Kupang', state: 'Nusa Tenggara Timur', country: 'Indonesia', countryCode: 'id', lat: -10.1772, lng: 123.607},
  {label: 'Makassar', subLabel: 'Sulawesi Selatan, Indonesia', city: 'Makassar', state: 'Sulawesi Selatan', country: 'Indonesia', countryCode: 'id', lat: -5.1477, lng: 119.4327},
  {label: 'Manado', subLabel: 'Sulawesi Utara, Indonesia', city: 'Manado', state: 'Sulawesi Utara', country: 'Indonesia', countryCode: 'id', lat: 1.4748, lng: 124.8421},
  {label: 'Palu', subLabel: 'Sulawesi Tengah, Indonesia', city: 'Palu', state: 'Sulawesi Tengah', country: 'Indonesia', countryCode: 'id', lat: -0.9003, lng: 119.878},
  {label: 'Kendari', subLabel: 'Sulawesi Tenggara, Indonesia', city: 'Kendari', state: 'Sulawesi Tenggara', country: 'Indonesia', countryCode: 'id', lat: -3.9985, lng: 122.513},
  {label: 'Gorontalo', subLabel: 'Gorontalo, Indonesia', city: 'Gorontalo', state: 'Gorontalo', country: 'Indonesia', countryCode: 'id', lat: 0.5435, lng: 123.0568},
  {label: 'Ambon', subLabel: 'Maluku, Indonesia', city: 'Ambon', state: 'Maluku', country: 'Indonesia', countryCode: 'id', lat: -3.6954, lng: 128.1814},
  {label: 'Ternate', subLabel: 'Maluku Utara, Indonesia', city: 'Ternate', state: 'Maluku Utara', country: 'Indonesia', countryCode: 'id', lat: 0.7893, lng: 127.3871},
  {label: 'Jayapura', subLabel: 'Papua, Indonesia', city: 'Jayapura', state: 'Papua', country: 'Indonesia', countryCode: 'id', lat: -2.5916, lng: 140.669},
  {label: 'Sorong', subLabel: 'Papua Barat Daya, Indonesia', city: 'Sorong', state: 'Papua Barat Daya', country: 'Indonesia', countryCode: 'id', lat: -0.8762, lng: 131.2558},
  // Dunia
  {label: 'Makkah Al-Mukarramah', subLabel: 'Arab Saudi', city: 'Makkah', country: 'Arab Saudi', countryCode: 'sa', lat: 21.4225, lng: 39.8262},
  {label: 'Madinah Al-Munawwarah', subLabel: 'Arab Saudi', city: 'Madinah', country: 'Arab Saudi', countryCode: 'sa', lat: 24.4672, lng: 39.6112},
  {label: 'Kuala Lumpur', subLabel: 'Malaysia', city: 'Kuala Lumpur', country: 'Malaysia', countryCode: 'my', lat: 3.139, lng: 101.6869},
  {label: 'Singapura', subLabel: 'Singapura', city: 'Singapura', country: 'Singapura', countryCode: 'sg', lat: 1.3521, lng: 103.8198},
  {label: 'Kairo', subLabel: 'Mesir', city: 'Kairo', country: 'Mesir', countryCode: 'eg', lat: 30.0444, lng: 31.2357},
  {label: 'Istanbul', subLabel: 'Turki', city: 'Istanbul', country: 'Turki', countryCode: 'tr', lat: 41.0082, lng: 28.9784},
  {label: 'Tokyo', subLabel: 'Jepang', city: 'Tokyo', country: 'Jepang', countryCode: 'jp', lat: 35.6762, lng: 139.6503},
  {label: 'London', subLabel: 'Inggris', city: 'London', country: 'Inggris', countryCode: 'gb', lat: 51.5072, lng: -0.1276},
  {label: 'Sydney', subLabel: 'Australia', city: 'Sydney', country: 'Australia', countryCode: 'au', lat: -33.8688, lng: 151.2093},
  {label: 'New York', subLabel: 'Amerika Serikat', city: 'New York', country: 'Amerika Serikat', countryCode: 'us', lat: 40.7128, lng: -74.006},
];

export function detectAutoMethodForLocation(loc: PrayerLocation): Exclude<PrayerCalcMethodId, 'auto'> {
  const cc = loc.countryCode?.toLowerCase();
  const isInsideIndonesia =
    cc === 'id' || (loc.lat >= -11.5 && loc.lat <= 6.5 && loc.lng >= 94.5 && loc.lng <= 141.5);
  if (isInsideIndonesia) return 'kemenag_ri';
  if (cc === 'sg' || cc === 'my' || cc === 'bn') return 'singapore';
  if (cc === 'sa') return 'umm_al_qura';
  if (cc === 'eg') return 'egyptian';
  if (cc === 'pk' || cc === 'in' || cc === 'bd') return 'karachi';
  if (cc === 'us' || cc === 'ca') return 'isna';
  if (cc === 'tr') return 'turkey';
  if (cc === 'ae') return 'dubai';
  if (cc === 'qa') return 'qatar';
  if (cc === 'kw') return 'kuwait';
  return 'mwl';
}

function buildCalculationParameters(
  methodId: Exclude<PrayerCalcMethodId, 'auto'>,
  madhab: 'shafi' | 'hanafi',
  ihtiyatMinutes: number,
): CalculationParameters {
  let params: CalculationParameters;
  switch (methodId) {
    case 'kemenag_ri':
      params = CalculationMethod.Singapore(); // Fajr 20°, Isha 18° — exact Kemenag RI standard
      break;
    case 'singapore':
      params = CalculationMethod.Singapore();
      break;
    case 'umm_al_qura':
      params = CalculationMethod.UmmAlQura();
      break;
    case 'egyptian':
      params = CalculationMethod.Egyptian();
      break;
    case 'karachi':
      params = CalculationMethod.Karachi();
      break;
    case 'isna':
      params = CalculationMethod.NorthAmerica();
      break;
    case 'turkey':
      params = CalculationMethod.Turkey();
      break;
    case 'dubai':
      params = CalculationMethod.Dubai();
      break;
    case 'qatar':
      params = CalculationMethod.Qatar();
      break;
    case 'kuwait':
      params = CalculationMethod.Kuwait();
      break;
    case 'mwl':
    default:
      params = CalculationMethod.MuslimWorldLeague();
      break;
  }

  params.madhab = madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  const safeIhtiyat = Math.max(-5, Math.min(5, Math.round(ihtiyatMinutes)));
  params.adjustments.fajr = safeIhtiyat;
  params.adjustments.dhuhr = safeIhtiyat;
  params.adjustments.asr = safeIhtiyat;
  params.adjustments.maghrib = safeIhtiyat;
  params.adjustments.isha = safeIhtiyat;
  return params;
}

export function formatHijriDateId(date: Date): string {
  try {
    return new Intl.DateTimeFormat('id-ID-u-ca-islamic-umalqura', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}

export function formatGregorianDateId(date: Date): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return date.toDateString();
  }
}

export function formatClockHHMM(date: Date): string {
  return date.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function formatCountdownHMS(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function computeDailyPrayerSchedule(
  location: PrayerLocation,
  settings: PrayerSettings,
  now: Date = new Date(),
): DailyPrayerSchedule {
  const effectiveMethodId: Exclude<PrayerCalcMethodId, 'auto'> =
    settings.method === 'auto' ? detectAutoMethodForLocation(location) : settings.method;
  const effectiveMethodLabel =
    PRAYER_METHOD_OPTIONS.find((m) => m.id === effectiveMethodId)?.label || 'Kementerian Agama RI';

  const coords = new Coordinates(location.lat, location.lng);
  const params = buildCalculationParameters(effectiveMethodId, settings.madhab, settings.ihtiyatMinutes);
  const pt = new PrayerTimes(coords, now, params);

  const imsak = new Date(pt.fajr.getTime() - 10 * 60 * 1000);
  const dhuha = new Date(pt.sunrise.getTime() + 15 * 60 * 1000);

  const ordered: Array<{key: ObligatoryPrayerKey; time: Date}> = [
    {key: 'fajr', time: pt.fajr},
    {key: 'dhuhr', time: pt.dhuhr},
    {key: 'asr', time: pt.asr},
    {key: 'maghrib', time: pt.maghrib},
    {key: 'isha', time: pt.isha},
  ];

  let next = ordered.find((p) => p.time.getTime() > now.getTime());
  let currentPrayerName = 'Isya';

  if (now.getTime() >= pt.fajr.getTime() && now.getTime() < pt.sunrise.getTime()) {
    currentPrayerName = 'Subuh';
  } else if (now.getTime() >= pt.sunrise.getTime() && now.getTime() < pt.dhuhr.getTime()) {
    currentPrayerName = 'Dhuha';
  } else if (now.getTime() >= pt.dhuhr.getTime() && now.getTime() < pt.asr.getTime()) {
    currentPrayerName = 'Dzuhur';
  } else if (now.getTime() >= pt.asr.getTime() && now.getTime() < pt.maghrib.getTime()) {
    currentPrayerName = 'Ashar';
  } else if (now.getTime() >= pt.maghrib.getTime() && now.getTime() < pt.isha.getTime()) {
    currentPrayerName = 'Maghrib';
  }

  if (!next) {
    // Next prayer is tomorrow's Fajr
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    const tomorrowPt = new PrayerTimes(coords, tomorrow, params);
    next = {key: 'fajr', time: tomorrowPt.fajr};
  }

  return {
    date: now,
    hijriDate: formatHijriDateId(now),
    gregorianDate: formatGregorianDateId(now),
    effectiveMethodId,
    effectiveMethodLabel,
    imsak,
    fajr: pt.fajr,
    sunrise: pt.sunrise,
    dhuha,
    dhuhr: pt.dhuhr,
    asr: pt.asr,
    maghrib: pt.maghrib,
    isha: pt.isha,
    nextPrayerKey: next.key,
    nextPrayerName: PRAYER_NAMES_ID[next.key].name,
    nextPrayerTime: next.time,
    nextPrayerCountdownMs: Math.max(0, next.time.getTime() - now.getTime()),
    currentPrayerName,
  };
}

const KAABAH_LAT = 21.422487;
const KAABAH_LNG = 39.826206;

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function getCardinalDirectionId(deg: number): string {
  const norm = ((deg % 360) + 360) % 360;
  const dirs = [
    'Utara',
    'Utara Timur Laut',
    'Timur Laut',
    'Timur Timur Laut',
    'Timur',
    'Timur Tenggara',
    'Tenggara',
    'Selatan Tenggara',
    'Selatan',
    'Selatan Barat Daya',
    'Barat Daya',
    'Barat Barat Daya',
    'Barat',
    'Barat Barat Laut',
    'Barat Laut',
    'Utara Barat Laut',
  ];
  return dirs[Math.round(norm / 22.5) % 16];
}

export function computeQiblaInfo(lat: number, lng: number): QiblaInfo {
  const bearing = Qibla(new Coordinates(lat, lng));
  return {
    bearing,
    cardinalLabel: getCardinalDirectionId(bearing),
    distanceKm: haversineKm(lat, lng, KAABAH_LAT, KAABAH_LNG),
  };
}

/**
 * Searches villages/desa, kecamatan, regencies, and cities worldwide:
 * 1) Queries /api/geo/search (OpenStreetMap Nominatim — covers every desa/dusun in Indonesia & world)
 * 2) Merges/falls back seamlessly to OFFLINE_LOCATIONS when offline
 */
export async function searchWorldwideLocations(query: string): Promise<LocationSearchResult[]> {
  const q = query.trim();
  const qLower = q.toLowerCase();
  const localMatches = OFFLINE_LOCATIONS.filter(
    (loc) =>
      loc.label.toLowerCase().includes(qLower) ||
      loc.subLabel.toLowerCase().includes(qLower),
  );

  if (q.length < 2) return localMatches.slice(0, 12);

  try {
    const res = await fetch(`/api/geo/search?q=${encodeURIComponent(q)}`, {
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return localMatches;
    const data = (await res.json()) as {results?: LocationSearchResult[]};
    const remote = data.results || [];
    if (remote.length === 0) return localMatches;

    // Deduplicate remote + local
    const seen = new Set<string>();
    const combined: LocationSearchResult[] = [];
    for (const item of [...remote, ...localMatches]) {
      const k = `${item.lat.toFixed(2)},${item.lng.toFixed(2)}`;
      if (!seen.has(k)) {
        seen.add(k);
        combined.push(item);
      }
    }
    return combined.slice(0, 12);
  } catch {
    return localMatches;
  }
}

/**
 * Detects exact user GPS coordinates and reverse-geocodes down to Desa/Kelurahan/Kecamatan.
 * Works 100% offline too (retains exact GPS lat/lng even if reverse-geocoding is offline).
 */
export async function detectGpsPrayerLocation(): Promise<PrayerLocation> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    throw new Error('Perangkat ini tidak mendukung deteksi GPS otomatis.');
  }

  const position = await new Promise<GeolocationPosition>((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      timeout: 12000,
      maximumAge: 60000,
    });
  });

  const lat = position.coords.latitude;
  const lng = position.coords.longitude;

  try {
    const res = await fetch(`/api/geo/reverse?lat=${lat}&lon=${lng}`, {
      signal: AbortSignal.timeout(7000),
    });
    if (res.ok) {
      const data = (await res.json()) as LocationSearchResult;
      return {
        ...data,
        source: 'gps',
        updatedAt: Date.now(),
      };
    }
  } catch {
    // Offline fallback: exact GPS coordinates still give 100% accurate prayer times & Qibla!
  }

  return {
    label: `Lokasi GPS (${lat.toFixed(4)}°, ${lng.toFixed(4)}°)`,
    subLabel: 'Koordinat presisi perangkat (Offline)',
    lat,
    lng,
    source: 'gps',
    updatedAt: Date.now(),
  };
}
