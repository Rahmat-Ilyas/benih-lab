import { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'sheetRow' | 'sidebar';
  onInstalled?: () => void;
}

export function PWAInstallButton({
  variant = 'compact',
  onInstalled,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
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
    if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  if (!isInstallable && !isIOS) {
    return null;
  }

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
                {isIOS
                  ? 'Tambahkan ke layar utama iPhone / iPad'
                  : 'Akses lebih cepat dari layar utama HP'}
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

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-title"
          onClick={() => setShowIOSGuide(false)}
        >
          <div
            className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white border border-[#E2E8DF] p-6 pb-safe shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 bg-[#D4DDD3] rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="ios-install-title"
                  className="font-display text-base font-bold text-[#18221B]"
                >
                  Pasang BenihLab di iPhone / iPad
                </h3>
                <p className="text-xs text-[#526357] mt-1">
                  Buka penuh seperti aplikasi native tanpa bilah alamat browser.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-2 -mr-1 -mt-1 text-[#526357] hover:text-[#18221B] rounded-lg hover:bg-[#F1F5F0]"
                aria-label="Tutup panduan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="mt-4 space-y-3 text-xs text-[#18221B]">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#EFF6F1] text-[#1B5E3A] font-mono-num font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span className="leading-relaxed">
                  Ketuk tombol <strong className="inline-flex items-center gap-1">Bagikan <Share className="w-3.5 h-3.5 inline text-[#1B5E3A]" /></strong> di bagian bawah layar Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#EFF6F1] text-[#1B5E3A] font-mono-num font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span className="leading-relaxed">
                  Gulir menu ke bawah lalu pilih <strong>Tambah ke Layar Utama</strong> (<em>Add to Home Screen</em>).
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-[#EFF6F1] text-[#1B5E3A] font-mono-num font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <span className="leading-relaxed">
                  Ketuk <strong>Tambah</strong> di pojok kanan atas untuk menyelesaikan pemasangan.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#1B5E3A] hover:bg-[#14472C] text-white text-xs font-semibold transition-colors"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
}
