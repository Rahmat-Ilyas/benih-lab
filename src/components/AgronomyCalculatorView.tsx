import { useEffect, useMemo, useState } from 'react';
import { Check, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type {
  AgronomyLineInput,
  BudgetCategory,
  BudgetItem,
  LandUnit,
  Project,
} from '../types';
import {
  calculateAgronomyPlan,
  convertToSqm,
  formatIDR,
  formatNumber,
} from '../lib/calculations';
import {
  CATEGORIES,
  COMMODITY_PRESETS,
  getCommodityPreset,
  LAND_UNIT_LABELS,
  LAND_UNIT_TO_SQM,
} from '../lib/presets';

interface AgronomyCalculatorViewProps {
  project: Project;
  budgetItems: BudgetItem[];
  onApplyToProject: (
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
  ) => Promise<void>;
}

const EXPENSE_CATEGORIES = CATEGORIES.filter((c) => c.forExpense);

export function AgronomyCalculatorView({
  project,
  budgetItems,
  onApplyToProject,
}: AgronomyCalculatorViewProps) {
  const initialPreset =
    getCommodityPreset(project.commodityId) ?? COMMODITY_PRESETS[0];

  const [presetId, setPresetId] = useState<string>(initialPreset.id);
  const [commodityName, setCommodityName] = useState<string>(initialPreset.name);
  const [landUnit, setLandUnit] = useState<LandUnit>(project.landUnitDisplay || 'm2');
  const [landInput, setLandInput] = useState<string>(() => {
    const sqm = project.landAreaSqm > 0 ? project.landAreaSqm : 1000;
    const unit = project.landUnitDisplay || 'm2';
    return String(Math.round((sqm / LAND_UNIT_TO_SQM[unit]) * 100) / 100);
  });
  const [harvestDays, setHarvestDays] = useState<number>(initialPreset.harvestDays);
  const [yieldPerHaKg, setYieldPerHaKg] = useState<number>(initialPreset.yieldPerHaKg);
  const [pricePerKg, setPricePerKg] = useState<number>(initialPreset.defaultPricePerKg);
  const [lines, setLines] = useState<AgronomyLineInput[]>(() =>
    initialPreset.items.map((item) => ({ ...item }))
  );
  const [replaceExisting, setReplaceExisting] = useState(true);
  const [applying, setApplying] = useState(false);
  const [appliedSuccess, setAppliedSuccess] = useState(false);

  // Sync defaults when user switches active project
  useEffect(() => {
    const matched = getCommodityPreset(project.commodityId) ?? COMMODITY_PRESETS[0];
    setPresetId(matched.id);
    setCommodityName(matched.name);
    const unit = project.landUnitDisplay || 'm2';
    setLandUnit(unit);
    const sqm = project.landAreaSqm > 0 ? project.landAreaSqm : 1000;
    setLandInput(String(Math.round((sqm / LAND_UNIT_TO_SQM[unit]) * 100) / 100));
    setHarvestDays(matched.harvestDays);
    setYieldPerHaKg(matched.yieldPerHaKg);
    setPricePerKg(
      project.commodityId === matched.id && project.estimatedPricePerKg > 0
        ? project.estimatedPricePerKg
        : matched.defaultPricePerKg
    );
    setLines(matched.items.map((item) => ({ ...item })));
    setAppliedSuccess(false);
  }, [project.id]);

  const loadPreset = (nextId: string) => {
    const found = getCommodityPreset(nextId);
    if (!found) return;
    setPresetId(found.id);
    setCommodityName(found.name);
    setHarvestDays(found.harvestDays);
    setYieldPerHaKg(found.yieldPerHaKg);
    setPricePerKg(found.defaultPricePerKg);
    setLines(found.items.map((item) => ({ ...item })));
    setAppliedSuccess(false);
  };

  const areaSqm = convertToSqm(parseFloat(landInput) || 0, landUnit);
  const calc = useMemo(
    () => calculateAgronomyPlan(areaSqm, lines, yieldPerHaKg, pricePerKg),
    [areaSqm, lines, yieldPerHaKg, pricePerKg]
  );

  const activePreset = getCommodityPreset(presetId);
  const isLocked = project.status === 'selesai';

  const updateLine = (
    id: string,
    field: keyof AgronomyLineInput,
    value: string | number
  ) => {
    setLines((prev) =>
      prev.map((l) => (l.id === id ? { ...l, [field]: value } : l))
    );
    setAppliedSuccess(false);
  };

  const addCustomLine = () => {
    setLines((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}`,
        category: 'pupuk',
        itemName: 'Tambahan Pupuk / Biaya Lain',
        dosagePerHa: 100,
        unit: 'kg',
        unitPrice: 12000,
        notes: 'Penyesuaian lapangan',
      },
    ]);
  };

  const removeLine = (id: string) => {
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const handleApply = async () => {
    if (isLocked || calc.lines.length === 0) return;
    setApplying(true);
    setAppliedSuccess(false);
    try {
      await onApplyToProject(replaceExisting, {
        commodityId: presetId,
        commodityName,
        landAreaSqm: calc.areaSqm,
        landUnitDisplay: landUnit,
        estimatedHarvestDays: harvestDays,
        estimatedYieldKg: calc.estimatedYieldKg,
        estimatedPricePerKg: pricePerKg,
        yieldUnit: activePreset?.yieldUnit ?? 'kg',
        totalCost: calc.totalCost,
        lines: calc.lines.map((l) => ({
          category: l.category,
          itemName: l.itemName,
          quantity: l.scaledQuantity,
          unit: l.unit,
          unitPrice: l.unitPrice,
          plannedAmount: l.subtotal,
          notes: l.notes,
        })),
      });
      setAppliedSuccess(true);
    } finally {
      setApplying(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#18221B]">
            Kalkulator Bibit, Pupuk &amp; Estimasi Panen
          </h1>
          <p className="text-xs text-[#526357] mt-0.5">
            Pilih preset komoditas Indonesia dan masukkan luas lahan untuk menghitung kebutuhan bibit, pupuk, biaya modal, serta proyeksi panen secara otomatis.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadPreset(presetId)}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#526357] hover:text-[#18221B] bg-white border border-[#D4DDD3] rounded-lg transition-colors self-start whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset ke Standar Preset
        </button>
      </div>

      {/* Preset Selector Strip */}
      <div className="bg-white border border-[#E2E8DF] rounded-xl p-5 space-y-5">
        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#526357]">
            1. Pilih Template Komoditas Pertanian
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {COMMODITY_PRESETS.map((p) => {
              const selected = p.id === presetId;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => loadPreset(p.id)}
                  className={`text-left px-3 py-2.5 rounded-lg border transition-colors ${
                    selected
                      ? 'bg-[#1B5E3A] text-white border-[#1B5E3A]'
                      : 'bg-[#F8FAF7] text-[#18221B] border-[#E2E8DF] hover:border-[#B5C6B7]'
                  }`}
                >
                  <p className="text-xs font-semibold leading-snug truncate">{p.name}</p>
                  <p
                    className={`text-[11px] mt-0.5 font-mono-num ${
                      selected ? 'text-white/80' : 'text-[#526357]'
                    }`}
                  >
                    {p.harvestDays} HST · {formatNumber(p.yieldPerHaKg / 1000, 1)} t/Ha
                  </p>
                </button>
              );
            })}
          </div>
          {activePreset && (
            <p className="text-xs text-[#526357]">
              Catatan agronomi: {activePreset.spacingNote} · Kisaran harga pasar:{' '}
              <span className="font-mono-num text-[#18221B]">
                {formatIDR(activePreset.priceRangeLow)} – {formatIDR(activePreset.priceRangeHigh)}/kg
              </span>
            </p>
          )}
        </div>

        {/* Land Area & Yield Parameters */}
        <div className="pt-4 border-t border-[#E2E8DF] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#526357] mb-1">
              Luas Lahan Garapan
            </label>
            <div className="flex gap-2">
              <input
                type="number"
                step="any"
                min="0"
                value={landInput}
                onChange={(e) => {
                  setLandInput(e.target.value);
                  setAppliedSuccess(false);
                }}
                className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
              />
              <select
                value={landUnit}
                onChange={(e) => {
                  const next = e.target.value as LandUnit;
                  const currentSqm = convertToSqm(parseFloat(landInput) || 0, landUnit);
                  setLandUnit(next);
                  setLandInput(
                    String(Math.round((currentSqm / LAND_UNIT_TO_SQM[next]) * 100) / 100)
                  );
                }}
                className="px-2.5 py-2 text-xs bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A] shrink-0"
              >
                {(Object.keys(LAND_UNIT_LABELS) as LandUnit[]).map((u) => (
                  <option key={u} value={u}>
                    {LAND_UNIT_LABELS[u]}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-[#526357] mt-1 font-mono-num">
              Setara {formatNumber(areaSqm, 0)} m² ({formatNumber(areaSqm / 10000, 3)} Ha)
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#526357] mb-1">
              Potensi Panen Standar (kg / Ha)
            </label>
            <input
              type="number"
              min="0"
              value={yieldPerHaKg}
              onChange={(e) => {
                setYieldPerHaKg(Math.max(0, parseFloat(e.target.value) || 0));
                setAppliedSuccess(false);
              }}
              className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
            />
            <p className="text-[11px] text-[#526357] mt-1 font-mono-num">
              Hasil lahan ini: {formatNumber(calc.estimatedYieldKg, 1)} kg
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#526357] mb-1">
              Estimasi Harga Jual (Rp / kg)
            </label>
            <input
              type="number"
              min="0"
              step="500"
              value={pricePerKg}
              onChange={(e) => {
                setPricePerKg(Math.max(0, parseFloat(e.target.value) || 0));
                setAppliedSuccess(false);
              }}
              className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
            />
            <p className="text-[11px] text-[#526357] mt-1 font-mono-num">
              BEP Harga: {formatIDR(calc.bepPricePerKg)}/kg
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#526357] mb-1">
              Umur Panen (Hari / HST)
            </label>
            <input
              type="number"
              min="1"
              max="3650"
              value={harvestDays}
              onChange={(e) => setHarvestDays(Math.max(0, parseInt(e.target.value, 10) || 0))}
              className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
            />
            <p className="text-[11px] text-[#526357] mt-1">
              Nama: {commodityName}
            </p>
          </div>
        </div>
      </div>

      {/* Live Output Metrics Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E2E8DF] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#526357]">Total Estimasi Modal</p>
          <p className="font-mono-num text-xl font-bold text-[#18221B]">
            {formatIDR(calc.totalCost)}
          </p>
          <p className="text-[11px] text-[#526357] font-mono-num">
            Bibit {formatIDR(calc.seedCost, true)} · Pupuk {formatIDR(calc.fertilizerCost, true)}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8DF] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#526357]">Prediksi Hasil Panen</p>
          <p className="font-mono-num text-xl font-bold text-[#18221B]">
            {formatNumber(calc.estimatedYieldKg, 1)} kg
          </p>
          <p className="text-[11px] text-[#526357] font-mono-num">
            Proyeksi Omzet: {formatIDR(calc.estimatedRevenue)}
          </p>
        </div>

        <div className="bg-white border border-[#E2E8DF] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#526357]">Estimasi Laba Bersih</p>
          <p
            className={`font-mono-num text-xl font-bold ${
              calc.estimatedProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
            }`}
          >
            {calc.estimatedProfit >= 0 ? '+' : ''}
            {formatIDR(calc.estimatedProfit)}
          </p>
          <p className="text-[11px] text-[#526357] font-mono-num">
            Potensi ROI: {formatNumber(calc.roiPercent, 1)}%
          </p>
        </div>

        <div className="bg-white border border-[#E2E8DF] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#526357]">Titik Impas (BEP)</p>
          <p className="font-mono-num text-xl font-bold text-[#B45309]">
            {formatIDR(calc.bepPricePerKg)}/kg
          </p>
          <p className="text-[11px] text-[#526357] font-mono-num">
            Atau minimal {formatNumber(calc.bepYieldKg, 1)} kg terjual
          </p>
        </div>
      </div>

      {/* Editable Agronomy Line Items Table */}
      <div className="bg-white border border-[#E2E8DF] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8DF] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm font-bold text-[#18221B]">
              2. Rincian Kebutuhan Bibit, Pupuk &amp; Operasional (Terskala Otomatis)
            </h2>
            <p className="text-xs text-[#526357] mt-0.5">
              Anda dapat menyesuaikan dosis per hektar dan harga satuan sesuai harga toko tani di daerah Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={addCustomLine}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#18221B] bg-[#F1F5F0] hover:bg-[#E3ECE2] rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            Tambah Baris Biaya
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8DF] bg-[#F8FAF7] text-[11px] font-semibold text-[#526357]">
                <th className="py-2.5 px-4">Kategori</th>
                <th className="py-2.5 px-3">Item Kebutuhan</th>
                <th className="py-2.5 px-3 text-right">Dosis / Ha</th>
                <th className="py-2.5 px-3 text-right">Kebutuhan Lahan</th>
                <th className="py-2.5 px-3 text-right">Harga Satuan (Rp)</th>
                <th className="py-2.5 px-4 text-right">Subtotal (Rp)</th>
                <th className="py-2.5 px-3 text-right"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF4EE] text-xs">
              {calc.lines.map((line) => (
                <tr key={line.id} className="hover:bg-[#F8FAF7]">
                  <td className="py-2.5 px-4 align-middle">
                    <select
                      value={line.category}
                      onChange={(e) =>
                        updateLine(line.id, 'category', e.target.value as BudgetCategory)
                      }
                      className="px-2 py-1.5 text-xs bg-white border border-[#D4DDD3] rounded-md focus:outline-none focus:border-[#1B5E3A]"
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-2.5 px-3 align-middle min-w-[200px]">
                    <input
                      type="text"
                      value={line.itemName}
                      onChange={(e) => updateLine(line.id, 'itemName', e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs font-medium text-[#18221B] bg-white border border-[#D4DDD3] rounded-md focus:outline-none focus:border-[#1B5E3A]"
                    />
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right">
                    <div className="inline-flex items-center gap-1 justify-end">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={line.dosagePerHa}
                        onChange={(e) =>
                          updateLine(
                            line.id,
                            'dosagePerHa',
                            Math.max(0, parseFloat(e.target.value) || 0)
                          )
                        }
                        className="w-20 px-2 py-1.5 text-right font-mono-num bg-white border border-[#D4DDD3] rounded-md focus:outline-none focus:border-[#1B5E3A]"
                      />
                      <input
                        type="text"
                        value={line.unit}
                        onChange={(e) => updateLine(line.id, 'unit', e.target.value)}
                        className="w-16 px-1.5 py-1.5 text-center bg-[#F8FAF7] border border-[#D4DDD3] rounded-md focus:outline-none focus:border-[#1B5E3A]"
                      />
                    </div>
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right font-mono-num font-semibold text-[#1B5E3A] whitespace-nowrap">
                    {formatNumber(line.scaledQuantity, 1)} {line.unit}
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right">
                    <input
                      type="number"
                      min="0"
                      value={line.unitPrice}
                      onChange={(e) =>
                        updateLine(
                          line.id,
                          'unitPrice',
                          Math.max(0, parseFloat(e.target.value) || 0)
                        )
                      }
                      className="w-28 px-2 py-1.5 text-right font-mono-num bg-white border border-[#D4DDD3] rounded-md focus:outline-none focus:border-[#1B5E3A]"
                    />
                  </td>
                  <td className="py-2.5 px-4 align-middle text-right font-mono-num font-semibold text-[#18221B] whitespace-nowrap">
                    {formatIDR(line.subtotal)}
                  </td>
                  <td className="py-2.5 px-3 align-middle text-right">
                    <button
                      type="button"
                      onClick={() => removeLine(line.id)}
                      className="p-1.5 text-[#526357] hover:text-[#B91C1C] rounded-md"
                      aria-label="Hapus baris"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-[#E2E8DF] bg-[#F8FAF7] font-semibold text-sm">
                <td colSpan={5} className="py-3 px-4 text-right text-[#526357]">
                  Total Estimasi Modal ({formatNumber(areaSqm, 0)} m²)
                </td>
                <td className="py-3 px-4 text-right font-mono-num font-bold text-[#18221B] whitespace-nowrap">
                  {formatIDR(calc.totalCost)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Apply to Active Project RAB Bar */}
        <div className="px-5 py-4 border-t border-[#E2E8DF] bg-[#F8FAF7] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#18221B]">
              Terapkan ke Rencana Anggaran (RAB) Proyek: {project.name}
            </p>
            {budgetItems.length > 0 && (
              <label className="inline-flex items-center gap-2 text-xs text-[#526357] cursor-pointer">
                <input
                  type="checkbox"
                  checked={replaceExisting}
                  onChange={(e) => setReplaceExisting(e.target.checked)}
                  className="accent-[#1B5E3A]"
                />
                Ganti {budgetItems.length} pos RAB yang sudah ada (jika tidak dicentang, akan ditambahkan)
              </label>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {appliedSuccess && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#15803D]">
                <Check className="w-4 h-4" /> Tersimpan ke RAB proyek
              </span>
            )}
            <button
              type="button"
              disabled={isLocked || applying || calc.lines.length === 0}
              onClick={handleApply}
              className="px-5 py-2.5 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
            >
              {isLocked
                ? 'Proyek Terkunci (Arsip)'
                : applying
                ? 'Menerapkan ke RAB...'
                : 'Terapkan ke RAB Proyek'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
