import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Plus,
  Scale,
  Settings,
  Sprout,
  TrendingUp,
} from 'lucide-react';
import { auth } from './firebase';
import type {
  BudgetCategory,
  BudgetItem,
  LandUnit,
  Project,
  ProjectStatus,
  Transaction,
  TransactionKind,
  WorkspaceTab,
} from './types';
import {
  applyAgronomyPlanToProject,
  createProject,
  createSampleChiliProject,
  deleteBudgetItem,
  deleteProjectCascade,
  deleteTransaction,
  fetchProjectSubcollections,
  fetchUserProjects,
  saveBudgetItem,
  saveTransaction,
  updateProjectDetails,
  updateProjectStatus,
  type CreateProjectInput,
  type SaveBudgetItemInput,
  type SaveTransactionInput,
} from './lib/firestoreService';
import { calculateAgronomyPlan } from './lib/calculations';
import { getCommodityPreset } from './lib/presets';
import { SignInScreen } from './components/SignInScreen';
import { PortfolioView } from './components/PortfolioView';
import { OverviewView } from './components/OverviewView';
import { LedgerView } from './components/LedgerView';
import { AgronomyCalculatorView } from './components/AgronomyCalculatorView';
import { BudgetVarianceView } from './components/BudgetVarianceView';
import { StrategyBepView } from './components/StrategyBepView';
import { ProjectModal } from './components/ProjectModal';
import { TransactionModal } from './components/TransactionModal';
import { SmartReceiptModal } from './components/SmartReceiptModal';
import { AiSettingsModal } from './components/AiSettingsModal';
import { BrowserAiSettingsModal } from './components/BrowserAiSettingsModal';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MobileQuickActionSheet } from './components/MobileQuickActionSheet';
import { MobileProjectSheet } from './components/MobileProjectSheet';
import {
  MobilePWAInstallBanner,
  PWAInstallButton,
} from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import {
  getProviderDefinition,
  type AiUserSettings,
} from './lib/aiConfig';
import { loadActiveAiSettings, USE_BROWSER_AI } from './lib/aiMode';
import { lockBrowserAiKey } from './lib/browserAiCredentials';

const ActiveAiSettingsModal = USE_BROWSER_AI ? BrowserAiSettingsModal : AiSettingsModal;

const TAB_ITEMS: { id: WorkspaceTab; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'ringkasan', label: 'Ringkasan', icon: LayoutDashboard },
  { id: 'bukukas', label: 'Buku Kas', icon: BookOpen },
  { id: 'kalkulator', label: 'Kalkulator Agronomi', icon: Sprout },
  { id: 'anggaran', label: 'RAB vs Realisasi', icon: Scale },
  { id: 'strategi', label: 'Strategi BEP', icon: TrendingUp },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(false);

  const [activeProjectId, setActiveProjectId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('ringkasan');

  const [subDataMap, setSubDataMap] = useState<
    Record<string, { budgetItems: BudgetItem[]; transactions: Transaction[] }>
  >({});
  const [loadingSubData, setLoadingSubData] = useState(false);

  const [projectSheetOpen, setProjectSheetOpen] = useState(false);
  const [quickActionOpen, setQuickActionOpen] = useState(false);
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [txDefaultKind, setTxDefaultKind] = useState<TransactionKind>('pengeluaran');
  const [smartModalOpen, setSmartModalOpen] = useState(false);
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const [aiSettings, setAiSettings] = useState<AiUserSettings>(() => loadActiveAiSettings());

  const [creatingSample, setCreatingSample] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      lockBrowserAiKey();
      setUser(u);
      setAiSettings(loadActiveAiSettings(u?.uid));
      setAiSettingsOpen(false);
      setAuthReady(true);
      if (!u) {
        setProjects([]);
        setSubDataMap({});
        setActiveProjectId(null);
      }
    });
    return unsub;
  }, []);

  const loadProjects = useCallback(async (uid: string, selectId?: string | null) => {
    setLoadingProjects(true);
    try {
      const list = await fetchUserProjects(uid);
      setProjects(list);
      if (selectId !== undefined) {
        setActiveProjectId(selectId);
      } else {
        setActiveProjectId((curr) => {
          if (curr && list.some((p) => p.id === curr)) return curr;
          return list.length > 0 ? list[0].id : null;
        });
      }
      return list;
    } finally {
      setLoadingProjects(false);
    }
  }, []);

  const loadSubcollections = useCallback(async (uid: string, projectId: string) => {
    setLoadingSubData(true);
    try {
      const data = await fetchProjectSubcollections(uid, projectId);
      setSubDataMap((prev) => ({ ...prev, [projectId]: data }));
    } finally {
      setLoadingSubData(false);
    }
  }, []);

  // Initial load on sign-in
  useEffect(() => {
    if (!authReady || !user) return;
    loadProjects(user.uid);
  }, [authReady, user, loadProjects]);

  // Load subcollections when activeProjectId changes
  useEffect(() => {
    if (!authReady || !user || !activeProjectId) return;
    loadSubcollections(user.uid, activeProjectId);
  }, [authReady, user, activeProjectId, loadSubcollections]);

  // Lazy load subcollections in Portfolio mode for projects not yet cached
  useEffect(() => {
    if (!authReady || !user || activeProjectId !== null || projects.length === 0) return;
    const missing = projects.slice(0, 12).filter((p) => !subDataMap[p.id]);
    if (missing.length === 0) return;
    let cancelled = false;
    Promise.all(
      missing.map(async (p) => {
        const data = await fetchProjectSubcollections(user.uid, p.id);
        return [p.id, data] as const;
      })
    ).then((entries) => {
      if (cancelled) return;
      setSubDataMap((prev) => {
        const next = { ...prev };
        for (const [id, data] of entries) {
          next[id] = data;
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [authReady, user, activeProjectId, projects, subDataMap]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F8FAF7] flex items-center justify-center">
        <div className="text-center space-y-2">
          <img
            src="/src/assets/images/logo_benihlab_1796780856249.jpg"
            alt="Logo BenihLab"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = '/benihlab-logo.svg';
            }}
            className="w-12 h-12 rounded-xl border border-[#E2E8DF] object-cover mx-auto bg-white"
          />
          <p className="font-display text-lg font-bold text-[#18221B]">BenihLab</p>
          <p className="text-xs text-[#526357]">Memeriksa sesi akun...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <SignInScreen />
        <OfflineIndicator />
      </>
    );
  }

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;
  const activeSub = activeProjectId
    ? subDataMap[activeProjectId] ?? { budgetItems: [], transactions: [] }
    : { budgetItems: [], transactions: [] };

  const handleCreateOrUpdateProject = async (
    input: CreateProjectInput,
    applyPresetBudget: boolean,
    editingId?: string
  ) => {
    if (editingId) {
      await updateProjectDetails(editingId, input);
      await loadProjects(user.uid, editingId);
      showToast('Detail proyek berhasil diperbarui.');
      return;
    }

    let initialBudgetLines = undefined;
    if (applyPresetBudget && input.type === 'pertanian' && input.commodityId !== 'custom') {
      const preset = getCommodityPreset(input.commodityId);
      if (preset) {
        const calc = calculateAgronomyPlan(
          input.landAreaSqm,
          preset.items,
          preset.yieldPerHaKg,
          input.estimatedPricePerKg || preset.defaultPricePerKg
        );
        initialBudgetLines = calc.lines.map((l) => ({
          category: l.category,
          itemName: l.itemName,
          quantity: l.scaledQuantity,
          unit: l.unit,
          unitPrice: l.unitPrice,
          plannedAmount: l.subtotal,
          notes: l.notes,
        }));
      }
    }

    const newId = await createProject(user.uid, input, initialBudgetLines);
    await loadProjects(user.uid, newId);
    await loadSubcollections(user.uid, newId);
    setActiveTab('ringkasan');
    showToast('Proyek baru berhasil dibuat.');
  };

  const handleCreateSample = async () => {
    setCreatingSample(true);
    try {
      const sampleId = await createSampleChiliProject(user.uid);
      await loadProjects(user.uid, sampleId);
      await loadSubcollections(user.uid, sampleId);
      setActiveTab('ringkasan');
      showToast('Contoh proyek Cabai Merah 1.000 m² siap dieksplorasi.');
    } finally {
      setCreatingSample(false);
    }
  };

  const handleChangeProjectStatus = async (status: ProjectStatus) => {
    if (!activeProject) return;
    await updateProjectStatus(activeProject.id, status);
    await loadProjects(user.uid, activeProject.id);
    showToast(
      status === 'selesai'
        ? 'Proyek dikunci sebagai Arsip Final.'
        : 'Tahap siklus proyek diperbarui.'
    );
  };

  const handleDeleteProject = async () => {
    if (!activeProject) return;
    const deletedId = activeProject.id;
    await deleteProjectCascade(user.uid, deletedId);
    setSubDataMap((prev) => {
      const next = { ...prev };
      delete next[deletedId];
      return next;
    });
    const list = await loadProjects(user.uid, null);
    if (list && list.length > 0) {
      setActiveProjectId(list[0].id);
    }
    showToast('Proyek berhasil dihapus.');
  };

  const handleSaveTransaction = async (input: SaveTransactionInput) => {
    if (!activeProject) return;
    await saveTransaction(user.uid, activeProject.id, input);
    await loadSubcollections(user.uid, activeProject.id);
    showToast(input.id ? 'Transaksi diperbarui.' : 'Transaksi berhasil dicatat.');
  };

  const handleSaveTransactionBatch = async (items: SaveTransactionInput[]) => {
    if (!activeProject || items.length === 0) return;
    for (const item of items) {
      await saveTransaction(user.uid, activeProject.id, item);
    }
    await loadSubcollections(user.uid, activeProject.id);
    showToast(`${items.length} transaksi dari nota/catatan AI berhasil dicatat.`);
  };

  const handleDeleteTransaction = async (txId: string) => {
    if (!activeProject) return;
    await deleteTransaction(activeProject.id, txId);
    await loadSubcollections(user.uid, activeProject.id);
    showToast('Transaksi dihapus.');
  };

  const handleSaveBudgetItem = async (input: SaveBudgetItemInput) => {
    if (!activeProject) return;
    await saveBudgetItem(user.uid, activeProject.id, input);
    const updatedSub = await fetchProjectSubcollections(user.uid, activeProject.id);
    setSubDataMap((prev) => ({ ...prev, [activeProject.id]: updatedSub }));
    const newTotal = updatedSub.budgetItems.reduce((s, b) => s + b.plannedAmount, 0);
    await updateProjectDetails(activeProject.id, { plannedBudgetTotal: newTotal });
    await loadProjects(user.uid, activeProject.id);
    showToast(input.id ? 'Pos RAB diperbarui.' : 'Pos RAB ditambahkan.');
  };

  const handleDeleteBudgetItem = async (itemId: string) => {
    if (!activeProject) return;
    await deleteBudgetItem(activeProject.id, itemId);
    const updatedSub = await fetchProjectSubcollections(user.uid, activeProject.id);
    setSubDataMap((prev) => ({ ...prev, [activeProject.id]: updatedSub }));
    const newTotal = updatedSub.budgetItems.reduce((s, b) => s + b.plannedAmount, 0);
    await updateProjectDetails(activeProject.id, { plannedBudgetTotal: newTotal });
    await loadProjects(user.uid, activeProject.id);
    showToast('Pos RAB dihapus.');
  };

  const handleApplyAgronomyPlan = async (
    replaceExisting: boolean,
    plan: {
      commodityId: string;
      commodityName: string;
      landAreaSqm: number;
      landUnitDisplay: LandUnit;
      estimatedHarvestDays: number;
      estimatedYieldKg: number;
      estimatedPricePerKg: number;
      yieldUnit: string;
      totalCost: number;
      lines: {
        category: BudgetCategory;
        itemName: string;
        quantity: number;
        unit: string;
        unitPrice: number;
        plannedAmount: number;
        notes: string;
      }[];
    }
  ) => {
    if (!activeProject) return;
    await applyAgronomyPlanToProject(
      user.uid,
      activeProject.id,
      activeSub.budgetItems,
      replaceExisting,
      plan
    );
    await Promise.all([
      loadProjects(user.uid, activeProject.id),
      loadSubcollections(user.uid, activeProject.id),
    ]);
    showToast('Rencana bibit, pupuk, dan estimasi panen diterapkan ke RAB.');
  };

  const openNewTransaction = (kind: TransactionKind) => {
    setEditingTx(null);
    setTxDefaultKind(kind);
    setTxModalOpen(true);
  };

  const activeTabLabel = TAB_ITEMS.find((t) => t.id === activeTab)?.label ?? 'Ringkasan';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-[#E2E8DF]">
      {/* Brand Wordmark */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-[#E2E8DF] shrink-0">
        <button
          type="button"
          onClick={() => setActiveProjectId(null)}
          className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#18221B] whitespace-nowrap"
        >
          <img
            src="/src/assets/images/logo_benihlab_1796780856249.jpg"
            alt="Logo BenihLab"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = '/benihlab-logo.svg';
            }}
            className="w-7 h-7 rounded-lg object-cover border border-[#E2E8DF] bg-white"
          />
          BenihLab
        </button>
      </div>

      {/* Scrollable Nav */}
      <div className="flex-1 overflow-y-auto px-3 py-4 space-y-6">
        {/* Portfolio Link */}
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setActiveProjectId(null)}
            className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              activeProjectId === null
                ? 'bg-[#EFF6F1] text-[#1B5E3A]'
                : 'text-[#526357] hover:bg-[#F8FAF7] hover:text-[#18221B]'
            }`}
          >
            <FolderKanban className="w-4 h-4 shrink-0" />
            <span>Semua Proyek ({projects.length})</span>
          </button>
          <PWAInstallButton
            variant="sidebar"
            onInstalled={() => showToast('BenihLab berhasil dipasang ke perangkat.')}
          />
        </div>

        {/* Project Navigation Tabs (when a project is selected) */}
        {activeProject && (
          <div className="space-y-1">
            <p className="px-3 text-[11px] font-semibold text-[#526357]">
              Menu Proyek Aktif
            </p>
            <nav className="space-y-0.5 pt-1">
              {TAB_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#1B5E3A] text-white'
                        : 'text-[#526357] hover:bg-[#F1F5F0] hover:text-[#18221B]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        {/* Projects Switcher */}
        <div className="space-y-1.5">
          <div className="px-3 flex items-center justify-between">
            <p className="text-[11px] font-semibold text-[#526357]">
              Daftar Lahan &amp; Bisnis
            </p>
            <button
              type="button"
              onClick={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
              className="text-xs font-semibold text-[#1B5E3A] hover:underline whitespace-nowrap"
            >
              + Baru
            </button>
          </div>

          <div className="space-y-0.5">
            {projects.map((p) => {
              const selected = p.id === activeProjectId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActiveProjectId(p.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                    selected
                      ? 'bg-[#EFF6F1] text-[#18221B]'
                      : 'text-[#526357] hover:bg-[#F8FAF7] hover:text-[#18221B]'
                  }`}
                >
                  <p className={`text-xs truncate ${selected ? 'font-semibold text-[#1B5E3A]' : 'font-medium'}`}>
                    {p.name}
                  </p>
                  <p className="text-[11px] text-[#526357] truncate mt-0.5">
                    {p.commodityName}
                  </p>
                </button>
              );
            })}
            {projects.length === 0 && !loadingProjects && (
              <p className="px-3 py-2 text-xs text-[#526357]">
                Belum ada proyek tersimpan.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* User Footer */}
      <div className="p-4 border-t border-[#E2E8DF] flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#18221B] truncate">
            {user.displayName || 'Pengguna BenihLab'}
          </p>
          <p className="text-[11px] text-[#526357] truncate">{user.email}</p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setAiSettingsOpen(true)}
            title={`Pengaturan AI (${getProviderDefinition(aiSettings.provider).label} · ${aiSettings.model})`}
            className="p-2 text-[#526357] hover:text-[#1B5E3A] hover:bg-[#EFF6F1] rounded-lg transition-colors"
            aria-label="Pengaturan AI"
          >
            <Settings className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => signOut(auth)}
            title="Keluar akun"
            className="p-2 text-[#526357] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-lg transition-colors"
            aria-label="Keluar akun"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAF7] text-[#18221B] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen no-print">
        {sidebarContent}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Contextual Top Bar (Compact 52px App Bar on Mobile, 56px Breadcrumb Header on Desktop) */}
        <header className="h-[52px] lg:h-14 bg-white/95 backdrop-blur-md border-b border-[#E2E8DF] px-3.5 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-20 no-print">
          {/* Mobile Project Switcher Trigger */}
          <button
            type="button"
            onClick={() => setProjectSheetOpen(true)}
            className="lg:hidden min-h-[44px] flex items-center gap-2.5 pr-2 py-1 rounded-xl hover:bg-[#F1F5F0] active:scale-[0.98] transition-transform min-w-0"
            aria-label="Pilih proyek atau buka menu akun"
          >
            <img
              src="/src/assets/images/logo_benihlab_1796780856249.jpg"
              alt="Logo BenihLab"
              referrerPolicy="no-referrer"
              onError={(e) => {
                e.currentTarget.src = '/benihlab-logo.svg';
              }}
              className="w-7 h-7 rounded-lg object-cover border border-[#E2E8DF] bg-white shrink-0"
            />
            <div className="text-left min-w-0">
              <div className="flex items-center gap-1 min-w-0">
                <span className="font-display text-sm font-bold text-[#18221B] truncate max-w-[175px] sm:max-w-[260px]">
                  {activeProject ? activeProject.name : 'BenihLab'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-[#526357] shrink-0" />
              </div>
              <p className="text-[11px] text-[#526357] truncate leading-none mt-0.5">
                {activeProject ? activeTabLabel : `Semua Proyek (${projects.length})`}
              </p>
            </div>
          </button>

          {/* Desktop Breadcrumb */}
          <div className="hidden lg:flex items-center gap-2 text-xs text-[#526357] min-w-0">
            <button
              type="button"
              onClick={() => setActiveProjectId(null)}
              className="hover:text-[#18221B] whitespace-nowrap shrink-0"
            >
              Portofolio
            </button>
            {activeProject ? (
              <>
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-[#18221B] truncate max-w-xs">
                  {activeProject.name}
                </span>
                <span aria-hidden="true">/</span>
                <span className="whitespace-nowrap shrink-0">
                  {activeTabLabel}
                </span>
              </>
            ) : (
              <>
                <span aria-hidden="true">/</span>
                <span className="font-semibold text-[#18221B] whitespace-nowrap">
                  Semua Proyek
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeProject && activeProject.status !== 'selesai' ? (
              <>
                {/* Mobile: opens tactile Quick Action Sheet (AI Scan / Expense / Income) */}
                <button
                  type="button"
                  onClick={() => setQuickActionOpen(true)}
                  className="lg:hidden inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] active:scale-95 rounded-xl transition-transform whitespace-nowrap shrink-0"
                >
                  <Plus className="w-4 h-4" />
                  Catat
                </button>
                {/* Desktop: direct transaction modal */}
                <button
                  type="button"
                  onClick={() => openNewTransaction('pengeluaran')}
                  className="hidden lg:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat Transaksi
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setEditingProject(null);
                  setProjectModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 min-h-[38px] lg:min-h-0 px-3.5 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] active:scale-95 lg:active:scale-100 rounded-xl lg:rounded-lg transition-all whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Proyek Baru
              </button>
            )}
          </div>
        </header>

        {/* Print-only Formal Report Header */}
        <div className="hidden print-only border-b border-black/20 pb-3 mb-5 px-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img
                src="/benihlab-logo.svg"
                alt="Logo BenihLab"
                className="w-8 h-8 rounded-md"
              />
              <div>
                <p className="font-display text-lg font-bold">Laporan Pembukuan BenihLab</p>
                <p className="text-xs text-gray-600">
                  Akun: {user.displayName || user.email}
                </p>
              </div>
            </div>
            <p className="text-xs font-mono-num text-gray-600">
              Dicetak: {new Date().toLocaleDateString('id-ID', { dateStyle: 'long' })}
            </p>
          </div>
        </div>

        {/* Main Viewport */}
        <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 pt-5 pb-24 lg:py-6">
          <MobilePWAInstallBanner
            onInstalled={() => showToast('BenihLab berhasil dipasang ke perangkat.')}
          />
          {loadingProjects && projects.length === 0 ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-24 bg-[#EAEFE9] rounded-xl" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="h-28 bg-[#EAEFE9] rounded-xl" />
                <div className="h-28 bg-[#EAEFE9] rounded-xl" />
                <div className="h-28 bg-[#EAEFE9] rounded-xl" />
                <div className="h-28 bg-[#EAEFE9] rounded-xl" />
              </div>
              <div className="h-72 bg-[#EAEFE9] rounded-xl" />
            </div>
          ) : !activeProject ? (
            <PortfolioView
              projects={projects}
              subDataMap={subDataMap}
              onSelectProject={(id) => {
                setActiveProjectId(id);
                setActiveTab('ringkasan');
              }}
              onCreateProject={() => {
                setEditingProject(null);
                setProjectModalOpen(true);
              }}
              onCreateSample={handleCreateSample}
              creatingSample={creatingSample}
            />
          ) : loadingSubData && !subDataMap[activeProject.id] ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-24 bg-[#EAEFE9] rounded-xl" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="h-28 bg-[#EAEFE9] rounded-xl" />
                <div className="h-28 bg-[#EAEFE9] rounded-xl" />
                <div className="h-28 bg-[#EAEFE9] rounded-xl" />
                <div className="h-28 bg-[#EAEFE9] rounded-xl" />
              </div>
            </div>
          ) : (
            <>
              {activeTab === 'ringkasan' && (
                <OverviewView
                  project={activeProject}
                  budgetItems={activeSub.budgetItems}
                  transactions={activeSub.transactions}
                  onNavigateTab={setActiveTab}
                  onOpenNewTx={openNewTransaction}
                  onEditProject={() => {
                    setEditingProject(activeProject);
                    setProjectModalOpen(true);
                  }}
                  onChangeStatus={handleChangeProjectStatus}
                  onDeleteProject={handleDeleteProject}
                />
              )}
              {activeTab === 'bukukas' && (
                <LedgerView
                  project={activeProject}
                  budgetItems={activeSub.budgetItems}
                  transactions={activeSub.transactions}
                  onAddTx={openNewTransaction}
                  onOpenSmartEntry={() => setSmartModalOpen(true)}
                  onEditTx={(tx) => {
                    setEditingTx(tx);
                    setTxDefaultKind(tx.kind);
                    setTxModalOpen(true);
                  }}
                  onDeleteTx={handleDeleteTransaction}
                />
              )}
              {activeTab === 'kalkulator' && (
                <AgronomyCalculatorView
                  project={activeProject}
                  budgetItems={activeSub.budgetItems}
                  onApplyToProject={handleApplyAgronomyPlan}
                />
              )}
              {activeTab === 'anggaran' && (
                <BudgetVarianceView
                  project={activeProject}
                  budgetItems={activeSub.budgetItems}
                  transactions={activeSub.transactions}
                  onSaveBudgetItem={handleSaveBudgetItem}
                  onDeleteBudgetItem={handleDeleteBudgetItem}
                  onGoToCalculator={() => setActiveTab('kalkulator')}
                  onGoToStrategy={() => setActiveTab('strategi')}
                />
              )}
              {activeTab === 'strategi' && (
                <StrategyBepView
                  project={activeProject}
                  budgetItems={activeSub.budgetItems}
                  transactions={activeSub.transactions}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      <ProjectModal
        isOpen={projectModalOpen}
        editingProject={editingProject}
        onClose={() => {
          setProjectModalOpen(false);
          setEditingProject(null);
        }}
        onSubmit={handleCreateOrUpdateProject}
      />

      {activeProject && (
        <>
          <TransactionModal
            isOpen={txModalOpen}
            project={activeProject}
            editingTx={editingTx}
            defaultKind={txDefaultKind}
            onClose={() => {
              setTxModalOpen(false);
              setEditingTx(null);
            }}
            onSubmit={handleSaveTransaction}
          />
          <SmartReceiptModal
            isOpen={smartModalOpen}
            project={activeProject}
            onClose={() => setSmartModalOpen(false)}
            onSaveBatch={handleSaveTransactionBatch}
          />
        </>
      )}

      {aiSettingsOpen && (
        <ActiveAiSettingsModal
          key={user.uid}
          uid={user.uid}
          onClose={() => setAiSettingsOpen(false)}
          onSaved={(next) => {
            if (auth.currentUser?.uid !== user.uid) return;
            setAiSettings(next);
            showToast(`Pengaturan AI disimpan (${getProviderDefinition(next.provider).label}).`);
          }}
        />
      )}

      {/* Mobile Bottom Navigation & Interactive Bottom Sheets */}
      <MobileBottomNav
        activeProject={activeProject}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenNewProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
        onOpenProjectSheet={() => setProjectSheetOpen(true)}
      />

      <MobileQuickActionSheet
        isOpen={quickActionOpen}
        project={activeProject}
        onClose={() => setQuickActionOpen(false)}
        onOpenSmartEntry={() => setSmartModalOpen(true)}
        onOpenNewTx={openNewTransaction}
        onOpenNewProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
      />

      <MobileProjectSheet
        isOpen={projectSheetOpen}
        user={user}
        projects={projects}
        activeProjectId={activeProjectId}
        aiSettings={aiSettings}
        onClose={() => setProjectSheetOpen(false)}
        onSelectProject={(id) => {
          setActiveProjectId(id);
          if (id) setActiveTab('ringkasan');
        }}
        onCreateProject={() => {
          setEditingProject(null);
          setProjectModalOpen(true);
        }}
        onOpenAiSettings={() => setAiSettingsOpen(true)}
        onSignOut={() => signOut(auth)}
        onInstalled={() => showToast('BenihLab berhasil dipasang ke perangkat.')}
      />

      <OfflineIndicator />

      {/* Subtle Toast Notification */}
      {toastMsg && (
        <div
          role="status"
          className="fixed bottom-20 lg:bottom-5 right-4 lg:right-5 left-4 sm:left-auto z-50 flex items-center gap-2 bg-[#18221B] text-white text-xs font-medium px-4 py-3 rounded-xl lg:rounded-lg shadow-lg no-print"
        >
          <CheckCircle2 className="w-4 h-4 text-[#4ADE80] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
