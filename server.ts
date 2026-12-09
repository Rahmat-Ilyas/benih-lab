import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { AiCredentialError, createAiCredentialStore, parseApiKey } from './server/aiCredentials.ts';
import { DEFAULT_AI_SETTINGS, getProviderDefinition, isAiProvider, normalizeAiModel, type AiProviderId } from './src/lib/aiConfig.ts';
import { AiTaskInputError, parseAuditTaskResult, parseReceiptTaskResult, prepareAuditTask, prepareReceiptTask, type AuditTaskInput, type ReceiptTaskInput } from './src/lib/aiTasks.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Load public Firebase Web API key from firebase-applet-config.json for server-side ID token verification
let firebaseApiKey = '';
let firebaseProjectId = '';
let firestoreDatabaseId = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8'));
    firebaseApiKey = typeof parsed.apiKey === 'string' ? parsed.apiKey : '';
    firebaseProjectId = typeof parsed.projectId === 'string' ? parsed.projectId : '';
    firestoreDatabaseId = typeof parsed.firestoreDatabaseId === 'string' ? parsed.firestoreDatabaseId : '';
  }
} catch (err) {
  console.error('Failed to read firebase-applet-config.json:', err);
}

const aiCredentials = createAiCredentialStore(firebaseProjectId, firestoreDatabaseId);

const OPENAI_COMPAT_ENDPOINTS = {
  openai: 'https://api.openai.com/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
};

function getAiSelection(body: { provider?: unknown; model?: unknown }, res: Response) {
  const provider = body.provider ?? DEFAULT_AI_SETTINGS.provider;
  const model = isAiProvider(provider)
    ? normalizeAiModel(provider, body.model ?? getProviderDefinition(provider).defaultModel)
    : null;
  if (!isAiProvider(provider) || !model) {
    res.status(400).json({ code: 'INVALID_AI_SELECTION', error: 'Pilih penyedia dan ID model AI yang valid.' });
    return null;
  }
  return { provider, model };
}

function getGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({ apiKey, httpOptions: { timeout: 25000 } });
}

function getCompatibleHeaders(provider: Exclude<AiProviderId, 'gemini'>, apiKey: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };
  if (provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://benihlab.app';
    headers['X-Title'] = 'BenihLab';
  }
  return headers;
}

async function callOpenAiCompatibleJson(params: {
  provider: Exclude<AiProviderId, 'gemini'>;
  apiKey: string;
  model: string;
  systemPrompt: string;
  userText: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<string> {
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

  const response = await fetch(OPENAI_COMPAT_ENDPOINTS[params.provider], {
    method: 'POST',
    headers: getCompatibleHeaders(params.provider, params.apiKey),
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
        signal: AbortSignal.timeout(8000),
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
  } catch {
    console.error('Firebase session verification failed.');
    res.status(503).json({ error: 'Gagal memverifikasi sesi login.' });
  }
}

function mapAiError(
  err: unknown,
  context?: { provider?: AiProviderId; model?: string }
): { status: number; message: string; code: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();
  const meta = getProviderDefinition(context?.provider ?? 'gemini');
  const modelName = context?.model || '';

  if (err instanceof AiTaskInputError) {
    return { status: 400, code: 'INVALID_AI_INPUT', message: err.message };
  }

  if (err instanceof AiCredentialError) {
    const { code } = err;
    if (code === 'KEY_MISSING') {
      return { status: 409, code, message: `Tambahkan API key ${meta.label} milik akun Anda di Pengaturan AI.` };
    }
    if (code === 'INVALID_KEY_FORMAT') {
      return { status: 400, code, message: 'Masukkan API key yang lengkap tanpa spasi atau baris baru.' };
    }
    return { status: 503, code, message: 'Penyimpanan API key belum tersedia. Coba lagi atau hubungi pengelola BenihLab.' };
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
      message: `API key ${meta.label} tidak valid atau sudah kedaluwarsa. Periksa atau ganti key di Pengaturan AI.`,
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
      message: `Periksa izin API key serta kuota atau saldo akun ${meta.label} Anda.`,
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
      message: `Model "${modelName}" di ${meta.label} tidak mendukung pembacaan gambar nota. Pilih model yang menerima gambar atau masukkan catatan sebagai teks.`,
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
    message: `Gagal terhubung ke ${meta.label}${modelName ? ` (${modelName})` : ''}. Uji koneksi dari Pengaturan AI.`,
  };
}

function sendAiError(res: Response, operation: string, error: unknown, context?: { provider: AiProviderId; model: string }) {
  const mapped = mapAiError(error, context);
  if (mapped.status >= 500) console.error(`${operation} failed`, mapped.code);
  res.status(mapped.status).json({ error: mapped.message, code: mapped.code });
}

export async function createApp() {
  const app = express();
  app.use('/api/ai', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  app.use('/api/ai/credentials', express.json({ limit: '2kb' }));
  app.use('/api/ai', express.json({ limit: '8mb' }));

  app.get('/api/ai/credentials', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      res.json({ credentials: await aiCredentials.list(req.uid!) });
    } catch (error) {
      sendAiError(res, 'Read AI credentials', error);
    }
  });

  app.put('/api/ai/credentials/:provider', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { provider } = req.params;
    if (!isAiProvider(provider)) {
      res.status(400).json({ error: 'Penyedia AI tidak valid.' });
      return;
    }
    try {
      const apiKey = parseApiKey(req.body?.apiKey);
      const updatedAt = await aiCredentials.save(req.uid!, provider, apiKey);
      res.json({ provider, updatedAt });
    } catch (error) {
      sendAiError(res, 'Save AI credential', error);
    }
  });

  app.delete('/api/ai/credentials/:provider', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const { provider } = req.params;
    if (!isAiProvider(provider)) {
      res.status(400).json({ error: 'Penyedia AI tidak valid.' });
      return;
    }
    try {
      await aiCredentials.remove(req.uid!, provider);
      res.status(204).end();
    } catch (error) {
      sendAiError(res, 'Remove AI credential', error);
    }
  });

  // --- Endpoint 0: Test AI Provider & Model Connection ---
  app.post('/api/ai/test-connection', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body ?? {}) as { provider?: unknown; model?: unknown; apiKey?: unknown };
    const selection = getAiSelection(body, res);
    if (!selection) return;
    const { provider, model } = selection;
    const meta = getProviderDefinition(provider);
    const startedAt = Date.now();

    try {
      const apiKey = body.apiKey === undefined
        ? await aiCredentials.get(req.uid!, provider)
        : parseApiKey(body.apiKey);
      if (provider === 'gemini') {
        const ai = getGeminiClient(apiKey);
        await ai.models.generateContent({
          model,
          contents: 'Balas singkat hanya dengan kata: OK',
          config: { maxOutputTokens: 128 },
        });
      } else {
        const pingRes = await fetch(OPENAI_COMPAT_ENDPOINTS[provider], {
          method: 'POST',
          headers: getCompatibleHeaders(provider, apiKey),
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            model,
            ...(provider === 'openai' ? { max_completion_tokens: 128 } : { max_tokens: 128 }),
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
      sendAiError(res, 'Test AI connection', err, selection);
    }
  });

  // --- Endpoint 1: Parse Receipt Image and/or Quick Natural Text into Structured Transactions ---
  app.post('/api/ai/parse-transactions', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body ?? {}) as ReceiptTaskInput & { provider?: unknown; model?: unknown };
    const selection = getAiSelection(body, res);
    if (!selection) return;
    const { provider, model } = selection;
    try {
      const task = prepareReceiptTask(body);
      const { instruction, userPrompt, imageBase64, imageMimeType } = task;
      const apiKey = await aiCredentials.get(req.uid!, provider);
      let rawText = '{}';

      if (provider === 'gemini') {
        const ai = getGeminiClient(apiKey);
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
        const response = await ai.models.generateContent({
          model,
          contents: { parts },
          config,
        });
        rawText = (response.text ?? '{}').trim();
      } else {
        rawText = await callOpenAiCompatibleJson({
          provider,
          apiKey,
          model,
          systemPrompt: instruction,
          userText: userPrompt,
          imageBase64: imageBase64 || undefined,
          imageMimeType: imageMimeType || undefined,
        });
      }

      res.json(parseReceiptTaskResult(rawText, task));
    } catch (err) {
      sendAiError(res, 'Parse transactions with AI', err, selection);
    }
  });

  // --- Endpoint 2: Audit Budget Variance & Generate BEP Profitability Strategy ---
  app.post('/api/ai/strategy-audit', requireFirebaseAuth, async (req: AuthenticatedRequest, res: Response) => {
    const body = (req.body ?? {}) as AuditTaskInput & { provider?: unknown; model?: unknown };
    const selection = getAiSelection(body, res);
    if (!selection) return;
    const { provider, model } = selection;
    try {
      const { systemInstruction, userPrompt } = prepareAuditTask(body);
      const apiKey = await aiCredentials.get(req.uid!, provider);
      let rawText = '{}';

      if (provider === 'gemini') {
        const ai = getGeminiClient(apiKey);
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
        const response = await ai.models.generateContent({
          model,
          contents: userPrompt,
          config,
        });
        rawText = (response.text ?? '{}').trim();
      } else {
        rawText = await callOpenAiCompatibleJson({
          provider,
          apiKey,
          model,
          systemPrompt: systemInstruction,
          userText: userPrompt,
        });
      }

      res.json(parseAuditTaskResult(rawText));
    } catch (err) {
      sendAiError(res, 'Audit strategy with AI', err, selection);
    }
  });

  app.use('/api/ai', (error: { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
    const status = error.status === 413 ? 413 : 400;
    res.status(status).json({ error: status === 413 ? 'Ukuran permintaan terlalu besar.' : 'Format permintaan AI tidak valid.' });
  });
  app.use('/api/ai', (_req, res) => {
    res.status(404).json({ error: 'Rute AI tidak ditemukan.' });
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

  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const app = await createApp();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BenihLab server running on http://0.0.0.0:${PORT}`);
  });
}
