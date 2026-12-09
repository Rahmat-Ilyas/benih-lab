import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { RotateCcw } from 'lucide-react';
import type { BudgetItem, Project, Transaction } from '../types';
import {
  calculateBepScenarios,
  computeBudgetVariance,
  computeProjectSummary,
  formatIDR,
  formatNumber,
} from '../lib/calculations';
import { AiStrategyAdvisorPanel } from './AiStrategyAdvisorPanel';

interface StrategyBepViewProps {
  project: Project;
  budgetItems: BudgetItem[];
  transactions: Transaction[];
}

export function StrategyBepView({
  project,
  budgetItems,
  transactions,
}: StrategyBepViewProps) {
  const summary = computeProjectSummary(project, transactions, budgetItems);
  const varianceRows = useMemo(
    () => computeBudgetVariance(budgetItems, transactions),
    [budgetItems, transactions]
  );
  const defaultCostBasis = Math.max(summary.plannedBudget, summary.totalExpense, 1000000);
  const defaultYield = project.estimatedYieldKg > 0 ? project.estimatedYieldKg : 1000;
  const defaultPrice = project.estimatedPricePerKg > 0 ? project.estimatedPricePerKg : 15000;

  const [costBasisMode, setCostBasisMode] = useState<'proyeksi' | 'realisasi'>('proyeksi');
  const [priceDeltaPct, setPriceDeltaPct] = useState(0);
  const [yieldDeltaPct, setYieldDeltaPct] = useState(0);
  const [costDeltaPct, setCostDeltaPct] = useState(0);

  const activeCost =
    costBasisMode === 'realisasi' && summary.totalExpense > 0
      ? summary.totalExpense
      : defaultCostBasis;

  const { scenarios, simulated, curvePoints } = useMemo(
    () =>
      calculateBepScenarios({
        totalCost: activeCost,
        baseYieldKg: defaultYield,
        basePricePerKg: defaultPrice,
        priceDeltaPct,
        yieldDeltaPct,
        costDeltaPct,
      }),
    [activeCost, defaultYield, defaultPrice, priceDeltaPct, yieldDeltaPct, costDeltaPct]
  );

  const safetyMarginPct =
    simulated.pricePerKg > 0
      ? ((simulated.pricePerKg - simulated.bepPricePerKg) / simulated.pricePerKg) * 100
      : 0;

  const resetSliders = () => {
    setPriceDeltaPct(0);
    setYieldDeltaPct(0);
    setCostDeltaPct(0);
  };

  const statusText = (st: 'untung' | 'impas' | 'rugi') => {
    if (st === 'untung') return { label: 'Untung', cls: 'text-[#15803D]' };
    if (st === 'impas') return { label: 'Impas (BEP)', cls: 'text-[#B45309]' };
    return { label: 'Rugi', cls: 'text-[#B91C1C]' };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#18221B]">
            Strategi Balik Modal (BEP) &amp; Simulasi Harga Jual
          </h1>
          <p className="text-xs text-[#526357] mt-0.5">
            Uji ketahanan modal Anda terhadap fluktuasi harga panen, susut hasil, dan perubahan biaya produksi.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F0] rounded-lg self-start no-print">
          <button
            type="button"
            onClick={() => setCostBasisMode('proyeksi')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              costBasisMode === 'proyeksi'
                ? 'bg-white text-[#18221B] shadow-xs'
                : 'text-[#526357] hover:text-[#18221B]'
            }`}
          >
            Basis Total Modal RAB ({formatIDR(defaultCostBasis, true)})
          </button>
          <button
            type="button"
            disabled={summary.totalExpense <= 0}
            onClick={() => setCostBasisMode('realisasi')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap disabled:opacity-45 ${
              costBasisMode === 'realisasi'
                ? 'bg-white text-[#18221B] shadow-xs'
                : 'text-[#526357] hover:text-[#18221B]'
            }`}
          >
            Basis Realisasi ({formatIDR(summary.totalExpense, true)})
          </button>
        </div>
      </div>

      {/* Simulator Controls + Breakeven Curve */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Interactive Sliders */}
        <div className="xl:col-span-5 bg-white border border-[#E2E8DF] rounded-xl p-5 flex flex-col justify-between space-y-5">
          <div className="space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8DF]">
              <div>
                <h2 className="font-display text-sm font-bold text-[#18221B]">
                  Simulasi Skenario Kustom
                </h2>
                <p className="text-xs text-[#526357] mt-0.5">
                  Geser variabel untuk merancang batas aman keuntungan.
                </p>
              </div>
              <button
                type="button"
                onClick={resetSliders}
                className="inline-flex items-center gap-1 text-xs text-[#526357] hover:text-[#18221B]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>

            {/* Price slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#18221B]">
                  Harga Jual per {project.yieldUnit}
                </span>
                <span className="font-mono-num font-semibold text-[#1B5E3A]">
                  {formatIDR(simulated.pricePerKg)} ({priceDeltaPct >= 0 ? '+' : ''}
                  {priceDeltaPct}%)
                </span>
              </div>
              <input
                type="range"
                min={-40}
                max={60}
                step={5}
                value={priceDeltaPct}
                onChange={(e) => setPriceDeltaPct(parseInt(e.target.value, 10))}
                className="w-full accent-[#1B5E3A]"
              />
              <div className="flex justify-between text-[11px] text-[#526357] font-mono-num">
                <span>-40% (Anjlok)</span>
                <span>Normal</span>
                <span>+60% (Puncak)</span>
              </div>
            </div>

            {/* Yield slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#18221B]">
                  {project.type === 'pertanian' ? 'Volume Hasil Panen' : 'Volume Penjualan'}
                </span>
                <span className="font-mono-num font-semibold text-[#18221B]">
                  {formatNumber(simulated.yieldKg, 1)} {project.yieldUnit} (
                  {yieldDeltaPct >= 0 ? '+' : ''}
                  {yieldDeltaPct}%)
                </span>
              </div>
              <input
                type="range"
                min={-40}
                max={40}
                step={5}
                value={yieldDeltaPct}
                onChange={(e) => setYieldDeltaPct(parseInt(e.target.value, 10))}
                className="w-full accent-[#1B5E3A]"
              />
              <div className="flex justify-between text-[11px] text-[#526357] font-mono-num">
                <span>-40% (Susut)</span>
                <span>Target</span>
                <span>+40% (Maksimal)</span>
              </div>
            </div>

            {/* Cost slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#18221B]">Efisiensi / Kenaikan Biaya Modal</span>
                <span className="font-mono-num font-semibold text-[#18221B]">
                  {formatIDR(simulated.totalCost)} ({costDeltaPct >= 0 ? '+' : ''}
                  {costDeltaPct}%)
                </span>
              </div>
              <input
                type="range"
                min={-25}
                max={35}
                step={5}
                value={costDeltaPct}
                onChange={(e) => setCostDeltaPct(parseInt(e.target.value, 10))}
                className="w-full accent-[#1B5E3A]"
              />
              <div className="flex justify-between text-[11px] text-[#526357] font-mono-num">
                <span>-25% (Hemat)</span>
                <span>Sesuai RAB</span>
                <span>+35% (Bengkak)</span>
              </div>
            </div>
          </div>

          {/* Live Simulated Result Box */}
          <div className="bg-[#F8FAF7] border border-[#E2E8DF] rounded-xl p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#526357]">Hasil Simulasi Anda</span>
              <span className={`font-semibold ${statusText(simulated.status).cls}`}>
                {statusText(simulated.status).label} · ROI {formatNumber(simulated.roiPercent, 1)}%
              </span>
            </div>
            <p
              className={`font-mono-num text-2xl font-bold ${
                simulated.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
              }`}
            >
              {simulated.netProfit >= 0 ? '+' : ''}
              {formatIDR(simulated.netProfit)}
            </p>
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-[#E2E8DF] text-xs">
              <div>
                <p className="text-[#526357]">BEP Harga Minimal</p>
                <p className="font-mono-num font-semibold text-[#18221B]">
                  {formatIDR(simulated.bepPricePerKg)}/{project.yieldUnit}
                </p>
              </div>
              <div>
                <p className="text-[#526357]">BEP Volume Minimal</p>
                <p className="font-mono-num font-semibold text-[#18221B]">
                  {formatNumber(simulated.bepYieldKg, 1)} {project.yieldUnit}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right: Break-Even Line Chart */}
        <div className="xl:col-span-7 bg-white border border-[#E2E8DF] rounded-xl p-5 flex flex-col justify-between">
          <div className="pb-4 border-b border-[#E2E8DF]">
            <h2 className="font-display text-sm font-bold text-[#18221B]">
              Grafik Titik Impas (BEP): Pendapatan vs Total Modal
            </h2>
            <p className="text-xs text-[#526357] mt-0.5">
              Titik potong antara garis hijau (Omzet) dan garis putus-putus (Total Modal) adalah volume panen minimal agar modal kembali 100%.
            </p>
          </div>

          <div className="h-72 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={curvePoints} margin={{ top: 10, right: 16, left: 4, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8EEE7" />
                <XAxis
                  dataKey="volumeKg"
                  tickFormatter={(v) => `${formatNumber(v, 0)} ${project.yieldUnit}`}
                  tick={{ fontSize: 11, fill: '#526357' }}
                  axisLine={{ stroke: '#E2E8DF' }}
                  tickLine={false}
                />
                <YAxis
                  tickFormatter={(v) => formatIDR(v, true)}
                  tick={{ fontSize: 11, fill: '#526357' }}
                  axisLine={false}
                  tickLine={false}
                  width={74}
                />
                <Tooltip
                  formatter={(value, name) => [
                    formatIDR(Number(value) || 0),
                    name === 'revenue' ? 'Pendapatan (Omzet)' : 'Total Modal',
                  ]}
                  labelFormatter={(label) =>
                    `Volume Terjual: ${formatNumber(Number(label) || 0, 0)} ${project.yieldUnit}`
                  }
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    borderColor: '#E2E8DF',
                    borderRadius: '8px',
                    fontSize: '12px',
                  }}
                />
                <ReferenceLine
                  y={simulated.totalCost}
                  stroke="#B45309"
                  strokeDasharray="5 5"
                  label={{
                    value: 'Batas Modal',
                    position: 'insideTopRight',
                    fill: '#B45309',
                    fontSize: 11,
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="totalCost"
                  stroke="#B45309"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={false}
                />
                <Line
                  type="monotone"
                  dataKey="revenue"
                  stroke="#1B5E3A"
                  strokeWidth={2.5}
                  dot={{ r: 3.5, fill: '#1B5E3A' }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Actionable Strategy Insights */}
          <div className="mt-4 pt-4 border-t border-[#E2E8DF] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <p className="font-semibold text-[#18221B]">Batas Aman Harga (Margin of Safety)</p>
              <p className="text-[#526357] mt-1 leading-relaxed">
                {safetyMarginPct > 0 ? (
                  <>
                    Harga jual simulasi masih{' '}
                    <strong className="font-mono-num text-[#15803D]">
                      {formatNumber(safetyMarginPct, 1)}%
                    </strong>{' '}
                    di atas BEP Harga. Usaha tetap aman selama harga tidak jatuh di bawah{' '}
                    <strong className="font-mono-num text-[#18221B]">
                      {formatIDR(simulated.bepPricePerKg)}/{project.yieldUnit}
                    </strong>
                    .
                  </>
                ) : (
                  <>
                    Harga simulasi berada di bawah biaya produksi per {project.yieldUnit}. Naikkan harga jual minimal ke{' '}
                    <strong className="font-mono-num text-[#B91C1C]">
                      {formatIDR(simulated.bepPricePerKg)}/{project.yieldUnit}
                    </strong>{' '}
                    atau efisiensi biaya agar tidak rugi.
                  </>
                )}
              </p>
            </div>
            <div>
              <p className="font-semibold text-[#18221B]">Target Volume Balik Modal</p>
              <p className="text-[#526357] mt-1 leading-relaxed">
                Anda perlu menjual minimal{' '}
                <strong className="font-mono-num text-[#18221B]">
                  {formatNumber(simulated.bepYieldKg, 1)} {project.yieldUnit}
                </strong>{' '}
                ({simulated.yieldKg > 0 ? formatNumber((simulated.bepYieldKg / simulated.yieldKg) * 100, 1) : 0}% dari target) untuk menutup seluruh modal; sisa panen setelahnya adalah keuntungan bersih.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* 3-Scenario Comparison Table */}
      <div className="bg-white border border-[#E2E8DF] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8DF]">
          <h2 className="font-display text-sm font-bold text-[#18221B]">
            Matriks Perbandingan 3 Skenario Pasar + Simulasi Anda
          </h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8DF] bg-[#F8FAF7] text-[11px] font-semibold text-[#526357]">
                <th className="py-2.5 px-5">Skenario</th>
                <th className="py-2.5 px-4 text-right">Volume</th>
                <th className="py-2.5 px-4 text-right">Harga / {project.yieldUnit}</th>
                <th className="py-2.5 px-4 text-right">Omzet Kotor</th>
                <th className="py-2.5 px-4 text-right">Total Modal</th>
                <th className="py-2.5 px-4 text-right">Laba / Rugi Bersih</th>
                <th className="py-2.5 px-4 text-right">ROI</th>
                <th className="py-2.5 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF4EE] text-sm">
              {[...scenarios, simulated].map((row) => {
                const st = statusText(row.status);
                const isCustom = row.id === 'simulasi';
                return (
                  <tr
                    key={row.id}
                    className={isCustom ? 'bg-[#F3F8F4] font-medium' : 'hover:bg-[#F8FAF7]'}
                  >
                    <td className="py-3 px-5">
                      <p className="text-sm font-semibold text-[#18221B]">{row.label}</p>
                      <p className="text-[11px] text-[#526357]">{row.description}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs text-[#18221B] whitespace-nowrap">
                      {formatNumber(row.yieldKg, 1)} {project.yieldUnit}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs text-[#18221B] whitespace-nowrap">
                      {formatIDR(row.pricePerKg)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs text-[#18221B] whitespace-nowrap">
                      {formatIDR(row.revenue)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs text-[#526357] whitespace-nowrap">
                      {formatIDR(row.totalCost)}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-num text-sm font-semibold whitespace-nowrap ${
                        row.netProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {row.netProfit >= 0 ? '+' : ''}
                      {formatIDR(row.netProfit)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-[#18221B] whitespace-nowrap">
                      {formatNumber(row.roiPercent, 1)}%
                    </td>
                    <td className={`py-3 px-5 text-right text-xs font-semibold whitespace-nowrap ${st.cls}`}>
                      {st.label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* AI Strategy & RAB Leakage Audit Panel */}
      <AiStrategyAdvisorPanel
        project={project}
        plannedBudget={summary.plannedBudget}
        totalExpense={summary.totalExpense}
        totalIncome={summary.totalIncome}
        netProfit={summary.netProfit}
        bepProgressPercent={summary.bepProgressPercent}
        bepPricePerKg={simulated.bepPricePerKg}
        bepYieldKg={simulated.bepYieldKg}
        safetyMarginPct={safetyMarginPct}
        varianceRows={varianceRows}
        scenarios={[...scenarios, simulated]}
      />
    </div>
  );
}
