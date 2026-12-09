export type AiProviderId = 'gemini' | 'openai' | 'openrouter' | 'groq';

export interface AiModelOption {
  id: string;
  label: string;
  note: string;
}

export interface AiProviderDefinition {
  id: AiProviderId;
  label: string;
  envVarName: string;
  supportsVision: boolean;
  defaultModel: string;
  allowCustomModel: boolean;
  models: AiModelOption[];
}

export const AI_PROVIDERS: AiProviderDefinition[] = [
  {
    id: 'gemini',
    label: 'Google Gemini (Bawaan)',
    envVarName: 'GEMINI_API_KEY',
    supportsVision: true,
    defaultModel: 'gemini-4-hydrogen',
    allowCustomModel: false,
    models: [
      {
        id: 'gemini-4-hydrogen',
        label: 'Gemini 4 Flash (Hydrogen)',
        note: 'Direkomendasikan — cepat, akurat untuk foto nota & audit BEP',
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
    envVarName: 'OPENAI_API_KEY',
    supportsVision: true,
    defaultModel: 'gpt-4o-mini',
    allowCustomModel: true,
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
    envVarName: 'OPENROUTER_API_KEY',
    supportsVision: true,
    defaultModel: 'google/gemini-2.5-flash',
    allowCustomModel: true,
    models: [
      {
        id: 'google/gemini-2.5-flash',
        label: 'Google Gemini 2.5 Flash (via OpenRouter)',
        note: 'Cepat dan mendukung multimodal',
      },
      {
        id: 'openai/gpt-4o-mini',
        label: 'OpenAI GPT-4o mini (via OpenRouter)',
        note: 'Ekonomis dan stabil untuk JSON',
      },
      {
        id: 'anthropic/claude-3.5-sonnet',
        label: 'Claude 3.5 Sonnet (via OpenRouter)',
        note: 'Kuat untuk analisis keuangan dan teks nota',
      },
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    envVarName: 'GROQ_API_KEY',
    supportsVision: true,
    defaultModel: 'meta-llama/llama-4-scout-17b-16e-instruct',
    allowCustomModel: true,
    models: [
      {
        id: 'meta-llama/llama-4-scout-17b-16e-instruct',
        label: 'Llama 4 Scout 17B Vision',
        note: 'Sangat cepat dan mendukung pembacaan gambar nota',
      },
      {
        id: 'llama-3.3-70b-versatile',
        label: 'Llama 3.3 70B Versatile',
        note: 'Kuat untuk audit RAB & strategi BEP (teks)',
      },
    ],
  },
];

export interface AiUserSettings {
  provider: AiProviderId;
  model: string;
}

const STORAGE_KEY = 'benihlab_ai_settings_v1';

export const DEFAULT_AI_SETTINGS: AiUserSettings = {
  provider: 'gemini',
  model: 'gemini-4-hydrogen',
};

export function getProviderDefinition(id: AiProviderId): AiProviderDefinition {
  return AI_PROVIDERS.find((p) => p.id === id) ?? AI_PROVIDERS[0];
}

export function loadAiSettings(): AiUserSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_AI_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AiUserSettings>;
    const provider = AI_PROVIDERS.some((p) => p.id === parsed.provider)
      ? (parsed.provider as AiProviderId)
      : 'gemini';
    const def = getProviderDefinition(provider);
    const model =
      typeof parsed.model === 'string' && parsed.model.trim().length > 0
        ? parsed.model.trim()
        : def.defaultModel;
    if (!def.allowCustomModel && !def.models.some((m) => m.id === model)) {
      return { provider, model: def.defaultModel };
    }
    return { provider, model };
  } catch {
    return DEFAULT_AI_SETTINGS;
  }
}

export function saveAiSettings(settings: AiUserSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
