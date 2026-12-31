import type {User} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {AppLanguage} from '../types/quran';
import {
  firebaseAuth,
  firestoreDb,
  handleFirestoreError,
  isOwnerAdminUser,
  OperationType,
} from './firebaseClient';

export type AppEventType =
  | 'app_open'
  | 'app_install'
  | 'install_guide'
  | 'offline_download';

export interface AppEventRecord {
  id: string;
  visitorId: string;
  eventType: AppEventType;
  detail: string;
  deviceType: string;
  browser: string;
  isStandalone: boolean;
  locationLabel: string;
  timezone: string;
  language: AppLanguage;
  createdAtMs: number;
  userUid?: string;
  userEmail?: string;
  userDisplayName?: string;
}

export interface VisitorProfileRecord {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  visitorId: string;
  deviceType: string;
  browser: string;
  locationLabel: string;
  isInstalled: boolean;
  openCount: number;
  downloadCount: number;
  firstSeenAtMs: number;
  lastSeenAtMs: number;
}

export interface AggregatedDeviceVisitor {
  visitorId: string;
  displayName: string;
  email: string;
  deviceType: string;
  browser: string;
  locationLabel: string;
  timezone: string;
  isInstalled: boolean;
  openCount: number;
  downloadCount: number;
  lastEventDetail: string;
  lastSeenAtMs: number;
}

export interface OwnerAnalyticsSnapshot {
  totals: {
    totalEvents: number;
    totalOpens: number;
    totalInstalls: number;
    totalOfflineDownloads: number;
    totalSignedInUsers: number;
    uniqueDevicesInWindow: number;
  };
  events: AppEventRecord[];
  uniqueDevices: AggregatedDeviceVisitor[];
  signedInProfiles: VisitorProfileRecord[];
  fetchedAtMs: number;
}

const VISITOR_STORAGE_KEY = 'qhps_visitor_id_v1';
const OPEN_TRACKED_SESSION_KEY = 'qhps_open_tracked_v1';

function clampString(value: string, maxLen: number): string {
  const cleaned = value.trim();
  return cleaned.length <= maxLen ? cleaned : cleaned.slice(0, maxLen);
}

export function getOrCreateVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) {
      return existing;
    }
    const rand =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
        : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const nextId = `dev_${rand}`;
    window.localStorage.setItem(VISITOR_STORAGE_KEY, nextId);
    return nextId;
  } catch {
    return `dev_${Date.now().toString(36)}`;
  }
}

export function detectDeviceEnvironment(): {
  deviceType: string;
  browser: string;
  isStandalone: boolean;
  timezone: string;
} {
  if (typeof navigator === 'undefined') {
    return {
      deviceType: 'Lainnya',
      browser: 'Lainnya',
      isStandalone: false,
      timezone: 'UTC',
    };
  }

  const ua = navigator.userAgent || '';
  let deviceType = 'Lainnya';
  if (/Android/i.test(ua)) deviceType = 'Android';
  else if (/iPhone|iPad|iPod/i.test(ua)) deviceType = 'iPhone/iPad';
  else if (/Windows/i.test(ua)) deviceType = 'Windows';
  else if (/Macintosh|Mac OS X/i.test(ua)) deviceType = 'macOS';
  else if (/Linux/i.test(ua)) deviceType = 'Linux';

  let browser = 'Lainnya';
  if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/EdgA?|Edge/i.test(ua)) browser = 'Edge';
  else if (/OPR|Opera/i.test(ua)) browser = 'Opera';
  else if (/Firefox|FxiOS/i.test(ua)) browser = 'Firefox';
  else if (/Chrome|CriOS/i.test(ua)) browser = 'Chrome';
  else if (/Safari/i.test(ua)) browser = 'Safari';

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as unknown as {standalone?: boolean}).standalone === true);

  let timezone = 'Asia/Jakarta';
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
  } catch {
    timezone = 'Asia/Jakarta';
  }

  return {
    deviceType: clampString(deviceType, 40),
    browser: clampString(browser, 40),
    isStandalone: Boolean(isStandalone),
    timezone: clampString(timezone, 64),
  };
}

export async function syncSignedInVisitorProfile(
  user: User,
  options?: {
    locationLabel?: string;
    incrementOpen?: boolean;
    incrementDownload?: boolean;
    markInstalled?: boolean;
  },
): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  const env = detectDeviceEnvironment();
  const visitorId = getOrCreateVisitorId();
  const locationLabel = clampString(options?.locationLabel || 'Tidak disetel', 120);
  const isInstalled = Boolean(options?.markInstalled || env.isStandalone);
  const profilePath = `visitor_profiles/${user.uid}`;
  const ref = doc(firestoreDb, 'visitor_profiles', user.uid);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: clampString(user.uid, 128),
        displayName: clampString(user.displayName || 'Pengguna Google', 100),
        email: clampString(user.email, 160),
        photoURL: clampString(user.photoURL || '', 500),
        visitorId,
        deviceType: env.deviceType,
        browser: env.browser,
        locationLabel,
        isInstalled,
        openCount: options?.incrementOpen ? 1 : 0,
        downloadCount: options?.incrementDownload ? 1 : 0,
        firstSeenAt: serverTimestamp(),
        lastSeenAt: serverTimestamp(),
      });
    } else {
      const prevData = snap.data();
      await updateDoc(ref, {
        displayName: clampString(user.displayName || prevData.displayName || 'Pengguna Google', 100),
        photoURL: clampString(user.photoURL || prevData.photoURL || '', 500),
        visitorId,
        deviceType: env.deviceType,
        browser: env.browser,
        locationLabel,
        isInstalled: Boolean(prevData.isInstalled || isInstalled),
        openCount: options?.incrementOpen ? increment(1) : (prevData.openCount ?? 0),
        downloadCount: options?.incrementDownload ? increment(1) : (prevData.downloadCount ?? 0),
        lastSeenAt: serverTimestamp(),
      });
    }
  } catch (err) {
    // Log structured context without crashing the regular Qur'an reading experience
    try {
      handleFirestoreError(err, OperationType.WRITE, profilePath);
    } catch {
      // handled silently in background
    }
  }
}

export async function trackAppEvent(params: {
  eventType: AppEventType;
  detail: string;
  locationLabel?: string;
  language?: AppLanguage;
}): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;

  // Deduplicate app_open per browser tab session to protect Firestore write quota
  if (params.eventType === 'app_open') {
    try {
      if (window.sessionStorage.getItem(OPEN_TRACKED_SESSION_KEY) === '1') {
        return;
      }
      window.sessionStorage.setItem(OPEN_TRACKED_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
  }

  const env = detectDeviceEnvironment();
  const visitorId = getOrCreateVisitorId();
  const lang: AppLanguage =
    params.language === 'en' || params.language === 'ar' ? params.language : 'id';
  const currentUser = firebaseAuth.currentUser;

  const payload: Record<string, unknown> = {
    visitorId,
    eventType: params.eventType,
    detail: clampString(params.detail, 160),
    deviceType: env.deviceType,
    browser: env.browser,
    isStandalone: env.isStandalone || params.eventType === 'app_install',
    locationLabel: clampString(params.locationLabel || 'Tidak disetel', 120),
    timezone: env.timezone,
    language: lang,
    createdAt: serverTimestamp(),
  };

  if (currentUser && currentUser.emailVerified && currentUser.email) {
    payload.userUid = clampString(currentUser.uid, 128);
    payload.userEmail = clampString(currentUser.email, 160);
    if (currentUser.displayName) {
      payload.userDisplayName = clampString(currentUser.displayName, 100);
    }
  }

  try {
    await addDoc(collection(firestoreDb, 'app_events'), payload);
    if (currentUser && currentUser.emailVerified && currentUser.email) {
      await syncSignedInVisitorProfile(currentUser, {
        locationLabel: params.locationLabel,
        incrementOpen: params.eventType === 'app_open',
        incrementDownload:
          params.eventType === 'app_install' || params.eventType === 'offline_download',
        markInstalled: params.eventType === 'app_install' || env.isStandalone,
      });
    }
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, 'app_events');
    } catch {
      // Never block reading Qur'an if offline or quota-limited
    }
  }
}

function toEpochMs(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (val && typeof val === 'object' && 'seconds' in val) {
    const secs = Number((val as {seconds: unknown}).seconds);
    if (Number.isFinite(secs)) return secs * 1000;
  }
  return Date.now();
}

/**
 * Owner-only analytics reader. Enforced both in UI and strictly by Firestore security rules.
 * Uses getCountFromServer for exact lifetime counts and bounded limit() queries for quota safety.
 */
export async function fetchOwnerAnalytics(maxEvents = 250): Promise<OwnerAnalyticsSnapshot> {
  const user = firebaseAuth.currentUser;
  if (!isOwnerAdminUser(user)) {
    throw new Error('Akses ditolak: hanya pemilik aplikasi yang dapat melihat data ini.');
  }

  const eventsRef = collection(firestoreDb, 'app_events');
  const profilesRef = collection(firestoreDb, 'visitor_profiles');

  let totalEvents = 0;
  let totalOpens = 0;
  let totalInstalls = 0;
  let totalOfflineDownloads = 0;
  let totalSignedInUsers = 0;
  const events: AppEventRecord[] = [];
  const signedInProfiles: VisitorProfileRecord[] = [];

  try {
    const [
      allCountSnap,
      openCountSnap,
      installCountSnap,
      downloadCountSnap,
      profilesCountSnap,
      eventsSnap,
      profilesSnap,
    ] = await Promise.all([
      getCountFromServer(eventsRef),
      getCountFromServer(query(eventsRef, where('eventType', '==', 'app_open'))),
      getCountFromServer(query(eventsRef, where('eventType', '==', 'app_install'))),
      getCountFromServer(query(eventsRef, where('eventType', '==', 'offline_download'))),
      getCountFromServer(profilesRef),
      getDocs(query(eventsRef, orderBy('createdAt', 'desc'), limit(maxEvents))),
      getDocs(query(profilesRef, orderBy('lastSeenAt', 'desc'), limit(100))),
    ]);

    totalEvents = allCountSnap.data().count;
    totalOpens = openCountSnap.data().count;
    totalInstalls = installCountSnap.data().count;
    totalOfflineDownloads = downloadCountSnap.data().count;
    totalSignedInUsers = profilesCountSnap.data().count;

    eventsSnap.forEach((docSnap) => {
      const d = docSnap.data();
      events.push({
        id: docSnap.id,
        visitorId: String(d.visitorId || ''),
        eventType: (d.eventType as AppEventType) || 'app_open',
        detail: String(d.detail || ''),
        deviceType: String(d.deviceType || 'Lainnya'),
        browser: String(d.browser || 'Lainnya'),
        isStandalone: Boolean(d.isStandalone),
        locationLabel: String(d.locationLabel || 'Tidak disetel'),
        timezone: String(d.timezone || ''),
        language: (d.language as AppLanguage) || 'id',
        createdAtMs: toEpochMs(d.createdAt),
        userUid: typeof d.userUid === 'string' ? d.userUid : undefined,
        userEmail: typeof d.userEmail === 'string' ? d.userEmail : undefined,
        userDisplayName: typeof d.userDisplayName === 'string' ? d.userDisplayName : undefined,
      });
    });

    profilesSnap.forEach((docSnap) => {
      const d = docSnap.data();
      signedInProfiles.push({
        uid: String(d.uid || docSnap.id),
        displayName: String(d.displayName || 'Pengguna Google'),
        email: String(d.email || ''),
        photoURL: String(d.photoURL || ''),
        visitorId: String(d.visitorId || ''),
        deviceType: String(d.deviceType || 'Lainnya'),
        browser: String(d.browser || 'Lainnya'),
        locationLabel: String(d.locationLabel || 'Tidak disetel'),
        isInstalled: Boolean(d.isInstalled),
        openCount: Number(d.openCount || 0),
        downloadCount: Number(d.downloadCount || 0),
        firstSeenAtMs: toEpochMs(d.firstSeenAt),
        lastSeenAtMs: toEpochMs(d.lastSeenAt),
      });
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'app_events');
  }

  // Group events by visitorId to show unique devices & people
  const deviceMap = new Map<string, AggregatedDeviceVisitor>();
  for (const ev of events) {
    const existing = deviceMap.get(ev.visitorId);
    const isDownload =
      ev.eventType === 'app_install' || ev.eventType === 'offline_download';
    const isOpen = ev.eventType === 'app_open';
    const shortId = ev.visitorId.replace(/^dev_/, '').slice(0, 6).toUpperCase();

    if (!existing) {
      deviceMap.set(ev.visitorId, {
        visitorId: ev.visitorId,
        displayName: ev.userDisplayName || `Pengunjung #${shortId}`,
        email: ev.userEmail || '',
        deviceType: ev.deviceType,
        browser: ev.browser,
        locationLabel: ev.locationLabel,
        timezone: ev.timezone,
        isInstalled: ev.isStandalone || ev.eventType === 'app_install',
        openCount: isOpen ? 1 : 0,
        downloadCount: isDownload ? 1 : 0,
        lastEventDetail: ev.detail,
        lastSeenAtMs: ev.createdAtMs,
      });
    } else {
      if (ev.userDisplayName && existing.displayName.startsWith('Pengunjung #')) {
        existing.displayName = ev.userDisplayName;
      }
      if (ev.userEmail && !existing.email) {
        existing.email = ev.userEmail;
      }
      if (ev.locationLabel && ev.locationLabel !== 'Tidak disetel' && existing.locationLabel === 'Tidak disetel') {
        existing.locationLabel = ev.locationLabel;
      }
      if (ev.isStandalone || ev.eventType === 'app_install') {
        existing.isInstalled = true;
      }
      if (isOpen) existing.openCount += 1;
      if (isDownload) existing.downloadCount += 1;
      if (ev.createdAtMs > existing.lastSeenAtMs) {
        existing.lastSeenAtMs = ev.createdAtMs;
        existing.lastEventDetail = ev.detail;
      }
    }
  }

  const uniqueDevices = Array.from(deviceMap.values()).sort(
    (a, b) => b.lastSeenAtMs - a.lastSeenAtMs,
  );

  return {
    totals: {
      totalEvents,
      totalOpens,
      totalInstalls,
      totalOfflineDownloads,
      totalSignedInUsers,
      uniqueDevicesInWindow: uniqueDevices.length,
    },
    events,
    uniqueDevices,
    signedInProfiles,
    fetchedAtMs: Date.now(),
  };
}

export async function deleteAppEventAsOwner(eventId: string): Promise<void> {
  if (!isOwnerAdminUser(firebaseAuth.currentUser)) {
    throw new Error('Akses ditolak.');
  }
  const targetPath = `app_events/${eventId}`;
  try {
    await deleteDoc(doc(firestoreDb, 'app_events', eventId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, targetPath);
  }
}
