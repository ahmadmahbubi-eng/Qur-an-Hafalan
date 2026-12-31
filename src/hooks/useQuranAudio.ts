import {useCallback, useEffect, useRef, useState} from 'react';
import {buildVerseAudioUrl, getReciterById} from '../data/reciters';
import {buildCustomMarkerSequenceQueue, buildTikrarQueue, type TikrarStep} from '../services/audioEngine';
import {getBundledStarterAudioUrl} from '../services/offlinePackService';
import {getCachedAudioUrl, getSurahById} from '../services/quranApi';
import {
  getActualWords,
  getWordRangeTimeBounds,
  resolveVerseWordTimings,
  type VerseWordTimings,
} from '../services/waqafTiming';
import type {CustomTikrarMarker, TikrarConfig, Verse} from '../types/quran';

export interface ActiveWordRange {
  verseKey: string;
  startWordPos: number;
  endWordPos: number;
}

export interface CustomStopLoop {
  verseKey: string;
  startSec: number;
  endSec: number | null; // null when only start (A) is marked so far
  startWordPos?: number;
  endWordPos?: number;
  repeatTotal: number; // 0 = unlimited
  currentRep: number;
}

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
  activeWordRange: ActiveWordRange | null;
  customLoop: CustomStopLoop | null;
}

interface SegmentBounds {
  startSec: number;
  endSec: number | null;
  isCustomLoop: boolean;
}

function waitForAudioMetadata(audio: HTMLAudioElement): Promise<number> {
  if (audio.readyState >= 1 && Number.isFinite(audio.duration) && audio.duration > 0) {
    return Promise.resolve(audio.duration);
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      audio.removeEventListener('loadedmetadata', done);
      audio.removeEventListener('canplay', done);
      audio.removeEventListener('error', done);
      resolve(Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0);
    };
    audio.addEventListener('loadedmetadata', done, {once: true});
    audio.addEventListener('canplay', done, {once: true});
    audio.addEventListener('error', done, {once: true});
    window.setTimeout(done, 4000);
  });
}

export function useQuranAudio(reciterId: string, tikrarConfig: TikrarConfig) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);
  const loadedAudioKeyRef = useRef<string | null>(null); // `${reciterId}:${verseKey}`
  const pauseTimerRef = useRef<number | null>(null);
  const pauseCountdownRef = useRef<number | null>(null);
  const segmentMonitorRef = useRef<number | null>(null);
  const segmentTriggeredRef = useRef<boolean>(false);
  const segmentBoundsRef = useRef<SegmentBounds>({startSec: 0, endSec: null, isCustomLoop: false});
  const customLoopRef = useRef<CustomStopLoop | null>(null);
  const timingsCacheRef = useRef<Map<string, VerseWordTimings>>(new Map());
  const configRef = useRef<TikrarConfig>(tikrarConfig);
  const reciterRef = useRef<string>(reciterId);
  const queueRef = useRef<TikrarStep[]>([]);
  const stepIndexRef = useRef<number>(0);
  const versesRef = useRef<Verse[]>([]);
  const lastDurationRef = useRef<number>(3);
  const lastSegmentDurRef = useRef<number>(3);
  const playNonceRef = useRef<number>(0);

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
    activeWordRange: null,
    customLoop: null,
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

  const clearSegmentMonitor = useCallback(() => {
    if (segmentMonitorRef.current !== null) {
      window.clearInterval(segmentMonitorRef.current);
      segmentMonitorRef.current = null;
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

  const getOrLoadVerseTimings = useCallback(async (verse: Verse, durationSec: number): Promise<VerseWordTimings> => {
    const reciter = getReciterById(reciterRef.current);
    const key = `${reciter.id}:${verse.verse_key}`;
    const existing = timingsCacheRef.current.get(key);
    if (existing && (existing.source === 'verified_segments' || durationSec <= 0)) {
      return existing;
    }
    const resolved = await resolveVerseWordTimings(reciter, verse, durationSec);
    timingsCacheRef.current.set(key, resolved);
    return resolved;
  }, []);

  // Forward ref to break circular dependency between playStep and advanceAfterEnded
  const advanceHandlerRef = useRef<() => void>(() => {});

  const startSegmentMonitor = useCallback(() => {
    clearSegmentMonitor();
    segmentTriggeredRef.current = false;
    const bounds = segmentBoundsRef.current;
    if (bounds.endSec === null) return;

    segmentMonitorRef.current = window.setInterval(() => {
      const audio = audioRef.current;
      const b = segmentBoundsRef.current;
      if (!audio || audio.paused || b.endSec === null || segmentTriggeredRef.current) return;
      if (audio.currentTime >= b.endSec - 0.045) {
        segmentTriggeredRef.current = true;
        audio.pause();
        clearSegmentMonitor();
        advanceHandlerRef.current();
      }
    }, 55);
  }, [clearSegmentMonitor]);

  const scheduleImitationPause = useCallback(
    (onDone: () => void) => {
      const cfg = configRef.current;
      let pauseSec = 0;
      if (cfg.pauseMode === 'fixed') {
        pauseSec = Math.max(0, cfg.pauseSeconds);
      } else if (cfg.pauseMode === 'match_verse') {
        pauseSec = Math.max(2, Math.ceil(lastSegmentDurRef.current || lastDurationRef.current || 3));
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
          onDone();
        }, pauseSec * 1000);
      } else {
        onDone();
      }
    },
    [clearPauseTimers],
  );

  const playStep = useCallback(
    async (index: number) => {
      const nonce = ++playNonceRef.current;
      clearPauseTimers();
      clearSegmentMonitor();

      const q = queueRef.current;
      if (index < 0 || index >= q.length) {
        setState((s) => ({
          ...s,
          isPlaying: false,
          isLoading: false,
          isPausedForImitation: false,
          imitationSecondsLeft: 0,
          activeWordRange: null,
        }));
        return;
      }

      stepIndexRef.current = index;
      const step = q[index];
      const reciter = getReciterById(reciterRef.current);

      // Clear custom loop if we moved to a different verse
      if (customLoopRef.current && customLoopRef.current.verseKey !== step.verse.verse_key) {
        customLoopRef.current = null;
      }

      const stepWordRange: ActiveWordRange | null =
        typeof step.startWordPos === 'number' && typeof step.endWordPos === 'number'
          ? {
              verseKey: step.verse.verse_key,
              startWordPos: step.startWordPos,
              endWordPos: step.endWordPos,
            }
          : null;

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
        activeWordRange: stepWordRange,
        customLoop: customLoopRef.current,
      }));

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      const desiredAudioKey = `${reciter.id}:${step.verse.verse_key}`;
      const isSameLoadedAudio =
        loadedAudioKeyRef.current === desiredAudioKey && Boolean(audio.src) && audio.readyState >= 1;

      audio.pause();

      try {
        if (!isSameLoadedAudio) {
          revokeObjectUrl();
          const cachedUrl = await getCachedAudioUrl(reciter.id, step.verse.verse_key);
          if (nonce !== playNonceRef.current) return;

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
          loadedAudioKeyRef.current = desiredAudioKey;
          audio.load();
        }

        const audioDuration = await waitForAudioMetadata(audio);
        if (nonce !== playNonceRef.current) return;
        if (audioDuration > 0) {
          lastDurationRef.current = audioDuration;
        }

        // Compute segment bounds if this step is a per-waqaf chunk
        if (typeof step.startWordPos === 'number' && typeof step.endWordPos === 'number') {
          const totalWords = getActualWords(step.verse).length;
          const timings = await getOrLoadVerseTimings(step.verse, audioDuration);
          if (nonce !== playNonceRef.current) return;

          const bounds = getWordRangeTimeBounds(
            timings,
            step.startWordPos,
            step.endWordPos,
            totalWords,
            audioDuration,
          );
          const isFinalChunk = step.endWordPos >= totalWords;
          segmentBoundsRef.current = {
            startSec: bounds.startSec,
            endSec: isFinalChunk ? null : bounds.endSec,
            isCustomLoop: false,
          };
          lastSegmentDurRef.current = Math.max(1.5, bounds.endSec - bounds.startSec);
          audio.currentTime = bounds.startSec;
        } else {
          segmentBoundsRef.current = {startSec: 0, endSec: null, isCustomLoop: false};
          lastSegmentDurRef.current = audioDuration > 0 ? audioDuration : 3;
          audio.currentTime = 0;
        }

        audio.playbackRate = configRef.current.playbackRate || 1.0;
        updateMediaSession(step.verse, reciter.name);
        await audio.play();
        if (nonce !== playNonceRef.current) return;

        startSegmentMonitor();
        setState((s) => ({
          ...s,
          isPlaying: true,
          isLoading: false,
          error: null,
          currentTime: audio.currentTime,
          duration: Number.isFinite(audio.duration) ? audio.duration : s.duration,
        }));
      } catch {
        if (nonce !== playNonceRef.current) return;
        loadedAudioKeyRef.current = null;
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
    [clearPauseTimers, clearSegmentMonitor, getOrLoadVerseTimings, revokeObjectUrl, startSegmentMonitor, updateMediaSession],
  );

  const replayCustomLoopSegment = useCallback(() => {
    const loop = customLoopRef.current;
    const audio = audioRef.current;
    if (!loop || loop.endSec === null || !audio) return;

    const totalLabel = loop.repeatTotal === 0 ? '∞' : String(loop.repeatTotal);
    const wordNote =
      loop.startWordPos && loop.endWordPos
        ? `Kata ${loop.startWordPos}–${loop.endWordPos}`
        : `${loop.startSec.toFixed(1)}d–${loop.endSec.toFixed(1)}d`;

    segmentBoundsRef.current = {
      startSec: loop.startSec,
      endSec: loop.endSec,
      isCustomLoop: true,
    };
    lastSegmentDurRef.current = Math.max(1.5, loop.endSec - loop.startSec);

    audio.currentTime = loop.startSec;
    audio.playbackRate = configRef.current.playbackRate || 1.0;

    setState((s) => ({
      ...s,
      isPausedForImitation: false,
      imitationSecondsLeft: 0,
      customLoop: {...loop},
      stageLabel: `Ulang Pilihan (${wordNote}) · ${loop.currentRep}/${totalLabel}`,
      activeWordRange:
        loop.startWordPos && loop.endWordPos
          ? {verseKey: loop.verseKey, startWordPos: loop.startWordPos, endWordPos: loop.endWordPos}
          : s.activeWordRange,
    }));

    audio
      .play()
      .then(() => {
        startSegmentMonitor();
        setState((s) => ({...s, isPlaying: true, isLoading: false, error: null}));
      })
      .catch(() => {});
  }, [startSegmentMonitor]);

  const advanceAfterEnded = useCallback(() => {
    const cfg = configRef.current;

    // Priority 1: Active custom user A-B / word-stop loop
    const customLoop = customLoopRef.current;
    if (customLoop && customLoop.endSec !== null) {
      const hasMore = customLoop.repeatTotal === 0 || customLoop.currentRep < customLoop.repeatTotal;
      if (hasMore) {
        const nextLoop: CustomStopLoop = {
          ...customLoop,
          currentRep: customLoop.currentRep + 1,
        };
        customLoopRef.current = nextLoop;
        scheduleImitationPause(() => {
          replayCustomLoopSegment();
        });
        return;
      }

      // Finished requested repetitions of custom loop -> stop cleanly while keeping A-B markers visible
      customLoopRef.current = {...customLoop, currentRep: 1};
      segmentBoundsRef.current = {startSec: customLoop.startSec, endSec: customLoop.endSec, isCustomLoop: true};
      setState((s) => ({
        ...s,
        isPlaying: false,
        isPausedForImitation: false,
        imitationSecondsLeft: 0,
        customLoop: customLoopRef.current,
        stageLabel: `Selesai ${customLoop.repeatTotal}× ulang pilihan`,
      }));
      return;
    }

    const q = queueRef.current;
    const cur = stepIndexRef.current;
    const currentStep = q[cur];
    if (!currentStep) return;

    const triggerNext = () => {
      // Unlimited single-waqaf / single custom-marker repeat
      if (
        (cfg.waqafRepeat ?? 3) === 0 &&
        (currentStep.phase === 'per_waqaf' || currentStep.phase === 'per_custom_marker')
      ) {
        void playStep(cur);
        return;
      }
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
          activeWordRange: null,
        }));
      }
    };

    scheduleImitationPause(triggerNext);
  }, [playStep, replayCustomLoopSegment, scheduleImitationPause]);

  advanceHandlerRef.current = advanceAfterEnded;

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
      if (segmentTriggeredRef.current) return;
      segmentTriggeredRef.current = true;
      clearSegmentMonitor();
      advanceHandlerRef.current();
    };
    const onError = () => {
      clearSegmentMonitor();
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
      clearSegmentMonitor();
      audio.pause();
      revokeObjectUrl();
    };
  }, [clearPauseTimers, clearSegmentMonitor, revokeObjectUrl]);

  const playVerses = useCallback(
    (verses: Verse[], startFromVerseKey?: string, customConfig?: TikrarConfig) => {
      if (verses.length === 0) return;
      customLoopRef.current = null;
      versesRef.current = verses;
      const cfg = customConfig || configRef.current;
      const queue = buildTikrarQueue(verses, cfg);
      queueRef.current = queue;

      let startIdx = 0;
      if (startFromVerseKey) {
        const found = queue.findIndex((step) => step.verse.verse_key === startFromVerseKey);
        if (found >= 0) startIdx = found;
      }
      setState((s) => ({...s, queue, totalSteps: queue.length, customLoop: null}));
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

  /**
   * Plays a user-defined ordered list of custom markers inside a verse:
   * Pilihan 1 (×N) -> Pilihan 2 (×N) -> Pilihan 3 (×N) ... without repeating earlier markers.
   */
  const playCustomMarkerSequence = useCallback(
    (verse: Verse, markers: CustomTikrarMarker[], startMarkerIdx = 0) => {
      if (markers.length === 0) return;
      customLoopRef.current = null;
      versesRef.current = [verse];
      const cfg = configRef.current;
      const queue = buildCustomMarkerSequenceQueue(verse, markers, cfg);
      if (queue.length === 0) return;
      queueRef.current = queue;

      const targetMarkerNum = Math.max(1, Math.min(markers.length, startMarkerIdx + 1));
      const found = queue.findIndex((st) => st.waqafSegmentIndex === targetMarkerNum);
      const startIdx = found >= 0 ? found : 0;

      setState((s) => ({...s, queue, totalSteps: queue.length, customLoop: null}));
      void playStep(startIdx);
    },
    [playStep],
  );

  /**
   * User-chosen stop by live audio time: sets point A (start) at current playback time.
   */
  const setCustomStartNow = useCallback(() => {
    const audio = audioRef.current;
    const activeVerse = queueRef.current[stepIndexRef.current]?.verse;
    if (!audio || !activeVerse) return;

    const nowSec = Math.max(0, audio.currentTime);
    const prevEnd = customLoopRef.current?.verseKey === activeVerse.verse_key ? customLoopRef.current.endSec : null;
    const validEnd = prevEnd !== null && prevEnd > nowSec + 0.3 ? prevEnd : null;
    const repTotal = configRef.current.waqafRepeat ?? 3;

    const nextLoop: CustomStopLoop = {
      verseKey: activeVerse.verse_key,
      startSec: nowSec,
      endSec: validEnd,
      repeatTotal: repTotal,
      currentRep: 1,
    };
    customLoopRef.current = nextLoop;
    segmentBoundsRef.current = {startSec: nowSec, endSec: validEnd, isCustomLoop: validEnd !== null};
    if (validEnd !== null) {
      startSegmentMonitor();
    } else {
      clearSegmentMonitor();
    }

    setState((s) => ({
      ...s,
      customLoop: nextLoop,
      activeWordRange: null,
      stageLabel:
        validEnd !== null
          ? `Ulang Pilihan (${nowSec.toFixed(1)}d–${validEnd.toFixed(1)}d) · 1/${repTotal === 0 ? '∞' : repTotal}`
          : `Titik Awal (A) di ${nowSec.toFixed(1)}d — ketuk "Berhenti di Sini" untuk mengulang`,
    }));
  }, [clearSegmentMonitor, startSegmentMonitor]);

  /**
   * User-chosen stop by live audio time: locks point B at current playback time and immediately repeats A -> B!
   */
  const setCustomStopNow = useCallback(() => {
    const audio = audioRef.current;
    const activeVerse = queueRef.current[stepIndexRef.current]?.verse;
    if (!audio || !activeVerse) return;

    const nowSec = Math.max(0.4, audio.currentTime);
    const existingStart =
      customLoopRef.current?.verseKey === activeVerse.verse_key && customLoopRef.current.startSec < nowSec - 0.3
        ? customLoopRef.current.startSec
        : 0;
    const repTotal = configRef.current.waqafRepeat ?? 3;

    const nextLoop: CustomStopLoop = {
      verseKey: activeVerse.verse_key,
      startSec: existingStart,
      endSec: nowSec,
      repeatTotal: repTotal,
      currentRep: 1,
    };
    customLoopRef.current = nextLoop;
    clearPauseTimers();
    replayCustomLoopSegment();
  }, [clearPauseTimers, replayCustomLoopSegment]);

  /**
   * User-chosen stop by word selection (from Mushaf word modal or Audio Bar word strip):
   * Plays `verse` from `startWordPos` to `endWordPos` and repeats `waqafRepeat` times (or ∞).
   */
  const playCustomWordSegment = useCallback(
    async (verse: Verse, startWordPos: number, endWordPos: number) => {
      const nonce = ++playNonceRef.current;
      clearPauseTimers();
      clearSegmentMonitor();

      const actualWords = getActualWords(verse);
      const totalWords = Math.max(1, actualWords.length);
      const safeStart = Math.max(1, Math.min(totalWords, Math.floor(startWordPos)));
      const safeEnd = Math.max(safeStart, Math.min(totalWords, Math.floor(endWordPos)));
      const repTotal = configRef.current.waqafRepeat ?? 3;

      // Ensure verse is in the active queue so prev/next/display stays coherent
      const existingIdx = queueRef.current.findIndex((st) => st.verse.verse_key === verse.verse_key);
      if (existingIdx < 0) {
        versesRef.current = [verse];
        queueRef.current = [
          {
            verse,
            stageLabel: `Ulang Pilihan (Kata ${safeStart}–${safeEnd})`,
            verseRepIndex: 1,
            verseRepTotal: repTotal,
            rangeRepIndex: 1,
            rangeRepTotal: 1,
            phase: 'per_waqaf',
            startWordPos: safeStart,
            endWordPos: safeEnd,
          },
        ];
        stepIndexRef.current = 0;
      } else {
        stepIndexRef.current = existingIdx;
      }

      const reciter = getReciterById(reciterRef.current);
      setState((s) => ({
        ...s,
        activeVerse: verse,
        queue: queueRef.current,
        totalSteps: queueRef.current.length,
        currentStepIndex: stepIndexRef.current,
        isLoading: true,
        isPausedForImitation: false,
        imitationSecondsLeft: 0,
        error: null,
        activeWordRange: {verseKey: verse.verse_key, startWordPos: safeStart, endWordPos: safeEnd},
      }));

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      const desiredAudioKey = `${reciter.id}:${verse.verse_key}`;
      const isSameLoadedAudio =
        loadedAudioKeyRef.current === desiredAudioKey && Boolean(audio.src) && audio.readyState >= 1;

      audio.pause();

      try {
        if (!isSameLoadedAudio) {
          revokeObjectUrl();
          const cachedUrl = await getCachedAudioUrl(reciter.id, verse.verse_key);
          if (nonce !== playNonceRef.current) return;

          const bundledUrl = getBundledStarterAudioUrl(
            reciter.id,
            verse.surahId,
            verse.verse_number,
            !navigator.onLine,
          );
          let src: string;
          if (cachedUrl) {
            objectUrlRef.current = cachedUrl;
            src = cachedUrl;
          } else if (bundledUrl) {
            src = bundledUrl;
          } else {
            src = buildVerseAudioUrl(reciter, verse.surahId, verse.verse_number);
          }

          audio.src = src;
          loadedAudioKeyRef.current = desiredAudioKey;
          audio.load();
        }

        const audioDuration = await waitForAudioMetadata(audio);
        if (nonce !== playNonceRef.current) return;
        if (audioDuration > 0) lastDurationRef.current = audioDuration;

        const timings = await getOrLoadVerseTimings(verse, audioDuration);
        if (nonce !== playNonceRef.current) return;

        const bounds = getWordRangeTimeBounds(timings, safeStart, safeEnd, totalWords, audioDuration);
        const nextLoop: CustomStopLoop = {
          verseKey: verse.verse_key,
          startSec: bounds.startSec,
          endSec: bounds.endSec,
          startWordPos: safeStart,
          endWordPos: safeEnd,
          repeatTotal: repTotal,
          currentRep: 1,
        };
        customLoopRef.current = nextLoop;
        updateMediaSession(verse, reciter.name);
        replayCustomLoopSegment();
      } catch {
        if (nonce !== playNonceRef.current) return;
        loadedAudioKeyRef.current = null;
        setState((s) => ({
          ...s,
          isPlaying: false,
          isLoading: false,
          error: navigator.onLine
            ? `Audio tidak tersedia untuk ${verse.verse_key} (${reciter.name}).`
            : `Audio ${verse.verse_key} belum diunduh untuk mode offline.`,
        }));
      }
    },
    [
      clearPauseTimers,
      clearSegmentMonitor,
      getOrLoadVerseTimings,
      replayCustomLoopSegment,
      revokeObjectUrl,
      updateMediaSession,
    ],
  );

  const clearCustomLoop = useCallback(() => {
    customLoopRef.current = null;
    segmentBoundsRef.current = {startSec: 0, endSec: null, isCustomLoop: false};
    clearSegmentMonitor();
    const curStep = queueRef.current[stepIndexRef.current];
    setState((s) => ({
      ...s,
      customLoop: null,
      activeWordRange: null,
      stageLabel: curStep ? curStep.stageLabel : '',
    }));
  }, [clearSegmentMonitor]);

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || queueRef.current.length === 0) return;

    if (state.isPausedForImitation) {
      clearPauseTimers();
      setState((s) => ({...s, isPausedForImitation: false, imitationSecondsLeft: 0}));
      if (customLoopRef.current && customLoopRef.current.endSec !== null) {
        replayCustomLoopSegment();
        return;
      }
      const next = stepIndexRef.current + 1;
      if (next < queueRef.current.length) {
        void playStep(next);
      }
      return;
    }

    if (audio.paused) {
      // If custom loop finished and user presses Play again, restart from point A cleanly
      if (
        customLoopRef.current &&
        customLoopRef.current.endSec !== null &&
        audio.currentTime >= customLoopRef.current.endSec - 0.1
      ) {
        replayCustomLoopSegment();
        return;
      }
      audio
        .play()
        .then(() => {
          startSegmentMonitor();
          setState((s) => ({...s, isPlaying: true, error: null}));
        })
        .catch(() => {});
    } else {
      clearSegmentMonitor();
      audio.pause();
      setState((s) => ({...s, isPlaying: false}));
    }
  }, [clearPauseTimers, clearSegmentMonitor, playStep, replayCustomLoopSegment, startSegmentMonitor, state.isPausedForImitation]);

  const stop = useCallback(() => {
    playNonceRef.current += 1;
    clearPauseTimers();
    clearSegmentMonitor();
    customLoopRef.current = null;
    segmentBoundsRef.current = {startSec: 0, endSec: null, isCustomLoop: false};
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
      activeWordRange: null,
      customLoop: null,
    }));
  }, [clearPauseTimers, clearSegmentMonitor]);

  const next = useCallback(() => {
    customLoopRef.current = null;
    if (stepIndexRef.current + 1 < queueRef.current.length) {
      void playStep(stepIndexRef.current + 1);
    }
  }, [playStep]);

  const prev = useCallback(() => {
    customLoopRef.current = null;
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

  // Sync repeatTotal if user changes waqafRepeat while a custom loop is active
  useEffect(() => {
    if (customLoopRef.current) {
      customLoopRef.current = {
        ...customLoopRef.current,
        repeatTotal: tikrarConfig.waqafRepeat ?? 3,
      };
      setState((s) => ({...s, customLoop: customLoopRef.current}));
    }
  }, [tikrarConfig.waqafRepeat]);

  return {
    state,
    playVerses,
    playSingleVerse,
    playCustomMarkerSequence,
    playCustomWordSegment,
    setCustomStartNow,
    setCustomStopNow,
    clearCustomLoop,
    togglePlayPause,
    stop,
    next,
    prev,
    seek,
  };
}
