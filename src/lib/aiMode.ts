import { getProviderDefinition, loadAiSettings, type AiUserSettings } from './aiConfig';

export const USE_BROWSER_AI = import.meta.env.VITE_AI_TRANSPORT !== 'server';

export function loadActiveAiSettings(uid?: string): AiUserSettings {
  const settings = loadAiSettings(uid);
  if (!USE_BROWSER_AI || settings.models[settings.provider]) return settings;
  return { provider: 'openrouter', model: settings.models.openrouter ?? getProviderDefinition('openrouter').defaultModel };
}
