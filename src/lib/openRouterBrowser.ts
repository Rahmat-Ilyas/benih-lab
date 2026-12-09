import { validateOpenRouterKey } from './aiKeyEncryption.ts';
import { normalizeAiModel } from './aiConfig.ts';

interface OpenRouterRequest {
  model: string;
  apiKey: string;
  userPrompt: string;
  systemPrompt?: string;
  imageBase64?: string;
  imageMimeType?: string;
  test?: boolean;
}

export async function requestOpenRouter(params: OpenRouterRequest): Promise<string> {
  const apiKey = validateOpenRouterKey(params.apiKey);
  const model = normalizeAiModel('openrouter', params.model);
  if (!model) throw new Error('Pilih ID model OpenRouter yang valid.');

  const content = params.imageBase64 && params.imageMimeType
    ? [
        { type: 'text', text: params.userPrompt },
        { type: 'image_url', image_url: { url: `data:${params.imageMimeType};base64,${params.imageBase64}` } },
      ]
    : params.userPrompt;
  const messages = [{ role: 'user', content }];
  if (params.systemPrompt) messages.unshift({ role: 'system', content: params.systemPrompt });

  let response: Response;
  try {
    response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model,
        messages,
        ...(params.test ? { max_completion_tokens: 128 } : { response_format: { type: 'json_object' } }),
      }),
      credentials: 'omit',
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(35000),
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'TimeoutError') throw new Error('OpenRouter melewati batas waktu. Coba lagi atau pilih model lain.');
    throw new Error('Tidak dapat menghubungi OpenRouter. Periksa koneksi internet perangkat.');
  }

  if (response.status === 401 || response.status === 403) throw new Error('API key OpenRouter ditolak. Periksa izin atau ganti key Anda.');
  if (response.status === 402) throw new Error('Kredit atau batas penggunaan key OpenRouter sudah habis.');
  if (response.status === 404) throw new Error('Model belum tersedia di OpenRouter. Pilih model lain.');
  if (response.status === 429) throw new Error('Batas permintaan OpenRouter tercapai. Tunggu sebentar atau pilih model lain.');
  if (!response.ok) throw new Error(`Permintaan OpenRouter gagal (HTTP ${response.status}). Periksa model dan koneksi di Pengaturan AI.`);

  const data = await response.json().catch(() => null) as { choices?: Array<{ message?: { content?: unknown } }>; error?: unknown } | null;
  const result = data?.choices?.[0]?.message?.content;
  if (data?.error || typeof result !== 'string' || !result.trim()) {
    throw new Error('OpenRouter tidak mengembalikan jawaban. Coba lagi atau pilih model lain.');
  }
  return result;
}
