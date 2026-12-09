import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Camera,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import type { BudgetItem, Project, Transaction, TransactionKind } from '../types';
import { formatDateID, formatIDR, formatNumber } from '../lib/calculations';
import { CATEGORIES, getCategoryLabel } from '../lib/presets';
import { exportProjectToCsv } from '../lib/exportUtils';

interface LedgerViewProps {
  project: Project;
  budgetItems: BudgetItem[];
  transactions: Transaction[];
  onAddTx: (kind: TransactionKind) => void;
  onOpenSmartEntry: () => void;
  onEditTx: (tx: Transaction) => void;
  onDeleteTx: (txId: string) => Promise<void>;
}

export function LedgerView({
  project,
  budgetItems,
  transactions,
  onAddTx,
  onOpenSmartEntry,
  onEditTx,
  onDeleteTx,
}: LedgerViewProps) {
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | TransactionKind>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const isLocked = project.status === 'selesai';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (kindFilter !== 'all' && tx.kind !== kindFilter) return false;
      if (categoryFilter !== 'all' && tx.category !== categoryFilter) return false;
      if (q) {
        const hay = `${tx.title} ${tx.notes} ${getCategoryLabel(tx.category)} ${tx.date}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, search, kindFilter, categoryFilter]);

  const totals = useMemo(() => {
    let expense = 0;
    let income = 0;
    for (const tx of filtered) {
      if (tx.kind === 'pengeluaran') expense += tx.amount;
      else income += tx.amount;
    }
    return { expense, income, net: income - expense };
  }, [filtered]);

  const usedCategories = useMemo(() => {
    const set = new Set(transactions.map((t) => t.category));
    return CATEGORIES.filter((c) => set.has(c.id));
  }, [transactions]);

  const handleDelete = async (txId: string) => {
    setDeletingId(txId);
    try {
      await onDeleteTx(txId);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Primary Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-bold text-[#18221B]">
            Buku Kas Modal &amp; Hasil Panen
          </h1>
          <p className="text-xs text-[#526357] mt-0.5">
            Catat setiap belanja bibit, pupuk, upah, dan penjualan panen bertahap secara terstruktur.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => exportProjectToCsv(project, transactions, budgetItems)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#18221B] bg-white hover:bg-[#F1F5F0] border border-[#D4DDD3] rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV
          </button>
          {!isLocked && (
            <>
              <button
                type="button"
                onClick={onOpenSmartEntry}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#18221B] bg-white hover:bg-[#F1F5F0] border border-[#1B5E3A]/40 rounded-lg transition-colors whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5 text-[#1B5E3A]" />
                Pindai Nota / Ketik Cepat
              </button>
              <button
                type="button"
                onClick={() => onAddTx('pemasukan')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1B5E3A] bg-[#EFF6F1] hover:bg-[#E1EFE5] border border-[#CBE0D1] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                {project.type === 'pertanian' ? 'Catat Panen' : 'Catat Pemasukan'}
              </button>
              <button
                type="button"
                onClick={() => onAddTx('pengeluaran')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] rounded-lg transition-colors whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Catat Modal Keluar
              </button>
            </>
          )}
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-[#E2E8DF] rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 no-print">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F0] rounded-lg self-start">
          {(
            [
              { id: 'all', label: 'Semua' },
              { id: 'pengeluaran', label: 'Modal Keluar' },
              { id: 'pemasukan', label: 'Pemasukan / Panen' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setKindFilter(opt.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                kindFilter === opt.id
                  ? 'bg-white text-[#18221B] shadow-xs'
                  : 'text-[#526357] hover:text-[#18221B]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 md:justify-end">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter kategori"
            className="px-3 py-2 text-xs bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
          >
            <option value="all">Semua Kategori</option>
            {usedCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>

          <div className="relative w-full sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#526357] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari transaksi, pupuk, catatan..."
              className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
            />
          </div>
        </div>
      </div>

      {/* Filtered Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#E2E8DF] rounded-xl px-4 py-3.5 flex items-center justify-between">
          <span className="text-xs text-[#526357]">Modal Keluar (Terfilter)</span>
          <span className="font-mono-num text-sm font-bold text-[#18221B]">
            {formatIDR(totals.expense)}
          </span>
        </div>
        <div className="bg-white border border-[#E2E8DF] rounded-xl px-4 py-3.5 flex items-center justify-between">
          <span className="text-xs text-[#526357]">Pemasukan (Terfilter)</span>
          <span className="font-mono-num text-sm font-bold text-[#15803D]">
            {formatIDR(totals.income)}
          </span>
        </div>
        <div className="bg-white border border-[#E2E8DF] rounded-xl px-4 py-3.5 flex items-center justify-between">
          <span className="text-xs text-[#526357]">Selisih Bersih</span>
          <span
            className={`font-mono-num text-sm font-bold ${
              totals.net >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
            }`}
          >
            {totals.net >= 0 ? '+' : ''}
            {formatIDR(totals.net)}
          </span>
        </div>
      </div>

      {/* High-Density Ledger Table (Desktop) & Interactive Tap List (Mobile) */}
      <div className="bg-white border border-[#E2E8DF] rounded-xl overflow-hidden">
        {filtered.length > 0 ? (
          <>
            {/* Mobile Interactive Tap List */}
            <div className="md:hidden divide-y divide-[#EFF4EE]">
              {filtered.map((tx) => {
                const isIncome = tx.kind === 'pemasukan';
                return (
                  <div
                    key={tx.id}
                    className="flex items-center gap-3 px-4 py-3.5 min-h-[68px] active:bg-[#F8FAF7] transition-colors"
                  >
                    <button
                      type="button"
                      disabled={isLocked}
                      onClick={() => !isLocked && onEditTx(tx)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left disabled:cursor-default"
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                          isIncome
                            ? 'bg-[#EFF6F1] text-[#15803D]'
                            : 'bg-[#F1F5F0] text-[#526357]'
                        }`}
                      >
                        {isIncome ? (
                          <ArrowDownLeft className="w-4 h-4" />
                        ) : (
                          <ArrowUpRight className="w-4 h-4" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[#18221B] truncate">
                          {tx.title}
                        </p>
                        <div className="flex items-center gap-1.5 text-[11px] text-[#526357] mt-0.5 truncate">
                          <span>{getCategoryLabel(tx.category)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{formatDateID(tx.date)}</span>
                          {tx.quantity > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">
                                {formatNumber(tx.quantity, 1)} {tx.unit}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="text-right shrink-0 pl-1">
                        <p
                          className={`font-mono-num text-sm font-bold whitespace-nowrap ${
                            isIncome ? 'text-[#15803D]' : 'text-[#18221B]'
                          }`}
                        >
                          {isIncome ? '+' : '-'}
                          {formatIDR(tx.amount)}
                        </p>
                      </div>
                    </button>

                    {!isLocked && (
                      <button
                        type="button"
                        disabled={deletingId === tx.id}
                        onClick={() => handleDelete(tx.id)}
                        className="min-w-[40px] min-h-[40px] flex items-center justify-center -mr-1.5 text-[#526357] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-xl transition-colors disabled:opacity-50 shrink-0 no-print"
                        aria-label="Hapus transaksi"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop High-Density Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E2E8DF] bg-[#F8FAF7] text-[11px] font-semibold text-[#526357]">
                    <th className="py-2.5 px-4">Tanggal</th>
                    <th className="py-2.5 px-4">Keterangan &amp; Catatan</th>
                    <th className="py-2.5 px-4">Kategori</th>
                    <th className="py-2.5 px-4 text-right">Volume</th>
                    <th className="py-2.5 px-4 text-right">Harga Satuan</th>
                    <th className="py-2.5 px-4 text-right">Total</th>
                    {!isLocked && <th className="py-2.5 px-4 text-right no-print">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFF4EE] text-sm">
                  {filtered.map((tx) => (
                    <tr key={tx.id} className="hover:bg-[#F8FAF7] transition-colors">
                      <td className="py-3 px-4 font-mono-num text-xs text-[#526357] whitespace-nowrap align-top">
                        {formatDateID(tx.date)}
                      </td>
                      <td className="py-3 px-4 align-top">
                        <p className="text-sm font-medium text-[#18221B]">{tx.title}</p>
                        {tx.notes && (
                          <p className="text-xs text-[#526357] mt-0.5 line-clamp-1">{tx.notes}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#526357] whitespace-nowrap align-top">
                        <span>{getCategoryLabel(tx.category)}</span>
                        <span className="mx-1.5 text-[#CBD5CE]" aria-hidden="true">·</span>
                        <span
                          className={
                            tx.kind === 'pemasukan'
                              ? 'text-[#15803D] font-medium'
                              : 'text-[#526357]'
                          }
                        >
                          {tx.kind === 'pemasukan' ? 'Masuk' : 'Keluar'}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-[#526357] whitespace-nowrap align-top">
                        {tx.quantity > 0 ? `${formatNumber(tx.quantity, 1)} ${tx.unit}` : '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono-num text-xs text-[#526357] whitespace-nowrap align-top">
                        {tx.unitPrice > 0 ? formatIDR(tx.unitPrice) : '-'}
                      </td>
                      <td
                        className={`py-3 px-4 text-right font-mono-num text-sm font-semibold whitespace-nowrap align-top ${
                          tx.kind === 'pemasukan' ? 'text-[#15803D]' : 'text-[#18221B]'
                        }`}
                      >
                        {tx.kind === 'pemasukan' ? '+' : '-'} {formatIDR(tx.amount)}
                      </td>
                      {!isLocked && (
                        <td className="py-3 px-4 text-right whitespace-nowrap align-top no-print">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onEditTx(tx)}
                              className="p-1.5 text-[#526357] hover:text-[#18221B] hover:bg-[#EFF4EE] rounded-md transition-colors"
                              aria-label="Edit transaksi"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === tx.id}
                              onClick={() => handleDelete(tx.id)}
                              className="p-1.5 text-[#526357] hover:text-[#B91C1C] hover:bg-[#FEF2F2] rounded-md transition-colors disabled:opacity-50"
                              aria-label="Hapus transaksi"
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
          <div className="px-6 py-14 text-center space-y-2">
            <p className="text-sm font-semibold text-[#18221B]">
              {transactions.length === 0
                ? 'Buku kas masih kosong'
                : 'Tidak ada transaksi yang cocok dengan filter'}
            </p>
            <p className="text-xs text-[#526357] max-w-md mx-auto">
              {transactions.length === 0
                ? 'Mulai catat pembelian bibit, pupuk, sewa lahan, atau penjualan panen pertama Anda agar progres balik modal terhitung otomatis.'
                : 'Coba ubah kata kunci pencarian atau pilih kategori lain.'}
            </p>
            {transactions.length === 0 && !isLocked && (
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={onOpenSmartEntry}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#18221B] bg-[#F1F5F0] hover:bg-[#E3ECE2] rounded-lg transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-[#1B5E3A]" />
                  Pindai Nota / Ketik Cepat
                </button>
                <button
                  type="button"
                  onClick={() => onAddTx('pengeluaran')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] rounded-lg transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Catat Transaksi Pertama
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
