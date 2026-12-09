import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load public Firebase Web API key from firebase-applet-config.json for server-side ID token verification
let firebaseApiKey = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    firebaseApiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
  }
} catch (err) {
  console.error('Failed to read firebase-applet-config.json:', err);
}

type AiProviderId = 'gemini' | 'openai' | 'openrouter' | 'groq';

const ALLOWED_PROVIDERS = new Set<AiProviderId>(['gemini', 'openai', 'openrouter', 'groq']);
const ALLOWED_GEMINI_MODELS = new Set(['gemini-4-hydrogen', 'gemini-3.1-flash-lite']);

const OPENAI_COMPAT_ENDPOINTS: Record<
  Exclude<AiProviderId, 'gemini'>,
  { url: string; envKey: string; label: string }
> = {
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    envKey: 'OPENAI_API_KEY',
    label: 'OpenAI',
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    envKey: 'OPENROUTER_API_KEY',
    label: 'OpenRouter',
  },
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    envKey: 'GROQ_API_KEY',
    label: 'Groq',
  },
};

function getProviderMeta(provider: AiProviderId): { label: string; envKey: string } {
  if (provider === 'gemini') {
    return { label: 'Google Gemini', envKey: 'GEMINI_API_KEY' };
  }
  const cfg = OPENAI_COMPAT_ENDPOINTS[provider];
  return { label: cfg.label, envKey: cfg.envKey };
}

function sanitizeProviderAndModel(
  rawProvider: unknown,
  rawModel: unknown
): { provider: AiProviderId; model: string } {
  const provider: AiProviderId =
    typeof rawProvider === 'string' && ALLOWED_PROVIDERS.has(rawProvider as AiProviderId)
      ? (rawProvider as AiProviderId)
      : 'gemini';

  const trimmedModel = typeof rawModel === 'string' ? rawModel.trim() : '';

  if (provider === 'gemini') {
    const model = ALLOWED_GEMINI_MODELS.has(trimmedModel) ? trimmedModel : 'gemini-4-hydrogen';
    return { provider, model };
  }

  const defaults: Record<Exclude<AiProviderId, 'gemini'>, string> = {
    openai: 'gpt-4o-mini',
    openrouter: 'google/gemini-2.5-flash',
    groq: 'meta-llama/llama-4-scout-17b-16e-instruct',
  };

  const validPattern = /^[a-zA-Z0-9._:/\-]{2,80}$/;
  const model = validPattern.test(trimmedModel) ? trimmedModel : defaults[provider];
  return { provider, model };
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('ENV_KEY_MISSING:GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function callOpenAiCompatibleJson(params: {
  provider: Exclude<AiProviderId, 'gemini'>;
  model: string;
  systemPrompt: string;
  userText: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<string> {
  const cfg = OPENAI_COMPAT_ENDPOINTS[params.provider];
  const apiKey = process.env[cfg.envKey];
  if (!apiKey) {
    throw new Error(`ENV_KEY_MISSING:${cfg.envKey}`);
  }

  const userContent:
    | string
    | Array<{ type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }> =
    params.imageBase64 && params.imageMimeType
      ? [
          {
            type: 'image_url',
            image_url: {
              url: `data:${params.imageMimeType};base64,${params.imageBase64}`,
            },
          },
          { type: 'text', text: params.userText },
        ]
      : params.userText;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (params.provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://benihlab.app';
    headers['X-Title'] = 'BenihLab';
  }

  const response = await fetch(cfg.url, {
    method: 'POST',
    headers,
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      model: params.model,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: params.systemPrompt },
        { role: 'user', content: userContent },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Provider ${params.provider} HTTP ${response.status}: ${errText.slice(0, 260)}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content ?? '{}';
  // Strip optional markdown code fences if a provider wraps JSON
  return content
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

// Per-user in-memory rate limiter (25 requests / 5 minutes)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 25;
const RATE_LIMIT_WINDOW_MS = 5 * 60 * 1000;

function checkRateLimit(uid: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(uid);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(uid, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_LIMIT_MAX) {
    return false;
  }
  bucket.count += 1;
  return true;
}

interface AuthenticatedRequest extends Request {
  uid?: string;
}

async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi login diperlukan untuk menggunakan fitur AI.' });
    return;
  }

  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192 || !firebaseApiKey) {
    res.status(401).json({ error: 'Token autentikasi tidak valid.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Sesi akun kedaluwarsa. Silakan muat ulang atau masuk kembali.' });
      return;
    }

    const data = (await verifyRes.json()) as {
      users?: { localId?: string; emailVerified?: boolean }[];
    };
    const user = data.users?.[0];
    if (!user?.localId) {
      res.status(401).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }

    if (!checkRateLimit(user.localId)) {
      res.status(429).json({
        error: 'Terlalu banyak permintaan AI dalam waktu singkat. Tunggu beberapa menit lalu coba lagi.',
      });
      return;
    }

    req.uid = user.localId;
    next();
  } catch (err) {
    console.error('Auth verification error:', err);
    res.status(503).json({ error: 'Gagal memverifikasi sesi login.' });
  }
}

const VALID_CATEGORIES = new Set([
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

function mapAiError(
  err: unknown,
  context?: { provider?: AiProviderId; model?: string }
): { status: number; message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  const meta = getProviderMeta(context?.provider ?? 'gemini');
  const modelName = context?.model || '';

  if (raw.startsWith('ENV_KEY_MISSING:')) {
    const envName = raw.slice('ENV_KEY_MISSING:'.length);
    return {
      status: 503,
      code: 'KEY_MISSING',
      message: `AI belum terhubung: kunci API ${envName} untuk ${meta.label} belum diatur di server. Tambahkan ${envName} pada Settings > Secrets (atau file .env), lalu uji koneksi kembali.`,
    };
  }

  if (
    lower.includes('timeout') ||
    lower.includes('aborted') ||
    lower.includes('etimedout')
  ) {
    return {
      status: 504,
      code: 'TIMEOUT',
      message: `Koneksi ke ${meta.label}${modelName ? ` (${modelName})` : ''} terputus karena melewati batas waktu. Coba lagi beberapa saat atau pilih model yang lebih cepat.`,
    };
  }

  if (
    lower.includes('enotfound') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('fetch failed') ||
    lower.includes('network')
  ) {
    return {
      status: 503,
      code: 'NETWORK_UNREACHABLE',
      message: `Server tidak dapat menghubungi layanan ${meta.label}. Periksa koneksi internet server atau coba beberapa saat lagi.`,
    };
  }

  if (
    raw.includes('401') ||
    lower.includes('api_key_invalid') ||
    lower.includes('invalid_api_key') ||
    lower.includes('incorrect api key') ||
    lower.includes('unauthorized')
  ) {
    return {
      status: 401,
      code: 'INVALID_KEY',
      message: `Autentikasi ke ${meta.label} gagal: kunci ${meta.envKey} tidak valid atau sudah kedaluwarsa. Periksa kembali nilai ${meta.envKey} di Settings > Secrets.`,
    };
  }

  if (
    raw.includes('403') ||
    lower.includes('permission_denied') ||
    lower.includes('insufficient_quota') ||
    lower.includes('billing') ||
    lower.includes('credit')
  ) {
    return {
      status: 403,
      code: 'FORBIDDEN_OR_BILLING',
      message: `Akses ke ${meta.label} ditolak (403) atau saldo/kuota akun belum mencukupi. Pastikan izin kunci ${meta.envKey} dan status kuota akun Anda aktif.`,
    };
  }

  if (
    raw.includes('404') ||
    lower.includes('model_not_found') ||
    lower.includes('does not exist') ||
    (lower.includes('model') && lower.includes('not found'))
  ) {
    return {
      status: 404,
      code: 'MODEL_NOT_FOUND',
      message: `Model "${modelName}" tidak ditemukan atau tidak tersedia pada akun ${meta.label} Anda. Pilih model lain di Pengaturan AI.`,
    };
  }

  if (
    raw.includes('429') ||
    lower.includes('resource_exhausted') ||
    lower.includes('rate_limit') ||
    lower.includes('too many requests') ||
    lower.includes('quota')
  ) {
    return {
      status: 429,
      code: 'RATE_LIMITED',
      message: `Kuota permintaan ${meta.label} sementara penuh (429). Tunggu beberapa saat atau ganti ke model/provider lain di Pengaturan AI.`,
    };
  }

  if (
    raw.includes('400') &&
    (lower.includes('image') || lower.includes('vision') || lower.includes('multimodal'))
  ) {
    return {
      status: 400,
      code: 'VISION_UNSUPPORTED',
      message: `Model "${modelName}" di ${meta.label} tidak mendukung pembacaan gambar nota. Gunakan model vision (mis. Gemini 4 Flash atau GPT-4o mini) atau ketik catatan secara teks.`,
    };
  }

  if (
    raw.includes('500') ||
    raw.includes('502') ||
    raw.includes('503') ||
    raw.includes('504') ||
    lower.includes('overloaded') ||
    lower.includes('unavailable')
  ) {
    return {
      status: 503,
      code: 'UPSTREAM_UNAVAILABLE',
      message: `Layanan ${meta.label} sedang mengalami gangguan sementara. Silakan coba lagi beberapa saat lagi.`,
    };
  }

  if (err instanceof SyntaxError || lower.includes('unexpected token') || lower.includes('json')) {
    return {
      status: 502,
      code: 'INVALID_AI_FORMAT',
      message: `Model "${modelName}" (${meta.label}) mengembalikan format jawaban yang tidak terbaca. Coba ulangi atau pilih model lain di Pengaturan AI.`,
    };
  }

  return {
    status: 500,
    code: 'AI_ERROR',
    message: `Gagal terhubung ke ${meta.label}${modelName ? ` (${modelName})` : ''}: ${raw.slice(0, 180)}`,
  };
}

function sanitizeDate(val: unknown, fallback: string): string {
  if (typeof val === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(val.trim())) {
    return val.trim();
  }
  return fallback;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  // --- Endpoint 0: Test AI Provider & Model Connection ---
  app.post('/api/ai/test-connection', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as { provider?: unknown; model?: unknown };
    const { provider, model } = sanitizeProviderAndModel(body.provider, body.model);
    const meta = getProviderMeta(provider);
    const startedAt = Date.now();

    try {
      if (provider === 'gemini') {
        const ai = getGeminiClient();
        const config: Record<string, unknown> = {
          maxOutputTokens: 16,
        };
        if (model === 'gemini-4-hydrogen') {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }
        await ai.models.generateContent({
          model,
          contents: 'Balas singkat hanya dengan kata: OK',
          config,
        });
      } else {
        const cfg = OPENAI_COMPAT_ENDPOINTS[provider];
        const apiKey = process.env[cfg.envKey];
        if (!apiKey) {
          throw new Error(`ENV_KEY_MISSING:${cfg.envKey}`);
        }
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        };
        if (provider === 'openrouter') {
          headers['HTTP-Referer'] = process.env.APP_URL || 'https://benihlab.app';
          headers['X-Title'] = 'BenihLab';
        }
        const pingRes = await fetch(cfg.url, {
          method: 'POST',
          headers,
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            model,
            max_tokens: 8,
            messages: [{ role: 'user', content: 'Reply with OK only.' }],
          }),
        });
        if (!pingRes.ok) {
          const errText = await pingRes.text().catch(() => '');
          throw new Error(`Provider ${provider} HTTP ${pingRes.status}: ${errText.slice(0, 260)}`);
        }
      }

      const latencyMs = Date.now() - startedAt;
      res.json({
        ok: true,
        provider,
        providerLabel: meta.label,
        model,
        latencyMs,
        message: `Terhubung ke ${meta.label} (${model})`,
      });
    } catch (err) {
      console.error('test-connection error:', err);
      const mapped = mapAiError(err, { provider, model });
      res.status(mapped.status).json({
        ok: false,
        code: mapped.code,
        error: mapped.message,
      });
    }
  });

  // --- Endpoint 1: Parse Receipt Image and/or Quick Natural Text into Structured Transactions ---
  app.post('/api/ai/parse-transactions', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      provider?: unknown;
      model?: unknown;
      text?: unknown;
      imageBase64?: unknown;
      imageMimeType?: unknown;
      projectType?: unknown;
      commodityName?: unknown;
      yieldUnit?: unknown;
      defaultDate?: unknown;
    };
    const { provider, model } = sanitizeProviderAndModel(body.provider, body.model);
    try {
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
        res.status(400).json({ error: 'Unggah foto nota atau tuliskan keterangan belanja/panen terlebih dahulu.' });
        return;
      }

      if (imageBase64) {
        if (!ALLOWED_IMAGE_MIMES.has(imageMimeType)) {
          res.status(400).json({ error: 'Format gambar harus JPEG, PNG, atau WebP.' });
          return;
        }
        if (imageBase64.length > 6 * 1024 * 1024) {
          res.status(400).json({ error: 'Ukuran gambar terlalu besar (maksimal 4 MB).' });
          return;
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

      let rawText = '{}';

      if (provider === 'gemini') {
        const ai = getGeminiClient();
        const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
        if (imageBase64) {
          parts.push({
            inlineData: {
              mimeType: imageMimeType,
              data: imageBase64,
            },
          });
        }
        parts.push({ text: userPrompt });

        const config: Record<string, unknown> = {
          systemInstruction: instruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summaryNote: {
                type: Type.STRING,
                description: 'Ringkasan 1 kalimat hasil pembacaan nota atau catatan dalam bahasa Indonesia.',
              },
              transactions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    kind: { type: Type.STRING, enum: ['pengeluaran', 'pemasukan'] },
                    category: { type: Type.STRING },
                    title: { type: Type.STRING },
                    date: { type: Type.STRING },
                    quantity: { type: Type.NUMBER },
                    unit: { type: Type.STRING },
                    unitPrice: { type: Type.NUMBER },
                    amount: { type: Type.NUMBER },
                    notes: { type: Type.STRING },
                  },
                  required: ['kind', 'category', 'title', 'date', 'quantity', 'unit', 'unitPrice', 'amount', 'notes'],
                },
              },
            },
            required: ['summaryNote', 'transactions'],
          },
        };
        if (model === 'gemini-4-hydrogen') {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
        }

        const response = await ai.models.generateContent({
          model,
          contents: { parts },
          config,
        });
        rawText = (response.text ?? '{}').trim();
      } else {
        rawText = await callOpenAiCompatibleJson({
          provider,
          model,
          systemPrompt: instruction,
          userText: userPrompt,
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageMimeType || undefined,
        });
      }

      const parsed = JSON.parse(rawText) as {
        summaryNote?: string;
        transactions?: Array<{
          kind?: string;
          category?: string;
          title?: string;
          date?: string;
          quantity?: number;
          unit?: string;
          unitPrice?: number;
          amount?: number;
          notes?: string;
        }>;
      };

      const sanitizedTransactions = (Array.isArray(parsed.transactions) ? parsed.transactions : [])
        .slice(0, 15)
        .map((item) => {
          const kind = item.kind === 'pemasukan' ? 'pemasukan' : 'pengeluaran';
          let category = typeof item.category === 'string' && VALID_CATEGORIES.has(item.category)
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

      res.json({
        summaryNote:
          typeof parsed.summaryNote === 'string' && parsed.summaryNote.trim()
            ? parsed.summaryNote.trim().slice(0, 300)
            : `Berhasil membaca ${sanitizedTransactions.length} item transaksi.`,
        transactions: sanitizedTransactions,
      });
    } catch (err) {
      console.error('parse-transactions error:', err);
      const mapped = mapAiError(err, { provider, model });
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // --- Endpoint 2: Audit Budget Variance & Generate BEP Profitability Strategy ---
  app.post('/api/ai/strategy-audit', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = req.body as {
      provider?: unknown;
      model?: unknown;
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
    };
    const { provider, model } = sanitizeProviderAndModel(body.provider, body.model);
    try {
      const projectName = String(body.projectName ?? '').trim().slice(0, 120);
      if (!projectName) {
        res.status(400).json({ error: 'Data proyek tidak lengkap.' });
        return;
      }

      const safeVariance = Array.isArray(body.varianceRows)
        ? body.varianceRows.slice(0, 12).map((r: Record<string, unknown>) => ({
            kategori: String(r.label ?? '').slice(0, 60),
            rab: Math.round(Number(r.planned) || 0),
            realisasi: Math.round(Number(r.actual) || 0),
            selisih: Math.round(Number(r.variance) || 0),
            serapanPersen: Math.round((Number(r.utilizationPct) || 0) * 10) / 10,
            status: String(r.statusLabel ?? '').slice(0, 40),
          }))
        : [];

      const safeScenarios = Array.isArray(body.scenarios)
        ? body.scenarios.slice(0, 5).map((s: Record<string, unknown>) => ({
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

      let rawText = '{}';

      if (provider === 'gemini') {
        const ai = getGeminiClient();
        const config: Record<string, unknown> = {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              statusKesehatan: {
                type: Type.STRING,
                enum: ['sehat', 'perlu_perhatian', 'berisiko'],
              },
              labelStatus: {
                type: Type.STRING,
                description: 'Label singkat 2-4 kata, misal "Struktur Modal Sehat" atau "Waspada Pembengkakan Biaya".',
              },
              ringkasanKondisi: {
                type: Type.STRING,
                description: 'Ringkasan 2-3 kalimat mengenai kondisi modal, serapan RAB, dan posisi BEP saat ini.',
              },
              temuanRab: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    kategori: { type: Type.STRING },
                    catatan: { type: Type.STRING },
                    tingkat: { type: Type.STRING, enum: ['aman', 'waspada', 'kritis'] },
                  },
                  required: ['kategori', 'catatan', 'tingkat'],
                },
                description: '2 hingga 4 temuan konkret terkait pos anggaran vs realisasi.',
              },
              rekomendasiStrategi: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    prioritas: { type: Type.STRING, enum: ['Tinggi', 'Sedang'] },
                    judul: { type: Type.STRING },
                    langkah: { type: Type.STRING },
                    dampak: { type: Type.STRING },
                  },
                  required: ['prioritas', 'judul', 'langkah', 'dampak'],
                },
                description: '3 hingga 4 langkah strategis konkret agar modal cepat kembali dan keuntungan meningkat.',
              },
              mitigasiHargaTurun: {
                type: Type.STRING,
                description: 'Strategi praktis 2-3 kalimat menghadapi skenario pesimis / penurunan harga jual.',
              },
            },
            required: [
              'statusKesehatan',
              'labelStatus',
              'ringkasanKondisi',
              'temuanRab',
              'rekomendasiStrategi',
              'mitigasiHargaTurun',
            ],
          },
        };
        if (model === 'gemini-4-hydrogen') {
          config.thinkingConfig = { thinkingLevel: ThinkingLevel.MEDIUM };
        }

        const response = await ai.models.generateContent({
          model,
          contents: userPrompt,
          config,
        });
        rawText = (response.text ?? '{}').trim();
      } else {
        rawText = await callOpenAiCompatibleJson({
          provider,
          model,
          systemPrompt: systemInstruction,
          userText: userPrompt,
        });
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      res.json({
        statusKesehatan:
          parsed.statusKesehatan === 'sehat' ||
          parsed.statusKesehatan === 'perlu_perhatian' ||
          parsed.statusKesehatan === 'berisiko'
            ? parsed.statusKesehatan
            : 'perlu_perhatian',
        labelStatus: String(parsed.labelStatus ?? 'Evaluasi Modal'),
        ringkasanKondisi: String(parsed.ringkasanKondisi ?? ''),
        temuanRab: Array.isArray(parsed.temuanRab) ? parsed.temuanRab.slice(0, 6) : [],
        rekomendasiStrategi: Array.isArray(parsed.rekomendasiStrategi)
          ? parsed.rekomendasiStrategi.slice(0, 6)
          : [],
        mitigasiHargaTurun: String(parsed.mitigasiHargaTurun ?? ''),
      });
    } catch (err) {
      console.error('strategy-audit error:', err);
      const mapped = mapAiError(err, { provider, model });
      res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
    }
  });

  // --- Serve Vite dev middlewares or built dist/ ---
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BenihLab server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
