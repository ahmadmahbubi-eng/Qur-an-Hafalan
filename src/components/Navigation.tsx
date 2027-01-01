import React from 'react';
import {
  BookOpen,
  Compass,
  GraduationCap,
  History,
  Home,
  RotateCw,
  Smartphone,
  Sparkles,
  User,
} from 'lucide-react';
import {tr} from '../data/i18n';
import type {AppLanguage, MainTab, ScreenOrientationMode} from '../types/quran';
import {AppLogo} from './AppLogo';

interface NavigationProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  language: AppLanguage;
  onQuickOpenMushaf: () => void;
  orientationMode: ScreenOrientationMode;
  onCycleOrientation: () => void;
}

const DESKTOP_NAV_ITEMS: Array<{
  id: MainTab;
  labelKey: string;
  Icon: React.FC<{className?: string}>;
}> = [
  {id: 'home', labelKey: 'navHome', Icon: Home},
  {id: 'quran', labelKey: 'navQuran', Icon: BookOpen},
  {id: 'hafalan', labelKey: 'navHafalan', Icon: GraduationCap},
  {id: 'latihan', labelKey: 'navLatihan', Icon: Sparkles},
  {id: 'prayer', labelKey: 'navPrayer', Icon: Compass},
  {id: 'history', labelKey: 'navHistory', Icon: History},
  {id: 'profile', labelKey: 'navProfile', Icon: User},
];

const MOBILE_NAV_ITEMS: Array<{
  id: MainTab;
  labelKey: string;
  Icon: React.FC<{className?: string}>;
}> = [
  {id: 'home', labelKey: 'navHome', Icon: Home},
  {id: 'quran', labelKey: 'navQuran', Icon: BookOpen},
  {id: 'hafalan', labelKey: 'navHafalan', Icon: GraduationCap},
  {id: 'latihan', labelKey: 'navLatihan', Icon: Sparkles},
  {id: 'prayer', labelKey: 'navPrayerShort', Icon: Compass},
  {id: 'profile', labelKey: 'navProfile', Icon: User},
];

export const Navigation: React.FC<NavigationProps> = ({
  activeTab,
  onSelectTab,
  language,
  onQuickOpenMushaf,
  orientationMode,
  onCycleOrientation,
}) => {
  const orientationLabel =
    orientationMode === 'auto'
      ? 'Auto'
      : orientationMode === 'landscape'
        ? 'Datar'
        : 'Tegak';

  const orientationTooltip =
    orientationMode === 'auto'
      ? 'Rotasi Otomatis (Ikuti Layar) — Ketuk untuk ubah ke Mendatar'
      : orientationMode === 'landscape'
        ? 'Rotasi Manual: Mendatar (Landscape) — Ketuk untuk ubah ke Tegak'
        : 'Rotasi Manual: Tegak (Portrait) — Ketuk untuk kembali ke Otomatis';

  return (
    <>
      {/* Desktop Top Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 dark:border-stone-800/80 app-header-bg backdrop-blur-md transition-colors px-safe">
        <div className="app-top-bar-inner mx-auto max-w-7xl px-3 sm:px-4 md:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-2 sm:gap-3 md:gap-5">
          {/* Zone 1: Single-line Brand Wordmark + Official Logo */}
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex items-center gap-2 sm:gap-2.5 text-left min-w-0 shrink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded-md"
          >
            <AppLogo size="sm" />
            <span className="text-[11px] sm:text-xs lg:text-sm font-bold tracking-tight text-stone-900 dark:text-stone-100 whitespace-nowrap truncate">
              {tr(language, 'appName')}
            </span>
          </button>

          {/* Zone 2: Concise single-line text nav links (Desktop) */}
          <nav
            aria-label="Navigasi Utama"
            className="app-desktop-nav hidden md:flex items-center gap-3 lg:gap-5 text-xs lg:text-sm font-medium shrink-0"
          >
            {DESKTOP_NAV_ITEMS.map(({id, labelKey}) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectTab(id)}
                  className={`relative py-1 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded-xs ${
                    active
                      ? 'text-emerald-800 dark:text-emerald-400 font-semibold'
                      : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  {tr(language, labelKey)}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-[21px] h-[2px] bg-emerald-800 dark:bg-emerald-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Quick Screen Rotation Toggle + Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onCycleOrientation}
              title={orientationTooltip}
              aria-label={orientationTooltip}
              className={`min-h-[38px] sm:min-h-[40px] px-2 sm:px-2.5 py-2 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                orientationMode === 'auto'
                  ? 'border-stone-300/90 dark:border-stone-700 bg-white/80 dark:bg-stone-900/70 text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                  : 'border-emerald-600/70 dark:border-emerald-500/70 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
              }`}
            >
              {orientationMode === 'auto' ? (
                <RotateCw className="w-3.5 h-3.5 shrink-0" />
              ) : orientationMode === 'landscape' ? (
                <Smartphone className="w-3.5 h-3.5 -rotate-90 shrink-0" />
              ) : (
                <Smartphone className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden min-[380px]:inline">{orientationLabel}</span>
            </button>

            <button
              type="button"
              onClick={onQuickOpenMushaf}
              className="min-h-[38px] sm:min-h-[40px] px-3 sm:px-4 py-2 rounded-lg bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 transition-colors whitespace-nowrap shrink-0"
            >
              {tr(language, 'openMushaf')}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Thumb Bar — Ergonomic Natural Reach Zone */}
      <nav
        aria-label="Navigasi Bawah"
        className="app-mobile-bottom-nav md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-stone-200/90 dark:border-stone-800 app-header-bg backdrop-blur-md pb-safe px-safe transition-colors"
      >
        <div className="app-mobile-bottom-grid grid grid-cols-6 h-16 items-center">
          {MOBILE_NAV_ITEMS.map(({id, labelKey, Icon}) => {
            const active = activeTab === id || (id === 'profile' && activeTab === 'history');
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`app-mobile-bottom-btn min-h-[48px] flex flex-col items-center justify-center gap-1 px-0.5 transition-colors ${
                  active
                    ? 'text-emerald-800 dark:text-emerald-400 font-semibold'
                    : 'text-stone-500 dark:text-stone-400'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                <span className="text-[10px] leading-none whitespace-nowrap truncate max-w-full">
                  {tr(language, labelKey)}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </>
  );
};
