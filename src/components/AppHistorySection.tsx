import React, {useEffect} from 'react';
import {ArrowRight, BookOpen, Compass, HeartHandshake, History, Sparkles} from 'lucide-react';
import {AppLogo} from './AppLogo';
import {InfaqPondokSection} from './InfaqPondokSection';

interface AppHistorySectionProps {
  onOpenMushaf?: () => void;
  focusInfaqNonce?: number;
}

const MOTIVATION_POINTS = [
  {
    title: 'Meneladani Jalan Para Sahabat',
    body: 'Para Sahabat radhiyallahu \'anhum tidak sekadar mengejar banyaknya bacaan, melainkan mempelajari Al-Qur\'an ayat demi ayat, menghafalkannya di dalam dada, memahami maknanya, lalu mengamalkannya dalam kehidupan nyata. Semangat mulia itulah yang menjadi ruh lahirnya aplikasi QUR\'AN HAFALAN PARA SAHABAT.',
  },
  {
    title: 'Ketenangan Hati & Kejernihan Akal',
    body: 'Menghafal Al-Qur\'an melatih daya ingat, konsentrasi, ketekunan, dan kelembutan hati. Setiap huruf yang diulang dalam tilawah dan murajaah menumbuhkan ketenangan batin, menjaga lisan dari perkara sia-sia, serta menguatkan jiwa ketika menghadapi berbagai ujian kehidupan.',
  },
  {
    title: 'Keberkahan dalam Seluruh Sendi Kehidupan',
    body: 'Kedekatan dengan Al-Qur\'an menghadirkan keberkahan yang nyata: waktu terasa lebih lapang dan bermakna, ilmu menjadi cahaya yang bermanfaat, rumah tangga dipenuhi ketenteraman, langkah dalam menjemput rezeki terbimbing pada kebaikan, serta menumbuhkan teladan mulia bagi keluarga dan generasi penerus.',
  },
  {
    title: 'Istiqamah Walau Sedikit, Bersama Guru',
    body: 'Kekuatan hafalan lahir dari kebiasaan yang tenang dan berkelanjutan—bukan tergesa-gesa. Luangkan waktu setiap hari walau hanya beberapa ayat untuk ziyadah dan murajaah dengan niat ikhlas karena Allah, serta sempurnakan bacaan melalui talaqqi bersama guru Al-Qur\'an.',
  },
];

const MILESTONES = [
  {
    version: 'Versi 1.1.0',
    title: 'Identitas Resmi QUR\'AN HAFALAN PARA SAHABAT & Penyempurnaan Tasmi\'',
    description:
      'Penetapan nama dan logo resmi QUR\'AN HAFALAN PARA SAHABAT, penambahan menu khusus Riwayat Aplikasi beserta pesan motivasi menghafal Al-Qur\'an, serta penyempurnaan Uji Tasmi\' dengan kursor geser, perbaikan otomatis kata keliru, penanda ayat per ayat (۝), dan panduan Mad Rasm Utsmani.',
  },
  {
    version: 'Versi 1.0.0',
    title: 'Fondasi Mushaf Madinah Digital & Sistem Hafalan Local-First',
    description:
      'Peluncuran Mushaf Madinah Rasm Utsmani (114 surah, 30 juz, 604 halaman, 6.236 ayat terverifikasi) dalam 6 mode tampilan, murattal 13 qari dengan Tikrar cerdas dan Sambung Ayat, 6 metode hafalan bertahap, jadwal Ziyadah & Murajaah terjadwal, 10 latihan autentik, serta dukungan PWA offline-first.',
  },
];

export const AppHistorySection: React.FC<AppHistorySectionProps> = ({
  onOpenMushaf,
  focusInfaqNonce = 0,
}) => {
  useEffect(() => {
    if (focusInfaqNonce > 0) {
      const timer = window.setTimeout(() => {
        const el = document.getElementById('infaq-pondok-section');
        if (el) {
          el.scrollIntoView({behavior: 'smooth', block: 'start'});
        }
      }, 80);
      return () => window.clearTimeout(timer);
    }
  }, [focusInfaqNonce]);

  return (
    <div className="space-y-6">
      {/* Official Identity & Designer Credit Hero */}
      <section className="rounded-3xl border border-[#D8CEB8] dark:border-stone-800 bg-[#FBF7EC] dark:bg-[#131C19] p-6 sm:p-8 lg:p-10 text-center space-y-5">
        <div className="flex justify-center">
          <AppLogo size="lg" />
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-emerald-800 dark:text-emerald-400">
            Baca • Hafalkan • Pahami • Murajaah
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            QUR&apos;AN HAFALAN PARA SAHABAT
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400 max-w-2xl mx-auto leading-relaxed">
            Asisten digital penghafal Al-Qur&apos;an berbasis Mushaf Madinah Rasm Utsmani yang
            dirancang untuk mendampingi anak-anak, santri, guru Al-Qur&apos;an, orang dewasa, dan
            masyarakat umum dalam menjaga Kalamullah dengan tenang dan istiqamah.
          </p>
        </div>

        <div className="pt-4 border-t border-[#D8CEB8]/80 dark:border-stone-800 max-w-lg mx-auto space-y-1">
          <div className="text-xs font-medium text-stone-500 dark:text-stone-400">
            Perancang &amp; Penggagas Aplikasi
          </div>
          <div className="font-editorial text-xl sm:text-2xl font-semibold text-emerald-950 dark:text-emerald-200">
            Dirancang Oleh Ahmad Mahbubi Ansori, S.H, M.Pd
          </div>
        </div>
      </section>

      {/* Motivation: Importance of Memorizing the Qur'an & Life Blessings */}
      <section className="rounded-3xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 sm:p-8 space-y-6">
        <div className="flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100">
              Pentingnya Menghafal Al-Qur&apos;an &amp; Keberkahan dalam Kehidupan
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Renungan dan motivasi bagi setiap penempuh jalan hafalan Al-Qur&apos;an.
            </p>
          </div>
        </div>

        <blockquote className="rounded-2xl border-l-4 border-emerald-700 dark:border-emerald-500 bg-[#FBF7EC] dark:bg-[#101815] px-5 py-4 font-editorial italic text-base sm:text-lg text-stone-800 dark:text-stone-200 leading-relaxed">
          &ldquo;Menghafal Al-Qur&apos;an bukan sekadar memindahkan huruf ke dalam ingatan,
          melainkan mengundang cahaya petunjuk dan keberkahan Allah agar menetap di dalam hati,
          menyinari akal, menenangkan rumah tangga, dan menuntun setiap langkah kehidupan.&rdquo;
        </blockquote>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-1">
          {MOTIVATION_POINTS.map((item) => (
            <article
              key={item.title}
              className="rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-900/35 p-5 space-y-2"
            >
              <h3 className="text-sm font-bold text-emerald-900 dark:text-emerald-300">
                {item.title}
              </h3>
              <p className="text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
                {item.body}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Infaq Pembangunan Pondok Qur'an Para Sahabat */}
      <InfaqPondokSection />

      {/* Application History & Development Milestones */}
      <section className="rounded-3xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-2.5">
          <History className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
          <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
            Riwayat Pengembangan Aplikasi
          </h2>
        </div>

        <div className="space-y-5 border-l-2 border-emerald-700/30 dark:border-emerald-500/30 pl-5 ml-2">
          {MILESTONES.map((item) => (
            <div key={item.version} className="relative space-y-1">
              <span
                aria-hidden="true"
                className="absolute -left-[27px] top-1.5 w-3 h-3 rounded-full bg-emerald-700 dark:bg-emerald-400 ring-4 ring-white dark:ring-[#131C19]"
              />
              <div className="text-xs font-mono-num font-semibold text-emerald-800 dark:text-emerald-400">
                {item.version}
              </div>
              <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                {item.title}
              </h3>
              <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Commitment & Closing Prayer */}
      <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <HeartHandshake className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            <p className="font-semibold text-stone-900 dark:text-stone-100">
              Komitmen Keaslian &amp; Doa Kebaikan
            </p>
            <p>
              Seluruh teks ayat menggunakan data Rasm Utsmani terverifikasi tanpa penulisan ulang AI.
              Semoga aplikasi ini menjadi washilah kebaikan, amal jariyah, dan membawa keberkahan bagi
              setiap pembaca serta penghafal Al-Qur&apos;an.
            </p>
          </div>
        </div>

        {onOpenMushaf && (
          <button
            type="button"
            onClick={onOpenMushaf}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-800 text-white text-xs sm:text-sm font-semibold hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            <BookOpen className="w-4 h-4" />
            <span>Mulai Membaca</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </section>

      <div className="flex items-center justify-center gap-2 text-xs text-stone-500 dark:text-stone-400 pt-1">
        <Compass className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
        <span>QUR&apos;AN HAFALAN PARA SAHABAT · Dirancang Oleh Ahmad Mahbubi Ansori, S.H, M.Pd</span>
      </div>
    </div>
  );
};
