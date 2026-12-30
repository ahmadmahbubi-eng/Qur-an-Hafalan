import React, {useEffect, useState} from 'react';
import {
  BookmarkPlus,
  Loader2,
  Pause,
  Play,
  Repeat,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import {getReciterById, VERIFIED_RECITERS} from '../data/reciters';
import {db} from '../db/sakitaDb';
import type {AudioPlayerState} from '../hooks/useQuranAudio';
import {getSurahById} from '../services/quranApi';
import type {PauseMode, TikrarConfig, TikrarPreset} from '../types/quran';

interface AudioTikrarBarProps {
  audioState: AudioPlayerState;
  reciterId: string;
  onChangeReciter: (reciterId: string) => void;
  tikrarConfig: TikrarConfig;
  onChangeTikrar: (cfg: TikrarConfig) => void;
  onTogglePlayPause: () => void;
  onStop: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  externalModalOpen?: boolean;
  onExternalModalClose?: () => void;
}

const REPEAT_OPTIONS = [1, 3, 5, 10, 15, 20, 30, 50, 100, 0];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const AudioTikrarBar: React.FC<AudioTikrarBarProps> = ({
  audioState,
  reciterId,
  onChangeReciter,
  tikrarConfig,
  onChangeTikrar,
  onTogglePlayPause,
  onStop,
  onPrev,
  onNext,
  onSeek,
  externalModalOpen = false,
  onExternalModalClose,
}) => {
  const [internalModalOpen, setInternalModalOpen] = useState(false);
  const showTikrarModal = internalModalOpen || externalModalOpen;
  const setShowTikrarModal = (open: boolean) => {
    setInternalModalOpen(open);
    if (!open) onExternalModalClose?.();
  };
  const [presets, setPresets] = useState<TikrarPreset[]>([]);
  const [presetName, setPresetName] = useState('');
  const [manualVerseRep, setManualVerseRep] = useState(String(tikrarConfig.verseRepeat));
  const [manualRangeRep, setManualRangeRep] = useState(String(tikrarConfig.rangeRepeat));
  const [manualPause, setManualPause] = useState(String(tikrarConfig.pauseSeconds));

  useEffect(() => {
    db.tikrarPresets.orderBy('createdAt').reverse().toArray().then(setPresets).catch(() => {});
  }, [showTikrarModal]);

  const activeReciter = getReciterById(reciterId);
  const activeSurah = audioState.activeVerse ? getSurahById(audioState.activeVerse.surahId) : null;

  const handleSavePreset = async () => {
    const trimmed = presetName.trim();
    if (!trimmed) return;
    await db.tikrarPresets.add({
      name: trimmed,
      config: tikrarConfig,
      createdAt: Date.now(),
    });
    setPresetName('');
    setPresets(await db.tikrarPresets.orderBy('createdAt').reverse().toArray());
  };

  const handleDeletePreset = async (id?: number) => {
    if (!id) return;
    await db.tikrarPresets.delete(id);
    setPresets(await db.tikrarPresets.orderBy('createdAt').reverse().toArray());
  };

  const hasActiveTrack = Boolean(audioState.activeVerse);

  return (
    <>
      {hasActiveTrack && (
        <div className="fixed bottom-16 md:bottom-0 inset-x-0 z-30 border-t border-stone-200 dark:border-stone-800 bg-white/95 dark:bg-[#111916]/95 backdrop-blur-md shadow-sm">
          <div className="mx-auto max-w-6xl px-4 py-2.5 flex flex-col gap-2">
            {/* Error Banner */}
            {audioState.error && (
              <div className="text-xs text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 rounded-lg px-3 py-1.5">
                {audioState.error}
              </div>
            )}

            {/* Progress Seek Bar */}
            <div className="flex items-center gap-3 text-[11px] font-mono-num text-stone-500 dark:text-stone-400">
              <span className="w-9 text-right">{formatTime(audioState.currentTime)}</span>
              <input
                type="range"
                min={0}
                max={audioState.duration || 1}
                step={0.1}
                value={Math.min(audioState.currentTime, audioState.duration || 1)}
                onChange={(e) => onSeek(Number(e.target.value))}
                aria-label="Progres audio ayat"
                className="flex-1 h-1.5 accent-emerald-700 cursor-pointer"
              />
              <span className="w-9">{formatTime(audioState.duration)}</span>
            </div>

            {/* Main Controls Row */}
            <div className="flex items-center justify-between gap-3">
              {/* Track Info */}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                  {activeSurah ? `${activeSurah.name_simple} : ${audioState.activeVerse?.verse_number}` : ''}
                </div>
                <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
                  {audioState.isPausedForImitation ? (
                    <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                      Jeda Tirukan Bacaan ({audioState.imitationSecondsLeft} dtk)
                    </span>
                  ) : (
                    <>
                      {activeReciter.name}
                      {audioState.stageLabel ? ` · ${audioState.stageLabel}` : ''}
                    </>
                  )}
                </div>
              </div>

              {/* Transport Controls */}
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onPrev}
                  aria-label="Ayat sebelumnya"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onTogglePlayPause}
                  aria-label={audioState.isPlaying ? 'Jeda' : 'Putar'}
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-emerald-800 text-white hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 transition-colors"
                >
                  {audioState.isLoading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : audioState.isPlaying && !audioState.isPausedForImitation ? (
                    <Pause className="w-5 h-5" />
                  ) : (
                    <Play className="w-5 h-5 ml-0.5" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNext}
                  aria-label="Ayat berikutnya"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={onStop}
                  aria-label="Hentikan"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:text-stone-900 dark:text-stone-400 dark:hover:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800"
                >
                  <Square className="w-4 h-4" />
                </button>
              </div>

              {/* Tikrar & Qari Config Trigger */}
              <button
                type="button"
                onClick={() => setShowTikrarModal(true)}
                className="min-h-[40px] px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center gap-1.5 shrink-0 whitespace-nowrap"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Tikrar & Qari</span>
                <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                  {tikrarConfig.verseRepeat === 0 ? '∞' : `${tikrarConfig.verseRepeat}×`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating button to open Tikrar settings when no audio is currently open? Exposed via Mushaf toolbar instead to avoid clutter */}
      {showTikrarModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tikrar-dialog-title"
        >
          <div className="w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#131C19] border border-stone-200 dark:border-stone-800 p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-4 pb-4 border-b border-stone-200 dark:border-stone-800">
              <div className="flex items-center gap-2.5">
                <Repeat className="w-5 h-5 text-emerald-700 dark:text-emerald-400" />
                <h2 id="tikrar-dialog-title" className="text-lg font-semibold text-stone-900 dark:text-stone-100">
                  Pengaturan Murattal & Tikrar Cerdas
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowTikrarModal(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100 dark:hover:bg-stone-800"
                aria-label="Tutup pengaturan"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mt-5 space-y-6">
              {/* Qari Selector */}
              <div>
                <label
                  htmlFor="qari-select-modal"
                  className="flex items-center gap-2 text-sm font-semibold text-stone-800 dark:text-stone-200 mb-2"
                >
                  <Volume2 className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  Pilih Qari Murattal (13 Qari Terverifikasi)
                </label>
                <select
                  id="qari-select-modal"
                  value={reciterId}
                  onChange={(e) => onChangeReciter(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-sm text-stone-900 dark:text-stone-100"
                >
                  {VERIFIED_RECITERS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} — {r.style} ({r.bitrate})
                    </option>
                  ))}
                </select>
              </div>

              {/* Level 1: Per-Verse Repeat */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-stone-800 dark:text-stone-200">
                    1. Pengulangan Setiap Ayat
                  </span>
                  <span className="text-xs font-mono-num text-emerald-700 dark:text-emerald-400">
                    {tikrarConfig.verseRepeat === 0 ? 'Tanpa Batas' : `${tikrarConfig.verseRepeat} kali`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {REPEAT_OPTIONS.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        onChangeTikrar({...tikrarConfig, verseRepeat: num});
                        setManualVerseRep(String(num));
                      }}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors ${
                        tikrarConfig.verseRepeat === num
                          ? 'bg-emerald-800 text-white dark:bg-emerald-700'
                          : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                      }`}
                    >
                      {num === 0 ? '∞ Tanpa Batas' : `${num}×`}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <label htmlFor="manual-v-rep" className="text-xs text-stone-500 dark:text-stone-400">
                    Jumlah manual:
                  </label>
                  <input
                    id="manual-v-rep"
                    type="number"
                    min={1}
                    max={500}
                    value={manualVerseRep}
                    onChange={(e) => {
                      setManualVerseRep(e.target.value);
                      const v = parseInt(e.target.value, 10);
                      if (v >= 1 && v <= 500) onChangeTikrar({...tikrarConfig, verseRepeat: v});
                    }}
                    className="w-20 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1 text-xs font-mono-num"
                  />
                </div>
              </div>

              {/* Level 2: Whole Range Repeat */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-stone-800 dark:text-stone-200">
                    2. Pengulangan Keseluruhan Rentang
                  </span>
                  <span className="text-xs font-mono-num text-emerald-700 dark:text-emerald-400">
                    {tikrarConfig.rangeRepeat === 0 ? 'Tanpa Batas' : `${tikrarConfig.rangeRepeat} kali`}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {REPEAT_OPTIONS.map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => {
                        onChangeTikrar({...tikrarConfig, rangeRepeat: num});
                        setManualRangeRep(String(num));
                      }}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-medium transition-colors ${
                        tikrarConfig.rangeRepeat === num
                          ? 'bg-emerald-800 text-white dark:bg-emerald-700'
                          : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                      }`}
                    >
                      {num === 0 ? '∞ Tanpa Batas' : `${num}×`}
                    </button>
                  ))}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <label htmlFor="manual-r-rep" className="text-xs text-stone-500 dark:text-stone-400">
                    Jumlah manual:
                  </label>
                  <input
                    id="manual-r-rep"
                    type="number"
                    min={1}
                    max={200}
                    value={manualRangeRep}
                    onChange={(e) => {
                      setManualRangeRep(e.target.value);
                      const v = parseInt(e.target.value, 10);
                      if (v >= 1 && v <= 200) onChangeTikrar({...tikrarConfig, rangeRepeat: v});
                    }}
                    className="w-20 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1 text-xs font-mono-num"
                  />
                </div>
              </div>

              {/* Cumulative Sambung Ayat Toggle */}
              <div className="flex items-start justify-between gap-4 p-4 rounded-xl bg-stone-50 dark:bg-stone-900/60 border border-stone-200/80 dark:border-stone-800">
                <div>
                  <div className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Metode Hafalan Sambung Ayat (Kumulatif)
                  </div>
                  <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                    Ayat 1 → Ayat 2 → Gabungan 1–2 → Ayat 3 → Gabungan 1–3, hingga target selesai.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={tikrarConfig.cumulativeSambung}
                  onChange={(e) => onChangeTikrar({...tikrarConfig, cumulativeSambung: e.target.checked})}
                  aria-label="Aktifkan metode sambung ayat kumulatif"
                  className="mt-1 h-5 w-5 accent-emerald-700 rounded cursor-pointer shrink-0"
                />
              </div>

              {/* Pause / Imitation Interval */}
              <div>
                <span className="block text-sm font-semibold text-stone-800 dark:text-stone-200 mb-2">
                  Jeda Antar Ayat (Untuk Menirukan Bacaan)
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {[
                    {label: 'Tanpa Jeda', mode: 'none' as PauseMode, sec: 0},
                    {label: '2 Detik', mode: 'fixed' as PauseMode, sec: 2},
                    {label: '5 Detik', mode: 'fixed' as PauseMode, sec: 5},
                    {label: '10 Detik', mode: 'fixed' as PauseMode, sec: 10},
                    {label: 'Ikuti Panjang Ayat', mode: 'match_verse' as PauseMode, sec: 0},
                  ].map((opt) => {
                    const active =
                      tikrarConfig.pauseMode === opt.mode &&
                      (opt.mode !== 'fixed' || tikrarConfig.pauseSeconds === opt.sec);
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        onClick={() => {
                          onChangeTikrar({
                            ...tikrarConfig,
                            pauseMode: opt.mode,
                            pauseSeconds: opt.sec,
                            imitationPrompt: opt.mode !== 'none',
                          });
                          if (opt.mode === 'fixed') setManualPause(String(opt.sec));
                        }}
                        className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                          active
                            ? 'bg-emerald-800 text-white dark:bg-emerald-700'
                            : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <label htmlFor="manual-pause-sec" className="text-xs text-stone-500 dark:text-stone-400">
                    Jeda manual (detik):
                  </label>
                  <input
                    id="manual-pause-sec"
                    type="number"
                    min={1}
                    max={60}
                    value={manualPause}
                    onChange={(e) => {
                      setManualPause(e.target.value);
                      const v = parseInt(e.target.value, 10);
                      if (v >= 1 && v <= 60) {
                        onChangeTikrar({...tikrarConfig, pauseMode: 'fixed', pauseSeconds: v, imitationPrompt: true});
                      }
                    }}
                    className="w-20 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-2.5 py-1 text-xs font-mono-num"
                  />
                </div>
              </div>

              {/* Playback Speed */}
              <div>
                <span className="block text-sm font-semibold text-stone-800 dark:text-stone-200 mb-2">
                  Kecepatan Pemutaran ({tikrarConfig.playbackRate}×)
                </span>
                <div className="flex gap-2">
                  {[0.75, 0.9, 1.0, 1.15, 1.25].map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      onClick={() => onChangeTikrar({...tikrarConfig, playbackRate: rate})}
                      className={`min-h-[38px] px-3 rounded-lg text-xs font-mono-num font-medium ${
                        tikrarConfig.playbackRate === rate
                          ? 'bg-emerald-800 text-white dark:bg-emerald-700'
                          : 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300'
                      }`}
                    >
                      {rate}×
                    </button>
                  ))}
                </div>
              </div>

              {/* Saved Presets */}
              <div className="pt-4 border-t border-stone-200 dark:border-stone-800">
                <span className="block text-sm font-semibold text-stone-800 dark:text-stone-200 mb-2">
                  Preset Tikrar Favorit
                </span>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={presetName}
                    onChange={(e) => setPresetName(e.target.value)}
                    placeholder="Contoh: Ziyadah 10× + Sambung 5×"
                    className="flex-1 min-h-[42px] rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 px-3 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleSavePreset}
                    className="min-h-[42px] px-3.5 rounded-xl bg-emerald-800 text-white text-xs font-medium hover:bg-emerald-900 flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <BookmarkPlus className="w-4 h-4" />
                    Simpan
                  </button>
                </div>

                {presets.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {presets.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-800 px-3 py-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => onChangeTikrar(p.config)}
                          className="text-left flex-1 font-medium text-stone-800 dark:text-stone-200 hover:text-emerald-700"
                        >
                          {p.name} · {p.config.verseRepeat === 0 ? '∞' : `${p.config.verseRepeat}×`} ayat /{' '}
                          {p.config.rangeRepeat === 0 ? '∞' : `${p.config.rangeRepeat}×`} rentang
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePreset(p.id)}
                          aria-label={`Hapus preset ${p.name}`}
                          className="p-1.5 text-stone-400 hover:text-red-600"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowTikrarModal(false)}
              className="mt-6 w-full min-h-[44px] rounded-xl bg-emerald-800 text-white text-sm font-medium hover:bg-emerald-900 dark:bg-emerald-700"
            >
              Terapkan Pengaturan
            </button>
          </div>
        </div>
      )}
    </>
  );
};
