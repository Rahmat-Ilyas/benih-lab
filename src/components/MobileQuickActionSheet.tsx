import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  FolderPlus,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { Project, TransactionKind } from '../types';

interface MobileQuickActionSheetProps {
  isOpen: boolean;
  project: Project | null;
  onClose: () => void;
  onOpenSmartEntry: () => void;
  onOpenNewTx: (kind: TransactionKind) => void;
  onOpenNewProject: () => void;
}

export function MobileQuickActionSheet({
  isOpen,
  project,
  onClose,
  onOpenSmartEntry,
  onOpenNewTx,
  onOpenNewProject,
}: MobileQuickActionSheetProps) {
  const isLocked = project?.status === 'selesai';

  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-action-sheet-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={onClose}
          />

          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 460, damping: 38 }}
            className="relative z-10 w-full bg-white rounded-t-3xl border-t border-[#E2E8DF] px-5 pt-3 pb-6 pb-safe shadow-2xl"
          >
            <div className="w-10 h-1.5 bg-[#D4DDD3] rounded-full mx-auto mb-4" />

            <div className="flex items-center justify-between mb-4">
              <div>
                <h2
                  id="quick-action-sheet-title"
                  className="font-display text-base font-bold text-[#18221B]"
                >
                  Catat Cepat
                </h2>
                {project && (
                  <p className="text-xs text-[#526357] truncate max-w-[260px]">
                    {project.name}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClose}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center -mr-2 text-[#526357] hover:text-[#18221B] rounded-xl hover:bg-[#F1F5F0]"
                aria-label="Tutup menu catat cepat"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {project && !isLocked && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSmartEntry();
                    }}
                    className="w-full min-h-[60px] flex items-center gap-3.5 px-4 py-3 rounded-2xl bg-[#EFF6F1] hover:bg-[#E1EFE5] border border-[#CBE0D1] text-left active:scale-[0.98] transition-transform"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#1B5E3A] text-white flex items-center justify-center shrink-0">
                      <Camera className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#18221B]">
                        Pindai Nota / Ketik Cepat (AI)
                      </p>
                      <p className="text-xs text-[#526357] mt-0.5">
                        Foto struk toko tani atau ketik catatan bebas
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenNewTx('pengeluaran');
                    }}
                    className="w-full min-h-[60px] flex items-center gap-3.5 px-4 py-3 rounded-2xl bg-white hover:bg-[#F8FAF7] border border-[#E2E8DF] text-left active:scale-[0.98] transition-transform"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#F1F5F0] text-[#18221B] flex items-center justify-center shrink-0">
                      <ArrowUpRight className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#18221B]">
                        Catat Modal Keluar
                      </p>
                      <p className="text-xs text-[#526357] mt-0.5">
                        Belanja bibit, pupuk, pestisida, atau upah harian
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenNewTx('pemasukan');
                    }}
                    className="w-full min-h-[60px] flex items-center gap-3.5 px-4 py-3 rounded-2xl bg-white hover:bg-[#F8FAF7] border border-[#E2E8DF] text-left active:scale-[0.98] transition-transform"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#EFF6F1] text-[#15803D] flex items-center justify-center shrink-0">
                      <ArrowDownLeft className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#18221B]">
                        {project.type === 'pertanian'
                          ? 'Catat Hasil Panen'
                          : 'Catat Pemasukan'}
                      </p>
                      <p className="text-xs text-[#526357] mt-0.5">
                        Penjualan panen bertahap atau omzet masuk
                      </p>
                    </div>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenNewProject();
                }}
                className="w-full min-h-[54px] flex items-center gap-3.5 px-4 py-3 rounded-2xl bg-[#F8FAF7] hover:bg-[#F1F5F0] border border-[#E2E8DF] text-left active:scale-[0.98] transition-transform"
              >
                <div className="w-9 h-9 rounded-xl bg-white border border-[#E2E8DF] text-[#1B5E3A] flex items-center justify-center shrink-0">
                  <FolderPlus className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#18221B]">
                    Buat Proyek / Lahan Baru
                  </p>
                  <p className="text-xs text-[#526357]">
                    Tambah pembukuan musim tanam atau usaha baru
                  </p>
                </div>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
