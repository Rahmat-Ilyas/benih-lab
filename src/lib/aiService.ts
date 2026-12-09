import { auth } from '../firebase';
import type {
  BudgetCategory,
  Project,
  TransactionCategory,
  TransactionKind,
} from '../types';
import type { BepScenarioRow, CategoryVarianceRow } from './calculations';
import { loadAiSettings } from './aiConfig';

export interface ParsedReceiptTransaction {
  kind: TransactionKind;
  category: TransactionCategory;
  title: string;
  date: string;
  quantity: number;
  unit: string;
  unitPrice: number;
  amount: number;
  notes: string;
}

export interface ParseTransactionsResult {
  summaryNote: string;
  transactions: ParsedReceiptTransaction[];
}

export interface StrategyAuditResult {
  statusKesehatan: 'sehat' | 'perlu_perhatian' | 'berisiko';
  labelStatus: string;
  ringkasanKondisi: string;
  temuanRab: {
    kategori: string;
    catatan: string;
    tingkat: 'aman' | 'waspada' | 'kritis';
  }[];
  rekomendasiStrategi: {
    prioritas: 'Tinggi' | 'Sedang';
    judul: string;
    langkah: string;
    dampak: string;
  }[];
  mitigasiHargaTurun: string;
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

/**
 * Resize and compress a receipt photo in the browser (max 1280px JPEG) before sending to the server.
 */
export async function compressImageToBase64(
  file: File
): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('File bukan gambar yang valid.'));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Gagal memproses gambar.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        const commaIdx = dataUrl.indexOf(',');
        const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
        resolve({
          base64,
          mimeType: 'image/jpeg',
          previewUrl: dataUrl,
        });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export async function parseReceiptWithAi(params: {
  text?: string;
  imageBase64?: string;
  imageMimeType?: string;
  project: Project;
  defaultDate: string;
}): Promise<ParseTransactionsResult> {
  const headers = await getAuthHeaders();
  const { provider, model } = loadAiSettings();
  const res = await fetch('/api/ai/parse-transactions', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      provider,
      model,
      text: params.text ?? '',
      imageBase64: params.imageBase64 ?? '',
      imageMimeType: params.imageMimeType ?? '',
      projectType: params.project.type,
      commodityName: params.project.commodityName,
      yieldUnit: params.project.yieldUnit,
      defaultDate: params.defaultDate,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    summaryNote?: string;
    transactions?: ParsedReceiptTransaction[];
  };

  if (!res.ok) {
    throw new Error(data.error || `Gagal memproses nota (HTTP ${res.status}).`);
  }

  return {
    summaryNote: data.summaryNote ?? '',
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
  };
}

export async function runStrategyAuditWithAi(params: {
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
}): Promise<StrategyAuditResult> {
  const headers = await getAuthHeaders();
  const { provider, model } = loadAiSettings();
  const res = await fetch('/api/ai/strategy-audit', {
    method: 'POST',
    headers,
    body: JSON.stringify({
      provider,
      model,
      projectName: params.project.name,
      projectType: params.project.type,
      commodityName: params.project.commodityName,
      landAreaSqm: params.project.landAreaSqm,
      yieldUnit: params.project.yieldUnit,
      status: params.project.status,
      plannedBudget: params.plannedBudget,
      totalExpense: params.totalExpense,
      totalIncome: params.totalIncome,
      netProfit: params.netProfit,
      bepProgressPercent: params.bepProgressPercent,
      estimatedYieldKg: params.project.estimatedYieldKg,
      estimatedPricePerKg: params.project.estimatedPricePerKg,
      bepPricePerKg: params.bepPricePerKg,
      bepYieldKg: params.bepYieldKg,
      safetyMarginPct: params.safetyMarginPct,
      varianceRows: params.varianceRows.map((r) => ({
        category: r.category as BudgetCategory,
        label: r.label,
        planned: r.planned,
        actual: r.actual,
        variance: r.variance,
        utilizationPct: r.utilizationPct,
        statusLabel: r.statusLabel,
      })),
      scenarios: params.scenarios,
    }),
  });

  const data = (await res.json().catch(() => ({}))) as StrategyAuditResult & {
    error?: string;
  };

  if (!res.ok) {
    throw new Error(data.error || `Gagal menjalankan audit strategi (HTTP ${res.status}).`);
  }

  return data;
}
