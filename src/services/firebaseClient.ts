import {initializeApp} from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {doc, getDocFromServer, getFirestore} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const OWNER_ADMIN_EMAIL = 'ahmadmahbubi@gmail.com';
export const FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const FIREBASE_AUTH_SETTINGS_URL = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;
export const OWNER_REDIRECT_PENDING_KEY = 'qhps_owner_redirect_pending_v1';

const app = initializeApp(firebaseConfig);
export const firestoreDb = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const firebaseAuth = getAuth(app);

// Persist owner session across reloads & PWA launches where supported
void setPersistence(firebaseAuth, browserLocalPersistence).catch(() => {});

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

export function isOwnerAdminUser(user: User | null | undefined): boolean {
  return Boolean(
    user &&
      user.email &&
      user.emailVerified &&
      user.email.toLowerCase() === OWNER_ADMIN_EMAIL,
  );
}

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface GoogleAuthErrorDiagnosis {
  code: string;
  message: string;
  currentHost: string;
  isUnauthorizedDomain: boolean;
  isPopupIssue: boolean;
  isInIframe: boolean;
  canOfferRedirect: boolean;
}

export function extractFirebaseErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = String((error as {code?: unknown}).code || '').trim();
    if (code) return code;
  }
  const msg = error instanceof Error ? error.message : String(error || '');
  const match = msg.match(/auth\/[a-z0-9-]+/i);
  return match ? match[0].toLowerCase() : 'auth/unknown';
}

export function diagnoseGoogleAuthError(error: unknown): GoogleAuthErrorDiagnosis {
  const code = extractFirebaseErrorCode(error);
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : '';
  const inIframe = isRunningInIframe();

  if (code === 'auth/unauthorized-domain') {
    return {
      code,
      message: `Domain "${currentHost}" belum terdaftar di Authorized Domains Firebase Authentication sehingga login Google ditolak otomatis oleh server.`,
      currentHost,
      isUnauthorizedDomain: true,
      isPopupIssue: false,
      isInIframe: inIframe,
      canOfferRedirect: false,
    };
  }

  if (code === 'auth/popup-closed-by-user') {
    return {
      code,
      message: 'Jendela login Google ditutup sebelum proses masuk selesai. Silakan klik tombol masuk lagi.',
      currentHost,
      isUnauthorizedDomain: false,
      isPopupIssue: false,
      isInIframe: inIframe,
      canOfferRedirect: !inIframe,
    };
  }

  if (code === 'auth/cancelled-popup-request') {
    return {
      code,
      message: 'Permintaan login sebelumnya dibatalkan karena tombol ditekan berulang. Silakan coba klik sekali lagi.',
      currentHost,
      isUnauthorizedDomain: false,
      isPopupIssue: true,
      isInIframe: inIframe,
      canOfferRedirect: !inIframe,
    };
  }

  if (
    code === 'auth/popup-blocked' ||
    code === 'auth/operation-not-supported-in-this-environment'
  ) {
    return {
      code,
      message: inIframe
        ? 'Browser memblokir jendela pop-up Google di dalam tampilan preview/iframe. Buka aplikasi di tab baru lalu coba login kembali.'
        : 'Browser memblokir jendela pop-up Google. Izinkan pop-up atau gunakan tombol "Masuk Lewat Halaman Penuh" di bawah.',
      currentHost,
      isUnauthorizedDomain: false,
      isPopupIssue: true,
      isInIframe: inIframe,
      canOfferRedirect: !inIframe,
    };
  }

  if (code === 'auth/network-request-failed') {
    return {
      code,
      message: 'Koneksi internet terputus saat menghubungi server login Google. Pastikan perangkat terhubung ke internet lalu coba lagi.',
      currentHost,
      isUnauthorizedDomain: false,
      isPopupIssue: false,
      isInIframe: inIframe,
      canOfferRedirect: false,
    };
  }

  if (code === 'auth/internal-error' || code === 'auth/web-storage-unsupported') {
    return {
      code,
      message: inIframe
        ? 'Browser (seperti Safari) membatasi cookie pihak ketiga di dalam iframe. Buka aplikasi di tab baru untuk masuk dengan Akun Google.'
        : 'Penyimpanan sesi browser dibatasi (misalnya mode privat/blokir cookie). Gunakan browser normal atau izinkan cookie lalu coba lagi.',
      currentHost,
      isUnauthorizedDomain: false,
      isPopupIssue: true,
      isInIframe: inIframe,
      canOfferRedirect: !inIframe,
    };
  }

  return {
    code,
    message: inIframe
      ? 'Gagal masuk dengan Google dari tampilan preview. Coba izinkan pop-up atau buka aplikasi di tab baru.'
      : 'Gagal masuk dengan Google. Izinkan pop-up atau coba masuk lewat halaman penuh di bawah.',
    currentHost,
    isUnauthorizedDomain: false,
    isPopupIssue: true,
    isInIframe: inIframe,
    canOfferRedirect: !inIframe,
  };
}

export async function signInWithGooglePopup(): Promise<User> {
  const result = await signInWithPopup(firebaseAuth, googleProvider);
  return result.user;
}

export async function signInWithGoogleRedirect(): Promise<void> {
  try {
    window.sessionStorage.setItem(OWNER_REDIRECT_PENDING_KEY, '1');
  } catch {
    // ignore storage limits
  }
  await signInWithRedirect(firebaseAuth, googleProvider);
}

export async function resolveGoogleRedirectResult(): Promise<User | null> {
  try {
    const result = await getRedirectResult(firebaseAuth);
    return result?.user ?? null;
  } finally {
    try {
      window.sessionStorage.removeItem(OWNER_REDIRECT_PENDING_KEY);
    } catch {
      // ignore
    }
  }
}

export async function signOutFirebase(): Promise<void> {
  await signOut(firebaseAuth);
}

// Validate Firestore connection on app startup without blocking offline usage
async function testConnection(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return;
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
