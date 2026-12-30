import type {AppTheme} from '../types/quran';

export interface EyeComfortThemeOption {
  id: AppTheme;
  label: string;
  shortLabel: string;
  description: string;
  isDark: boolean;
  previewBg: string;
  previewCanvas: string;
  previewInk: string;
  previewBorder: string;
  metaThemeColor: string;
}

export const EYE_COMFORT_THEMES: EyeComfortThemeOption[] = [
  {
    id: 'mushaf',
    label: 'Mushaf Ivory',
    shortLabel: 'Ivory',
    description: 'Krem lembut khas kertas Mushaf Madinah, nyaman dibaca lama.',
    isDark: false,
    previewBg: '#F6F1E5',
    previewCanvas: '#FBF7EC',
    previewInk: '#1C1915',
    previewBorder: '#D8CEB8',
    metaThemeColor: '#065f46',
  },
  {
    id: 'light',
    label: 'Putih Bersih',
    shortLabel: 'Putih',
    description: 'Terang dan tajam, cocok untuk ruang bercahaya matahari.',
    isDark: false,
    previewBg: '#F4F5F6',
    previewCanvas: '#FFFFFF',
    previewInk: '#18181B',
    previewBorder: '#DCDFE4',
    metaThemeColor: '#065f46',
  },
  {
    id: 'sepia',
    label: 'Sepia Hangat',
    shortLabel: 'Sepia',
    description: 'Mengurangi cahaya biru dan silau, ramah untuk mata sensitif.',
    isDark: false,
    previewBg: '#ECE0C9',
    previewCanvas: '#F4E9D2',
    previewInk: '#2B2115',
    previewBorder: '#D2BE9B',
    metaThemeColor: '#6B4F2C',
  },
  {
    id: 'sage',
    label: 'Hijau Teduh',
    shortLabel: 'Teduh',
    description: 'Nuansa hijau lembut penenang mata saat sesi tikrar panjang.',
    isDark: false,
    previewBg: '#E5EFE8',
    previewCanvas: '#EFF6F1',
    previewInk: '#14261E',
    previewBorder: '#C0D6C8',
    metaThemeColor: '#065f46',
  },
  {
    id: 'slate',
    label: 'Abu Lembut',
    shortLabel: 'Abu',
    description: 'Kontras teduh bebas rona kuning, ringan untuk bacaan sore.',
    isDark: false,
    previewBg: '#E7ECEF',
    previewCanvas: '#F2F5F7',
    previewInk: '#1A232A',
    previewBorder: '#CBD4DC',
    metaThemeColor: '#334155',
  },
  {
    id: 'dark',
    label: 'Gelap Zamrud',
    shortLabel: 'Gelap',
    description: 'Mode gelap zamrud yang tenang untuk murajaah malam hari.',
    isDark: true,
    previewBg: '#0D1311',
    previewCanvas: '#111916',
    previewInk: '#ECE9E1',
    previewBorder: '#24332D',
    metaThemeColor: '#0D1311',
  },
  {
    id: 'amoled',
    label: 'Hitam Pekat',
    shortLabel: 'OLED',
    description: 'Hitam pekat ramah layar OLED untuk ruangan sangat redup.',
    isDark: true,
    previewBg: '#050706',
    previewCanvas: '#0B0E0D',
    previewInk: '#E6E4DD',
    previewBorder: '#1E2522',
    metaThemeColor: '#050706',
  },
];

export function getThemeOption(id: AppTheme): EyeComfortThemeOption {
  return EYE_COMFORT_THEMES.find((t) => t.id === id) || EYE_COMFORT_THEMES[0];
}
