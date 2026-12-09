import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowUpRight,
  Download,
  Lock,
  Pencil,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
import type {
  BudgetItem,
  Project,
  ProjectStatus,
  Transaction,
  WorkspaceTab,
} from '../types';
import {
  computeBudgetVariance,
  computeProjectSummary,
  estimateHarvestDate,
  formatDateID,
  formatIDR,
  formatLandArea,
  formatNumber,
} from '../lib/calculations';
import { getCategoryLabel, PROJECT_STATUS_META } from '../lib/presets';
import { exportProjectToCsv } from '../lib/exportUtils';

interface OverviewViewProps {
  project: Project;
  budgetItems: BudgetItem[];
  transactions: Transaction[];
  onNavigateTab: (tab: WorkspaceTab) => void;
  onOpenNewTx: (kind: 'pengeluaran' | 'pemasukan') => void;
  onEditProject: () => void;
  onChangeStatus: (status: ProjectStatus) => Promise<void>;
  onDeleteProject: () => Promise<void>;
}

export function OverviewView({
  project,
  budgetItems,
  transactions,
  onNavigateTab,
  onOpenNewTx,
  onEditProject,
  onChangeStatus,
  onDeleteProject,
}: OverviewViewProps) {
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const summary = computeProjectSummary(project, transactions, budgetItems);
  const varianceRows = computeBudgetVariance(budgetItems, transactions);
  const isLocked = project.status === 'selesai';

  const chartData = varianceRows.slice(0, 7).map((r) => ({
    name: r.label.split(' ')[0],
    fullLabel: r.label,
    Anggaran: Math.round(r.planned),
    Realisasi: Math.round(r.actual),
  }));

  const recentTx = transactions.slice(0, 6);
  const bepPrice =
    project.estimatedYieldKg > 0
      ? Math.max(summary.plannedBudget, summary.totalExpense) / project.estimatedYieldKg
      : 0;
  const bepVolume =
    project.estimatedPricePerKg > 0
      ? Math.max(summary.plannedBudget, summary.totalExpense) / project.estimatedPricePerKg
      : 0;

  const handleStatusSelect = async (next: ProjectStatus) => {
    if (next === project.status || isLocked) return;
    if (next === 'selesai') {
      setConfirmFinalize(true);
      return;
    }
    setStatusUpdating(true);
    try {
      await onChangeStatus(next);
    } finally {
      setStatusUpdating(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Project Header Info Strip */}
      <div className="bg-white border border-[#E2E8DF] rounded-xl p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#526357]">
            <span>{project.type === 'pertanian' ? 'Pertanian' : 'Bisnis Umum'}</span>
            <span aria-hidden="true">·</span>
            <span>{project.commodityName}</span>
            {project.type === 'pertanian' && project.landAreaSqm > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono-num">
                  {formatLandArea(project.landAreaSqm, project.landUnitDisplay)}
                </span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span className={`font-medium ${PROJECT_STATUS_META[project.status].colorClass}`}>
              {PROJECT_STATUS_META[project.status].label}
            </span>
          </div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#18221B]">
            {project.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#526357]">
            <span>Mulai: {formatDateID(project.plantingDate)}</span>
            {project.type === 'pertanian' && project.estimatedHarvestDays > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  Estimasi Panen:{' '}
                  <strong className="font-medium text-[#18221B]">
                    {estimateHarvestDate(project.plantingDate, project.estimatedHarvestDays)}
                  </strong>{' '}
                  ({project.estimatedHarvestDays} HST)
                </span>
              </>
            )}
            {project.notes && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-md">{project.notes}</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => exportProjectToCsv(project, transactions, budgetItems)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#18221B] bg-[#F8FAF7] hover:bg-[#EFF4EE] border border-[#D4DDD3] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Ekspor CSV
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#18221B] bg-[#F8FAF7] hover:bg-[#EFF4EE] border border-[#D4DDD3] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak / PDF
          </button>
          {!isLocked && (
            <button
              type="button"
              onClick={onEditProject}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#18221B] bg-[#F8FAF7] hover:bg-[#EFF4EE] border border-[#D4DDD3] rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit Proyek
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Financial KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8DF] rounded-xl p-5 space-y-2">
          <p className="text-xs font-medium text-[#526357]">Total Modal Keluar</p>
          <p className="font-mono-num text-2xl font-bold text-[#18221B]">
            {formatIDR(summary.totalExpense)}
          </p>
          <p className="text-xs text-[#526357]">
            Dari RAB{' '}
            <span className="font-mono-num font-medium text-[#18221B]">
              {formatIDR(summary.plannedBudget)}
            </span>{' '}
            ({formatNumber(summary.budgetUtilizationPercent, 1)}%)
          </p>
        </div>

        <div className="bg-white border border-[#E2E8DF] rounded-xl p-5 space-y-2">
          <p className="text-xs font-medium text-[#526357]">
            {project.type === 'pertanian' ? 'Pemasukan / Hasil Panen' : 'Total Pemasukan'}
          </p>
          <p className="font-mono-num text-2xl font-bold text-[#15803D]">
            {formatIDR(summary.totalIncome)}
          </p>
          <p className="text-xs text-[#526357]">
            Target omzet:{' '}
            <span className="font-mono-num font-medium text-[#18221B]">
              {formatIDR(summary.estimatedRevenue)}
            </span>
          </p>
        </div>

        <div className="bg-white border border-[#E2E8DF] rounded-xl p-5 space-y-2">
          <p className="text-xs font-medium text-[#526357]">Laba / Rugi Realisasi</p>
          <p
            className={`font-mono-num text-2xl font-bold ${
              summary.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
            }`}
          >
            {summary.netProfit >= 0 ? '+' : ''}
            {formatIDR(summary.netProfit)}
          </p>
          <p className="text-xs text-[#526357]">
            ROI Saat Ini:{' '}
            <span
              className={`font-mono-num font-medium ${
                summary.roiPercent >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
              }`}
            >
              {summary.roiPercent >= 0 ? '+' : ''}
              {formatNumber(summary.roiPercent, 1)}%
            </span>{' '}
            · Target {formatNumber(summary.projectedRoiPercent, 0)}%
          </p>
        </div>

        <div className="bg-white border border-[#E2E8DF] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#526357]">Progres Balik Modal (BEP)</span>
            <span className="font-mono-num font-semibold text-[#1B5E3A]">
              {formatNumber(Math.min(100, summary.bepProgressPercent), 1)}%
            </span>
          </div>
          <div className="w-full h-2 bg-[#EFF4EE] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#1B5E3A] rounded-full transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, summary.bepProgressPercent))}%` }}
            />
          </div>
          <p className="text-xs text-[#526357]">
            {summary.remainingToBep <= 0 ? (
              <span className="font-medium text-[#15803D]">
                Modal sudah kembali — fase untung bersih
              </span>
            ) : (
              <>
                Kurang{' '}
                <span className="font-mono-num font-medium text-[#18221B]">
                  {formatIDR(summary.remainingToBep)}
                </span>{' '}
                untuk impas
              </>
            )}
          </p>
        </div>
      </div>

      {/* Main Analytics + Target BEP Strip */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Budget vs Actual Chart */}
        <div className="xl:col-span-8 bg-white border border-[#E2E8DF] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E2E8DF]">
            <div>
              <h2 className="font-display text-sm font-bold text-[#18221B]">
                Perbandingan Anggaran (RAB) vs Realisasi per Kategori
              </h2>
              <p className="text-xs text-[#526357] mt-0.5">
                Pantau pos pengeluaran terbesar untuk menjaga efisiensi modal.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('anggaran')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1B5E3A] hover:underline whitespace-nowrap shrink-0 no-print"
            >
              Lihat Detail RAB
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {chartData.length > 0 ? (
            <div className="h-64 pt-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E8EEE7" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fontSize: 12, fill: '#526357' }}
                    axisLine={{ stroke: '#E2E8DF' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatIDR(v, true)}
                    tick={{ fontSize: 11, fill: '#526357' }}
                    axisLine={false}
                    tickLine={false}
                    width={72}
                  />
                  <Tooltip
                    formatter={(value) => formatIDR(Number(value) || 0)}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullLabel ?? ''
                    }
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E2E8DF',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="Anggaran" fill="#CBD8CE" radius={[4, 4, 0, 0]} maxBarSize={32} />
                  <Bar dataKey="Realisasi" fill="#1B5E3A" radius={[4, 4, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center py-12 text-center">
              <p className="text-sm font-medium text-[#18221B]">
                Belum ada rincian RAB atau pengeluaran tercatat
              </p>
              <p className="text-xs text-[#526357] mt-1 max-w-sm">
                Gunakan Kalkulator Agronomi untuk menyusun RAB otomatis atau catat transaksi modal pertama Anda.
              </p>
              <div className="flex items-center gap-2 mt-4 no-print">
                <button
                  type="button"
                  onClick={() => onNavigateTab('kalkulator')}
                  className="px-3.5 py-2 text-xs font-medium text-[#18221B] bg-[#F1F5F0] hover:bg-[#E4ECE3] rounded-lg transition-colors whitespace-nowrap"
                >
                  Buka Kalkulator
                </button>
                {!isLocked && (
                  <button
                    type="button"
                    onClick={() => onOpenNewTx('pengeluaran')}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] rounded-lg transition-colors whitespace-nowrap"
                  >
                    Catat Modal Keluar
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Target BEP & Lifecycle Panel */}
        <div className="xl:col-span-4 bg-white border border-[#E2E8DF] rounded-xl p-5 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8DF]">
              <h2 className="font-display text-sm font-bold text-[#18221B]">
                Target Panen &amp; Titik Impas
              </h2>
              <button
                type="button"
                onClick={() => onNavigateTab('strategi')}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#1B5E3A] hover:underline whitespace-nowrap no-print"
              >
                Simulasi BEP
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-xs text-[#526357]">
                  {project.type === 'pertanian' ? 'Prediksi Total Panen' : 'Target Volume Penjualan'}
                </dt>
                <dd className="font-mono-num text-sm font-semibold text-[#18221B]">
                  {formatNumber(project.estimatedYieldKg, 1)} {project.yieldUnit}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-xs text-[#526357]">Estimasi Harga Jual</dt>
                <dd className="font-mono-num text-sm font-semibold text-[#18221B]">
                  {formatIDR(project.estimatedPricePerKg)}/{project.yieldUnit}
                </dd>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#EFF4EE]">
                <dt className="text-xs text-[#526357]">BEP Harga (Minimal Impas)</dt>
                <dd className="font-mono-num text-sm font-semibold text-[#B45309]">
                  {bepPrice > 0 ? `${formatIDR(bepPrice)}/${project.yieldUnit}` : '-'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-xs text-[#526357]">BEP Volume (Minimal Terjual)</dt>
                <dd className="font-mono-num text-sm font-semibold text-[#18221B]">
                  {bepVolume > 0 ? `${formatNumber(bepVolume, 1)} ${project.yieldUnit}` : '-'}
                </dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-xs text-[#526357]">Realisasi Terjual Saat Ini</dt>
                <dd className="font-mono-num text-sm font-semibold text-[#15803D]">
                  {formatNumber(summary.actualYieldSold, 1)} {project.yieldUnit}
                </dd>
              </div>
            </dl>
          </div>

          {/* Lifecycle Status Switcher */}
          <div className="pt-4 border-t border-[#E2E8DF] space-y-2.5 no-print">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#526357]">Tahap Siklus Proyek</span>
              {isLocked && (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#526357]">
                  <Lock className="w-3 h-3" /> Terkunci
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(['perencanaan', 'berjalan', 'panen', 'selesai'] as ProjectStatus[]).map((st) => {
                const active = project.status === st;
                return (
                  <button
                    key={st}
                    type="button"
                    disabled={isLocked || statusUpdating || active}
                    onClick={() => handleStatusSelect(st)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#1B5E3A] text-white border-[#1B5E3A]'
                        : 'bg-[#F8FAF7] text-[#526357] border-[#E2E8DF] hover:text-[#18221B] hover:border-[#C5D2C4] disabled:opacity-50'
                    }`}
                  >
                    {PROJECT_STATUS_META[st].label}
                  </button>
                );
              })}
            </div>

            {confirmFinalize && (
              <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-lg p-3 space-y-2">
                <p className="text-xs text-[#92400E] leading-relaxed">
                  Menandai proyek <strong>Selesai (Arsip)</strong> akan mengunci data proyek, RAB, dan transaksi agar riwayat pembukuan tetap utuh. Lanjutkan?
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      setStatusUpdating(true);
                      try {
                        await onChangeStatus('selesai');
                        setConfirmFinalize(false);
                      } finally {
                        setStatusUpdating(false);
                      }
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#B45309] hover:bg-[#92400E] rounded-md"
                  >
                    Ya, Kunci Arsip
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmFinalize(false)}
                    className="px-3 py-1.5 text-xs font-medium text-[#526357] hover:text-[#18221B]"
                  >
                    Batal
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Recent Transactions Table */}
      <div className="bg-white border border-[#E2E8DF] rounded-xl overflow-hidden print-break-inside-avoid">
        <div className="px-5 py-4 border-b border-[#E2E8DF] flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-sm font-bold text-[#18221B]">
              Transaksi Terbaru
            </h2>
            <p className="text-xs text-[#526357] mt-0.5">
              Catatan arus modal keluar dan penjualan hasil panen terkini.
            </p>
          </div>
          <div className="flex items-center gap-3 no-print">
            {!isLocked && (
              <button
                type="button"
                onClick={() => onOpenNewTx('pemasukan')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1B5E3A] bg-[#EFF6F1] hover:bg-[#E1EFE5] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat Panen / Pemasukan
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigateTab('bukukas')}
              className="text-xs font-medium text-[#1B5E3A] hover:underline whitespace-nowrap"
            >
              Semua ({transactions.length})
            </button>
          </div>
        </div>

        {recentTx.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8DF] bg-[#F8FAF7] text-[11px] font-semibold text-[#526357]">
                  <th className="py-2.5 px-5">Tanggal</th>
                  <th className="py-2.5 px-4">Keterangan</th>
                  <th className="py-2.5 px-4">Kategori</th>
                  <th className="py-2.5 px-4 text-right">Volume</th>
                  <th className="py-2.5 px-5 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF4EE] text-sm">
                {recentTx.map((tx) => (
                  <tr key={tx.id} className="hover:bg-[#F8FAF7] transition-colors">
                    <td className="py-2.5 px-5 font-mono-num text-xs text-[#526357] whitespace-nowrap">
                      {formatDateID(tx.date)}
                    </td>
                    <td className="py-2.5 px-4 text-[#18221B] font-medium">
                      {tx.title}
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#526357] whitespace-nowrap">
                      {getCategoryLabel(tx.category)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-num text-xs text-[#526357] whitespace-nowrap">
                      {tx.quantity > 0 ? `${formatNumber(tx.quantity, 1)} ${tx.unit}` : '-'}
                    </td>
                    <td
                      className={`py-2.5 px-5 text-right font-mono-num text-sm font-semibold whitespace-nowrap ${
                        tx.kind === 'pemasukan' ? 'text-[#15803D]' : 'text-[#18221B]'
                      }`}
                    >
                      {tx.kind === 'pemasukan' ? '+' : '-'} {formatIDR(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-10 text-center">
            <p className="text-sm text-[#526357]">
              Belum ada transaksi tercatat pada proyek ini.
            </p>
          </div>
        )}
      </div>

      {/* Danger Zone: Delete Project */}
      <div className="flex items-center justify-between pt-2 border-t border-[#E2E8DF] no-print">
        <p className="text-xs text-[#526357]">
          Ingin menghapus proyek ini beserta seluruh catatan RAB dan transaksinya?
        </p>
        {!confirmDelete ? (
          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B91C1C] hover:underline whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Hapus Proyek
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <span className="text-xs text-[#B91C1C] font-medium">Hapus permanen?</span>
            <button
              type="button"
              onClick={onDeleteProject}
              className="px-3 py-1 text-xs font-semibold text-white bg-[#B91C1C] hover:bg-[#991B1B] rounded-md"
            >
              Ya, Hapus
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(false)}
              className="px-2.5 py-1 text-xs text-[#526357] hover:text-[#18221B]"
            >
              Batal
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
