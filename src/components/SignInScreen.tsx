import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { ArrowRight, CheckCircle2, Sprout } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { MobilePWAInstallBanner, PWAInstallButton } from './PWAInstallButton';

const HERO_IMAGE_PATH = '/src/assets/images/hero_agraria_field_1796720013669.jpg';
const LOGO_IMAGE_PATH = '/src/assets/images/logo_benihlab_1796780856249.jpg';

export function SignInScreen() {
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google.';
      if (message.includes('popup-closed-by-user')) {
        setErrorMsg('Jendela login ditutup sebelum selesai. Silakan coba kembali.');
      } else {
        setErrorMsg(message);
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF7] text-[#18221B] flex flex-col">
      {/* Top Bar Contract: 3 clean zones */}
      <header className="w-full max-w-7xl mx-auto px-6 py-5 flex items-center justify-between gap-8 border-b border-[#E2E8DF]">
        <span className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#18221B] whitespace-nowrap shrink-0">
          <img
            src={LOGO_IMAGE_PATH}
            alt="Logo BenihLab"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = '/benihlab-logo.svg';
            }}
            className="w-8 h-8 rounded-lg object-cover border border-[#E2E8DF] bg-white"
          />
          BenihLab
        </span>

        <nav className="hidden md:flex items-center gap-6 text-sm text-[#526357]">
          <a href="#kapabilitas" className="hover:text-[#18221B] transition-colors whitespace-nowrap shrink-0">
            Buku Kas
          </a>
          <a href="#kapabilitas" className="hover:text-[#18221B] transition-colors whitespace-nowrap shrink-0">
            Kalkulator Agronomi
          </a>
          <a href="#kapabilitas" className="hover:text-[#18221B] transition-colors whitespace-nowrap shrink-0">
            RAB &amp; Realisasi
          </a>
          <a href="#kapabilitas" className="hover:text-[#18221B] transition-colors whitespace-nowrap shrink-0">
            Simulasi BEP
          </a>
        </nav>

        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={signingIn}
          className="px-4 py-2 text-sm font-medium text-white bg-[#1B5E3A] hover:bg-[#14472C] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          {signingIn ? 'Memproses...' : 'Masuk Akun'}
        </button>
      </header>

      {/* Main 2-column split with items-stretch */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-6 py-10 lg:py-14 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between py-2 space-y-8">
          <MobilePWAInstallBanner />
          <div className="space-y-5">
            <p className="text-sm font-medium text-[#1B5E3A]">
              Buku Modal Pertanian &amp; Strategi Profitabilitas
            </p>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-[#18221B] leading-[1.15] [text-wrap:balance]">
              Catat setiap modal keluar, hitung kebutuhan kebun, dan rancang strategi balik modal.
            </h1>
            <p className="text-base text-[#526357] leading-relaxed max-w-2xl">
              Kelola keuangan per lahan, musim tanam, maupun unit bisnis lain dalam satu ruang kerja cloud yang terstruktur. Dilengkapi kalkulator otomatis bibit dan pupuk, pemantauan RAB vs realisasi, serta simulasi titik impas (BEP) lintas skenario harga.
            </p>
          </div>

          <div id="kapabilitas" className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 pt-2 border-t border-[#E2E8DF]">
            <div className="flex items-start gap-3 pt-4">
              <CheckCircle2 className="w-4 h-4 text-[#1B5E3A] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#18221B]">Kalkulator Bibit, Pupuk &amp; Panen</p>
                <p className="text-xs text-[#526357] mt-0.5 leading-relaxed">
                  Preset Cabai, Padi, Jagung, Bawang, Tomat, dan Sayur Daun yang otomatis terskala dari luas m², rante, atau hektar.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 pt-4">
              <CheckCircle2 className="w-4 h-4 text-[#1B5E3A] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#18221B]">Simulasi BEP &amp; Skenario Harga</p>
                <p className="text-xs text-[#526357] mt-0.5 leading-relaxed">
                  Ketahui harga jual minimal dan target panen agar modal kembali di kondisi harga normal, turun, maupun puncak.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 pt-2">
              <CheckCircle2 className="w-4 h-4 text-[#1B5E3A] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#18221B]">Kontrol RAB vs Realisasi</p>
                <p className="text-xs text-[#526357] mt-0.5 leading-relaxed">
                  Deteksi dini pos pengeluaran yang mulai melampaui rencana sebelum pembengkakan modal terjadi.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3 pt-2">
              <CheckCircle2 className="w-4 h-4 text-[#1B5E3A] mt-0.5 shrink-0" />
              <div>
                <p className="text-sm font-semibold text-[#18221B]">Sinkron Cloud &amp; Ekspor CSV/PDF</p>
                <p className="text-xs text-[#526357] mt-0.5 leading-relaxed">
                  Catat belanja pupuk dari HP di lapangan, tinjau laporan dan cetak pembukuan rapi dari laptop kapan saja.
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-3 px-6 py-3 text-sm font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
              >
                <span>{signingIn ? 'Menghubungkan ke Google...' : 'Mulai dengan Akun Google'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <div className="hidden lg:block">
                <PWAInstallButton variant="compact" />
              </div>
            </div>
            <p className="text-xs text-[#526357]">
              Data proyek Anda tersimpan pribadi dan terenkripsi per akun di Cloud Firestore.
            </p>
            {errorMsg && (
              <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2 max-w-md">
                {errorMsg}
              </p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col">
          <div className="relative w-full h-72 sm:h-96 lg:h-full min-h-[360px] rounded-xl overflow-hidden border border-[#E2E8DF] bg-[#E8EFE7]">
            {!imgFailed ? (
              <img
                src={HERO_IMAGE_PATH}
                alt="Hamparan bedengan kebun cabai dan sayuran terstruktur di dataran tinggi Indonesia"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#EAF2EC] to-[#D5E5D9]">
                <Sprout className="w-12 h-12 text-[#1B5E3A] mb-3" />
                <p className="font-display font-semibold text-[#18221B]">BenihLab Agraria</p>
                <p className="text-xs text-[#526357] mt-1">
                  Perencanaan modal &amp; hasil panen terukur
                </p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-6 text-white">
              <p className="text-xs text-white/80">
                Contoh Struktur Proyek · Cabai Merah Keriting 1.000 m²
              </p>
              <div className="mt-2 grid grid-cols-3 gap-4 border-t border-white/20 pt-3">
                <div>
                  <p className="text-[11px] text-white/75">Estimasi Modal</p>
                  <p className="font-mono-num text-sm font-semibold">Rp7,4 jt</p>
                </div>
                <div>
                  <p className="text-[11px] text-white/75">Prediksi Panen</p>
                  <p className="font-mono-num text-sm font-semibold">1.100 kg</p>
                </div>
                <div>
                  <p className="text-[11px] text-white/75">BEP Harga</p>
                  <p className="font-mono-num text-sm font-semibold">Rp6.727/kg</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
