import React from 'react';
import {BookOpen, Compass, GraduationCap, History, Home, Sparkles, User} from 'lucide-react';
import {tr} from '../data/i18n';
import type {AppLanguage, MainTab} from '../types/quran';
import {AppLogo} from './AppLogo';

interface NavigationProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  language: AppLanguage;
  onQuickOpenMushaf: () => void;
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
}) => {
  return (
    <>
      {/* Desktop Top Bar — Strict 3-Zone Contract */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 dark:border-stone-800/80 app-header-bg backdrop-blur-md transition-colors">
        <div className="mx-auto max-w-7xl px-3 sm:px-4 md:px-6 lg:px-8 h-14 md:h-16 flex items-center justify-between gap-3 md:gap-5">
          {/* Zone 1: Single-line Brand Wordmark + Official Logo */}
          <button
            type="button"
            onClick={() => onSelectTab('home')}
            className="flex items-center gap-2.5 text-left min-w-0 shrink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 rounded-md"
          >
            <AppLogo size="sm" />
            <span className="text-[11px] sm:text-xs lg:text-sm font-bold tracking-tight text-stone-900 dark:text-stone-100 whitespace-nowrap truncate">
              {tr(language, 'appName')}
            </span>
          </button>

          {/* Zone 2: Concise single-line text nav links (Desktop) */}
          <nav
            aria-label="Navigasi Utama"
            className="hidden md:flex items-center gap-3 lg:gap-5 text-xs lg:text-sm font-medium shrink-0"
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

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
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
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-stone-200/90 dark:border-stone-800 app-header-bg backdrop-blur-md pb-safe transition-colors"
      >
        <div className="grid grid-cols-6 h-16 items-center">
          {MOBILE_NAV_ITEMS.map(({id, labelKey, Icon}) => {
            const active = activeTab === id || (id === 'profile' && activeTab === 'history');
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectTab(id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 px-0.5 transition-colors ${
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
