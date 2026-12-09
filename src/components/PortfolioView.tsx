import { ArrowRight, Plus } from 'lucide-react';
import type { BudgetItem, Project, Transaction } from '../types';
import {
  computeProjectSummary,
  formatIDR,
  formatLandArea,
  formatNumber,
} from '../lib/calculations';
import { PROJECT_STATUS_META } from '../lib/presets';

interface PortfolioViewProps {
  projects: Project[];
  subDataMap: Record<string, { budgetItems: BudgetItem[]; transactions: Transaction[] }>;
  onSelectProject: (projectId: string) => void;
  onCreateProject: () => void;
  onCreateSample: () => Promise<void>;
  creatingSample: boolean;
}

export function PortfolioView({
  projects,
  subDataMap,
  onSelectProject,
  onCreateProject,
  onCreateSample,
  creatingSample,
}: PortfolioViewProps) {
  const rows = projects.map((project) => {
    const sub = subDataMap[project.id] ?? { budgetItems: [], transactions: [] };
    const summary = computeProjectSummary(project, sub.transactions, sub.budgetItems);
    return { project, summary };
  });

  const totals = rows.reduce(
    (acc, r) => ({
      planned: acc.planned + r.summary.plannedBudget,
      expense: acc.expense + r.summary.totalExpense,
      income: acc.income + r.summary.totalIncome,
      net: acc.net + r.summary.netProfit,
      estRev: acc.estRev + r.summary.estimatedRevenue,
    }),
    { planned: 0, expense: 0, income: 0, net: 0, estRev: 0 }
  );

  const portfolioRoi = totals.expense > 0 ? (totals.net / totals.expense) * 100 : 0;

  if (projects.length === 0) {
    return (
      <div className="bg-white border border-[#E2E8DF] rounded-xl p-10 sm:p-14 text-center max-w-2xl mx-auto my-8 space-y-5">
        <div className="w-16 h-16 rounded-2xl bg-white border border-[#E2E8DF] flex items-center justify-center mx-auto overflow-hidden">
          <img
            src="/src/assets/images/logo_benihlab_1796780856249.jpg"
            alt="Logo BenihLab"
            referrerPolicy="no-referrer"
            onError={(e) => {
              e.currentTarget.src = '/benihlab-logo.svg';
            }}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-[#18221B]">
            Selamat Datang di BenihLab
          </h1>
          <p className="text-sm text-[#526357] leading-relaxed max-w-lg mx-auto">
            Mulai dengan membuat proyek lahan pertanian atau unit bisnis pertama Anda. Anda juga dapat memuat proyek percontohan Cabai Merah 1.000 m² untuk langsung menjelajahi RAB, kalkulator, dan simulasi BEP.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onCreateProject}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Buat Proyek Pertama
          </button>
          <button
            type="button"
            disabled={creatingSample}
            onClick={onCreateSample}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-[#18221B] bg-[#F1F5F0] hover:bg-[#E3ECE2] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
          >
            {creatingSample ? 'Menyiapkan Contoh...' : 'Muat Contoh Cabai 1.000 m²'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#18221B]">
            Ringkasan Portofolio Semua Proyek
          </h1>
          <p className="text-xs text-[#526357] mt-0.5">
            Gabungan modal keluar, pemasukan panen, dan profitabilitas dari {projects.length} lahan &amp; unit usaha Anda.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateProject}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] rounded-lg transition-colors self-start whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          Proyek Baru
        </button>
      </div>

      {/* 4-Column Portfolio KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8DF] rounded-xl p-5 space-y-1.5">
          <p className="text-xs text-[#526357]">Total Modal Keluar Gabungan</p>
          <p className="font-mono-num text-2xl font-bold text-[#18221B]">
            {formatIDR(totals.expense)}
          </p>
          <p className="text-xs text-[#526357] font-mono-num">
            Total RAB: {formatIDR(totals.planned)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8DF] rounded-xl p-5 space-y-1.5">
          <p className="text-xs text-[#526357]">Total Pemasukan / Panen</p>
          <p className="font-mono-num text-2xl font-bold text-[#15803D]">
            {formatIDR(totals.income)}
          </p>
          <p className="text-xs text-[#526357] font-mono-num">
            Potensi Omzet: {formatIDR(totals.estRev)}
          </p>
        </div>
        <div className="bg-white border border-[#E2E8DF] rounded-xl p-5 space-y-1.5">
          <p className="text-xs text-[#526357]">Laba / Rugi Bersih Portofolio</p>
          <p
            className={`font-mono-num text-2xl font-bold ${
              totals.net >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
            }`}
          >
            {totals.net >= 0 ? '+' : ''}
            {formatIDR(totals.net)}
          </p>
          <p className="text-xs text-[#526357] font-mono-num">
            ROI Gabungan: {formatNumber(portfolioRoi, 1)}%
          </p>
        </div>
        <div className="bg-white border border-[#E2E8DF] rounded-xl p-5 space-y-1.5">
          <p className="text-xs text-[#526357]">Total Proyek Terdaftar</p>
          <p className="font-mono-num text-2xl font-bold text-[#18221B]">
            {projects.length} Proyek
          </p>
          <p className="text-xs text-[#526357]">
            {projects.filter((p) => p.type === 'pertanian').length} Pertanian ·{' '}
            {projects.filter((p) => p.type === 'bisnis').length} Bisnis Umum
          </p>
        </div>
      </div>

      {/* Projects Comparison Table */}
      <div className="bg-white border border-[#E2E8DF] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8DF]">
          <h2 className="font-display text-sm font-bold text-[#18221B]">
            Daftar Lahan, Musim Tanam &amp; Unit Usaha
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8DF] bg-[#F8FAF7] text-[11px] font-semibold text-[#526357]">
                <th className="py-2.5 px-5">Nama Proyek &amp; Komoditas</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Target RAB</th>
                <th className="py-2.5 px-4 text-right">Modal Keluar</th>
                <th className="py-2.5 px-4 text-right">Pemasukan</th>
                <th className="py-2.5 px-4 text-right">Progres BEP</th>
                <th className="py-2.5 px-5 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF4EE] text-sm">
              {rows.map(({ project, summary }) => (
                <tr
                  key={project.id}
                  onClick={() => onSelectProject(project.id)}
                  className="hover:bg-[#F8FAF7] cursor-pointer transition-colors"
                >
                  <td className="py-3.5 px-5">
                    <p className="font-semibold text-[#18221B]">{project.name}</p>
                    <p className="text-xs text-[#526357] mt-0.5">
                      {project.type === 'pertanian' ? 'Pertanian' : 'Bisnis'} ·{' '}
                      {project.commodityName}
                      {project.type === 'pertanian' && project.landAreaSqm > 0
                        ? ` · ${formatLandArea(project.landAreaSqm, project.landUnitDisplay)}`
                        : ''}
                    </p>
                  </td>
                  <td
                    className={`py-3.5 px-4 text-xs font-medium whitespace-nowrap ${
                      PROJECT_STATUS_META[project.status].colorClass
                    }`}
                  >
                    {PROJECT_STATUS_META[project.status].label}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-num text-xs text-[#526357] whitespace-nowrap">
                    {formatIDR(summary.plannedBudget)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-num text-xs font-semibold text-[#18221B] whitespace-nowrap">
                    {formatIDR(summary.totalExpense)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-num text-xs font-semibold text-[#15803D] whitespace-nowrap">
                    {formatIDR(summary.totalIncome)}
                  </td>
                  <td className="py-3.5 px-4 text-right font-mono-num text-xs font-semibold text-[#1B5E3A] whitespace-nowrap">
                    {formatNumber(Math.min(100, summary.bepProgressPercent), 1)}%
                  </td>
                  <td className="py-3.5 px-5 text-right whitespace-nowrap">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1B5E3A]">
                      Buka <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
