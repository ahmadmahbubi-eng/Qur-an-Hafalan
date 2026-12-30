/**
 * Curated Mutasyabihat Al-Qur'an pairs referencing ONLY canonical verse keys.
 * Actual Arabic Rasm Utsmani text is always fetched from verified Quran data
 * at runtime — never hardcoded or altered.
 */
export interface MutasyabihatPair {
  id: string;
  title: string;
  verseKeyA: string;
  verseKeyB: string;
  differenceHighlight: string;
  contextNote: string;
}

export const CURATED_MUTASYABIHAT: MutasyabihatPair[] = [
  {
    id: 'baqarah-35-araf-19',
    title: 'Kisah Adam di Surga (رَغَدًا vs tanpa رَغَدًا)',
    verseKeyA: '2:35',
    verseKeyB: '7:19',
    differenceHighlight: 'Al-Baqarah 35 menggunakan "وَكُلَا مِنْهَا رَغَدًا حَيْثُ شِئْتُمَا" dengan huruf و, sedangkan Al-A\'raf 19 menggunakan "فَكُلَا مِنْ حَيْثُ شِئْتُمَا" dengan huruf ف dan tanpa kata رَغَدًا.',
    contextNote: 'Perhatikan perbedaan huruf sambung (و / ف) dan penyebutan kata رَغَدًا.',
  },
  {
    id: 'baqarah-126-ibrahim-35',
    title: 'Doa Nabi Ibrahim untuk Negeri Makkah (بَلَدًا آمِنًا vs الْبَلَدَ آمِنًا)',
    verseKeyA: '2:126',
    verseKeyB: '14:35',
    differenceHighlight: 'Al-Baqarah 126 menggunakan isim nakirah "بَلَدًا آمِنًا" (sebelum kota itu ramai), sedangkan Ibrahim 35 menggunakan isim ma\'rifah "هَٰذَا الْبَلَدَ آمِنًا".',
    contextNote: 'Perhatikan bentuk nakirah pada Al-Baqarah dan ma\'rifah pada Surah Ibrahim.',
  },
  {
    id: 'anam-151-isra-31',
    title: 'Larangan Membunuh Anak Karena Kemiskinan (مِنْ إِمْلَاقٍ vs خَشْيَةَ إِمْلَاقٍ)',
    verseKeyA: '6:151',
    verseKeyB: '17:31',
    differenceHighlight: 'Al-An\'am 151 berbunyi "مِّنْ إِمْلَاقٍ ۖ نَّحْنُ نَرْزُقُكُمْ وَإِيَّاهُمْ", sedangkan Al-Isra 31 berbunyi "خَشْيَةَ إِمْلَاقٍ ۖ نَّحْنُ نَرْزُقُهُمْ وَإِيَّاكُمْ".',
    contextNote: 'Perhatikan urutan dhamir "نرزقكم وإياهم" vs "نرزقهم وإياكم".',
  },
  {
    id: 'ibrahim-34-nahl-18',
    title: 'Nikmat Allah Tak Terhitung (إِنَّ الْإِنْسَانَ لَظَلُومٌ vs إِنَّ اللَّهَ لَغَفُورٌ)',
    verseKeyA: '14:34',
    verseKeyB: '16:18',
    differenceHighlight: 'Keduanya memuat "وَإِن تَعُدُّوا نِعْمَتَ اللَّهِ لَا تُحْصُوهَا", namun Ibrahim 34 ditutup dengan sifat manusia "إِنَّ الْإِنسَانَ لَظَلُومٌ كَفَّارٌ", sedangkan An-Nahl 18 ditutup dengan sifat Allah "إِنَّ اللَّهَ لَغَفُورٌ رَّحِيمٌ".',
    contextNote: 'Penutup ayat sangat menentukan arah kelanjutan bacaan.',
  },
  {
    id: 'ali-imran-133-hadid-21',
    title: 'Bersegera Menuju Ampunan (وَسَارِعُوا vs سَابِقُوا)',
    verseKeyA: '3:133',
    verseKeyB: '57:21',
    differenceHighlight: 'Ali \'Imran 133 diawali "وَسَارِعُوا إِلَىٰ مَغْفِرَةٍ" dengan "عَرْضُهَا السَّمَاوَاتُ وَالْأَرْضُ", sedangkan Al-Hadid 21 diawali "سَابِقُوا إِلَىٰ مَغْفِرَةٍ" dengan "عَرْضُهَا كَعَرْضِ السَّمَاءِ وَالْأَرْضِ".',
    contextNote: 'Perhatikan lafaz "السماوات" (jamak) vs "السماء" (tunggal).',
  },
  {
    id: 'baqarah-58-araf-161',
    title: 'Perintah Memasuki Negeri (وَإِذْ قُلْنَا ادْخُلُوا vs وَإِذْ قِيلَ لَهُمُ اسْكُنُوا)',
    verseKeyA: '2:58',
    verseKeyB: '7:161',
    differenceHighlight: 'Al-Baqarah 58 menggunakan kata "ادْخُلُوا" dan "رَغَدًا", sedangkan Al-A\'raf 161 menggunakan "اسْكُنُوا" dan urutan sujud serta ucapan حِطَّةٌ yang berbeda.',
    contextNote: 'Salah satu pasangan mutasyabihat paling sering tertukar saat murajaah Juz 1 dan Juz 9.',
  },
];
