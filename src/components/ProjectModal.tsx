import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { LandUnit, Project, ProjectType } from '../types';
import {
  calculateAgronomyPlan,
  convertToSqm,
  formatIDR,
  formatNumber,
  getTodayISO,
} from '../lib/calculations';
import {
  COMMODITY_PRESETS,
  getCommodityPreset,
  LAND_UNIT_LABELS,
  LAND_UNIT_TO_SQM,
} from '../lib/presets';
import type { CreateProjectInput } from '../lib/firestoreService';

interface ProjectModalProps {
  isOpen: boolean;
  editingProject?: Project | null;
  onClose: () => void;
  onSubmit: (
    input: CreateProjectInput,
    applyPresetBudget: boolean,
    editingId?: string
  ) => Promise<void>;
}

export function ProjectModal({
  isOpen,
  editingProject,
  onClose,
  onSubmit,
}: ProjectModalProps) {
  const [type, setType] = useState<ProjectType>('pertanian');
  const [name, setName] = useState('');
  const [commodityId, setCommodityId] = useState('cabai_merah');
  const [commodityName, setCommodityName] = useState('Cabai Merah Keriting');
  const [landValue, setLandValue] = useState('1000');
  const [landUnit, setLandUnit] = useState<LandUnit>('m2');
  const [plantingDate, setPlantingDate] = useState(getTodayISO());
  const [harvestDays, setHarvestDays] = useState('85');
  const [plannedBudgetTotal, setPlannedBudgetTotal] = useState('7500000');
  const [estimatedYieldKg, setEstimatedYieldKg] = useState('1100');
  const [estimatedPricePerKg, setEstimatedPricePerKg] = useState('28000');
  const [yieldUnit, setYieldUnit] = useState('kg');
  const [notes, setNotes] = useState('');
  const [applyPresetBudget, setApplyPresetBudget] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingProject) {
      setType(editingProject.type);
      setName(editingProject.name);
      setCommodityId(editingProject.commodityId || 'custom');
      setCommodityName(editingProject.commodityName || '');
      const unit = editingProject.landUnitDisplay || 'm2';
      setLandUnit(unit);
      const displayVal =
        editingProject.landAreaSqm > 0
          ? editingProject.landAreaSqm / LAND_UNIT_TO_SQM[unit]
          : 0;
      setLandValue(displayVal > 0 ? String(Math.round(displayVal * 100) / 100) : '');
      setPlantingDate(editingProject.plantingDate || getTodayISO());
      setHarvestDays(String(editingProject.estimatedHarvestDays || 0));
      setPlannedBudgetTotal(String(Math.round(editingProject.plannedBudgetTotal || 0)));
      setEstimatedYieldKg(String(editingProject.estimatedYieldKg || 0));
      setEstimatedPricePerKg(String(Math.round(editingProject.estimatedPricePerKg || 0)));
      setYieldUnit(editingProject.yieldUnit || 'kg');
      setNotes(editingProject.notes || '');
      setApplyPresetBudget(false);
    } else {
      const preset = COMMODITY_PRESETS[0];
      const sqm = 1000;
      const calc = calculateAgronomyPlan(
        sqm,
        preset.items,
        preset.yieldPerHaKg,
        preset.defaultPricePerKg
      );
      setType('pertanian');
      setName('');
      setCommodityId(preset.id);
      setCommodityName(preset.name);
      setLandUnit('m2');
      setLandValue('1000');
      setPlantingDate(getTodayISO());
      setHarvestDays(String(preset.harvestDays));
      setPlannedBudgetTotal(String(calc.totalCost));
      setEstimatedYieldKg(String(calc.estimatedYieldKg));
      setEstimatedPricePerKg(String(preset.defaultPricePerKg));
      setYieldUnit(preset.yieldUnit);
      setNotes('');
      setApplyPresetBudget(true);
    }
  }, [isOpen, editingProject]);

  if (!isOpen) return null;

  const recalcFromPreset = (
    nextPresetId: string,
    nextLandVal: string,
    nextLandUnit: LandUnit
  ) => {
    const preset = getCommodityPreset(nextPresetId);
    if (!preset) return;
    const sqm = convertToSqm(parseFloat(nextLandVal) || 0, nextLandUnit);
    const calc = calculateAgronomyPlan(
      sqm,
      preset.items,
      preset.yieldPerHaKg,
      preset.defaultPricePerKg
    );
    setCommodityName(preset.name);
    setHarvestDays(String(preset.harvestDays));
    setYieldUnit(preset.yieldUnit);
    setPlannedBudgetTotal(String(calc.totalCost));
    setEstimatedYieldKg(String(calc.estimatedYieldKg));
    setEstimatedPricePerKg(String(preset.defaultPricePerKg));
  };

  const handleTypeSwitch = (nextType: ProjectType) => {
    setType(nextType);
    if (nextType === 'bisnis') {
      setCommodityId('bisnis_umum');
      if (!editingProject) {
        setCommodityName('Usaha Dagang / Produk');
        setYieldUnit('unit');
        setLandValue('0');
        setHarvestDays('30');
        setEstimatedYieldKg('500');
        setEstimatedPricePerKg('25000');
        setPlannedBudgetTotal('8000000');
        setApplyPresetBudget(false);
      }
    } else {
      const preset = COMMODITY_PRESETS[0];
      setCommodityId(preset.id);
      if (!editingProject) {
        setLandUnit('m2');
        setLandValue('1000');
        setApplyPresetBudget(true);
        recalcFromPreset(preset.id, '1000', 'm2');
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Nama proyek wajib diisi.');
      return;
    }

    const landAreaSqm =
      type === 'pertanian' ? convertToSqm(parseFloat(landValue) || 0, landUnit) : 0;

    setSaving(true);
    setError(null);
    try {
      await onSubmit(
        {
          name: trimmedName,
          type,
          commodityId: type === 'pertanian' ? commodityId : 'bisnis_umum',
          commodityName:
            commodityName.trim() ||
            (type === 'pertanian' ? 'Komoditas Kustom' : 'Usaha Umum'),
          landAreaSqm,
          landUnitDisplay: landUnit,
          plantingDate: plantingDate || getTodayISO(),
          estimatedHarvestDays: Math.max(0, parseInt(harvestDays, 10) || 0),
          plannedBudgetTotal: Math.max(0, parseFloat(plannedBudgetTotal) || 0),
          estimatedYieldKg: Math.max(0, parseFloat(estimatedYieldKg) || 0),
          estimatedPricePerKg: Math.max(0, parseFloat(estimatedPricePerKg) || 0),
          yieldUnit: yieldUnit.trim() || (type === 'pertanian' ? 'kg' : 'unit'),
          notes: notes.trim(),
        },
        !editingProject && type === 'pertanian' && applyPresetBudget && commodityId !== 'custom',
        editingProject?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan proyek.');
    } finally {
      setSaving(false);
    }
  };

  const previewRevenue =
    (parseFloat(estimatedYieldKg) || 0) * (parseFloat(estimatedPricePerKg) || 0);
  const previewBudget = parseFloat(plannedBudgetTotal) || 0;
  const previewProfit = previewRevenue - previewBudget;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-modal-title"
    >
      <div className="bg-white border border-[#E2E8DF] rounded-xl w-full max-w-2xl my-auto overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8DF]">
          <div>
            <h2 id="project-modal-title" className="font-display text-base font-bold text-[#18221B]">
              {editingProject ? 'Edit Detail Proyek' : 'Buat Proyek Baru'}
            </h2>
            <p className="text-xs text-[#526357] mt-0.5">
              Pisahkan pencatatan modal untuk tiap lahan, musim tanam, atau lini usaha.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#526357] hover:text-[#18221B] rounded-lg hover:bg-[#F1F5F0] transition-colors"
            aria-label="Tutup modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div>
            <label className="block text-xs font-medium text-[#526357] mb-1.5">
              Jenis Usaha / Proyek
            </label>
            <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F0] rounded-lg">
              <button
                type="button"
                onClick={() => handleTypeSwitch('pertanian')}
                className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  type === 'pertanian'
                    ? 'bg-white text-[#18221B] shadow-xs'
                    : 'text-[#526357] hover:text-[#18221B]'
                }`}
              >
                Pertanian &amp; Budidaya
              </button>
              <button
                type="button"
                onClick={() => handleTypeSwitch('bisnis')}
                className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  type === 'bisnis'
                    ? 'bg-white text-[#18221B] shadow-xs'
                    : 'text-[#526357] hover:text-[#18221B]'
                }`}
              >
                Bisnis Umum / UMKM
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#526357] mb-1">
                Nama Proyek / Lahan *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={120}
                required
                placeholder={
                  type === 'pertanian'
                    ? 'Contoh: Cabai Merah Lahan Utara — Musim 1'
                    : 'Contoh: Distribusi Sayur Segar — Batch April'
                }
                className="w-full px-3 py-2 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>

            {type === 'pertanian' ? (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#526357] mb-1">
                    Preset Komoditas
                  </label>
                  <select
                    value={commodityId}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCommodityId(val);
                      if (val !== 'custom') {
                        recalcFromPreset(val, landValue, landUnit);
                      }
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                  >
                    {COMMODITY_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.harvestDays} hari)
                      </option>
                    ))}
                    <option value="custom">Komoditas Kustom Lainnya</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#526357] mb-1">
                    Nama Komoditas
                  </label>
                  <input
                    type="text"
                    value={commodityName}
                    onChange={(e) => setCommodityName(e.target.value)}
                    maxLength={80}
                    placeholder="Contoh: Melon Golden"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#526357] mb-1">
                    Luas Lahan
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={landValue}
                      onChange={(e) => {
                        setLandValue(e.target.value);
                        if (!editingProject && commodityId !== 'custom') {
                          recalcFromPreset(commodityId, e.target.value, landUnit);
                        }
                      }}
                      className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                    />
                    <select
                      value={landUnit}
                      onChange={(e) => {
                        const nextUnit = e.target.value as LandUnit;
                        setLandUnit(nextUnit);
                        if (!editingProject && commodityId !== 'custom') {
                          recalcFromPreset(commodityId, landValue, nextUnit);
                        }
                      }}
                      className="px-2.5 py-2 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A] shrink-0"
                    >
                      {(Object.keys(LAND_UNIT_LABELS) as LandUnit[]).map((u) => (
                        <option key={u} value={u}>
                          {LAND_UNIT_LABELS[u]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-[#526357] mb-1">
                      Tanggal Tanam
                    </label>
                    <input
                      type="date"
                      value={plantingDate}
                      onChange={(e) => setPlantingDate(e.target.value)}
                      className="w-full px-2.5 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#526357] mb-1">
                      Umur Panen (Hari)
                    </label>
                    <input
                      type="number"
                      min="0"
                      max="3650"
                      value={harvestDays}
                      onChange={(e) => setHarvestDays(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#526357] mb-1">
                    Kategori / Bidang Usaha
                  </label>
                  <input
                    type="text"
                    value={commodityName}
                    onChange={(e) => setCommodityName(e.target.value)}
                    maxLength={80}
                    placeholder="Contoh: Kuliner, Peternakan, Perdagangan"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#526357] mb-1">
                    Tanggal Mulai
                  </label>
                  <input
                    type="date"
                    value={plantingDate}
                    onChange={(e) => setPlantingDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                  />
                </div>
              </>
            )}
          </div>

          <div className="pt-4 border-t border-[#E2E8DF] grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#526357] mb-1">
                Target Modal / RAB (Rp)
              </label>
              <input
                type="number"
                min="0"
                value={plannedBudgetTotal}
                onChange={(e) => setPlannedBudgetTotal(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#526357] mb-1">
                {type === 'pertanian'
                  ? `Prediksi Panen (${yieldUnit || 'kg'})`
                  : `Target Penjualan (${yieldUnit || 'unit'})`}
              </label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={estimatedYieldKg}
                  onChange={(e) => setEstimatedYieldKg(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                />
                <input
                  type="text"
                  value={yieldUnit}
                  onChange={(e) => setYieldUnit(e.target.value)}
                  maxLength={20}
                  aria-label="Satuan hasil"
                  className="w-16 px-2 py-2 text-xs text-center bg-[#F8FAF7] border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#526357] mb-1">
                Estimasi Harga Jual / {yieldUnit || 'kg'} (Rp)
              </label>
              <input
                type="number"
                min="0"
                value={estimatedPricePerKg}
                onChange={(e) => setEstimatedPricePerKg(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>
          </div>

          <div className="bg-[#F8FAF7] border border-[#E2E8DF] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <span className="text-[#526357]">Proyeksi Omzet: </span>
              <span className="font-mono-num font-semibold text-[#18221B]">
                {formatIDR(previewRevenue)}
              </span>
            </div>
            <div>
              <span className="text-[#526357]">Estimasi Laba Bersih: </span>
              <span
                className={`font-mono-num font-semibold ${
                  previewProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                }`}
              >
                {formatIDR(previewProfit)}
              </span>
            </div>
            <div>
              <span className="text-[#526357]">BEP Harga: </span>
              <span className="font-mono-num font-semibold text-[#18221B]">
                {(parseFloat(estimatedYieldKg) || 0) > 0
                  ? `${formatIDR(previewBudget / (parseFloat(estimatedYieldKg) || 1))}/${yieldUnit || 'kg'}`
                  : '-'}
              </span>
            </div>
          </div>

          {!editingProject && type === 'pertanian' && commodityId !== 'custom' && (
            <label className="flex items-start gap-2.5 text-xs text-[#18221B] cursor-pointer">
              <input
                type="checkbox"
                checked={applyPresetBudget}
                onChange={(e) => setApplyPresetBudget(e.target.checked)}
                className="mt-0.5 accent-[#1B5E3A]"
              />
              <span>
                Otomatis isi rincian <strong>Rencana Anggaran (RAB)</strong> bibit, pupuk, pestisida, dan tenaga kerja dari preset {commodityName} untuk luas{' '}
                <span className="font-mono-num">
                  {formatNumber(convertToSqm(parseFloat(landValue) || 0, landUnit), 0)} m²
                </span>
                .
              </span>
            </label>
          )}

          <div>
            <label className="block text-xs font-medium text-[#526357] mb-1">
              Catatan Lokasi / Strategi (Opsional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={1000}
              placeholder="Catatan kondisi tanah, target pembeli/tengkulak, atau jadwal pemupukan..."
              className="w-full px-3 py-2 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
            />
          </div>

          {error && (
            <p className="text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3 py-2">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E2E8DF]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#526357] hover:text-[#18221B] hover:bg-[#F1F5F0] rounded-lg transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 text-sm font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {saving
                ? 'Menyimpan...'
                : editingProject
                ? 'Simpan Perubahan'
                : 'Buat Proyek'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
