import {
  Check,
  FolderKanban,
  LogOut,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { User } from 'firebase/auth';
import type { Project } from '../types';
import { getProviderDefinition, type AiUserSettings } from '../lib/aiConfig';
import { PWAInstallButton } from './PWAInstallButton';

interface MobileProjectSheetProps {
  isOpen: boolean;
  user: User;
  projects: Project[];
  activeProjectId: string | null;
  aiSettings: AiUserSettings;
  onClose: () => void;
  onSelectProject: (id: string | null) => void;
  onCreateProject: () => void;
  onOpenAiSettings: () => void;
  onSignOut: () => void;
  onInstalled?: () => void;
}

export function MobileProjectSheet({
  isOpen,
  user,
  projects,
  activeProjectId,
  aiSettings,
  onClose,
  onSelectProject,
  onCreateProject,
  onOpenAiSettings,
  onSignOut,
  onInstalled,
}: MobileProjectSheetProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="mobile-project-sheet-title"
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
            className="relative z-10 w-full max-h-[85vh] flex flex-col bg-white rounded-t-3xl border-t border-[#E2E8DF] pb-safe shadow-2xl"
          >
            <div className="pt-3 px-5 pb-3 border-b border-[#E2E8DF] shrink-0">
              <div className="w-10 h-1.5 bg-[#D4DDD3] rounded-full mx-auto mb-3.5" />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src="/src/assets/images/logo_benihlab_1796780856249.jpg"
                    alt="Logo BenihLab"
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.src = '/benihlab-logo.svg';
                    }}
                    className="w-8 h-8 rounded-lg object-cover border border-[#E2E8DF] bg-white shrink-0"
                  />
                  <div className="min-w-0">
                    <h2
                      id="mobile-project-sheet-title"
                      className="font-display text-sm font-bold text-[#18221B] truncate"
                    >
                      Pilih Lahan &amp; Bisnis
                    </h2>
                    <p className="text-[11px] text-[#526357] truncate">
                      {projects.length} proyek tersimpan
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center -mr-2 text-[#526357] hover:text-[#18221B] rounded-xl hover:bg-[#F1F5F0]"
                  aria-label="Tutup daftar proyek"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Scrollable Project List */}
            <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
              <button
                type="button"
                onClick={() => {
                  onSelectProject(null);
                  onClose();
                }}
                className={`w-full min-h-[48px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left transition-colors active:scale-[0.99] ${
                  activeProjectId === null
                    ? 'bg-[#EFF6F1] text-[#1B5E3A]'
                    : 'bg-[#F8FAF7] text-[#18221B] hover:bg-[#F1F5F0]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <FolderKanban className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-semibold">
                    Semua Proyek (Portofolio)
                  </span>
                </div>
                {activeProjectId === null && (
                  <Check className="w-4 h-4 text-[#1B5E3A] shrink-0" />
                )}
              </button>

              <div className="pt-1 space-y-1">
                {projects.map((p) => {
                  const selected = p.id === activeProjectId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        onSelectProject(p.id);
                        onClose();
                      }}
                      className={`w-full min-h-[54px] flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left border transition-colors active:scale-[0.99] ${
                        selected
                          ? 'bg-[#EFF6F1] border-[#CBE0D1]'
                          : 'bg-white border-[#E2E8DF] hover:bg-[#F8FAF7]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p
                          className={`text-sm truncate ${
                            selected
                              ? 'font-semibold text-[#1B5E3A]'
                              : 'font-medium text-[#18221B]'
                          }`}
                        >
                          {p.name}
                        </p>
                        <p className="text-xs text-[#526357] truncate mt-0.5">
                          {p.commodityName}
                        </p>
                      </div>
                      {selected && (
                        <Check className="w-4 h-4 text-[#1B5E3A] shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  onCreateProject();
                }}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-dashed border-[#B5C6B7] text-xs font-semibold text-[#1B5E3A] hover:bg-[#EFF6F1] transition-colors active:scale-[0.99]"
              >
                <Plus className="w-4 h-4" />
                <span>Tambah Proyek / Lahan Baru</span>
              </button>

              <div className="pt-2">
                <PWAInstallButton variant="sheetRow" onInstalled={onInstalled} />
              </div>
            </div>

            {/* Account & Settings Footer */}
            <div className="px-5 py-3.5 border-t border-[#E2E8DF] bg-[#F8FAF7] flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#18221B] truncate">
                  {user.displayName || 'Pengguna BenihLab'}
                </p>
                <p className="text-[11px] text-[#526357] truncate">
                  {user.email}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenAiSettings();
                  }}
                  title={`Pengaturan AI (${getProviderDefinition(aiSettings.provider).label} · ${aiSettings.model})`}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#526357] hover:text-[#1B5E3A] hover:bg-[#EFF6F1] rounded-xl transition-colors"
                  aria-label="Pengaturan AI"
                >
                  <Settings className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignOut();
                  }}
                  title="Keluar akun"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-[#526357] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-xl transition-colors"
                  aria-label="Keluar akun"
                >
                  <LogOut className="w-5 h-5" />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
