import React, {useState} from 'react';
import {
  Building2,
  Check,
  Copy,
  Download,
  HeartHandshake,
  QrCode,
  X,
  ZoomIn,
} from 'lucide-react';

const BSI_ACCOUNT_NUMBER = '7197712982';
const BSI_ACCOUNT_NAME = "Pondok Qur'an Para Sahabat";
const QRIS_IMAGE_SRC = '/assets/aistudio/WhatsApp_Image_2026-12-30_at_20.32.43_ef57cd40.jpeg';

export const InfaqPondokSection: React.FC = () => {
  const [copied, setCopied] = useState(false);
  const [qrisZoomOpen, setQrisZoomOpen] = useState(false);

  const handleCopyAccount = async () => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(BSI_ACCOUNT_NUMBER);
      } else {
        const ta = document.createElement('textarea');
        ta.value = BSI_ACCOUNT_NUMBER;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <>
      <section
        id="infaq-pondok-section"
        className="rounded-3xl border border-[#D8CEB8] dark:border-stone-800 bg-white dark:bg-[#131C19] p-6 sm:p-8 space-y-6"
      >
        {/* Header */}
        <div className="flex items-start gap-3">
          <HeartHandshake className="w-6 h-6 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-medium text-emerald-800 dark:text-emerald-400">
              Ladang Amal Jariyah · Sukarela &amp; Penuh Keikhlasan
            </p>
            <h2 className="text-lg sm:text-xl font-bold text-stone-900 dark:text-stone-100">
              Infaq Pembangunan Pondok Qur&apos;an Para Sahabat
            </h2>
            <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed max-w-2xl">
              Bagi para pengguna aplikasi yang tergerak hatinya untuk turut berkontribusi dalam
              pembangunan <strong>Pondok Qur&apos;an Para Sahabat</strong> serta mendukung tempat
              belajar para santri penghafal Al-Qur&apos;an, infaq terbaik dapat disalurkan melalui
              rekening resmi atau pemindaian QRIS berikut.
            </p>
          </div>
        </div>

        {/* Two-column Transfer BSI + QRIS */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Bank Transfer Card */}
          <div className="lg:col-span-6 rounded-2xl border border-[#D8CEB8] dark:border-stone-800 bg-[#FBF7EC] dark:bg-[#101815] p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 text-emerald-900 dark:text-emerald-300">
                <Building2 className="w-5 h-5 shrink-0" />
                <span className="text-sm font-bold">Transfer Bank Syariah Indonesia (BSI)</span>
              </div>

              <div className="space-y-3 rounded-xl bg-white dark:bg-[#15201C] border border-stone-200/90 dark:border-stone-800 p-4">
                <div>
                  <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                    Nama Bank
                  </div>
                  <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 mt-0.5">
                    Bank Syariah Indonesia (BSI)
                  </div>
                </div>

                <div className="pt-2 border-t border-stone-200/70 dark:border-stone-800">
                  <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                    Nomor Rekening
                  </div>
                  <div className="text-2xl sm:text-3xl font-bold font-mono-num tracking-wider text-emerald-900 dark:text-emerald-300 mt-0.5 select-all">
                    {BSI_ACCOUNT_NUMBER}
                  </div>
                </div>

                <div className="pt-2 border-t border-stone-200/70 dark:border-stone-800">
                  <div className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                    Atas Nama
                  </div>
                  <div className="text-sm font-semibold text-stone-900 dark:text-stone-100 mt-0.5">
                    {BSI_ACCOUNT_NAME}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyAccount}
                className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                  copied
                    ? 'bg-emerald-700 text-white'
                    : 'bg-emerald-800 text-white hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600'
                }`}
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4" />
                    <span>Nomor Rekening Disalin ({BSI_ACCOUNT_NUMBER})</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>Salin Nomor Rekening BSI</span>
                  </>
                )}
              </button>
            </div>

            <div className="pt-3 border-t border-[#D8CEB8]/80 dark:border-stone-800 font-editorial italic text-xs sm:text-sm text-stone-700 dark:text-stone-300 leading-relaxed">
              &ldquo;Jazakumullahu khairan katsiran. Semoga setiap harta yang diinfaqkan untuk
              pembangunan Pondok Qur&apos;an menjadi pemberat timbangan amal saleh, dilipatgandakan
              keberkahannya, dan mengalirkan pahala jariyah dari setiap huruf Al-Qur&apos;an yang
              dibaca dan dihafalkan para santri.&rdquo;
            </div>
          </div>

          {/* QRIS Card */}
          <div className="lg:col-span-6 rounded-2xl border border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/40 p-5 sm:p-6 flex flex-col items-center justify-between gap-4">
            <div className="w-full flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-stone-900 dark:text-stone-100">
                <QrCode className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                <span className="text-sm font-bold">Scan QRIS Resmi</span>
              </div>
              <span className="text-[11px] font-mono-num text-stone-500 dark:text-stone-400">
                NMID: ID1022179998367
              </span>
            </div>

            {/* Pure white quiet-zone container so QRIS stays 100% scannable in all dark/sepia themes */}
            <button
              type="button"
              onClick={() => setQrisZoomOpen(true)}
              aria-label="Perbesar gambar QRIS Pondok Qur'an Para Sahabat"
              className="group relative w-full max-w-[280px] rounded-2xl bg-white p-3 border border-stone-200 shadow-xs hover:border-emerald-700/70 transition-all"
            >
              <img
                src={QRIS_IMAGE_SRC}
                alt="QRIS Resmi Pondok Qur'an Para Sahabat (NMID ID1022179998367)"
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                className="w-full h-auto rounded-lg object-contain"
              />
            </button>

            <div className="w-full space-y-2">
              <p className="text-[11px] text-center text-stone-500 dark:text-stone-400">
                Mendukung seluruh aplikasi Mobile Banking &amp; E-Wallet berlogo QRIS. Jika membuka
                dari HP, unduh gambar QRIS lalu pindai dari galeri aplikasi pembayaran Anda.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setQrisZoomOpen(true)}
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#131C19] text-stone-800 dark:text-stone-200 text-xs font-semibold hover:bg-stone-100 dark:hover:bg-stone-800 flex items-center justify-center gap-1.5 transition-colors"
                >
                  <ZoomIn className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />
                  <span>Perbesar QRIS</span>
                </button>
                <a
                  href={QRIS_IMAGE_SRC}
                  download="QRIS-Pondok-Quran-Para-Sahabat.jpeg"
                  className="min-h-[42px] px-3 py-2 rounded-xl bg-emerald-800 text-white hover:bg-emerald-900 dark:bg-emerald-700 dark:hover:bg-emerald-600 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh QRIS</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* QRIS Fullscreen Lightbox for Easy Scanning */}
      {qrisZoomOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="QRIS Resmi Pondok Qur'an Para Sahabat"
          onClick={() => setQrisZoomOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-white p-4 sm:p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-stone-900">
                  QRIS Pondok Qur&apos;an Para Sahabat
                </h3>
                <p className="text-[11px] font-mono-num text-stone-500">
                  NMID: ID1022179998367 · BSI {BSI_ACCOUNT_NUMBER}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setQrisZoomOpen(false)}
                aria-label="Tutup pratinjau QRIS"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-stone-600 hover:bg-stone-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-2">
              <img
                src={QRIS_IMAGE_SRC}
                alt="QRIS Resmi Pondok Qur'an Para Sahabat"
                referrerPolicy="no-referrer"
                className="w-full max-h-[70vh] object-contain rounded-lg"
              />
            </div>

            <div className="flex items-center gap-2">
              <a
                href={QRIS_IMAGE_SRC}
                download="QRIS-Pondok-Quran-Para-Sahabat.jpeg"
                className="flex-1 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-800 text-white text-xs font-semibold hover:bg-emerald-900 flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Simpan Gambar QRIS</span>
              </a>
              <button
                type="button"
                onClick={() => setQrisZoomOpen(false)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-stone-300 text-stone-700 text-xs font-semibold hover:bg-stone-100"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
