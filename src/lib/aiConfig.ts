export type AiProviderId = 'gemini' | 'openai' | 'openrouter' | 'groq' | 'mistral' | 'deepseek';

export const OPENAI_COMPAT_ENDPOINTS = {
  openai: 'https://api.openai.com/v1/chat/completions',
  openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  groq: 'https://api.groq.com/openai/v1/chat/completions',
  mistral: 'https://api.mistral.ai/v1/chat/completions',
  deepseek: 'https://api.deepseek.com/chat/completions',
} satisfies Record<Exclude<AiProviderId, 'gemini'>, string>;

export interface AiModelOption {
  id: string;
  label: string;
  note: string;
}

export interface AiProviderDefinition {
  id: AiProviderId;
  label: string;
  defaultModel: string;
  keyUrl: string;
  models: AiModelOption[];
}

export const AI_PROVIDERS: AiProviderDefinition[] = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    keyUrl: 'https://aistudio.google.com/api-keys',
    defaultModel: 'gemini-3.1-flash-lite',
    models: [
      {
        id: 'gemini-3.8-flash',
        label: 'Gemini 3.8 Flash',
        note: 'Untuk foto nota dan analisis BEP',
      },
      {
        id: 'gemini-3.1-flash-lite',
        label: 'Gemini 3.1 Flash Lite',
        note: 'Sangat ringan dan hemat kuota untuk input cepat',
      },
    ],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    keyUrl: 'https://platform.openai.com/api-keys',
    defaultModel: 'gpt-4o-mini',
    models: [
      {
        id: 'gpt-4o-mini',
        label: 'GPT-4o mini',
        note: 'Cepat, ekonomis, mendukung gambar nota & JSON',
      },
      {
        id: 'gpt-4o',
        label: 'GPT-4o',
        note: 'Analisis strategi lebih mendalam & OCR struk tajam',
      },
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    keyUrl: 'https://openrouter.ai/settings/keys',
    defaultModel: 'google/gemini-3.5-flash-lite',
    models: [
      {
        id: 'google/gemini-3.5-flash-lite',
        label: 'Gemini 3.5 Flash-Lite (via OpenRouter)',
        note: 'Cepat dan mendukung multimodal',
      },
      {
        id: 'openai/gpt-4o-mini',
        label: 'OpenAI GPT-4o mini (via OpenRouter)',
        note: 'Ekonomis dan stabil untuk JSON',
      },
      {
        id: 'google/gemini-3.8-flash',
        label: 'Gemini 3.8 Flash (via OpenRouter)',
        note: 'Untuk foto nota dan analisis BEP',
      },
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    keyUrl: 'https://console.groq.com/keys',
    defaultModel: 'qwen/qwen3.8-27b',
    models: [
      {
        id: 'qwen/qwen3.8-27b',
        label: 'Qwen 3.8 27B',
        note: 'Mendukung teks, foto nota, dan hasil JSON',
      },
      {
        id: 'llama-3.3-70b-versatile',
        label: 'Llama 3.3 70B Versatile',
        note: 'Kuat untuk audit RAB & strategi BEP (teks)',
      },
    ],
  },
  {
    id: 'mistral',
    label: 'Mistral AI',
    keyUrl: 'https://console.mistral.ai/api-keys',
    defaultModel: 'mistral-small-latest',
    models: [
      { id: 'mistral-small-latest', label: 'Mistral Small', note: 'Untuk teks, foto nota, dan hasil JSON' },
    ],
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    defaultModel: 'deepseek-flash',
    models: [
      { id: 'deepseek-flash', label: 'DeepSeek Flash', note: 'Untuk teks, foto nota, dan hasil JSON' },
      { id: 'deepseek-v4-pro', label: 'DeepSeek V4 Pro', note: 'Untuk audit RAB dan analisis BEP berbasis teks' },
    ],
  },
];

export interface AiUserSettings {
  provider: AiProviderId;
  model: string;
}

export type AiCredentialStatuses = Partial<Record<AiProviderId, string>>;

interface AiPreferences extends AiUserSettings {
  models: Partial<Record<AiProviderId, string>>;
}

const STORAGE_KEY = 'benihlab_ai_settings_v2';
const LEGACY_STORAGE_KEY = 'benihlab_ai_settings_v1';

export const DEFAULT_AI_SETTINGS: AiUserSettings = {
  provider: 'gemini',
  model: AI_PROVIDERS[0].defaultModel,
};

export function getProviderDefinition(id: AiProviderId): AiProviderDefinition {
  return AI_PROVIDERS.find((p) => p.id === id) ?? AI_PROVIDERS[0];
}

export function isAiProvider(value: unknown): value is AiProviderId {
  return AI_PROVIDERS.some((provider) => provider.id === value);
}

export function normalizeAiModel(provider: AiProviderId, value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const model = provider === 'gemini' ? value.trim().replace(/^models\//, '') : value.trim();
  const format = provider === 'gemini' ? /^[a-zA-Z0-9][\w.-]{1,119}$/ : /^[a-zA-Z0-9][\w.:/-]{1,119}$/;
  return format.test(model) ? model : null;
}

export function loadAiSettings(uid?: string): AiPreferences {
  const defaults = { ...DEFAULT_AI_SETTINGS, models: {} };
  if (!uid) return defaults;
  try {
    const storageKey = `${STORAGE_KEY}:${uid}`;
    const raw = window.localStorage.getItem(storageKey);
    const legacy = !raw && window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (legacy) {
      const previous = JSON.parse(legacy) as Partial<AiUserSettings>;
      const provider = isAiProvider(previous.provider) ? previous.provider : defaults.provider;
      const providerDefault = getProviderDefinition(provider).defaultModel;
      const retiredModels = ['gemini-4-hydrogen', 'meta-llama/llama-4-scout-17b-16e-instruct'];
      const normalized = normalizeAiModel(provider, previous.model);
      const model = normalized && !retiredModels.includes(normalized) ? normalized : providerDefault;
      const models = { [provider]: model };
      window.localStorage.setItem(storageKey, JSON.stringify({ provider, models }));
      window.localStorage.removeItem(LEGACY_STORAGE_KEY);
      return { provider, model, models };
    }
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<AiPreferences>;
    const provider = isAiProvider(parsed.provider) ? parsed.provider : defaults.provider;
    const models: AiPreferences['models'] = {};
    for (const { id } of AI_PROVIDERS) {
      const model = normalizeAiModel(id, parsed.models?.[id]);
      if (model) models[id] = model;
    }
    return { provider, model: models[provider] ?? getProviderDefinition(provider).defaultModel, models };
  } catch {
    return defaults;
  }
}

export function saveAiSettings(uid: string, settings: AiUserSettings): void {
  try {
    const { provider, model } = settings;
    const models = { ...loadAiSettings(uid).models, [provider]: model };
    window.localStorage.setItem(`${STORAGE_KEY}:${uid}`, JSON.stringify({ provider, models }));
  } catch {
    // Ignore storage quota errors
  }
}
