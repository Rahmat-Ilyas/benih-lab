import type { BudgetItem, Project, Transaction } from '../types';
import { computeBudgetVariance, computeProjectSummary, formatLandArea } from './calculations';
import { getCategoryLabel, PROJECT_STATUS_META } from './presets';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportProjectToCsv(
  project: Project,
  transactions: Transaction[],
  budgetItems: BudgetItem[]
): void {
  const summary = computeProjectSummary(project, transactions, budgetItems);
  const variance = computeBudgetVariance(budgetItems, transactions);

  const lines: string[] = [];

  lines.push('LAPORAN KEUANGAN PROYEK BENIHLAB');
  lines.push(`Nama Proyek,${escapeCsvCell(project.name)}`);
  lines.push(`Tipe,${project.type === 'pertanian' ? 'Pertanian' : 'Bisnis Umum'}`);
  lines.push(`Komoditas / Usaha,${escapeCsvCell(project.commodityName)}`);
  lines.push(`Status,${PROJECT_STATUS_META[project.status].label}`);
  lines.push(`Luas Lahan,${escapeCsvCell(formatLandArea(project.landAreaSqm, project.landUnitDisplay))}`);
  lines.push('');

  lines.push('RINGKASAN KEUANGAN');
  lines.push(`Rencana Anggaran (RAB),${Math.round(summary.plannedBudget)}`);
  lines.push(`Total Modal Keluar (Realisasi),${Math.round(summary.totalExpense)}`);
  lines.push(`Total Pemasukan / Panen,${Math.round(summary.totalIncome)}`);
  lines.push(`Laba / Rugi Bersih,${Math.round(summary.netProfit)}`);
  lines.push(`ROI (%),${summary.roiPercent.toFixed(2)}`);
  lines.push(`Progres Balik Modal (%),${summary.bepProgressPercent.toFixed(2)}`);
  lines.push('');

  lines.push('PERBANDINGAN ANGGARAN VS REALISASI PER KATEGORI');
  lines.push('Kategori,Anggaran RAB (Rp),Realisasi (Rp),Selisih / Sisa (Rp),Serapan (%),Status');
  for (const row of variance) {
    lines.push(
      [
        escapeCsvCell(row.label),
        Math.round(row.planned),
        Math.round(row.actual),
        Math.round(row.variance),
        row.utilizationPct.toFixed(1),
        escapeCsvCell(row.statusLabel),
      ].join(',')
    );
  }
  lines.push('');

  lines.push('RINCIAN BUKU KAS TRANSAKSI');
  lines.push('Tanggal,Jenis,Kategori,Keterangan,Jumlah,Satuan,Harga Satuan (Rp),Total (Rp),Catatan');
  const sorted = [...transactions].sort((a, b) => a.date.localeCompare(b.date));
  for (const tx of sorted) {
    lines.push(
      [
        tx.date,
        tx.kind === 'pengeluaran' ? 'Modal Keluar' : 'Pemasukan',
        escapeCsvCell(getCategoryLabel(tx.category)),
        escapeCsvCell(tx.title),
        tx.quantity,
        escapeCsvCell(tx.unit),
        Math.round(tx.unitPrice),
        Math.round(tx.amount),
        escapeCsvCell(tx.notes),
      ].join(',')
    );
  }

  // UTF-8 BOM so Microsoft Excel opens Indonesian characters & columns cleanly
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = project.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40) || 'proyek';
  link.href = url;
  link.download = `benihlab-${safeName}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
