import { useState } from 'react';
import { Download, MoreVertical, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'sheetRow' | 'sidebar';
  onInstalled?: () => void;
}

const DISMISS_STORAGE_KEY = 'benihlab_pwa_banner_dismissed_v1';

function InstallGuideModal({
  isOpen,
  isIOS,
  isInIframe,
  onClose,
}: {
  isOpen: boolean;
  isIOS: boolean;
  isInIframe: boolean;
  onClose: () => void;
}) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-install-guide-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8DF] p-6 pb-safe shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 bg-[#D4DDD3] rounded-full mx-auto mb-4 sm:hidden" />
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3
              id="pwa-install-guide-title"
              className="font-display text-base font-bold text-[#18221B]"
            >
              {isIOS
                ? 'Pasang BenihLab di iPhone / iPad'
                : 'Cara Pasang Aplikasi BenihLab'}
            </h3>
            <p className="text-xs text-[#526357] mt-1">
              Buka penuh seperti aplikasi native langsung dari layar utama HP Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center -mr-2 -mt-2 text-[#526357] hover:text-[#18221B] rounded-xl hover:bg-[#F1F5F0]"
            aria-label="Tutup panduan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isInIframe && (
          <div className="mt-4 rounded-xl bg-[#FEF9EC] border border-[#F3DFA2] px-3.5 py-2.5 text-xs text-[#784F0B] leading-relaxed">
            Saat ini aplikasi sedang dibuka di dalam jendela pratinjau (<em>preview</em>). Browser hanya memunculkan popup pasang otomatis jika tautan aplikasi dibuka langsung di tab Chrome atau Safari HP Anda.
          </div>
        )}

        {isIOS ? (
          <ol className="mt-4 space-y-3 text-xs text-[#18221B]">
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EFF6F1] text-[#1B5E3A] font-mono-num font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <span className="leading-relaxed">
                Buka tautan BenihLab langsung di <strong>Safari</strong>, lalu ketuk tombol{' '}
                <strong className="inline-flex items-center gap-1">
                  Bagikan <Share className="w-3.5 h-3.5 inline text-[#1B5E3A]" />
                </strong>{' '}
                di bagian bawah layar.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EFF6F1] text-[#1B5E3A] font-mono-num font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <span className="leading-relaxed">
                Gulir ke bawah lalu pilih <strong>Tambah ke Layar Utama</strong> (<em>Add to Home Screen</em>).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EFF6F1] text-[#1B5E3A] font-mono-num font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <span className="leading-relaxed">
                Ketuk <strong>Tambah</strong> di pojok kanan atas untuk menyimpan ikon BenihLab.
              </span>
            </li>
          </ol>
        ) : (
          <ol className="mt-4 space-y-3 text-xs text-[#18221B]">
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EFF6F1] text-[#1B5E3A] font-mono-num font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <span className="leading-relaxed">
                Pastikan BenihLab dibuka langsung di tab <strong>Google Chrome</strong> atau <strong>Edge</strong> (bukan di dalam pratinjau/iframe).
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EFF6F1] text-[#1B5E3A] font-mono-num font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <span className="leading-relaxed">
                Ketuk menu titik tiga{' '}
                <MoreVertical className="w-3.5 h-3.5 inline text-[#1B5E3A]" /> di pojok kanan atas browser.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="w-5 h-5 rounded-full bg-[#EFF6F1] text-[#1B5E3A] font-mono-num font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <span className="leading-relaxed">
                Pilih <strong>Instal aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong> lalu konfirmasi <strong>Instal</strong>.
              </span>
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full min-h-[44px] rounded-xl bg-[#1B5E3A] hover:bg-[#14472C] text-white text-xs font-semibold transition-colors"
        >
          Mengerti
        </button>
      </div>
    </div>
  );
}

export function PWAInstallButton({
  variant = 'compact',
  onInstalled,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  // For compact/sidebar variants, keep desktop clean if browser cannot install directly
  // unless inside mobile sheetRow where users actively look for the install option.
  if (variant !== 'sheetRow' && !isInstallable && !isIOS) {
    return null;
  }

  const handleInstallClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted && onInstalled) {
        onInstalled();
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      {variant === 'sheetRow' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full min-h-[48px] flex items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[#EFF6F1] hover:bg-[#E1EFE5] border border-[#CBE0D1] text-left transition-colors active:scale-[0.99]"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#1B5E3A] text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#18221B] truncate">
                Pasang Aplikasi BenihLab
              </p>
              <p className="text-[11px] text-[#526357] truncate">
                {isInstallable
                  ? 'Ketuk untuk pasang langsung ke layar utama'
                  : isIOS
                  ? 'Panduan pasang di layar utama iPhone / iPad'
                  : 'Lihat cara pasang ke layar utama HP'}
              </p>
            </div>
          </div>
          <Download className="w-4 h-4 text-[#1B5E3A] shrink-0" />
        </button>
      ) : variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleInstallClick}
          className="w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold text-[#1B5E3A] bg-[#EFF6F1] hover:bg-[#E1EFE5] rounded-lg transition-colors whitespace-nowrap"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Pasang Aplikasi</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleInstallClick}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B5E3A] bg-[#EFF6F1] hover:bg-[#E1EFE5] border border-[#CBE0D1] rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>{isIOS ? 'Pasang di iOS' : 'Pasang Aplikasi'}</span>
        </button>
      )}

      <InstallGuideModal
        isOpen={showGuide}
        isIOS={isIOS}
        isInIframe={isInIframe}
        onClose={() => setShowGuide(false)}
      />
    </>
  );
}

/**
 * Non-sticky, dismissible mobile install card shown cleanly at the top of the mobile workspace
 * when BenihLab is not yet installed in standalone mode.
 */
export function MobilePWAInstallBanner({
  onInstalled,
}: {
  onInstalled?: () => void;
}) {
  const { isInstallable, isInstalled, isIOS, isInIframe, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return window.localStorage.getItem(DISMISS_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, '1');
    } catch {
      // Ignore storage error
    }
  };

  const handleAction = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted && onInstalled) {
        onInstalled();
      }
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <div className="lg:hidden mb-4 bg-white border border-[#CBE0D1] rounded-2xl p-3.5 flex items-center gap-3 no-print">
        <div className="w-10 h-10 rounded-xl bg-[#EFF6F1] border border-[#CBE0D1] flex items-center justify-center shrink-0">
          <Smartphone className="w-5 h-5 text-[#1B5E3A]" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold text-[#18221B] leading-snug">
            Pasang BenihLab di Layar Utama
          </p>
          <p className="text-[11px] text-[#526357] mt-0.5 leading-snug">
            {isInstallable
              ? 'Buka lebih cepat & hemat kuota seperti aplikasi HP.'
              : 'Gunakan layar penuh tanpa bilah browser saat di kebun.'}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleAction}
            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] active:scale-95 rounded-xl transition-transform whitespace-nowrap"
          >
            {isInstallable ? 'Pasang' : 'Cara Pasang'}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="min-w-[36px] min-h-[36px] flex items-center justify-center text-[#526357] hover:text-[#18221B] rounded-lg"
            aria-label="Tutup pemberitahuan pasang aplikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <InstallGuideModal
        isOpen={showGuide}
        isIOS={isIOS}
        isInIframe={isInIframe}
        onClose={() => setShowGuide(false)}
      />
    </>
  );
}
