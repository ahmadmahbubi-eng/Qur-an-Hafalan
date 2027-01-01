import {useCallback, useEffect, useState} from 'react';
import type {ScreenOrientationMode} from '../types/quran';

export type PhysicalOrientation = 'portrait' | 'landscape';
export type SimulatedOrientationStage = 'none' | 'to-landscape' | 'to-portrait' | 'desktop-portrait';

interface ScreenOrientationApiLike {
  type?: string;
  lock?: (orientation: string) => Promise<void>;
  unlock?: () => void;
  addEventListener?: (type: string, listener: EventListener) => void;
  removeEventListener?: (type: string, listener: EventListener) => void;
}

function getScreenOrientationApi(): ScreenOrientationApiLike | null {
  if (typeof window === 'undefined') return null;
  const scr = window.screen as Screen & {orientation?: ScreenOrientationApiLike};
  return scr?.orientation ?? null;
}

function detectPhysicalOrientation(): PhysicalOrientation {
  if (typeof window === 'undefined') return 'portrait';
  const api = getScreenOrientationApi();
  if (api?.type) {
    if (api.type.startsWith('landscape')) return 'landscape';
    if (api.type.startsWith('portrait')) return 'portrait';
  }
  if (window.matchMedia && window.matchMedia('(orientation: landscape)').matches) {
    return 'landscape';
  }
  return window.innerWidth > window.innerHeight ? 'landscape' : 'portrait';
}

function isHandheldViewport(): boolean {
  if (typeof window === 'undefined') return false;
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  return shortSide < 768 || coarsePointer;
}

async function tryNativeOrientationLock(mode: ScreenOrientationMode): Promise<boolean> {
  const api = getScreenOrientationApi();
  if (!api) return false;

  if (mode === 'auto') {
    try {
      api.unlock?.();
      return true;
    } catch {
      return false;
    }
  }

  if (typeof api.lock !== 'function') return false;
  const candidates =
    mode === 'landscape'
      ? ['landscape-primary', 'landscape']
      : ['portrait-primary', 'portrait'];

  for (const target of candidates) {
    try {
      await api.lock(target);
      return true;
    } catch {
      // Try next lock candidate or fall back cleanly to visual rotation stage
    }
  }
  return false;
}

export interface UseScreenOrientationResult {
  mode: ScreenOrientationMode;
  physicalOrientation: PhysicalOrientation;
  effectiveOrientation: PhysicalOrientation;
  simulatedStage: SimulatedOrientationStage;
  nativeLockActive: boolean;
  applyOrientation: (nextMode: ScreenOrientationMode) => Promise<void>;
}

export function useScreenOrientation(mode: ScreenOrientationMode): UseScreenOrientationResult {
  const [physicalOrientation, setPhysicalOrientation] = useState<PhysicalOrientation>(
    detectPhysicalOrientation,
  );
  const [handheld, setHandheld] = useState<boolean>(isHandheldViewport);
  const [nativeLockActive, setNativeLockActive] = useState<boolean>(false);

  // Continuously track real device/window rotation (auto-rotate, split-screen, browser resize)
  useEffect(() => {
    const syncMetrics = () => {
      setPhysicalOrientation(detectPhysicalOrientation());
      setHandheld(isHandheldViewport());
    };

    syncMetrics();

    const mql = window.matchMedia?.('(orientation: landscape)');
    const api = getScreenOrientationApi();

    window.addEventListener('resize', syncMetrics, {passive: true});
    window.addEventListener('orientationchange', syncMetrics, {passive: true});
    mql?.addEventListener?.('change', syncMetrics);
    api?.addEventListener?.('change', syncMetrics);

    return () => {
      window.removeEventListener('resize', syncMetrics);
      window.removeEventListener('orientationchange', syncMetrics);
      mql?.removeEventListener?.('change', syncMetrics);
      api?.removeEventListener?.('change', syncMetrics);
    };
  }, []);

  // Re-apply native orientation lock/unlock when persisted preference changes or loads
  useEffect(() => {
    let cancelled = false;
    void tryNativeOrientationLock(mode).then((ok) => {
      if (cancelled) return;
      setNativeLockActive(mode !== 'auto' && ok);
      setPhysicalOrientation(detectPhysicalOrientation());
    });
    return () => {
      cancelled = true;
    };
  }, [mode]);

  // Direct handler called inside click/tap gestures so mobile browsers allow native screen.orientation.lock()
  const applyOrientation = useCallback(async (nextMode: ScreenOrientationMode) => {
    const ok = await tryNativeOrientationLock(nextMode);
    setNativeLockActive(nextMode !== 'auto' && ok);
    setPhysicalOrientation(detectPhysicalOrientation());
    setHandheld(isHandheldViewport());
  }, []);

  // Compute whether CSS fallback rotation or desktop portrait frame is needed
  let simulatedStage: SimulatedOrientationStage = 'none';
  if (mode !== 'auto' && !nativeLockActive) {
    if (mode === 'landscape' && physicalOrientation === 'portrait') {
      simulatedStage = 'to-landscape';
    } else if (mode === 'portrait' && physicalOrientation === 'landscape') {
      simulatedStage = handheld ? 'to-portrait' : 'desktop-portrait';
    }
  }

  const effectiveOrientation: PhysicalOrientation =
    mode === 'auto' ? physicalOrientation : mode;

  // Sync document root helper classes cleanly (lock outer scroll only when simulated stage is active)
  useEffect(() => {
    const root = document.documentElement;
    const isSimulatedActive = simulatedStage !== 'none';
    root.classList.toggle('orientation-simulated-active', isSimulatedActive);
    root.dataset.orientationMode = mode;
    root.dataset.effectiveOrientation = effectiveOrientation;
    return () => {
      root.classList.remove('orientation-simulated-active');
      delete root.dataset.orientationMode;
      delete root.dataset.effectiveOrientation;
    };
  }, [mode, effectiveOrientation, simulatedStage]);

  return {
    mode,
    physicalOrientation,
    effectiveOrientation,
    simulatedStage,
    nativeLockActive,
    applyOrientation,
  };
}
