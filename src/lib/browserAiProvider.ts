import { validateBrowserAiKey } from './aiKeyEncryption.ts';
import { getProviderDefinition, normalizeAiModel, OPENAI_COMPAT_ENDPOINTS, type AiProviderId } from './aiConfig.ts';
import { readAiResponseText } from './aiTasks.ts';

interface BrowserAiRequest {
  provider: AiProviderId;
  model: string;
  apiKey: string;
  userPrompt: string;
  systemPrompt?: string;
  imageBase64?: string;
  imageMimeType?: string;
  test?: boolean;
}

function prepareRequest(params: BrowserAiRequest, apiKey: string, model: string): { url: string; auth: Record<string, string>; body: object } {
  const { provider, imageBase64, imageMimeType, systemPrompt, userPrompt, test } = params;

  if (provider === 'gemini') {
    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [{ text: userPrompt }];
    if (imageBase64 && imageMimeType) {
      parts.push({ inlineData: { mimeType: imageMimeType, data: imageBase64 } });
    }
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      auth: { 'x-goog-api-key': apiKey },
      body: {
        contents: [{ role: 'user', parts }],
        ...(systemPrompt ? { systemInstruction: { parts: [{ text: systemPrompt }] } } : {}),
        generationConfig: test ? { maxOutputTokens: 128 } : { responseMimeType: 'application/json' },
      },
    };
  }

  const content = imageBase64 && imageMimeType
    ? [
        { type: 'text', text: userPrompt },
        { type: 'image_url', image_url: { url: `data:${imageMimeType};base64,${imageBase64}` } },
      ]
    : userPrompt;
  const messages = [...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []), { role: 'user', content }];
  const useCompletionTokens = provider === 'openai' || provider === 'openrouter' || provider === 'groq';
  return {
    url: OPENAI_COMPAT_ENDPOINTS[provider],
    auth: { Authorization: `Bearer ${apiKey}` },
    body: {
      model,
      messages,
      ...(provider === 'deepseek' ? { thinking: { type: 'disabled' } } : {}),
      ...(test
        ? { [useCompletionTokens ? 'max_completion_tokens' : 'max_tokens']: 128 }
        : { response_format: { type: 'json_object' } }),
    },
  };
}

interface BrowserAiResponse {
  choices?: Array<{ message?: { content?: unknown } }>;
  candidates?: Array<{ content?: { parts?: unknown } }>;
  error?: { details?: Array<{ reason?: string }> };
}

export async function requestBrowserAi(params: BrowserAiRequest): Promise<string> {
  const { provider } = params;
  const label = getProviderDefinition(provider).label;
  const apiKey = validateBrowserAiKey(provider, params.apiKey);
  const model = normalizeAiModel(provider, params.model);
  if (!model) throw new Error(`Pilih ID model ${label} yang valid.`);
  if (provider === 'deepseek' && model === 'deepseek-v4-pro' && params.imageBase64) {
    throw new Error('Untuk foto nota di DeepSeek, pilih model DeepSeek Flash.');
  }
  const { url, auth, body } = prepareRequest(params, apiKey, model);

  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(45000),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') {
      throw new Error(`${label} melewati batas waktu. Coba lagi atau pilih model lain.`);
    }
    throw new Error(`Tidak dapat menghubungi ${label}. Periksa koneksi internet perangkat.`);
  }

  const data = await response.json().catch(() => null) as BrowserAiResponse | null;
  const invalidGeminiKey = provider === 'gemini' && response.status === 400 &&
    Array.isArray(data?.error?.details) && data.error.details.some((detail) => detail?.reason === 'API_KEY_INVALID');
  if (response.status === 401 || response.status === 403 || invalidGeminiKey) {
    throw new Error(`API key ${label} ditolak. Periksa izin atau ganti key Anda.`);
  }
  if (response.status === 402) throw new Error(`Kredit atau batas penggunaan key ${label} sudah habis.`);
  if (response.status === 404) throw new Error(`Model belum tersedia di ${label}. Pilih model lain.`);
  if (response.status === 429) throw new Error(`Batas permintaan ${label} tercapai. Tunggu sebentar atau pilih model lain.`);
  if (!response.ok) {
    throw new Error(`Permintaan ${label} gagal (HTTP ${response.status}). Periksa model dan koneksi di Pengaturan AI.`);
  }

  const result = readAiResponseText(provider === 'gemini'
    ? data?.candidates?.[0]?.content?.parts
    : data?.choices?.[0]?.message?.content);
  if (params.test && !data?.error && (data?.choices?.length || data?.candidates?.length)) return result;
  if (data?.error || !result.trim()) throw new Error(`${label} tidak mengembalikan jawaban. Coba lagi atau pilih model lain.`);
  return result;
}
