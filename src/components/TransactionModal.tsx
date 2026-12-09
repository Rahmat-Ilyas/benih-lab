import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type {
  Project,
  Transaction,
  TransactionCategory,
  TransactionKind,
} from '../types';
import { formatIDR, getTodayISO } from '../lib/calculations';
import { CATEGORIES } from '../lib/presets';
import type { SaveTransactionInput } from '../lib/firestoreService';

interface TransactionModalProps {
  isOpen: boolean;
  project: Project;
  editingTx?: Transaction | null;
  defaultKind?: TransactionKind;
  onClose: () => void;
  onSubmit: (input: SaveTransactionInput) => Promise<void>;
}

export function TransactionModal({
  isOpen,
  project,
  editingTx,
  defaultKind = 'pengeluaran',
  onClose,
  onSubmit,
}: TransactionModalProps) {
  const [kind, setKind] = useState<TransactionKind>(defaultKind);
  const [category, setCategory] = useState<TransactionCategory>('pupuk');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(getTodayISO());
  const [quantity, setQuantity] = useState('1');
  const [unit, setUnit] = useState('paket');
  const [unitPrice, setUnitPrice] = useState('');
  const [manualAmount, setManualAmount] = useState('');
  const [useAutoCalc, setUseAutoCalc] = useState(true);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableCategories = CATEGORIES.filter((c) => {
    if (kind === 'pengeluaran' && !c.forExpense) return false;
    if (kind === 'pemasukan' && !c.forIncome) return false;
    if (project.type === 'pertanian' && !c.forAgriculture && c.id !== 'lainnya') return false;
    if (project.type === 'bisnis' && !c.forBusiness && c.id !== 'lainnya') return false;
    return true;
  });

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (editingTx) {
      setKind(editingTx.kind);
      setCategory(editingTx.category);
      setTitle(editingTx.title);
      setDate(editingTx.date || getTodayISO());
      setQuantity(String(editingTx.quantity || 1));
      setUnit(editingTx.unit || '');
      setUnitPrice(String(Math.round(editingTx.unitPrice || 0)));
      setManualAmount(String(Math.round(editingTx.amount || 0)));
      const matchesAuto =
        editingTx.quantity > 0 &&
        Math.abs(editingTx.quantity * editingTx.unitPrice - editingTx.amount) < 5;
      setUseAutoCalc(matchesAuto);
      setNotes(editingTx.notes || '');
    } else {
      const nextKind = defaultKind;
      setKind(nextKind);
      if (nextKind === 'pemasukan') {
        setCategory(project.type === 'pertanian' ? 'penjualan_panen' : 'penjualan_produk');
        setUnit(project.yieldUnit || 'kg');
        setUnitPrice(
          project.estimatedPricePerKg > 0
            ? String(Math.round(project.estimatedPricePerKg))
            : ''
        );
      } else {
        setCategory(project.type === 'pertanian' ? 'bibit' : 'bahan_baku');
        setUnit(project.type === 'pertanian' ? 'kg' : 'unit');
        setUnitPrice('');
      }
      setTitle('');
      setDate(getTodayISO());
      setQuantity('1');
      setManualAmount('');
      setUseAutoCalc(true);
      setNotes('');
    }
  }, [isOpen, editingTx, defaultKind, project]);

  if (!isOpen) return null;

  const handleKindChange = (nextKind: TransactionKind) => {
    setKind(nextKind);
    if (nextKind === 'pemasukan') {
      setCategory(project.type === 'pertanian' ? 'penjualan_panen' : 'penjualan_produk');
      setUnit(project.yieldUnit || 'kg');
      if (!unitPrice && project.estimatedPricePerKg > 0) {
        setUnitPrice(String(Math.round(project.estimatedPricePerKg)));
      }
    } else {
      setCategory(project.type === 'pertanian' ? 'pupuk' : 'operasional');
      setUnit(project.type === 'pertanian' ? 'kg' : 'paket');
    }
  };

  const numQty = Math.max(0, parseFloat(quantity) || 0);
  const numUnitPrice = Math.max(0, parseFloat(unitPrice) || 0);
  const computedAmount = useAutoCalc
    ? Math.round(numQty * numUnitPrice)
    : Math.round(Math.max(0, parseFloat(manualAmount) || 0));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) {
      setError('Keterangan transaksi wajib diisi.');
      return;
    }
    if (computedAmount <= 0) {
      setError('Total nominal transaksi harus lebih dari Rp0.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        id: editingTx?.id,
        kind,
        category,
        title: trimmedTitle,
        date: date || getTodayISO(),
        quantity: numQty,
        unit: unit.trim(),
        unitPrice: useAutoCalc ? numUnitPrice : numQty > 0 ? computedAmount / numQty : computedAmount,
        amount: computedAmount,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div className="bg-white border border-[#E2E8DF] rounded-xl w-full max-w-lg my-auto overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8DF]">
          <div>
            <h2 id="tx-modal-title" className="font-display text-base font-bold text-[#18221B]">
              {editingTx ? 'Edit Transaksi' : 'Catat Transaksi Buku Kas'}
            </h2>
            <p className="text-xs text-[#526357] mt-0.5 truncate max-w-xs">
              Proyek: {project.name}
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F0] rounded-lg w-full">
            <button
              type="button"
              onClick={() => handleKindChange('pengeluaran')}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                kind === 'pengeluaran'
                  ? 'bg-white text-[#B91C1C] shadow-xs'
                  : 'text-[#526357] hover:text-[#18221B]'
              }`}
            >
              Modal Keluar (Pengeluaran)
            </button>
            <button
              type="button"
              onClick={() => handleKindChange('pemasukan')}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                kind === 'pemasukan'
                  ? 'bg-white text-[#15803D] shadow-xs'
                  : 'text-[#526357] hover:text-[#18221B]'
              }`}
            >
              {project.type === 'pertanian'
                ? 'Hasil Panen / Pemasukan'
                : 'Penjualan / Pemasukan'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-[#526357] mb-1">
                Kategori *
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TransactionCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
              >
                {availableCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#526357] mb-1">
                Tanggal *
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#526357] mb-1">
                Keterangan Transaksi *
              </label>
              <input
                type="text"
                required
                maxLength={140}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  kind === 'pemasukan'
                    ? project.type === 'pertanian'
                      ? 'Contoh: Penjualan Petikan ke-3 ke Pasar Induk'
                      : 'Contoh: Penjualan Batch Minggu 1'
                    : project.type === 'pertanian'
                    ? 'Contoh: Beli Pupuk NPK 16-16-16 (2 sak)'
                    : 'Contoh: Beli Bahan Kemasan & Ongkir'
                }
                className="w-full px-3 py-2 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#E2E8DF] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#526357]">
                Rincian Jumlah &amp; Harga Satuan
              </span>
              <label className="flex items-center gap-1.5 text-xs text-[#526357] cursor-pointer">
                <input
                  type="checkbox"
                  checked={useAutoCalc}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setUseAutoCalc(checked);
                    if (!checked) setManualAmount(String(computedAmount));
                  }}
                  className="accent-[#1B5E3A]"
                />
                Hitung otomatis (Jumlah × Harga)
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#526357] mb-1">Jumlah</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#526357] mb-1">Satuan</label>
                <input
                  type="text"
                  maxLength={30}
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  placeholder="kg / sak / HOK"
                  className="w-full px-3 py-2 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                />
              </div>
              <div>
                <label className="block text-[11px] text-[#526357] mb-1">Harga Satuan (Rp)</label>
                <input
                  type="number"
                  min="0"
                  value={unitPrice}
                  onChange={(e) => setUnitPrice(e.target.value)}
                  disabled={!useAutoCalc}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white disabled:bg-[#F8FAF7] border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                />
              </div>
            </div>

            {!useAutoCalc && (
              <div>
                <label className="block text-xs font-medium text-[#526357] mb-1">
                  Nominal Total Langsung (Rp) *
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  value={manualAmount}
                  onChange={(e) => setManualAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                />
              </div>
            )}

            <div className="bg-[#F8FAF7] border border-[#E2E8DF] rounded-lg px-4 py-3 flex items-center justify-between">
              <span className="text-xs font-medium text-[#526357]">Total Tercatat</span>
              <span
                className={`font-mono-num text-base font-bold ${
                  kind === 'pemasukan' ? 'text-[#15803D]' : 'text-[#18221B]'
                }`}
              >
                {kind === 'pemasukan' ? '+' : '-'} {formatIDR(computedAmount)}
              </span>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#526357] mb-1">
              Catatan Lapangan / Supplier / Pembeli (Opsional)
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Toko Tani Makmur, pembayaran tunai..."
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
              {saving ? 'Menyimpan...' : editingTx ? 'Simpan Perubahan' : 'Simpan Transaksi'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
