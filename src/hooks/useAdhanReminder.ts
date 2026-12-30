import {useCallback, useEffect, useRef, useState} from 'react';
import {
  computeDailyPrayerSchedule,
  type DailyPrayerSchedule,
  type ObligatoryPrayerKey,
  PRAYER_NAMES_ID,
} from '../services/prayerService';
import type {PrayerLocation, PrayerSettings} from '../types/quran';

export interface ActiveAdhanState {
  isPlaying: boolean;
  prayerName: string;
  prayerArabic: string;
  locationLabel: string;
  isTest: boolean;
}

const ADHAN_AUDIO_URL = '/offline/audio/adhan.mp3';

function playSoftIslamicChime(volume: number): () => void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as {webkitAudioContext: typeof AudioContext}).webkitAudioContext;
    if (!AudioCtx) return () => {};
    const ctx = new AudioCtx();
    const notes = [440, 523.25, 659.25, 587.33, 493.88, 440];
    let stopped = false;

    const gain = ctx.createGain();
    gain.gain.value = Math.max(0.1, Math.min(0.6, volume * 0.45));
    gain.connect(ctx.destination);

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.48;
      noteGain.gain.setValueAtTime(0.001, start);
      noteGain.gain.exponentialRampToValueAtTime(1, start + 0.06);
      noteGain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(noteGain);
      noteGain.connect(gain);
      osc.start(start);
      osc.stop(start + 0.46);
    });

    return () => {
      if (stopped) return;
      stopped = true;
      try {
        void ctx.close();
      } catch {
        // ignore
      }
    };
  } catch {
    return () => {};
  }
}

export function useAdhanReminder(location: PrayerLocation, settings: PrayerSettings) {
  const [schedule, setSchedule] = useState<DailyPrayerSchedule>(() =>
    computeDailyPrayerSchedule(location, settings, new Date()),
  );
  const [activeAdhan, setActiveAdhan] = useState<ActiveAdhanState>({
    isPlaying: false,
    prayerName: '',
    prayerArabic: '',
    locationLabel: location.label,
    isTest: false,
  });

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const chimeStopRef = useRef<(() => void) | null>(null);
  const lastTriggeredRef = useRef<string>('');
  const isPlayingRef = useRef(false);

  const stopAdhan = useCallback(() => {
    isPlayingRef.current = false;
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // ignore
      }
    }
    if (chimeStopRef.current) {
      chimeStopRef.current();
      chimeStopRef.current = null;
    }
    setActiveAdhan((prev) => (prev.isPlaying ? {...prev, isPlaying: false} : prev));
  }, []);

  const startAdhan = useCallback(
    (prayerKey: ObligatoryPrayerKey, isTest = false) => {
      stopAdhan();
      const meta = PRAYER_NAMES_ID[prayerKey];
      isPlayingRef.current = true;

      setActiveAdhan({
        isPlaying: true,
        prayerName: meta.name,
        prayerArabic: meta.arabic,
        locationLabel: location.label,
        isTest,
      });

      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        try {
          navigator.vibrate([180, 90, 180]);
        } catch {
          // ignore
        }
      }

      if (!isTest && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification(`Waktu Shalat ${meta.name} Telah Tiba`, {
            body: `${location.label} — Sentuh layar untuk mematikan suara azan.`,
            icon: '/pwa-192x192.png',
          });
        } catch {
          // ignore
        }
      }

      if (settings.adhanSound === 'soft_chime') {
        chimeStopRef.current = playSoftIslamicChime(settings.adhanVolume);
        window.setTimeout(() => {
          if (isPlayingRef.current) stopAdhan();
        }, 3400);
        return;
      }

      if (!audioRef.current) {
        audioRef.current = new Audio();
        audioRef.current.preload = 'none';
      }
      const audio = audioRef.current;
      audio.src = ADHAN_AUDIO_URL;
      audio.volume = Math.max(0.15, Math.min(1, settings.adhanVolume));
      audio.onended = () => {
        stopAdhan();
      };
      audio.onerror = () => {
        // Fallback to gentle chime if audio element fails
        chimeStopRef.current = playSoftIslamicChime(settings.adhanVolume);
      };
      audio.play().catch(() => {
        // Autoplay may require a prior gesture; fallback chime or keep calm visual banner
        chimeStopRef.current = playSoftIslamicChime(settings.adhanVolume);
      });
    },
    [location.label, settings.adhanSound, settings.adhanVolume, stopAdhan],
  );

  // Instant Touch-Anywhere-to-Silence listener (pointerdown/touchstart/keydown in capture phase = zero lag!)
  useEffect(() => {
    if (!activeAdhan.isPlaying) return;

    // Slight 220ms arming delay ONLY when user just clicked the "Uji Suara Azan" button
    // so the click that started the test doesn't immediately cancel it on the same tap!
    const armedAt = performance.now() + (activeAdhan.isTest ? 260 : 80);

    const handleInstantSilence = () => {
      if (performance.now() < armedAt) return;
      stopAdhan();
    };

    window.addEventListener('pointerdown', handleInstantSilence, {capture: true, passive: true});
    window.addEventListener('touchstart', handleInstantSilence, {capture: true, passive: true});
    window.addEventListener('keydown', handleInstantSilence, {capture: true});

    return () => {
      window.removeEventListener('pointerdown', handleInstantSilence, {capture: true});
      window.removeEventListener('touchstart', handleInstantSilence, {capture: true});
      window.removeEventListener('keydown', handleInstantSilence, {capture: true});
    };
  }, [activeAdhan.isPlaying, activeAdhan.isTest, stopAdhan]);

  // 1-second live countdown & automatic prayer time Adhan trigger
  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const nextSchedule = computeDailyPrayerSchedule(location, settings, now);
      setSchedule(nextSchedule);

      if (!settings.adhanEnabled) return;

      const prayers: Array<{key: ObligatoryPrayerKey; time: Date}> = [
        {key: 'fajr', time: nextSchedule.fajr},
        {key: 'dhuhr', time: nextSchedule.dhuhr},
        {key: 'asr', time: nextSchedule.asr},
        {key: 'maghrib', time: nextSchedule.maghrib},
        {key: 'isha', time: nextSchedule.isha},
      ];

      const todayKey = `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
      for (const p of prayers) {
        if (!settings.enabledPrayers[p.key]) continue;
        const diffMs = now.getTime() - p.time.getTime();
        const triggerId = `${todayKey}:${p.key}`;
        // Trigger within a 0..15 second window after exact prayer minute starts, once per prayer/day
        if (diffMs >= 0 && diffMs < 15000 && lastTriggeredRef.current !== triggerId) {
          lastTriggeredRef.current = triggerId;
          startAdhan(p.key, false);
          break;
        }
      }
    };

    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [location, settings, startAdhan]);

  useEffect(() => {
    return () => {
      stopAdhan();
    };
  }, [stopAdhan]);

  return {
    schedule,
    activeAdhan,
    testAdhan: (prayerKey: ObligatoryPrayerKey = 'maghrib') => startAdhan(prayerKey, true),
    stopAdhan,
  };
}
