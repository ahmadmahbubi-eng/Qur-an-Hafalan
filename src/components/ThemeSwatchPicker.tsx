import React from 'react';
import {Check, Palette} from 'lucide-react';
import {EYE_COMFORT_THEMES} from '../data/themes';
import type {AppTheme} from '../types/quran';

interface ThemeSwatchPickerProps {
  value: AppTheme;
  onChange: (theme: AppTheme) => void;
  variant?: 'compact' | 'grid';
}

export const ThemeSwatchPicker: React.FC<ThemeSwatchPickerProps> = ({
  value,
  onChange,
  variant = 'compact',
}) => {
  if (variant === 'compact') {
    return (
      <div
        className="flex items-center gap-1.5 flex-wrap"
        role="radiogroup"
        aria-label="Pilih warna latar belakang sesuai kenyamanan mata"
      >
        <span className="inline-flex items-center gap-1 text-xs font-medium text-stone-500 dark:text-stone-400 mr-0.5">
          <Palette className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
          <span>Latar:</span>
        </span>
        {EYE_COMFORT_THEMES.map((theme) => {
          const selected = value === theme.id;
          return (
            <button
              key={theme.id}
              type="button"
              role="radio"
              aria-checked={selected}
              title={`${theme.label} — ${theme.description}`}
              aria-label={`Warna latar ${theme.label}`}
              onClick={() => onChange(theme.id)}
              className={`min-h-[34px] min-w-[34px] flex items-center justify-center rounded-full transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
                selected ? 'scale-105' : 'hover:scale-105'
              }`}
            >
              <span
                className={`w-6 h-6 rounded-full flex items-center justify-center border-2 transition-all ${
                  selected
                    ? 'border-emerald-700 dark:border-emerald-400 ring-2 ring-emerald-700/25 dark:ring-emerald-400/25'
                    : 'border-stone-400/60 dark:border-stone-600'
                }`}
                style={{backgroundColor: theme.previewCanvas}}
              >
                {selected && (
                  <Check
                    className="w-3.5 h-3.5 stroke-[2.75]"
                    style={{color: theme.isDark ? '#6EE7B7' : '#065F46'}}
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5"
      role="radiogroup"
      aria-label="Pilih tema warna latar sesuai kenyamanan mata"
    >
      {EYE_COMFORT_THEMES.map((theme) => {
        const selected = value === theme.id;
        return (
          <button
            key={theme.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(theme.id)}
            className={`text-left rounded-xl p-3 border transition-all flex flex-col gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 ${
              selected
                ? 'border-emerald-700 dark:border-emerald-400 ring-2 ring-emerald-700/20 dark:ring-emerald-400/20 bg-emerald-50/50 dark:bg-emerald-950/30'
                : 'border-stone-200 dark:border-stone-800 hover:border-emerald-700/50 bg-stone-50/40 dark:bg-stone-900/30'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div
                className="w-12 h-8 rounded-lg border flex items-center justify-center font-quran text-xs leading-none"
                style={{
                  backgroundColor: theme.previewCanvas,
                  color: theme.previewInk,
                  borderColor: theme.previewBorder,
                }}
              >
                بِسْمِ
              </div>
              {selected && (
                <span className="w-5 h-5 rounded-full bg-emerald-800 dark:bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3 stroke-[2.75]" />
                </span>
              )}
            </div>
            <div>
              <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                {theme.label}
              </div>
              <p className="text-[11px] text-stone-500 dark:text-stone-400 leading-snug mt-0.5">
                {theme.description}
              </p>
            </div>
          </button>
        );
      })}
    </div>
  );
};
