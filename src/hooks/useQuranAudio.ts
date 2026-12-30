import {useCallback, useEffect, useRef, useState} from 'react';
import {buildVerseAudioUrl, getReciterById} from '../data/reciters';
import {buildTikrarQueue, type TikrarStep} from '../services/audioEngine';
import {getBundledStarterAudioUrl} from '../services/offlinePackService';
import {getCachedAudioUrl, getSurahById} from '../services/quranApi';
import type {TikrarConfig, Verse} from '../types/quran';

export interface AudioPlayerState {
  isPlaying: boolean;
  isLoading: boolean;
  isPausedForImitation: boolean;
  imitationSecondsLeft: number;
  currentStepIndex: number;
  totalSteps: number;
  activeVerse: Verse | null;
  stageLabel: string;
  currentTime: number;
  duration: number;
  error: string | null;
  queue: TikrarStep[];
}

export function useQuranAudio(reciterId: string, tikrarConfig: TikrarConfig) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const pauseTimerRef = useRef<number | null>(null);
  const pauseCountdownRef = useRef<number | null>(null);
  const configRef = useRef<TikrarConfig>(tikrarConfig);
  const reciterRef = useRef<string>(reciterId);
  const queueRef = useRef<TikrarStep[]>([]);
  const stepIndexRef = useRef<number>(0);
  const versesRef = useRef<Verse[]>([]);
  const lastDurationRef = useRef<number>(3);

  configRef.current = tikrarConfig;
  reciterRef.current = reciterId;

  const [state, setState] = useState<AudioPlayerState>({
    isPlaying: false,
    isLoading: false,
    isPausedForImitation: false,
    imitationSecondsLeft: 0,
    currentStepIndex: 0,
    totalSteps: 0,
    activeVerse: null,
    stageLabel: '',
    currentTime: 0,
    duration: 0,
    error: null,
    queue: [],
  });

  const clearPauseTimers = useCallback(() => {
    if (pauseTimerRef.current !== null) {
      window.clearTimeout(pauseTimerRef.current);
      pauseTimerRef.current = null;
    }
    if (pauseCountdownRef.current !== null) {
      window.clearInterval(pauseCountdownRef.current);
      pauseCountdownRef.current = null;
    }
  }, []);

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const updateMediaSession = useCallback((verse: Verse, reciterName: string) => {
    if (!('mediaSession' in navigator)) return;
    const surah = getSurahById(verse.surahId);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: `QS. ${surah.name_simple} : Ayat ${verse.verse_number}`,
      artist: reciterName,
      album: "QUR'AN HAFALAN PARA SAHABAT",
      artwork: [
        {src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png'},
        {src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png'},
      ],
    });
  }, []);

  const playStep = useCallback(
    async (index: number) => {
      clearPauseTimers();
      const q = queueRef.current;
      if (index < 0 || index >= q.length) {
        setState((s) => ({
          ...s,
          isPlaying: false,
          isLoading: false,
          isPausedForImitation: false,
          imitationSecondsLeft: 0,
        }));
        return;
      }

      stepIndexRef.current = index;
      const step = q[index];
      const reciter = getReciterById(reciterRef.current);

      setState((s) => ({
        ...s,
        currentStepIndex: index,
        totalSteps: q.length,
        activeVerse: step.verse,
        stageLabel: step.stageLabel,
        isLoading: true,
        isPausedForImitation: false,
        imitationSecondsLeft: 0,
        error: null,
      }));

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.pause();
      revokeObjectUrl();

      try {
        const cachedUrl = await getCachedAudioUrl(reciter.id, step.verse.verse_key);
        const bundledUrl = getBundledStarterAudioUrl(
          reciter.id,
          step.verse.surahId,
          step.verse.verse_number,
          !navigator.onLine,
        );
        let src: string;
        if (cachedUrl) {
          objectUrlRef.current = cachedUrl;
          src = cachedUrl;
        } else if (bundledUrl) {
          src = bundledUrl;
        } else {
          src = buildVerseAudioUrl(reciter, step.verse.surahId, step.verse.verse_number);
        }

        audio.src = src;
        audio.playbackRate = configRef.current.playbackRate || 1.0;
        updateMediaSession(step.verse, reciter.name);
        await audio.play();
        setState((s) => ({...s, isPlaying: true, isLoading: false, error: null}));
      } catch {
        setState((s) => ({
          ...s,
          isPlaying: false,
          isLoading: false,
          error: navigator.onLine
            ? `Audio tidak tersedia untuk ${step.verse.verse_key} (${reciter.name}). Coba qari lain atau periksa koneksi.`
            : `Audio ${step.verse.verse_key} belum diunduh untuk mode offline.`,
        }));
      }
    },
    [clearPauseTimers, revokeObjectUrl, updateMediaSession],
  );

  const advanceAfterEnded = useCallback(() => {
    const cfg = configRef.current;
    const q = queueRef.current;
    const cur = stepIndexRef.current;
    const currentStep = q[cur];
    if (!currentStep) return;

    const triggerNext = () => {
      // Unlimited single-verse repeat
      if (cfg.verseRepeat === 0 && currentStep.phase === 'per_verse') {
        void playStep(cur);
        return;
      }
      // Advance to next step
      if (cur + 1 < q.length) {
        void playStep(cur + 1);
      } else if (cfg.rangeRepeat === 0) {
        // Unlimited range loop
        void playStep(0);
      } else {
        setState((s) => ({
          ...s,
          isPlaying: false,
          isPausedForImitation: false,
          imitationSecondsLeft: 0,
        }));
      }
    };

    let pauseSec = 0;
    if (cfg.pauseMode === 'fixed') {
      pauseSec = Math.max(0, cfg.pauseSeconds);
    } else if (cfg.pauseMode === 'match_verse') {
      pauseSec = Math.max(2, Math.ceil(lastDurationRef.current || 3));
    }

    if (pauseSec > 0) {
      let remaining = pauseSec;
      setState((s) => ({
        ...s,
        isPausedForImitation: true,
        imitationSecondsLeft: remaining,
      }));
      pauseCountdownRef.current = window.setInterval(() => {
        remaining -= 1;
        setState((s) => ({...s, imitationSecondsLeft: Math.max(0, remaining)}));
      }, 1000);
      pauseTimerRef.current = window.setTimeout(() => {
        clearPauseTimers();
        triggerNext();
      }, pauseSec * 1000);
    } else {
      triggerNext();
    }
  }, [clearPauseTimers, playStep]);

  useEffect(() => {
    if (!audioRef.current) {
      audioRef.current = new Audio();
    }
    const audio = audioRef.current;

    const onTimeUpdate = () => {
      setState((s) => ({
        ...s,
        currentTime: audio.currentTime,
        duration: Number.isFinite(audio.duration) ? audio.duration : 0,
      }));
    };
    const onLoadedMeta = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        lastDurationRef.current = audio.duration;
      }
    };
    const onEnded = () => {
      advanceAfterEnded();
    };
    const onError = () => {
      setState((s) => ({
        ...s,
        isPlaying: false,
        isLoading: false,
        error: navigator.onLine
          ? 'Gagal memutar file audio murattal. Coba ulangi atau pilih qari lain.'
          : 'Sedang offline dan audio ayat ini belum tersimpan di penyimpanan lokal.',
      }));
    };

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMeta);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMeta);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
      clearPauseTimers();
      audio.pause();
      revokeObjectUrl();
    };
  }, [advanceAfterEnded, clearPauseTimers, revokeObjectUrl]);

  const playVerses = useCallback(
    (verses: Verse[], startFromVerseKey?: string, customConfig?: TikrarConfig) => {
      if (verses.length === 0) return;
      versesRef.current = verses;
      const cfg = customConfig || configRef.current;
      const queue = buildTikrarQueue(verses, cfg);
      queueRef.current = queue;

      let startIdx = 0;
      if (startFromVerseKey) {
        const found = queue.findIndex((step) => step.verse.verse_key === startFromVerseKey);
        if (found >= 0) startIdx = found;
      }
      setState((s) => ({...s, queue, totalSteps: queue.length}));
      void playStep(startIdx);
    },
    [playStep],
  );

  const playSingleVerse = useCallback(
    (verse: Verse) => {
      playVerses([verse], verse.verse_key);
    },
    [playVerses],
  );

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || queueRef.current.length === 0) return;

    if (state.isPausedForImitation) {
      clearPauseTimers();
      setState((s) => ({...s, isPausedForImitation: false, imitationSecondsLeft: 0}));
      const next = stepIndexRef.current + 1;
      if (next < queueRef.current.length) {
        void playStep(next);
      }
      return;
    }

    if (audio.paused) {
      audio.play().then(() => {
        setState((s) => ({...s, isPlaying: true, error: null}));
      }).catch(() => {});
    } else {
      audio.pause();
      setState((s) => ({...s, isPlaying: false}));
    }
  }, [clearPauseTimers, playStep, state.isPausedForImitation]);

  const stop = useCallback(() => {
    clearPauseTimers();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setState((s) => ({
      ...s,
      isPlaying: false,
      isLoading: false,
      isPausedForImitation: false,
      imitationSecondsLeft: 0,
      currentTime: 0,
    }));
  }, [clearPauseTimers]);

  const next = useCallback(() => {
    if (stepIndexRef.current + 1 < queueRef.current.length) {
      void playStep(stepIndexRef.current + 1);
    }
  }, [playStep]);

  const prev = useCallback(() => {
    if (stepIndexRef.current > 0) {
      void playStep(stepIndexRef.current - 1);
    }
  }, [playStep]);

  const seek = useCallback((seconds: number) => {
    if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
      audioRef.current.currentTime = Math.max(0, Math.min(audioRef.current.duration, seconds));
    }
  }, []);

  // Wire Media Session handlers
  useEffect(() => {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.setActionHandler('play', () => togglePlayPause());
    navigator.mediaSession.setActionHandler('pause', () => togglePlayPause());
    navigator.mediaSession.setActionHandler('stop', () => stop());
    navigator.mediaSession.setActionHandler('previoustrack', () => prev());
    navigator.mediaSession.setActionHandler('nexttrack', () => next());
  }, [next, prev, stop, togglePlayPause]);

  // Apply playbackRate immediately when user updates it
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = tikrarConfig.playbackRate || 1.0;
    }
  }, [tikrarConfig.playbackRate]);

  return {
    state,
    playVerses,
    playSingleVerse,
    togglePlayPause,
    stop,
    next,
    prev,
    seek,
  };
}
