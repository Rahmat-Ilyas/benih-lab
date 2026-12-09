import React, { useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { BudgetCategory, BudgetItem, Project, Transaction } from '../types';
import {
  computeBudgetVariance,
  formatIDR,
  formatNumber,
} from '../lib/calculations';
import { CATEGORIES, getCategoryLabel } from '../lib/presets';
import type { SaveBudgetItemInput } from '../lib/firestoreService';

interface BudgetVarianceViewProps {
  project: Project;
  budgetItems: BudgetItem[];
  transactions: Transaction[];
  onSaveBudgetItem: (input: SaveBudgetItemInput) => Promise<void>;
  onDeleteBudgetItem: (id: string) => Promise<void>;
  onGoToCalculator: () => void;
  onGoToStrategy: () => void;
}

const EXPENSE_CATS = CATEGORIES.filter((c) => c.forExpense);

export function BudgetVarianceView({
  project,
  budgetItems,
  transactions,
  onSaveBudgetItem,
  onDeleteBudgetItem,
  onGoToCalculator,
  onGoToStrategy,
}: BudgetVarianceViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<BudgetItem | null>(null);
  const [category, setCategory] = useState<BudgetCategory>(
    project.type === 'pertanian' ? 'pupuk' : 'operasional'
  );
  const [itemName, setItemName] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('paket');
  const [unitPrice, setUnitPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const isLocked = project.status === 'selesai';
  const varianceRows = computeBudgetVariance(budgetItems, transactions);

  const totalPlanned = varianceRows.reduce((s, r) => s + r.planned, 0);
  const totalActual = varianceRows.reduce((s, r) => s + r.actual, 0);
  const totalVariance = totalPlanned - totalActual;
  const totalPct = totalPlanned > 0 ? (totalActual / totalPlanned) * 100 : 0;

  const openAdd = () => {
    setEditingItem(null);
    setCategory(project.type === 'pertanian' ? 'pupuk' : 'operasional');
    setItemName('');
    setQuantity('1');
    setUnit(project.type === 'pertanian' ? 'kg' : 'unit');
    setUnitPrice('');
    setNotes('');
    setShowForm(true);
  };

  const openEdit = (item: BudgetItem) => {
    setEditingItem(item);
    setCategory(item.category);
    setItemName(item.itemName);
    setQuantity(String(item.quantity));
    setUnit(item.unit);
    setUnitPrice(String(Math.round(item.unitPrice)));
    setNotes(item.notes || '');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemName.trim()) return;
    const qty = Math.max(0, parseFloat(quantity) || 0);
    const price = Math.max(0, parseFloat(unitPrice) || 0);
    const plannedAmount = Math.round(qty * price);

    setSaving(true);
    try {
      await onSaveBudgetItem({
        id: editingItem?.id,
        category,
        itemName: itemName.trim(),
        quantity: qty,
        unit: unit.trim() || 'unit',
        unitPrice: price,
        plannedAmount,
        notes: notes.trim(),
      });
      setShowForm(false);
      setEditingItem(null);
    } finally {
      setSaving(false);
    }
  };

  const statusColor = (status: string) => {
    if (status === 'melebihi' || status === 'tanpa_rab') return 'text-[#B91C1C]';
    if (status === 'waspada') return 'text-[#B45309]';
    return 'text-[#15803D]';
  };

  const barColor = (status: string) => {
    if (status === 'melebihi' || status === 'tanpa_rab') return 'bg-[#DC2626]';
    if (status === 'waspada') return 'bg-[#D97706]';
    return 'bg-[#1B5E3A]';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-display text-xl font-bold text-[#18221B]">
            Rencana Anggaran (RAB) vs Realisasi Biaya
          </h1>
          <p className="text-xs text-[#526357] mt-0.5">
            Bandingkan target anggaran setiap kategori dengan modal yang benar-benar sudah dibelanjakan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={onGoToStrategy}
            className="px-3.5 py-2 text-xs font-semibold text-[#1B5E3A] bg-[#EFF6F1] hover:bg-[#E1EFE5] border border-[#CBE0D1] rounded-lg transition-colors whitespace-nowrap"
          >
            Audit RAB &amp; BEP (AI)
          </button>
          {project.type === 'pertanian' && (
            <button
              type="button"
              onClick={onGoToCalculator}
              className="px-3.5 py-2 text-xs font-medium text-[#18221B] bg-white hover:bg-[#F1F5F0] border border-[#D4DDD3] rounded-lg transition-colors whitespace-nowrap"
            >
              Isi Otomatis dari Kalkulator
            </button>
          )}
          {!isLocked && (
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah Pos RAB
            </button>
          )}
        </div>
      </div>

      {/* Top Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8DF] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#526357]">Total Rencana Anggaran (RAB)</p>
          <p className="font-mono-num text-xl font-bold text-[#18221B]">
            {formatIDR(totalPlanned)}
          </p>
          <p className="text-[11px] text-[#526357]">{budgetItems.length} pos anggaran tercatat</p>
        </div>
        <div className="bg-white border border-[#E2E8DF] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#526357]">Total Realisasi Pengeluaran</p>
          <p className="font-mono-num text-xl font-bold text-[#18221B]">
            {formatIDR(totalActual)}
          </p>
          <p className="text-[11px] text-[#526357] font-mono-num">
            Serapan: {formatNumber(totalPct, 1)}% dari rencana
          </p>
        </div>
        <div className="bg-white border border-[#E2E8DF] rounded-xl p-4 space-y-1">
          <p className="text-xs text-[#526357]">
            {totalVariance >= 0 ? 'Sisa Anggaran Tersedia' : 'Selisih Melebihi Anggaran'}
          </p>
          <p
            className={`font-mono-num text-xl font-bold ${
              totalVariance >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
            }`}
          >
            {totalVariance >= 0 ? '' : '-'}
            {formatIDR(Math.abs(totalVariance))}
          </p>
          <p className="text-[11px] text-[#526357]">
            {totalPlanned === 0
              ? 'Belum ada RAB disusun'
              : totalVariance < 0
              ? 'Perlu evaluasi penghematan biaya'
              : 'Pengeluaran masih dalam kendali'}
          </p>
        </div>
      </div>

      {/* Add / Edit Inline Panel */}
      {showForm && !isLocked && (
        <form
          onSubmit={handleSave}
          className="bg-white border border-[#1B5E3A]/40 rounded-xl p-5 space-y-4 no-print"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#18221B]">
              {editingItem ? 'Edit Pos Anggaran (RAB)' : 'Tambah Pos Anggaran Baru'}
            </h2>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="p-1 text-[#526357] hover:text-[#18221B]"
              aria-label="Tutup form"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-[#526357] mb-1">
                Kategori
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as BudgetCategory)}
                className="w-full px-2.5 py-2 text-xs bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
              >
                {EXPENSE_CATS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="lg:col-span-2">
              <label className="block text-[11px] font-medium text-[#526357] mb-1">
                Nama Pos Anggaran *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                placeholder="Contoh: Pupuk NPK Susulan Tahap 2"
                className="w-full px-3 py-2 text-xs bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-[#526357] mb-1">
                  Volume
                </label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#526357] mb-1">
                  Satuan
                </label>
                <input
                  type="text"
                  maxLength={30}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-[#526357] mb-1">
                Harga Satuan (Rp)
              </label>
              <input
                type="number"
                min="0"
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(e.target.value)}
                placeholder="0"
                className="w-full px-3 py-2 text-xs font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Catatan spesifikasi / jadwal belanja (opsional)"
              className="flex-1 px-3 py-2 text-xs bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
            />
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-xs text-[#526357]">
                Subtotal:{' '}
                <strong className="font-mono-num text-[#18221B]">
                  {formatIDR(
                    (parseFloat(quantity) || 0) * (parseFloat(unitPrice) || 0)
                  )}
                </strong>
              </span>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] disabled:opacity-60 rounded-lg whitespace-nowrap"
              >
                {saving ? 'Menyimpan...' : 'Simpan Pos RAB'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Variance by Category Table */}
      <div className="bg-white border border-[#E2E8DF] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8DF]">
          <h2 className="font-display text-sm font-bold text-[#18221B]">
            Evaluasi Varians per Kategori
          </h2>
          <p className="text-xs text-[#526357] mt-0.5">
            Indikator serapan membandingkan total RAB terhadap seluruh transaksi modal keluar di kategori yang sama.
          </p>
        </div>

        {varianceRows.length > 0 ? (
          <>
            {/* Mobile Variance Rows */}
            <div className="md:hidden divide-y divide-[#EFF4EE]">
              {varianceRows.map((row) => (
                <div key={row.category} className="px-4 py-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#18221B] truncate">
                      {row.label}
                    </p>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${statusColor(
                        row.status
                      )}`}
                    >
                      {row.statusLabel}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex-1 h-2 bg-[#EFF4EE] rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full ${barColor(row.status)}`}
                        style={{
                          width: `${Math.min(100, Math.max(0, row.utilizationPct))}%`,
                        }}
                      />
                    </div>
                    <span className="font-mono-num text-[11px] font-semibold text-[#526357] w-10 text-right">
                      {formatNumber(row.utilizationPct, 0)}%
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-0.5 text-[11px]">
                    <div>
                      <p className="text-[#526357]">RAB</p>
                      <p className="font-mono-num font-medium text-[#18221B]">
                        {formatIDR(row.planned)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#526357]">Realisasi</p>
                      <p className="font-mono-num font-semibold text-[#18221B]">
                        {formatIDR(row.actual)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[#526357]">Selisih</p>
                      <p
                        className={`font-mono-num font-semibold ${
                          row.variance >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {row.variance >= 0 ? '+' : ''}
                        {formatIDR(row.variance)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Variance Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8DF] bg-[#F8FAF7] text-[11px] font-semibold text-[#526357]">
                    <th className="py-2.5 px-5">Kategori Biaya</th>
                    <th className="py-2.5 px-4 text-right">Rencana RAB</th>
                    <th className="py-2.5 px-4 text-right">Realisasi</th>
                    <th className="py-2.5 px-4 text-right">Sisa / Selisih</th>
                    <th className="py-2.5 px-4 w-44">Serapan</th>
                    <th className="py-2.5 px-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF4EE] text-sm">
                  {varianceRows.map((row) => (
                    <tr key={row.category} className="hover:bg-[#F8FAF7]">
                      <td className="py-3 px-5 font-medium text-[#18221B] whitespace-nowrap">
                        {row.label}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-[#526357] whitespace-nowrap">
                        {formatIDR(row.planned)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs font-semibold text-[#18221B] whitespace-nowrap">
                        {formatIDR(row.actual)}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono-num text-xs font-semibold whitespace-nowrap ${
                          row.variance >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {row.variance >= 0 ? '+' : ''}
                        {formatIDR(row.variance)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-1.5 bg-[#EFF4EE] rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${barColor(row.status)}`}
                              style={{ width: `${Math.min(100, Math.max(0, row.utilizationPct))}%` }}
                            />
                          </div>
                          <span className="font-mono-num text-[11px] text-[#526357] w-11 text-right">
                            {formatNumber(row.utilizationPct, 0)}%
                          </span>
                        </div>
                      </td>
                      <td
                        className={`py-3 px-5 text-right text-xs font-semibold whitespace-nowrap ${statusColor(
                          row.status
                        )}`}
                      >
                        {row.statusLabel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="px-6 py-10 text-center text-xs text-[#526357]">
            Belum ada data anggaran maupun realisasi pengeluaran.
          </div>
        )}
      </div>

      {/* Detailed RAB Items Table */}
      <div className="bg-white border border-[#E2E8DF] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2E8DF]">
          <h2 className="font-display text-sm font-bold text-[#18221B]">
            Daftar Rincian Pos Anggaran (RAB)
          </h2>
        </div>

        {budgetItems.length > 0 ? (
          <>
            {/* Mobile RAB Tap List */}
            <div className="md:hidden divide-y divide-[#EFF4EE]">
              {budgetItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center gap-3 px-4 py-3.5 min-h-[64px] active:bg-[#F8FAF7] transition-colors"
                >
                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => !isLocked && openEdit(item)}
                    className="flex-1 min-w-0 text-left disabled:cursor-default"
                  >
                    <p className="text-sm font-semibold text-[#18221B] truncate">
                      {item.itemName}
                    </p>
                    <div className="flex items-center gap-1.5 text-[11px] text-[#526357] mt-0.5 truncate">
                      <span>{getCategoryLabel(item.category)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono-num">
                        {formatNumber(item.quantity, 1)} {item.unit} × {formatIDR(item.unitPrice)}
                      </span>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <p className="font-mono-num text-sm font-bold text-[#18221B] whitespace-nowrap">
                      {formatIDR(item.plannedAmount)}
                    </p>
                    {!isLocked && (
                      <button
                        type="button"
                        disabled={deletingId === item.id}
                        onClick={async () => {
                          setDeletingId(item.id);
                          try {
                            await onDeleteBudgetItem(item.id);
                          } finally {
                            setDeletingId(null);
                          }
                        }}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center -mr-1.5 text-[#526357] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-xl disabled:opacity-50 no-print"
                        aria-label="Hapus pos RAB"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop RAB Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8DF] bg-[#F8FAF7] text-[11px] font-semibold text-[#526357]">
                    <th className="py-2.5 px-5">Pos Anggaran</th>
                    <th className="py-2.5 px-4">Kategori</th>
                    <th className="py-2.5 px-4 text-right">Volume</th>
                    <th className="py-2.5 px-4 text-right">Harga Satuan</th>
                    <th className="py-2.5 px-4 text-right">Anggaran</th>
                    {!isLocked && <th className="py-2.5 px-4 text-right no-print">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF4EE] text-sm">
                  {budgetItems.map((item) => (
                    <tr key={item.id} className="hover:bg-[#F8FAF7]">
                      <td className="py-2.5 px-5">
                        <p className="font-medium text-[#18221B] text-sm">{item.itemName}</p>
                        {item.notes && (
                          <p className="text-xs text-[#526357] mt-0.5">{item.notes}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-[#526357] whitespace-nowrap">
                        {getCategoryLabel(item.category)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-xs text-[#526357] whitespace-nowrap">
                        {formatNumber(item.quantity, 1)} {item.unit}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-xs text-[#526357] whitespace-nowrap">
                        {formatIDR(item.unitPrice)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-num text-sm font-semibold text-[#18221B] whitespace-nowrap">
                        {formatIDR(item.plannedAmount)}
                      </td>
                      {!isLocked && (
                        <td className="py-2.5 px-4 text-right whitespace-nowrap no-print">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEdit(item)}
                              className="p-1.5 text-[#526357] hover:text-[#18221B] hover:bg-[#EFF4EE] rounded-md"
                              aria-label="Edit pos RAB"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === item.id}
                              onClick={async () => {
                                setDeletingId(item.id);
                                try {
                                  await onDeleteBudgetItem(item.id);
                                } finally {
                                  setDeletingId(null);
                                }
                              }}
                              className="p-1.5 text-[#526357] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md disabled:opacity-50"
                              aria-label="Hapus pos RAB"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <div className="px-6 py-10 text-center text-xs text-[#526357]">
            Belum ada rincian pos RAB. Tambahkan secara manual atau terapkan otomatis dari Kalkulator Agronomi.
          </div>
        )}
      </div>
    </div>
  );
}
