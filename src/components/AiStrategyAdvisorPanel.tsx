import { useEffect, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import type { Project } from '../types';
import type { BepScenarioRow, CategoryVarianceRow } from '../lib/calculations';
import { runStrategyAuditWithAi, type StrategyAuditResult } from '../lib/aiService';

interface AiStrategyAdvisorPanelProps {
  project: Project;
  plannedBudget: number;
  totalExpense: number;
  totalIncome: number;
  netProfit: number;
  bepProgressPercent: number;
  bepPricePerKg: number;
  bepYieldKg: number;
  safetyMarginPct: number;
  varianceRows: CategoryVarianceRow[];
  scenarios: BepScenarioRow[];
}

export function AiStrategyAdvisorPanel({
  project,
  plannedBudget,
  totalExpense,
  totalIncome,
  netProfit,
  bepProgressPercent,
  bepPricePerKg,
  bepYieldKg,
  safetyMarginPct,
  varianceRows,
  scenarios,
}: AiStrategyAdvisorPanelProps) {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<StrategyAuditResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Clear previous project's report when switching projects
  useEffect(() => {
    setResult(null);
    setError(null);
  }, [project.id]);

  const handleRunAudit = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await runStrategyAuditWithAi({
        project,
        plannedBudget,
        totalExpense,
        totalIncome,
        netProfit,
        bepProgressPercent,
        bepPricePerKg,
        bepYieldKg,
        safetyMarginPct,
        varianceRows,
        scenarios,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menjalankan audit AI.');
    } finally {
      setLoading(false);
    }
  };

  const healthColor = (st: StrategyAuditResult['statusKesehatan']) => {
    if (st === 'sehat') return 'text-[#15803D]';
    if (st === 'perlu_perhatian') return 'text-[#B45309]';
    return 'text-[#B91C1C]';
  };

  const levelColor = (lvl: 'aman' | 'waspada' | 'kritis') => {
    if (lvl === 'kritis') return 'text-[#B91C1C]';
    if (lvl === 'waspada') return 'text-[#B45309]';
    return 'text-[#15803D]';
  };

  return (
    <div className="bg-white border border-[#E2E8DF] rounded-xl overflow-hidden print-break-inside-avoid">
      <div className="px-5 py-4 border-b border-[#E2E8DF] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-sm font-bold text-[#18221B]">
            Audit Kebocoran RAB &amp; Rekomendasi Strategi BEP (AI)
          </h2>
          <p className="text-xs text-[#526357] mt-0.5">
            Analisis otomatis berdasarkan realisasi biaya, varians RAB, posisi BEP, dan simulasi skenario proyek ini.
          </p>
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleRunAudit}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] disabled:opacity-60 rounded-lg transition-colors self-start sm:self-auto whitespace-nowrap shrink-0 no-print"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              Menganalisis Data Proyek...
            </>
          ) : result ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              Perbarui Analisis AI
            </>
          ) : (
            'Jalankan Audit & Strategi AI'
          )}
        </button>
      </div>

      <div className="p-5">
        {error && (
          <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-2.5">
            {error}
          </p>
        )}

        {!result && !loading && !error && (
          <p className="text-xs text-[#526357] leading-relaxed">
            Klik <strong>Jalankan Audit &amp; Strategi AI</strong> untuk mendapatkan evaluasi pos biaya yang rawan membengkak, langkah konkret mempercepat balik modal, serta strategi mitigasi jika harga panen turun.
          </p>
        )}

        {loading && !result && (
          <div className="space-y-3 animate-pulse">
            <div className="h-4 w-48 bg-[#EAEFE9] rounded" />
            <div className="h-12 w-full bg-[#EAEFE9] rounded" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div className="h-28 bg-[#EAEFE9] rounded-lg" />
              <div className="h-28 bg-[#EAEFE9] rounded-lg" />
            </div>
          </div>
        )}

        {result && (
          <div className="space-y-6">
            {/* Overall Health Summary */}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#526357]">Status Evaluasi Modal</span>
                <span aria-hidden="true" className="text-[#CBD5CE]">·</span>
                <span className={`font-semibold ${healthColor(result.statusKesehatan)}`}>
                  {result.labelStatus}
                </span>
              </div>
              <p className="text-sm text-[#18221B] leading-relaxed">
                {result.ringkasanKondisi}
              </p>
            </div>

            {/* 2-Column Breakdown: RAB Findings & Strategic Action Plan */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-[#E2E8DF]">
              {/* Left: RAB Findings */}
              <div className="lg:col-span-5 space-y-3">
                <h3 className="font-display text-xs font-bold text-[#18221B]">
                  Temuan Audit Anggaran (RAB vs Realisasi)
                </h3>
                <ul className="divide-y divide-[#EFF4EE]">
                  {result.temuanRab.map((item, idx) => (
                    <li key={idx} className="py-2.5 first:pt-0 space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[#18221B]">{item.kategori}</span>
                        <span className={`font-medium capitalize ${levelColor(item.tingkat)}`}>
                          {item.tingkat}
                        </span>
                      </div>
                      <p className="text-xs text-[#526357] leading-relaxed">{item.catatan}</p>
                    </li>
                  ))}
                </ul>

                <div className="pt-3 border-t border-[#EFF4EE] space-y-1">
                  <h4 className="font-display text-xs font-bold text-[#18221B]">
                    Mitigasi Jika Harga Jual Turun
                  </h4>
                  <p className="text-xs text-[#526357] leading-relaxed">
                    {result.mitigasiHargaTurun}
                  </p>
                </div>
              </div>

              {/* Right: Actionable Strategy Steps */}
              <div className="lg:col-span-7 space-y-3">
                <h3 className="font-display text-xs font-bold text-[#18221B]">
                  Rekomendasi Langkah Percepatan Balik Modal
                </h3>
                <ol className="divide-y divide-[#EFF4EE]">
                  {result.rekomendasiStrategi.map((step, idx) => (
                    <li key={idx} className="py-3 first:pt-0 space-y-1">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-semibold text-[#18221B]">
                          0{idx + 1}. {step.judul}
                        </p>
                        <span
                          className={`text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                            step.prioritas === 'Tinggi' ? 'text-[#B45309]' : 'text-[#526357]'
                          }`}
                        >
                          Prioritas {step.prioritas}
                        </span>
                      </div>
                      <p className="text-xs text-[#526357] leading-relaxed">{step.langkah}</p>
                      <p className="text-xs text-[#1B5E3A] font-medium">
                        Dampak: {step.dampak}
                      </p>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
