import { auth } from '../firebase';
import type {
  BudgetCategory,
  Project,
} from '../types';
import type { BepScenarioRow, CategoryVarianceRow } from './calculations';
import { parseAuditTaskResult, parseReceiptTaskResult, prepareAuditTask, prepareReceiptTask, type ParseTransactionsResult, type ParsedReceiptTransaction, type StrategyAuditResult } from './aiTasks';
export type { ParseTransactionsResult, ParsedReceiptTransaction, StrategyAuditResult } from './aiTasks';
import { getProviderDefinition, type AiCredentialStatuses, type AiProviderId } from './aiConfig';
import { USE_BROWSER_AI, loadActiveAiSettings } from './aiMode';
import { getUnlockedBrowserAiKey, requireBrowserAiAccount } from './browserAiCredentials';
import { requestBrowserAi } from './browserAiProvider';

export interface AiConnectionTestResult {
  ok: boolean;
  provider: AiProviderId;
  providerLabel: string;
  model: string;
  latencyMs: number;
  message: string;
}

async function getAuthHeaders(expectedUid?: string): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user || (expectedUid && user.uid !== expectedUid)) {
    throw new Error('Silakan masuk dengan akun Google terlebih dahulu.');
  }
  const token = await user.getIdToken();
  if (auth.currentUser?.uid !== user.uid) {
    throw new Error('Akun berubah. Buka kembali Pengaturan AI.');
  }
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

async function safeAiFetch(url: string, payload?: unknown, method = 'POST', uid?: string): Promise<Response> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    throw new Error(
      'Perangkat sedang offline. Sambungkan internet terlebih dahulu untuk menggunakan fitur AI.'
    );
  }
  const headers = await getAuthHeaders(uid);
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: JSON.stringify(payload),
      cache: 'no-store',
      redirect: 'error',
    });
  } catch {
    throw new Error(
      'Tidak dapat terhubung ke server AI BenihLab. Periksa koneksi internet Anda atau pastikan server aktif.'
    );
  }
  if (response.status !== 204 && !response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Backend AI BenihLab belum terhubung atau sedang tidak tersedia.');
  }
  return response;
}

async function readCredentialResponse<T>(response: Response): Promise<T> {
  const data = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(data.error || 'Pengaturan API key tidak dapat diproses.');
  return data;
}

export async function loadAiCredentials(uid: string): Promise<AiCredentialStatuses> {
  const response = await safeAiFetch('/api/ai/credentials', undefined, 'GET', uid);
  const { credentials } = await readCredentialResponse<{ credentials: AiCredentialStatuses }>(response);
  return credentials;
}

export async function saveAiCredential(uid: string, provider: AiProviderId, apiKey: string): Promise<string> {
  const response = await safeAiFetch(`/api/ai/credentials/${provider}`, { apiKey }, 'PUT', uid);
  const { updatedAt } = await readCredentialResponse<{ updatedAt: string }>(response);
  return updatedAt;
}

export async function removeAiCredential(uid: string, provider: AiProviderId): Promise<void> {
  const response = await safeAiFetch(`/api/ai/credentials/${provider}`, undefined, 'DELETE', uid);
  if (!response.ok) await readCredentialResponse(response);
}

export async function testAiConnection(params: {
  provider: AiProviderId;
  model: string;
  apiKey?: string;
}, uid: string): Promise<AiConnectionTestResult> {
  if (USE_BROWSER_AI) {
    const { provider, model } = params;
    requireBrowserAiAccount(uid);
    const apiKey = params.apiKey ?? await getUnlockedBrowserAiKey(uid, provider);
    const label = getProviderDefinition(provider).label;
    const startedAt = performance.now();
    await requestBrowserAi({ provider, apiKey, model, userPrompt: 'Balas hanya dengan kata OK.', test: true });
    return {
      ok: true, provider, providerLabel: label, model,
      latencyMs: Math.round(performance.now() - startedAt), message: `Terhubung ke ${label} (${model})`,
    };
  }
  const res = await safeAiFetch('/api/ai/test-connection', {
    provider: params.provider,
    model: params.model,
    apiKey: params.apiKey,
  }, 'POST', uid);

  const data = (await res.json().catch(() => ({}))) as Partial<AiConnectionTestResult> & {
    error?: string;
  };

  if (!res.ok || !data.ok) {
    throw new Error(
      data.error ||
        `Tes koneksi AI gagal (HTTP ${res.status}). Periksa API key dan model di Pengaturan AI.`
    );
  }

  return {
    ok: true,
    provider: data.provider ?? params.provider,
    providerLabel: data.providerLabel ?? params.provider,
    model: data.model ?? params.model,
    latencyMs: Number(data.latencyMs) || 0,
    message: data.message || 'Koneksi AI berhasil.',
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
  const { provider, model } = loadActiveAiSettings(auth.currentUser?.uid);
  const body = {
    provider,
    model,
    text: params.text ?? '',
    imageBase64: params.imageBase64 ?? '',
    imageMimeType: params.imageMimeType ?? '',
    projectType: params.project.type,
    commodityName: params.project.commodityName,
    yieldUnit: params.project.yieldUnit,
    defaultDate: params.defaultDate,
  };
  if (USE_BROWSER_AI) {
    const task = prepareReceiptTask(body);
    const apiKey = await getUnlockedBrowserAiKey(requireBrowserAiAccount(), provider);
    const response = await requestBrowserAi({
      provider, model, apiKey, systemPrompt: task.instruction, userPrompt: task.userPrompt,
      imageBase64: task.imageBase64, imageMimeType: task.imageMimeType,
    });
    return parseReceiptTaskResult(response, task);
  }
  const res = await safeAiFetch('/api/ai/parse-transactions', body);

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    summaryNote?: string;
    transactions?: ParsedReceiptTransaction[];
  };

  if (!res.ok) {
    throw new Error(
      data.error ||
        `AI belum merespons permintaan pindai nota (HTTP ${res.status}). Coba uji koneksi di Pengaturan AI.`
    );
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
  const { provider, model } = loadActiveAiSettings(auth.currentUser?.uid);
  const body = {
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
  };
  if (USE_BROWSER_AI) {
    const task = prepareAuditTask(body);
    const apiKey = await getUnlockedBrowserAiKey(requireBrowserAiAccount(), provider);
    const response = await requestBrowserAi({ provider, model, apiKey, systemPrompt: task.systemInstruction, userPrompt: task.userPrompt });
    return parseAuditTaskResult(response);
  }
  const res = await safeAiFetch('/api/ai/strategy-audit', body);

  const data = (await res.json().catch(() => ({}))) as StrategyAuditResult & {
    error?: string;
  };

  if (!res.ok) {
    throw new Error(
      data.error ||
        `AI belum merespons permintaan audit strategi (HTTP ${res.status}). Coba uji koneksi di Pengaturan AI.`
    );
  }

  return data;
}
