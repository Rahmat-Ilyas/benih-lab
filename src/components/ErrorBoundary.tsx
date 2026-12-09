import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = error.message || 'Terjadi kesalahan tidak terduga pada aplikasi.';
    try {
      const parsed = JSON.parse(error.message);
      if (parsed && typeof parsed.error === 'string') {
        if (parsed.error.toLowerCase().includes('quota')) {
          readable =
            'Kuota harian Firestore sementara tercapai. Kuota akan otomatis direset esok hari atau dapat ditingkatkan melalui Firebase Console.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          readable = `Akses ditolak saat operasi ${parsed.operationType ?? 'data'}. Pastikan Anda masuk dengan akun Google terverifikasi dan proyek belum dikunci sebagai Arsip Final.`;
        } else {
          readable = parsed.error;
        }
      }
    } catch {
      // Keep original error message
    }
    return { hasError: true, errorMessage: readable };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('BenihLab ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAF7] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#E2E8DF] rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-3 text-[#B91C1C]">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h2 className="text-base font-semibold font-display">
                Terjadi Kendala Pemrosesan Data
              </h2>
            </div>
            <p className="text-sm text-[#526357] leading-relaxed">
              {this.state.errorMessage}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-[#1B5E3A] hover:bg-[#14472C] rounded-lg transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
