import React, {Component, useCallback, useEffect, useMemo, useState} from 'react';
import {onAuthStateChanged, type User} from 'firebase/auth';
import {
  Activity,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Globe,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import {
  diagnoseGoogleAuthError,
  FIREBASE_AUTH_SETTINGS_URL,
  firebaseAuth,
  type GoogleAuthErrorDiagnosis,
  isOwnerAdminUser,
  isRunningInIframe,
  OWNER_ADMIN_EMAIL,
  resolveGoogleRedirectResult,
  signInWithGooglePopup,
  signInWithGoogleRedirect,
  signOutFirebase,
} from '../services/firebaseClient';
import {
  type AppEventType,
  deleteAppEventAsOwner,
  fetchOwnerAnalytics,
  type OwnerAnalyticsSnapshot,
  syncSignedInVisitorProfile,
} from '../services/usageTracker';

// React ErrorBoundary required to catch Firestore permission/runtime errors gracefully
class AnalyticsErrorBoundary extends Component<
  {children: React.ReactNode},
  {hasError: boolean; message: string}
> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = {hasError: false, message: ''};
  }

  static getDerivedStateFromError(error: unknown) {
    return {
      hasError: true,
      message: error instanceof Error ? error.message : 'Terjadi kendala memuat data.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50/70 dark:bg-red-950/30 p-6 text-center space-y-3">
          <ShieldAlert className="w-8 h-8 text-red-700 dark:text-red-400 mx-auto" />
          <p className="text-sm font-semibold text-red-900 dark:text-red-200">
            Gagal memuat panel statistik pemilik
          </p>
          <p className="text-xs text-red-700 dark:text-red-300 max-w-md mx-auto break-words">
            {this.state.message}
          </p>
          <button
            type="button"
            onClick={() => this.setState({hasError: false, message: ''})}
            className="min-h-[40px] px-4 rounded-xl bg-emerald-800 text-white text-xs font-semibold"
          >
            Coba Muat Ulang
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

function formatDateTimeID(ms: number): string {
  try {
    return new Intl.DateTimeFormat('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function eventTypeBadge(type: AppEventType): {label: string; cls: string} {
  switch (type) {
    case 'app_install':
      return {
        label: 'Instal / Download Aplikasi',
        cls: 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-300 border-emerald-300/70 dark:border-emerald-800',
      };
    case 'offline_download':
      return {
        label: 'Unduh Paket Offline',
        cls: 'bg-amber-100 text-amber-900 dark:bg-amber-950/70 dark:text-amber-300 border-amber-300/70 dark:border-amber-800',
      };
    case 'install_guide':
      return {
        label: 'Lihat Panduan Instal',
        cls: 'bg-sky-100 text-sky-900 dark:bg-sky-950/70 dark:text-sky-300 border-sky-300/70 dark:border-sky-800',
      };
    default:
      return {
        label: 'Membuka Aplikasi',
        cls: 'bg-stone-100 text-stone-800 dark:bg-stone-800 dark:text-stone-200 border-stone-300/70 dark:border-stone-700',
      };
  }
}

const OwnerAnalyticsInner: React.FC<{locationLabel?: string}> = ({locationLabel}) => {
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authDiagnosis, setAuthDiagnosis] = useState<GoogleAuthErrorDiagnosis | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);
  const inIframe = useMemo(() => isRunningInIframe(), []);

  const [snapshot, setSnapshot] = useState<OwnerAnalyticsSnapshot | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<'devices' | 'events' | 'users'>('devices');
  const [typeFilter, setTypeFilter] = useState<'all' | AppEventType>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(firebaseAuth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
    });
    // Complete pending redirect sign-in if returning from Google full-page login
    void resolveGoogleRedirectResult()
      .then((redirectUser) => {
        if (redirectUser && redirectUser.email && redirectUser.emailVerified) {
          void syncSignedInVisitorProfile(redirectUser, {locationLabel});
        }
      })
      .catch((err) => {
        setAuthDiagnosis(diagnoseGoogleAuthError(err));
      });
    return unsub;
  }, [locationLabel]);

  const isOwner = isOwnerAdminUser(currentUser);

  const loadAnalytics = useCallback(async () => {
    if (!isOwnerAdminUser(firebaseAuth.currentUser)) return;
    setLoadingData(true);
    setDataError(null);
    try {
      const res = await fetchOwnerAnalytics(250);
      setSnapshot(res);
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : 'Gagal mengambil data statistik dari server.',
      );
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    if (authReady && isOwner) {
      void loadAnalytics();
    } else if (authReady && !isOwner) {
      setSnapshot(null);
    }
  }, [authReady, isOwner, loadAnalytics]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthDiagnosis(null);
    try {
      const user = await signInWithGooglePopup();
      if (user.email && user.emailVerified) {
        void syncSignedInVisitorProfile(user, {locationLabel});
      }
    } catch (err) {
      const diag = diagnoseGoogleAuthError(err);
      // Outside iframes (e.g. installed PWA or mobile browser tab), automatically fall back to
      // full-page redirect login when popups are blocked or unsupported.
      if (
        !diag.isInIframe &&
        (diag.code === 'auth/popup-blocked' ||
          diag.code === 'auth/operation-not-supported-in-this-environment')
      ) {
        try {
          await signInWithGoogleRedirect();
          return;
        } catch (redirectErr) {
          setAuthDiagnosis(diagnoseGoogleAuthError(redirectErr));
          return;
        }
      }
      setAuthDiagnosis(diag);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignInRedirect = async () => {
    setAuthLoading(true);
    setAuthDiagnosis(null);
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setAuthDiagnosis(diagnoseGoogleAuthError(err));
      setAuthLoading(false);
    }
  };

  const handleCopyHost = async (host: string) => {
    try {
      await navigator.clipboard.writeText(host);
      setCopiedHost(true);
      window.setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const directOwnerTabUrl = useMemo(() => {
    if (typeof window === 'undefined') return '#admin';
    try {
      const u = new URL(window.location.href);
      u.hash = 'admin';
      return u.toString();
    } catch {
      return '#admin';
    }
  }, []);

  const handleSignOut = async () => {
    await signOutFirebase();
    setSnapshot(null);
  };

  const handleDeleteEvent = async (eventId: string) => {
    setDeletingId(eventId);
    try {
      await deleteAppEventAsOwner(eventId);
      await loadAnalytics();
    } catch (err) {
      setDataError(err instanceof Error ? err.message : 'Gagal menghapus catatan.');
    } finally {
      setDeletingId(null);
    }
  };

  const filteredDevices = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return snapshot.uniqueDevices;
    return snapshot.uniqueDevices.filter((d) =>
      [d.displayName, d.email, d.deviceType, d.browser, d.locationLabel, d.timezone, d.visitorId]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [snapshot, searchQuery]);

  const filteredEvents = useMemo(() => {
    if (!snapshot) return [];
    const q = searchQuery.trim().toLowerCase();
    return snapshot.events.filter((ev) => {
      if (typeFilter !== 'all' && ev.eventType !== typeFilter) return false;
      if (!q) return true;
      return [
        ev.userDisplayName || '',
        ev.userEmail || '',
        ev.visitorId,
        ev.deviceType,
        ev.browser,
        ev.locationLabel,
        ev.detail,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [snapshot, typeFilter, searchQuery]);

  const handleExportCsv = () => {
    if (!snapshot) return;
    const header = [
      'Waktu',
      'Jenis Aktivitas',
      'Detail',
      'Nama Pengguna',
      'Email',
      'ID Perangkat',
      'Perangkat',
      'Browser',
      'Status PWA',
      'Wilayah',
      'Zona Waktu',
    ];
    const rows = snapshot.events.map((ev) => [
      new Date(ev.createdAtMs).toISOString(),
      ev.eventType,
      ev.detail,
      ev.userDisplayName || '',
      ev.userEmail || '',
      ev.visitorId,
      ev.deviceType,
      ev.browser,
      ev.isStandalone ? 'Terinstal PWA' : 'Browser Web',
      ev.locationLabel,
      ev.timezone,
    ]);
    const csv = [header, ...rows]
      .map((cols) => cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `statistik-pengunjung-qhps-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authReady) {
    return (
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-10 flex items-center justify-center gap-2 text-xs text-stone-500">
        <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
        <span>Memeriksa status otorisasi pemilik...</span>
      </div>
    );
  }

  // GATE 1: Not signed in at all
  if (!currentUser) {
    return (
      <section className="rounded-3xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-8 text-center space-y-5 max-w-xl mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800/70 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6 text-emerald-800 dark:text-emerald-400" />
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
            Area Khusus Pemilik Aplikasi
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            Halaman statistik pengunjung, perangkat yang membuka aplikasi, dan riwayat
            instalasi/unduhan dikunci ketat oleh aturan keamanan server.{' '}
            <strong>Hanya akun Google pemilik aplikasi</strong> yang dapat membuka data ini.
          </p>
        </div>

        {authDiagnosis && (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-left space-y-2.5 text-xs text-red-900 dark:text-red-200">
            <div className="space-y-1">
              <p className="font-medium leading-relaxed">{authDiagnosis.message}</p>
              <p className="text-[11px] font-mono-num text-red-700/80 dark:text-red-300/80">
                Kode: {authDiagnosis.code}
                {authDiagnosis.currentHost ? ` · Domain: ${authDiagnosis.currentHost}` : ''}
              </p>
            </div>

            {authDiagnosis.isUnauthorizedDomain && authDiagnosis.currentHost && (
              <div className="rounded-lg border border-red-200/90 dark:border-red-800/80 bg-white/80 dark:bg-stone-900/70 p-3 space-y-2 text-[11px] text-stone-700 dark:text-stone-300">
                <p className="font-semibold text-stone-900 dark:text-stone-100">
                  Cara Mengaktifkan Login di Domain Ini (1 Menit):
                </p>
                <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                  <li>Salin nama domain di bawah ini.</li>
                  <li>
                    Buka <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>, lalu klik <strong>Add domain</strong>.
                  </li>
                  <li>Tempel domain lalu simpan, kemudian muat ulang halaman ini.</li>
                </ol>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <code className="px-2 py-1 rounded bg-stone-100 dark:bg-stone-800 text-stone-900 dark:text-stone-100 font-mono-num text-[11px] break-all">
                    {authDiagnosis.currentHost}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyHost(authDiagnosis.currentHost)}
                    className="min-h-[32px] px-2.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-800 text-stone-800 dark:text-stone-100 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-stone-50 dark:hover:bg-stone-700"
                  >
                    {copiedHost ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedHost ? 'Tersalin' : 'Salin Domain'}</span>
                  </button>
                  <a
                    href={FIREBASE_AUTH_SETTINGS_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[32px] px-2.5 rounded-lg bg-emerald-800 hover:bg-emerald-900 text-white text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <span>Buka Firebase Console</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            disabled={authLoading}
            onClick={() => void handleSignIn()}
            className="min-h-[46px] px-6 rounded-xl bg-emerald-800 text-white text-sm font-semibold hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 inline-flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {authLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogIn className="w-4 h-4" />}
            <span>Masuk dengan Akun Google Pemilik</span>
          </button>

          {inIframe ? (
            <a
              href={directOwnerTabUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[38px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Buka di Tab Baru untuk Login</span>
            </a>
          ) : (
            <button
              type="button"
              disabled={authLoading}
              onClick={() => void handleSignInRedirect()}
              className="min-h-[38px] px-4 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Masuk Lewat Halaman Penuh (Jika Pop-up Diblokir)</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  // GATE 2: Signed in, but NOT the owner email -> strictly blocked!
  if (!isOwner) {
    return (
      <section className="rounded-3xl border border-red-200 dark:border-red-900/70 bg-white dark:bg-[#131C19] p-8 text-center space-y-4 max-w-xl mx-auto">
        <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6 text-red-700 dark:text-red-400" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-red-900 dark:text-red-200">
            Akses Ditolak — Bukan Akun Pemilik
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            Anda masuk sebagai <strong className="text-stone-900 dark:text-stone-100">{currentUser.email}</strong>.
            Data siapa saja yang membuka dan mengunduh aplikasi hanya dapat diakses oleh pemilik resmi{' '}
            <strong>QUR&apos;AN HAFALAN PARA SAHABAT</strong>.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSignOut()}
          className="min-h-[42px] px-5 rounded-xl border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 inline-flex items-center gap-2"
        >
          <LogOut className="w-4 h-4" />
          <span>Keluar Akun</span>
        </button>
      </section>
    );
  }

  // GATE 3: Verified Owner Dashboard (ahmadmahbubi@gmail.com)
  return (
    <div className="space-y-6">
      {/* Owner Header Bar */}
      <section className="rounded-3xl border border-emerald-700/40 bg-emerald-950 text-emerald-50 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
            <ShieldCheck className="w-4 h-4" />
            <span>Terverifikasi Sebagai Pemilik Aplikasi · {OWNER_ADMIN_EMAIL}</span>
          </div>
          <h2 className="text-xl font-bold text-white">
            Dasbor Pemantau Pengunjung &amp; Unduhan
          </h2>
          <p className="text-xs text-emerald-200/90">
            Hanya Anda yang dapat melihat data ini. Pengguna lain ditolak otomatis oleh aturan keamanan Firestore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={loadingData}
            onClick={() => void loadAnalytics()}
            className="min-h-[40px] px-3.5 rounded-xl bg-emerald-800 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
          <button
            type="button"
            disabled={!snapshot || snapshot.events.length === 0}
            onClick={handleExportCsv}
            className="min-h-[40px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Ekspor CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="min-h-[40px] px-3.5 rounded-xl border border-emerald-700 hover:bg-emerald-900 text-emerald-100 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Keluar</span>
          </button>
        </div>
      </section>

      {dataError && (
        <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-xs text-red-800 dark:text-red-200">
          {dataError}
        </div>
      )}

      {/* KPI Metrics Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Total Membuka Aplikasi</span>
            <Activity className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono-num text-stone-900 dark:text-stone-100">
            {snapshot ? snapshot.totals.totalOpens.toLocaleString('id-ID') : '—'}
          </div>
          <p className="text-[11px] text-stone-500">Sesi kunjungan tercatat</p>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Perangkat Unik</span>
            <Smartphone className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono-num text-stone-900 dark:text-stone-100">
            {snapshot ? snapshot.totals.uniqueDevicesInWindow.toLocaleString('id-ID') : '—'}
          </div>
          <p className="text-[11px] text-stone-500">Dari 250 aktivitas terakhir</p>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Instal / Download Aplikasi</span>
            <Download className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-bold font-mono-num text-emerald-800 dark:text-emerald-400">
            {snapshot ? snapshot.totals.totalInstalls.toLocaleString('id-ID') : '—'}
          </div>
          <p className="text-[11px] text-stone-500">Pemasangan PWA ke HP/PC</p>
        </div>

        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-4 space-y-1">
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Unduhan Paket Offline</span>
            <Users className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          </div>
          <div className="text-2xl font-bold font-mono-num text-amber-800 dark:text-amber-400">
            {snapshot ? snapshot.totals.totalOfflineDownloads.toLocaleString('id-ID') : '—'}
          </div>
          <p className="text-[11px] text-stone-500">
            {snapshot ? `${snapshot.totals.totalSignedInUsers} akun Google terhubung` : 'Audio/Tafsir/Mushaf'}
          </p>
        </div>
      </div>

      {/* View Switcher & Search */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#131C19] p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-stone-100 dark:bg-stone-900 p-1 self-start overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => setActiveView('devices')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                activeView === 'devices'
                  ? 'bg-emerald-800 text-white'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span>Daftar Pengunjung ({filteredDevices.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('events')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                activeView === 'events'
                  ? 'bg-emerald-800 text-white'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>Riwayat Aktivitas ({filteredEvents.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveView('users')}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
                activeView === 'users'
                  ? 'bg-emerald-800 text-white'
                  : 'text-stone-600 dark:text-stone-300'
              }`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Akun Google ({snapshot?.signedInProfiles.length || 0})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {activeView === 'events' && (
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'all' | AppEventType)}
                aria-label="Filter jenis aktivitas"
                className="min-h-[38px] rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 px-3 text-xs"
              >
                <option value="all">Semua Aktivitas</option>
                <option value="app_open">Membuka Aplikasi</option>
                <option value="app_install">Instal / Download Aplikasi</option>
                <option value="install_guide">Membuka Panduan Instal</option>
                <option value="offline_download">Unduh Paket Offline</option>
              </select>
            )}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama, email, HP, wilayah..."
                className="min-h-[38px] pl-8 pr-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-xs w-56"
              />
            </div>
          </div>
        </div>

        {loadingData && !snapshot ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs text-stone-500">
            <Loader2 className="w-5 h-5 animate-spin text-emerald-700" />
            <span>Mengambil data kunjungan &amp; unduhan...</span>
          </div>
        ) : activeView === 'devices' ? (
          filteredDevices.length === 0 ? (
            <p className="py-10 text-center text-xs text-stone-500">
              Belum ada data pengunjung yang cocok.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
                    <th className="py-2.5 pr-3 font-semibold">Pengunjung / Identitas</th>
                    <th className="py-2.5 px-3 font-semibold">Perangkat &amp; Browser</th>
                    <th className="py-2.5 px-3 font-semibold">Wilayah</th>
                    <th className="py-2.5 px-3 font-semibold">Status Instal</th>
                    <th className="py-2.5 px-3 font-semibold text-center">Buka / Unduh</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Terakhir Aktif</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800/70">
                  {filteredDevices.map((d) => (
                    <tr key={d.visitorId} className="hover:bg-stone-50/70 dark:hover:bg-stone-900/40">
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-stone-900 dark:text-stone-100">
                          {d.displayName}
                        </div>
                        <div className="text-[11px] text-stone-500 font-mono-num">
                          {d.email || d.visitorId}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-stone-700 dark:text-stone-300">
                        {d.deviceType} · {d.browser}
                      </td>
                      <td className="py-3 px-3 text-stone-600 dark:text-stone-400">
                        <div className="flex items-center gap-1">
                          <Globe className="w-3 h-3 shrink-0 text-stone-400" />
                          <span className="truncate max-w-[170px]">
                            {d.locationLabel !== 'Tidak disetel' ? d.locationLabel : d.timezone}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {d.isInstalled ? (
                          <span className="inline-flex px-2 py-0.5 rounded-md border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-[11px] font-semibold">
                            Terinstal (PWA)
                          </span>
                        ) : (
                          <span className="inline-flex px-2 py-0.5 rounded-md border border-stone-200 dark:border-stone-700 bg-stone-50 dark:bg-stone-900 text-stone-600 dark:text-stone-400 text-[11px]">
                            Browser Web
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center font-mono-num text-stone-800 dark:text-stone-200">
                        {d.openCount} buka · {d.downloadCount} unduh
                      </td>
                      <td className="py-3 pl-3 text-right text-stone-500 whitespace-nowrap">
                        <div>{formatDateTimeID(d.lastSeenAtMs)}</div>
                        <div className="text-[10px] text-stone-400 truncate max-w-[160px] ml-auto">
                          {d.lastEventDetail}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : activeView === 'events' ? (
          filteredEvents.length === 0 ? (
            <p className="py-10 text-center text-xs text-stone-500">
              Belum ada catatan aktivitas yang sesuai filter.
            </p>
          ) : (
            <div className="space-y-2">
              {filteredEvents.map((ev) => {
                const badge = eventTypeBadge(ev.eventType);
                const shortId = ev.visitorId.replace(/^dev_/, '').slice(0, 6).toUpperCase();
                return (
                  <div
                    key={ev.id}
                    className="rounded-xl border border-stone-200/80 dark:border-stone-800 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="font-semibold text-stone-900 dark:text-stone-100">
                          {ev.userDisplayName || `Pengunjung #${shortId}`}
                        </span>
                        {ev.userEmail && (
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                            ({ev.userEmail})
                          </span>
                        )}
                      </div>
                      <div className="text-stone-600 dark:text-stone-400">
                        {ev.detail} · {ev.deviceType} ({ev.browser}) ·{' '}
                        {ev.locationLabel !== 'Tidak disetel' ? ev.locationLabel : ev.timezone}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-[11px] text-stone-500 font-mono-num">
                        {formatDateTimeID(ev.createdAtMs)}
                      </span>
                      <button
                        type="button"
                        disabled={deletingId === ev.id}
                        onClick={() => void handleDeleteEvent(ev.id)}
                        title="Hapus catatan ini"
                        className="p-1.5 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-40"
                      >
                        {deletingId === ev.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : !snapshot || snapshot.signedInProfiles.length === 0 ? (
          <p className="py-10 text-center text-xs text-stone-500">
            Belum ada pengguna yang masuk menggunakan akun Google.
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {snapshot.signedInProfiles.map((p) => (
              <div
                key={p.uid}
                className="rounded-xl border border-stone-200 dark:border-stone-800 p-4 flex items-start gap-3 text-xs"
              >
                {p.photoURL ? (
                  <img
                    src={p.photoURL}
                    alt={p.displayName}
                    referrerPolicy="no-referrer"
                    className="w-10 h-10 rounded-full object-cover border border-stone-200 dark:border-stone-700 shrink-0"
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 flex items-center justify-center font-bold shrink-0">
                    {p.displayName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                    {p.displayName}
                  </div>
                  <div className="text-[11px] text-emerald-800 dark:text-emerald-400 truncate">
                    {p.email}
                  </div>
                  <div className="text-[11px] text-stone-500">
                    {p.deviceType} · {p.browser} · {p.locationLabel}
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-mono-num text-stone-600 dark:text-stone-300">
                    <span>{p.openCount} buka</span>
                    <span>·</span>
                    <span>{p.downloadCount} unduh</span>
                    <span>·</span>
                    <span>{p.isInstalled ? 'Terinstal PWA' : 'Web'}</span>
                  </div>
                  <div className="text-[10px] text-stone-400">
                    Pertama: {formatDateTimeID(p.firstSeenAtMs)} · Terakhir: {formatDateTimeID(p.lastSeenAtMs)}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export const OwnerAnalyticsPanel: React.FC<{locationLabel?: string}> = ({locationLabel}) => (
  <AnalyticsErrorBoundary>
    <OwnerAnalyticsInner locationLabel={locationLabel} />
  </AnalyticsErrorBoundary>
);
