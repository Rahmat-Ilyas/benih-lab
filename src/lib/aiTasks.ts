import type { TransactionCategory, TransactionKind } from '../types.ts';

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

export interface ReceiptTaskInput {
  text?: unknown;
  imageBase64?: unknown;
  imageMimeType?: unknown;
  projectType?: unknown;
  commodityName?: unknown;
  yieldUnit?: unknown;
  defaultDate?: unknown;
}

export interface AuditTaskInput {
  projectName?: unknown;
  projectType?: unknown;
  commodityName?: unknown;
  landAreaSqm?: unknown;
  yieldUnit?: unknown;
  status?: unknown;
  plannedBudget?: unknown;
  totalExpense?: unknown;
  totalIncome?: unknown;
  netProfit?: unknown;
  bepProgressPercent?: unknown;
  estimatedYieldKg?: unknown;
  estimatedPricePerKg?: unknown;
  bepPricePerKg?: unknown;
  bepYieldKg?: unknown;
  safetyMarginPct?: unknown;
  varianceRows?: unknown;
  scenarios?: unknown;
}

export class AiTaskInputError extends Error {}

const VALID_CATEGORIES = new Set<TransactionCategory>([
  'bibit',
  'pupuk',
  'pestisida',
  'tenaga_kerja',
  'lahan',
  'peralatan',
  'operasional',
  'bahan_baku',
  'pemasaran',
  'penjualan_panen',
  'penjualan_produk',
  'lainnya',
]);

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);

function sanitizeDate(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function readAiResponseText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content.filter(isRecord)
    .filter((part) => part.thought !== true && (!part.type || part.type === 'text') && typeof part.text === 'string')
    .map((part) => part.text)
    .join('');
}

function isTransactionCategory(value: unknown): value is TransactionCategory {
  return typeof value === 'string' && VALID_CATEGORIES.has(value as TransactionCategory);
}

function readModelJson(raw: string): Record<string, unknown> {
  const json = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    const result: unknown = JSON.parse(json);
    if (isRecord(result)) return result;
  } catch {
    // Treat invalid JSON and a non-object result the same way.
  }
  throw new SyntaxError('Jawaban AI tidak dapat dibaca. Coba ulangi atau pilih model lain di Pengaturan AI.');
}

export function prepareReceiptTask(body: ReceiptTaskInput) {
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 2000) : '';
  const imageBase64 = typeof body.imageBase64 === 'string' ? body.imageBase64.trim() : '';
  const imageMimeType = typeof body.imageMimeType === 'string' ? body.imageMimeType.trim() : '';
  const projectType = body.projectType === 'bisnis' ? 'bisnis' : 'pertanian';
  const commodityName =
    typeof body.commodityName === 'string' ? body.commodityName.trim().slice(0, 80) : '';
  const yieldUnit = typeof body.yieldUnit === 'string' ? body.yieldUnit.trim().slice(0, 24) : 'kg';
  const todayFallback = new Date().toISOString().slice(0, 10);
  const defaultDate = sanitizeDate(body.defaultDate, todayFallback);

  if (!text && !imageBase64) {
    throw new AiTaskInputError('Unggah foto nota atau tuliskan keterangan belanja/panen terlebih dahulu.');
  }

  if (imageBase64) {
    if (!ALLOWED_IMAGE_MIMES.has(imageMimeType)) {
      throw new AiTaskInputError('Format gambar harus JPEG, PNG, atau WebP.');
    }
    if (imageBase64.length > 6 * 1024 * 1024) {
      throw new AiTaskInputError('Ukuran gambar terlalu besar (maksimal 4 MB).');
    }
  }

  const instruction = `Anda adalah asisten pembukuan keuangan BenihLab untuk proyek ${
    projectType === 'pertanian' ? `pertanian (${commodityName || 'budidaya'})` : `bisnis umum (${commodityName || 'UMKM'})`
  }.
Ekstrak SEMUA item transaksi keuangan dari gambar struk/nota dan/atau teks catatan pengguna ke dalam format JSON valid dengan struktur persis:
{"summaryNote":"string","transactions":[{"kind":"pengeluaran|pemasukan","category":"string","title":"string","date":"YYYY-MM-DD","quantity":1,"unit":"string","unitPrice":0,"amount":0,"notes":"string"}]}
Aturan ketat:
- Tanggal default jika tidak tertulis di nota: "${defaultDate}" (format YYYY-MM-DD).
- kind: "pengeluaran" untuk belanja/biaya modal keluar, atau "pemasukan" untuk penjualan hasil panen/produk.
- category HARUS salah satu dari: bibit, pupuk, pestisida, tenaga_kerja, lahan, peralatan, operasional, bahan_baku, pemasaran, penjualan_panen, penjualan_produk, lainnya.
- Untuk proyek pertanian, penjualan hasil panen gunakan "penjualan_panen"; untuk bisnis umum gunakan "penjualan_produk".
- Semua nominal dalam Rupiah (angka bulat positif tanpa simbol Rp/titik). Contoh: "175rb" = 175000, "1,5jt" = 1500000.
- Jika struk memiliki beberapa baris barang, pecah menjadi transaksi terpisah per item agar buku kas rapi (maksimal 15 item).
- Hitung amount = quantity * unitPrice secara akurat. Jika hanya total yang jelas, isi quantity = 1, unit = "paket", unitPrice = amount.
- Satuan hasil panen proyek ini adalah "${yieldUnit}".
- Tulis title dan notes dalam bahasa Indonesia yang ringkas dan jelas.`;

  const userPrompt = text
    ? `Catatan pengguna: ${text}\n\nEkstrak seluruh item transaksi beserta nominal Rupiah dan kategorinya dalam JSON.`
    : 'Baca gambar struk/nota ini secara teliti dan ekstrak seluruh item transaksi ke JSON.';
  return { instruction, userPrompt, imageBase64, imageMimeType, projectType, defaultDate };
}

export function parseReceiptTaskResult(raw: string, { projectType, defaultDate }: ReturnType<typeof prepareReceiptTask>): ParseTransactionsResult {
  const parsed = readModelJson(raw);
  const sanitizedTransactions = (Array.isArray(parsed.transactions) ? parsed.transactions : [])
    .slice(0, 15)
    .filter(isRecord)
    .map((item): ParsedReceiptTransaction => {
      const kind = item.kind === 'pemasukan' ? 'pemasukan' : 'pengeluaran';
      let category = isTransactionCategory(item.category)
        ? item.category
        : kind === 'pemasukan'
        ? projectType === 'pertanian'
          ? 'penjualan_panen'
          : 'penjualan_produk'
        : 'lainnya';
      if (kind === 'pengeluaran' && (category === 'penjualan_panen' || category === 'penjualan_produk')) {
        category = 'lainnya';
      }
      const quantity = Math.max(0, Number.isFinite(Number(item.quantity)) ? Number(item.quantity) : 1);
      const unitPrice = Math.max(0, Math.round(Number.isFinite(Number(item.unitPrice)) ? Number(item.unitPrice) : 0));
      const rawAmount = Math.round(Number.isFinite(Number(item.amount)) ? Number(item.amount) : 0);
      const amount = rawAmount > 0 ? rawAmount : Math.round(quantity * unitPrice);

      return {
        kind,
        category,
        title: String(item.title ?? '').trim().slice(0, 140) || 'Transaksi Nota',
        date: sanitizeDate(item.date, defaultDate),
        quantity: quantity > 0 ? quantity : 1,
        unit: String(item.unit ?? '').trim().slice(0, 30) || 'paket',
        unitPrice: unitPrice > 0 ? unitPrice : amount,
        amount,
        notes: String(item.notes ?? '').trim().slice(0, 500),
      };
    })
    .filter((tx) => tx.amount > 0);

  return {
    summaryNote:
      typeof parsed.summaryNote === 'string' && parsed.summaryNote.trim()
        ? parsed.summaryNote.trim().slice(0, 300)
        : `Berhasil membaca ${sanitizedTransactions.length} item transaksi.`,
    transactions: sanitizedTransactions,
  };
}

export function prepareAuditTask(body: AuditTaskInput) {
  const projectName = String(body.projectName ?? '').trim().slice(0, 120);
  if (!projectName) {
    throw new AiTaskInputError('Data proyek tidak lengkap.');
  }

  const safeVariance = Array.isArray(body.varianceRows)
    ? body.varianceRows.slice(0, 12).filter(isRecord).map((r) => ({
        kategori: String(r.label ?? '').slice(0, 60),
        rab: Math.round(Number(r.planned) || 0),
        realisasi: Math.round(Number(r.actual) || 0),
        selisih: Math.round(Number(r.variance) || 0),
        serapanPersen: Math.round((Number(r.utilizationPct) || 0) * 10) / 10,
        status: String(r.statusLabel ?? '').slice(0, 40),
      }))
    : [];

  const safeScenarios = Array.isArray(body.scenarios)
    ? body.scenarios.slice(0, 5).filter(isRecord).map((s) => ({
        skenario: String(s.label ?? '').slice(0, 60),
        volume: Number(s.yieldKg) || 0,
        harga: Math.round(Number(s.pricePerKg) || 0),
        omzet: Math.round(Number(s.revenue) || 0),
        modal: Math.round(Number(s.totalCost) || 0),
        labaBersih: Math.round(Number(s.netProfit) || 0),
        roiPersen: Math.round((Number(s.roiPercent) || 0) * 10) / 10,
      }))
    : [];

  const snapshot = {
    proyek: projectName,
    tipe: body.projectType === 'bisnis' ? 'Bisnis Umum' : 'Pertanian',
    komoditasAtauUsaha: String(body.commodityName ?? '').slice(0, 80),
    luasLahanM2: Number(body.landAreaSqm) || 0,
    satuanHasil: String(body.yieldUnit ?? 'kg').slice(0, 24),
    tahapSiklus: String(body.status ?? '').slice(0, 30),
    ringkasanModal: {
      rabTotalRp: Math.round(Number(body.plannedBudget) || 0),
      realisasiModalKeluarRp: Math.round(Number(body.totalExpense) || 0),
      pemasukanSaatIniRp: Math.round(Number(body.totalIncome) || 0),
      labaRugiSaatIniRp: Math.round(Number(body.netProfit) || 0),
      progresBalikModalPersen: Math.round((Number(body.bepProgressPercent) || 0) * 10) / 10,
      targetVolumePanen: Number(body.estimatedYieldKg) || 0,
      estimasiHargaJualRp: Math.round(Number(body.estimatedPricePerKg) || 0),
      bepHargaRp: Math.round(Number(body.bepPricePerKg) || 0),
      bepVolume: Math.round((Number(body.bepYieldKg) || 0) * 10) / 10,
      batasAmanHargaPersen: Math.round((Number(body.safetyMarginPct) || 0) * 10) / 10,
    },
    variansRabPerKategori: safeVariance,
    skenarioPasar: safeScenarios,
  };

  const systemInstruction =
    'Anda adalah konsultan keuangan agribisnis dan UMKM senior di Indonesia untuk aplikasi BenihLab. Berikan analisis tajam, realistis, langsung merujuk pada angka Rupiah, kategori RAB, BEP harga/volume, dan skenario pasar yang diberikan. Kembalikan JSON valid dengan kunci: statusKesehatan ("sehat"|"perlu_perhatian"|"berisiko"), labelStatus, ringkasanKondisi, temuanRab ([{kategori, catatan, tingkat: "aman"|"waspada"|"kritis"}]), rekomendasiStrategi ([{prioritas: "Tinggi"|"Sedang", judul, langkah, dampak}]), mitigasiHargaTurun.';

  const userPrompt = `Analisis data proyek BenihLab berikut dan berikan audit RAB serta strategi balik modal (BEP) yang konkret, membumi, dan berbasis angka riil dari data ini dalam format JSON:\n\n${JSON.stringify(snapshot, null, 2)}`;
  return { systemInstruction, userPrompt };
}

export function parseAuditTaskResult(raw: string): StrategyAuditResult {
  const parsed = readModelJson(raw);
  const temuanRab = Array.isArray(parsed.temuanRab) ? parsed.temuanRab.filter(isRecord).slice(0, 6) : [];
  const rekomendasiStrategi = Array.isArray(parsed.rekomendasiStrategi) ? parsed.rekomendasiStrategi.filter(isRecord).slice(0, 6) : [];
  return {
    statusKesehatan: parsed.statusKesehatan === 'sehat' || parsed.statusKesehatan === 'berisiko'
      ? parsed.statusKesehatan : 'perlu_perhatian',
    labelStatus: String(parsed.labelStatus ?? 'Evaluasi Modal').slice(0, 100),
    ringkasanKondisi: String(parsed.ringkasanKondisi ?? '').slice(0, 1200),
    temuanRab: temuanRab.map(({ kategori, catatan, tingkat }) => ({
      kategori: String(kategori ?? '').slice(0, 120),
      catatan: String(catatan ?? '').slice(0, 500),
      tingkat: tingkat === 'aman' || tingkat === 'kritis' ? tingkat : 'waspada',
    })),
    rekomendasiStrategi: rekomendasiStrategi.map(({ prioritas, judul, langkah, dampak }) => ({
      prioritas: prioritas === 'Tinggi' ? 'Tinggi' : 'Sedang',
      judul: String(judul ?? '').slice(0, 120),
      langkah: String(langkah ?? '').slice(0, 500),
      dampak: String(dampak ?? '').slice(0, 500),
    })),
    mitigasiHargaTurun: String(parsed.mitigasiHargaTurun ?? '').slice(0, 1200),
  };
}
