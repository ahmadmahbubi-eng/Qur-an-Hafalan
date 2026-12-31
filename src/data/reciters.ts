import type {Reciter, TafsirSource, TranslationSource} from '../types/quran';

/**
 * All reciters below were HTTP-HEAD verified (200 OK) against EveryAyah CDN.
 * Only authentic murattal recordings are enabled.
 */
export const VERIFIED_RECITERS: Reciter[] = [
  {
    id: 'alafasy',
    name: 'Syaikh Mishary Rashid Alafasy',
    arabicName: 'مشاري راشد العفاسي',
    style: 'Murattal',
    everyAyahFolder: 'Alafasy_128kbps',
    bitrate: '128 kbps',
    verifiedSource: 'EveryAyah.com',
    quranComRecitationId: 7,
  },
  {
    id: 'sudais',
    name: 'Syaikh Abdurrahman As-Sudais',
    arabicName: 'عبد الرحمن السديس',
    style: 'Murattal',
    everyAyahFolder: 'Abdurrahmaan_As-Sudais_192kbps',
    bitrate: '192 kbps',
    verifiedSource: 'EveryAyah.com',
    quranComRecitationId: 3,
  },
  {
    id: 'shuraym',
    name: 'Syaikh Saud Asy-Syuraim',
    arabicName: 'سعود الشريم',
    style: 'Murattal',
    everyAyahFolder: 'Saood_ash-Shuraym_128kbps',
    bitrate: '128 kbps',
    verifiedSource: 'EveryAyah.com',
    quranComRecitationId: 10,
  },
  {
    id: 'muaiqly',
    name: 'Syaikh Maher Al-Muaiqly',
    arabicName: 'ماهر المعيقلي',
    style: 'Murattal',
    everyAyahFolder: 'MaherAlMuaiqly128kbps',
    bitrate: '128 kbps',
    verifiedSource: 'EveryAyah.com',
  },
  {
    id: 'abdulbasit',
    name: 'Syaikh Abdul Basith Abdush Shamad',
    arabicName: 'عبد الباسط عبد الصمد',
    style: 'Murattal',
    everyAyahFolder: 'Abdul_Basit_Murattal_192kbps',
    bitrate: '192 kbps',
    verifiedSource: 'EveryAyah.com',
    quranComRecitationId: 2,
  },
  {
    id: 'husary',
    name: 'Syaikh Mahmoud Khalil Al-Husary',
    arabicName: 'محمود خليل الحصري',
    style: 'Murattal',
    everyAyahFolder: 'Husary_128kbps',
    bitrate: '128 kbps',
    verifiedSource: 'EveryAyah.com',
    quranComRecitationId: 6,
  },
  {
    id: 'minshawi',
    name: 'Syaikh Muhammad Siddiq Al-Minshawi',
    arabicName: 'محمد صديق المنشاوي',
    style: 'Murattal',
    everyAyahFolder: 'Minshawy_Murattal_128kbps',
    bitrate: '128 kbps',
    verifiedSource: 'EveryAyah.com',
    quranComRecitationId: 9,
  },
  {
    id: 'basfar',
    name: 'Syaikh Abdullah Basfar',
    arabicName: 'عبد الله بصفر',
    style: 'Murattal',
    everyAyahFolder: 'Abdullah_Basfar_192kbps',
    bitrate: '192 kbps',
    verifiedSource: 'EveryAyah.com',
  },
  {
    id: 'dosari',
    name: 'Syaikh Yasser Ad-Dosari',
    arabicName: 'ياسر الدوسري',
    style: 'Murattal',
    everyAyahFolder: 'Yasser_Ad-Dussary_128kbps',
    bitrate: '128 kbps',
    verifiedSource: 'EveryAyah.com',
  },
  {
    id: 'juhany',
    name: 'Syaikh Abdullah Al-Juhany',
    arabicName: 'عبد الله عواد الجهني',
    style: 'Murattal',
    everyAyahFolder: 'Abdullaah_3awwaad_Al-Juhaynee_128kbps',
    bitrate: '128 kbps',
    verifiedSource: 'EveryAyah.com',
  },
  {
    id: 'ayyub',
    name: 'Syaikh Muhammad Ayyub',
    arabicName: 'محمد أيوب',
    style: 'Murattal',
    everyAyahFolder: 'Muhammad_Ayyoub_128kbps',
    bitrate: '128 kbps',
    verifiedSource: 'EveryAyah.com',
  },
  {
    id: 'hudhaify',
    name: 'Syaikh Ali Al-Hudhaify',
    arabicName: 'علي الحذيفي',
    style: 'Murattal',
    everyAyahFolder: 'Hudhaify_128kbps',
    bitrate: '128 kbps',
    verifiedSource: 'EveryAyah.com',
  },
  {
    id: 'rifai',
    name: 'Syaikh Hani Ar-Rifai',
    arabicName: 'هاني الرفاعي',
    style: 'Murattal',
    everyAyahFolder: 'Hani_Rifai_192kbps',
    bitrate: '192 kbps',
    verifiedSource: 'EveryAyah.com',
    quranComRecitationId: 5,
  },
];

export const VERIFIED_TRANSLATIONS: TranslationSource[] = [
  {
    id: 33,
    name: 'Kementerian Agama RI (Bahasa Indonesia)',
    language: 'id',
    author: 'Kementerian Agama Republik Indonesia',
  },
  {
    id: 134,
    name: 'Kompleks Raja Fahd (Bahasa Indonesia)',
    language: 'id',
    author: 'King Fahad Glorious Quran Printing Complex',
  },
  {
    id: 20,
    name: 'Saheeh International (English)',
    language: 'en',
    author: 'Saheeh International',
  },
];

export const VERIFIED_TAFSIRS: TafsirSource[] = [
  {
    id: 74,
    name: 'Tafsir Al-Jalalain',
    arabicName: 'تفسير الجلالين',
    language: 'ar',
    author: 'Imam Jalaluddin Al-Mahalli & Imam Jalaluddin As-Suyuthi',
    sourceProvider: 'spa5k_jalalayn',
    spa5kArabicSlug: 'ar-tafsir-al-jalalayn',
    verifiedIdSlug: 'in-tafsir-jalalayn',
    verifiedIdLabel: 'Tafsir Al-Jalalain Indonesia (Tanzil)',
    verifiedEnSlug: 'en-al-jalalayn',
    verifiedEnLabel: 'Tafsir al-Jalalayn English (AlTafsir)',
  },
  {
    id: 160,
    name: 'Tafsir Shafwatut Tafasir',
    arabicName: 'صفوة التفاسير',
    language: 'ar',
    author: 'Syaikh Muhammad Ali Ash-Shabuni',
    sourceProvider: 'quranpedia',
    quranpediaBookId: 160,
  },
  {
    id: 16,
    name: 'Tafsir Al-Muyassar',
    arabicName: 'التفسير الميسر',
    language: 'ar',
    author: 'Kompleks Percetakan Al-Qur\'an Raja Fahd',
    sourceProvider: 'quran_com',
    spa5kArabicSlug: 'ar-tafsir-muyassar',
  },
  {
    id: 91,
    name: 'Tafsir As-Sa\'di',
    arabicName: 'تفسير السعدي',
    language: 'ar',
    author: 'Syaikh Abdurrahman bin Nashir As-Sa\'di',
    sourceProvider: 'quran_com',
    spa5kArabicSlug: 'ar-tafseer-al-saddi',
    verifiedIdSlug: 'id-tafsir-as-saadi',
    verifiedIdLabel: 'Tafsir As-Sa\'di Indonesia (QUL)',
  },
  {
    id: 14,
    name: 'Tafsir Ibnu Katsir (Arab)',
    arabicName: 'تفسير ابن كثير',
    language: 'ar',
    author: 'Imam Ismail bin Umar bin Katsir',
    sourceProvider: 'quran_com',
    spa5kArabicSlug: 'ar-tafsir-ibn-kathir',
    verifiedEnSlug: 'en-tafisr-ibn-kathir',
    verifiedEnLabel: 'Tafsir Ibn Kathir Abridged (English)',
  },
  {
    id: 169,
    name: 'Tafsir Ibn Kathir (Ringkas Inggris)',
    language: 'en',
    author: 'Imam Ibnu Katsir (Abridged)',
    sourceProvider: 'quran_com',
    spa5kArabicSlug: 'en-tafisr-ibn-kathir',
  },
  {
    id: 15,
    name: 'Tafsir Ath-Thabari',
    arabicName: 'تفسير الطبري',
    language: 'ar',
    author: 'Imam Muhammad bin Jarir Ath-Thabari',
    sourceProvider: 'quran_com',
    spa5kArabicSlug: 'ar-tafsir-al-tabari',
  },
  {
    id: 94,
    name: 'Tafsir Al-Baghawi',
    arabicName: 'تفسير البغوي',
    language: 'ar',
    author: 'Imam Al-Husain bin Mas\'ud Al-Baghawi',
    sourceProvider: 'quran_com',
    spa5kArabicSlug: 'ar-tafsir-al-baghawi',
  },
];

export function getReciterById(id: string): Reciter {
  return VERIFIED_RECITERS.find((r) => r.id === id) || VERIFIED_RECITERS[0];
}

export function buildVerseAudioUrl(reciter: Reciter, surahId: number, verseNumber: number): string {
  const s = String(surahId).padStart(3, '0');
  const v = String(verseNumber).padStart(3, '0');
  return `https://everyayah.com/data/${reciter.everyAyahFolder}/${s}${v}.mp3`;
}

export function buildCanonicalWordAudioPath(
  surahId: number,
  verseNumber: number,
  wordPosition: number,
): string | null {
  if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114) return null;
  if (!Number.isInteger(verseNumber) || verseNumber < 1) return null;
  if (!Number.isInteger(wordPosition) || wordPosition < 1) return null;
  const s = String(surahId).padStart(3, '0');
  const v = String(verseNumber).padStart(3, '0');
  const w = String(wordPosition).padStart(3, '0');
  return `wbw/${s}_${v}_${w}.mp3`;
}

/**
 * Resolves exact word-by-word pronunciation audio on audio.qurancdn.com.
 *
 * IMPORTANT: Quran.com API v4 `word.audio_url` shifts forward by +1 after every
 * waqf sign (ۖ ۗ ۙ ۚ ۘ ۛ) or Rub' al-Hizb sign (۞) in a verse, causing wrong words
 * (or 404s) to play. Meanwhile the CDN files `wbw/{SSS}_{VVV}_{WWW}.mp3` are indexed
 * strictly by 1-based actual word position (excluding pause/hizb marks).
 * Always derive the URL from (verseKey, wordPosition) or `location` whenever available.
 */
export function buildWordAudioUrl(
  audioPath: string | null,
  verseKey?: string,
  wordPosition?: number,
  location?: string,
): string | null {
  if (verseKey && typeof wordPosition === 'number' && wordPosition >= 1) {
    const parts = verseKey.split(':');
    const surahId = Number(parts[0]);
    const verseNum = Number(parts[1]);
    const canonical = buildCanonicalWordAudioPath(surahId, verseNum, Math.floor(wordPosition));
    if (canonical) return `https://audio.qurancdn.com/${canonical}`;
  }
  if (location) {
    const locParts = location.split(':').map(Number);
    if (locParts.length === 3) {
      const canonical = buildCanonicalWordAudioPath(locParts[0], locParts[1], locParts[2]);
      if (canonical) return `https://audio.qurancdn.com/${canonical}`;
    }
  }
  if (!audioPath) return null;
  if (audioPath.startsWith('http')) return audioPath;
  return `https://audio.qurancdn.com/${audioPath}`;
}

