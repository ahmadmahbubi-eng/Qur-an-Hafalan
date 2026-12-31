import React, {useState} from 'react';
import {Download, Share, WifiOff, X} from 'lucide-react';
import {tr} from '../data/i18n';
import {useOnlineStatus} from '../hooks/useOnlineStatus';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {trackAppEvent} from '../services/usageTracker';
import type {AppLanguage} from '../types/quran';

interface PWAInstallButtonProps {
  language: AppLanguage;
  variant?: 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({language, variant = 'compact'}) => {
  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
      void trackAppEvent({
        eventType: 'install_guide',
        detail: isIOS ? 'Membuka Panduan Instal iOS/Safari' : 'Membuka Panduan Instal Aplikasi',
        language,
      });
    }
  };

  const buttonClass =
    variant === 'full'
      ? 'w-full min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 transition-colors whitespace-nowrap'
      : 'min-h-[40px] flex items-center gap-2 rounded-lg border border-stone-300 dark:border-stone-700 px-3 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        <Download className="w-4 h-4 shrink-0" />
        <span>{tr(language, 'installApp')}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#141D1A] border border-stone-200 dark:border-stone-800 p-6 shadow-xl">
            <div className="flex items-start justify-between gap-4">
              <h3 id="pwa-guide-title" className="text-lg font-semibold text-stone-900 dark:text-stone-100">
                Instal QUR&apos;AN HAFALAN PARA SAHABAT
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                aria-label="Tutup"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
              {isIOS ? (
                <>
                  <p>Untuk menginstal di iPhone atau iPad melalui Safari:</p>
                  <ol className="list-decimal pl-5 space-y-2">
                    <li className="flex items-center gap-1.5">
                      <span>Ketuk ikon Bagikan</span>
                      <Share className="w-4 h-4 inline text-emerald-700 dark:text-emerald-400" />
                      <span>di bilah Safari.</span>
                    </li>
                    <li>Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.</li>
                    <li>Ketuk <strong>Tambah</strong> untuk membuka QUR&apos;AN HAFALAN PARA SAHABAT secara mandiri.</li>
                  </ol>
                </>
              ) : (
                <>
                  <p>Aplikasi ini mendukung instalasi Progressive Web App (PWA) untuk Android, Windows, macOS, dan Linux:</p>
                  <ul className="list-disc pl-5 space-y-1.5">
                    <li><strong>Android (Chrome/Edge):</strong> Ketuk menu titik tiga (⋮) lalu pilih <em>Instal aplikasi</em> atau <em>Tambahkan ke layar utama</em>.</li>
                    <li><strong>Desktop (Chrome/Edge):</strong> Klik ikon instal di sisi kanan bilah alamat browser.</li>
                    <li><strong>iOS (Safari):</strong> Ketuk ikon Bagikan lalu pilih <em>Add to Home Screen</em>.</li>
                  </ul>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-emerald-800 text-white text-sm font-medium hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 transition-colors"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{language: AppLanguage}> = ({language}) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 right-4 md:right-auto z-40 flex items-center gap-2.5 rounded-xl bg-amber-900 text-amber-50 px-4 py-2.5 text-xs font-medium shadow-lg border border-amber-700"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>{tr(language, 'offlineNotice')}</span>
    </div>
  );
};
