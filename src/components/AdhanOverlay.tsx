import React from 'react';
import {Volume2, VolumeX} from 'lucide-react';
import type {ActiveAdhanState} from '../hooks/useAdhanReminder';

interface AdhanOverlayProps {
  activeAdhan: ActiveAdhanState;
  onSilence: () => void;
}

/**
 * Full-screen calm overlay shown whenever Adhan is playing.
 * Any slightest touch anywhere on the screen (pointerdown / touchstart / keydown)
 * immediately silences the Adhan audio with zero delay.
 */
export const AdhanOverlay: React.FC<AdhanOverlayProps> = ({activeAdhan, onSilence}) => {
  if (!activeAdhan.isPlaying) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={`Azan ${activeAdhan.prayerName} sedang berkumandang. Sentuh layar untuk mematikan.`}
      onPointerDown={onSilence}
      onTouchStart={onSilence}
      onClick={onSilence}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#06281F]/92 p-6 text-center cursor-pointer select-none"
    >
      <div className="max-w-md w-full rounded-3xl border border-[#C9A84C]/60 bg-[#0A382B] px-6 py-9 text-stone-100 space-y-5 shadow-2xl">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-800/80 border border-[#C9A84C]/50 flex items-center justify-center text-[#F3D98B]">
          <Volume2 className="w-8 h-8" />
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-medium tracking-widest uppercase text-[#E4C770]">
            {activeAdhan.isTest ? 'Uji Suara Azan' : 'Waktu Shalat Telah Tiba'}
          </div>
          <div className="font-quran text-4xl text-white leading-normal">
            {activeAdhan.prayerArabic}
          </div>
          <h2 className="text-2xl font-bold text-white">
            Shalat {activeAdhan.prayerName}
          </h2>
          <p className="text-xs text-emerald-100/80">
            {activeAdhan.locationLabel}
          </p>
        </div>

        <div className="pt-3 border-t border-emerald-700/60 space-y-3">
          <div className="inline-flex items-center justify-center gap-2 rounded-xl bg-white text-emerald-950 px-5 py-3 text-sm font-bold w-full">
            <VolumeX className="w-4 h-4" />
            <span>Sentuh Layar Di Mana Saja untuk Mematikan</span>
          </div>
          <p className="text-[11px] text-emerald-200/75">
            Suara azan otomatis berhenti seketika saat layar disentuh sedikit saja.
          </p>
        </div>
      </div>
    </div>
  );
};
