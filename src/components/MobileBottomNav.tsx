import {
  BookOpen,
  FolderKanban,
  LayoutDashboard,
  PlusCircle,
  Scale,
  SlidersHorizontal,
  Sprout,
  TrendingUp,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { Project, WorkspaceTab } from '../types';

interface MobileBottomNavProps {
  activeProject: Project | null;
  activeTab: WorkspaceTab;
  onSelectTab: (tab: WorkspaceTab) => void;
  onOpenNewProject: () => void;
  onOpenProjectSheet: () => void;
}

const MOBILE_TABS: {
  id: WorkspaceTab;
  label: string;
  icon: typeof LayoutDashboard;
}[] = [
  { id: 'ringkasan', label: 'Ringkas', icon: LayoutDashboard },
  { id: 'bukukas', label: 'Kas', icon: BookOpen },
  { id: 'kalkulator', label: 'Hitung', icon: Sprout },
  { id: 'anggaran', label: 'RAB', icon: Scale },
  { id: 'strategi', label: 'BEP', icon: TrendingUp },
];

export function MobileBottomNav({
  activeProject,
  activeTab,
  onSelectTab,
  onOpenNewProject,
  onOpenProjectSheet,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Navigasi utama seluler"
      className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#E2E8DF] pb-safe no-print"
    >
      {activeProject ? (
        <div className="grid grid-cols-5 items-center h-[60px] px-1">
          {MOBILE_TABS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`relative min-h-[48px] flex flex-col items-center justify-center rounded-xl transition-colors active:scale-95 ${
                  isActive
                    ? 'text-[#1B5E3A]'
                    : 'text-[#526357] hover:text-[#18221B]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="mobile-bottom-tab-indicator"
                    transition={{ type: 'spring', stiffness: 520, damping: 38 }}
                    className="absolute top-0 w-8 h-[2.5px] rounded-full bg-[#1B5E3A]"
                  />
                )}
                <Icon
                  className="w-[21px] h-[21px]"
                  strokeWidth={isActive ? 2.3 : 1.85}
                />
                <span
                  className={`text-[10px] tracking-tight mt-1 whitespace-nowrap ${
                    isActive ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-3 items-center h-[60px] px-2">
          <button
            type="button"
            aria-current="page"
            className="relative min-h-[48px] flex flex-col items-center justify-center text-[#1B5E3A] active:scale-95 transition-transform"
          >
            <span className="absolute top-0 w-10 h-[2.5px] rounded-full bg-[#1B5E3A]" />
            <FolderKanban className="w-[21px] h-[21px]" strokeWidth={2.3} />
            <span className="text-[10px] font-bold tracking-tight mt-1 whitespace-nowrap">
              Portofolio
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenNewProject}
            className="min-h-[48px] flex flex-col items-center justify-center text-[#526357] hover:text-[#18221B] active:scale-95 transition-transform"
          >
            <PlusCircle className="w-[21px] h-[21px]" strokeWidth={1.85} />
            <span className="text-[10px] font-medium tracking-tight mt-1 whitespace-nowrap">
              Proyek Baru
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenProjectSheet}
            className="min-h-[48px] flex flex-col items-center justify-center text-[#526357] hover:text-[#18221B] active:scale-95 transition-transform"
          >
            <SlidersHorizontal className="w-[21px] h-[21px]" strokeWidth={1.85} />
            <span className="text-[10px] font-medium tracking-tight mt-1 whitespace-nowrap">
              Menu &amp; Akun
            </span>
          </button>
        </div>
      )}
    </nav>
  );
}
