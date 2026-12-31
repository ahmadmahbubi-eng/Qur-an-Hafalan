import {registerSW} from 'virtual:pwa-register';

const RELOAD_GUARD_KEY = 'qhps_last_auto_reload_at';
const MIN_RELOAD_INTERVAL_MS = 30_000;
const MIN_CHECK_INTERVAL_MS = 25_000;
const PERIODIC_CHECK_MS = 3 * 60 * 1000; // Check every 3 minutes while open & online

let initialized = false;
let reloading = false;
let lastCheckAt = 0;

function canSafelyReload(): boolean {
  if (reloading) return false;
  try {
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
    if (last > 0 && Date.now() - last < MIN_RELOAD_INTERVAL_MS) {
      return false;
    }
  } catch {
    // Ignore storage restriction in private browsing
  }
  return true;
}

function triggerSilentReload(): void {
  if (!canSafelyReload()) return;
  reloading = true;
  try {
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {
    // Ignore storage restriction
  }
  window.location.reload();
}

async function clearStaleShellCaches(): Promise<void> {
  if (typeof caches === 'undefined') return;
  try {
    const keys = await caches.keys();
    await Promise.all(
      keys
        .filter((k) => k.includes('workbox-precache') || k.includes('precache'))
        .map((k) => caches.delete(k)),
    );
  } catch {
    // Best-effort cleanup only; never touches IndexedDB user data
  }
}

/**
 * Registers the PWA Service Worker with silent, zero-prompt automatic updates.
 * Whenever a new version is published (AI Studio Publish, Cloud Run, GitHub Pages, etc.),
 * every installed Android & iOS PWA automatically activates the new Service Worker
 * and refreshes seamlessly without asking the user for permission.
 *
 * All user data stored in IndexedDB (hafalan, bookmarks, preferences, offline audio/tafsir)
 * remains 100% preserved across automatic updates.
 */
export function initPwaAutoUpdate(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const isDev = import.meta.env.DEV;
  const currentBuildId = typeof __APP_BUILD_ID__ !== 'undefined' ? __APP_BUILD_ID__ : 'dev';
  let swRegistration: ServiceWorkerRegistration | undefined;

  // Track whether a controller was already active at startup so we only reload
  // on genuine updates (replacing an older SW), never on very first install.
  const hadControllerAtBoot = Boolean('serviceWorker' in navigator && navigator.serviceWorker.controller);

  const updateSW = registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      swRegistration = registration;
      if (!isDev && registration) {
        // Check shortly after boot so initial render stays instant
        window.setTimeout(() => {
          void checkForUpdate(true);
        }, 3000);
      }
    },
    onNeedRefresh() {
      if (!isDev) {
        void updateSW(true);
      }
    },
  });

  // Never auto-reload during local AI Studio dev preview
  if (isDev) return;

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadControllerAtBoot) {
        triggerSilentReload();
      }
    });
  }

  async function checkVersionManifest(): Promise<boolean> {
    if (!currentBuildId || currentBuildId === 'dev') return false;
    try {
      const res = await fetch(`/version.json?t=${Date.now()}`, {
        cache: 'no-store',
        headers: {'Cache-Control': 'no-cache'},
      });
      if (!res.ok) return false;
      const data = (await res.json()) as {buildId?: string};
      return Boolean(data.buildId && data.buildId !== 'dev' && data.buildId !== currentBuildId);
    } catch {
      return false;
    }
  }

  async function checkForUpdate(force = false): Promise<void> {
    if (!navigator.onLine || reloading) return;
    const now = Date.now();
    if (!force && now - lastCheckAt < MIN_CHECK_INTERVAL_MS) return;
    lastCheckAt = now;

    try {
      // 1. Ask browser to check sw.js immediately
      if (swRegistration) {
        await swRegistration.update().catch(() => {});
        if (swRegistration.waiting) {
          swRegistration.waiting.postMessage({type: 'SKIP_WAITING'});
          return;
        }
      }

      // 2. Cross-check uncached /version.json (critical for iOS Safari Home Screen PWAs)
      const hasNewerBuild = await checkVersionManifest();
      if (!hasNewerBuild) return;

      if (swRegistration) {
        await swRegistration.update().catch(() => {});
        if (swRegistration.waiting) {
          swRegistration.waiting.postMessage({type: 'SKIP_WAITING'});
        }
        // Give the new SW a brief window to activate and trigger controllerchange;
        // if it hasn't reloaded after 3.5s (e.g. aggressive iOS cache), force clean shell reload.
        window.setTimeout(async () => {
          if (!reloading && canSafelyReload()) {
            await clearStaleShellCaches();
            triggerSilentReload();
          }
        }, 3500);
      } else {
        await clearStaleShellCaches();
        triggerSilentReload();
      }
    } catch {
      // Offline or transient network error — keep running smoothly from cache
    }
  }

  // Re-check silently whenever the user returns to the installed app on their phone
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkForUpdate();
    }
  });

  window.addEventListener('focus', () => {
    void checkForUpdate();
  });

  window.addEventListener('pageshow', (e) => {
    if (e.persisted) {
      void checkForUpdate(true);
    }
  });

  window.addEventListener('online', () => {
    void checkForUpdate(true);
  });

  window.setInterval(() => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      void checkForUpdate();
    }
  }, PERIODIC_CHECK_MS);
}
