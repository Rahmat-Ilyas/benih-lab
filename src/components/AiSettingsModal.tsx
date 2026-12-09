import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  AI_PROVIDERS,
  DEFAULT_AI_SETTINGS,
  getProviderDefinition,
  loadAiSettings,
  saveAiSettings,
  type AiProviderId,
  type AiUserSettings,
} from '../lib/aiConfig';

interface AiSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (settings: AiUserSettings) => void;
}

export function AiSettingsModal({ isOpen, onClose, onSaved }: AiSettingsModalProps) {
  const [provider, setProvider] = useState<AiProviderId>('gemini');
  const [model, setModel] = useState<string>(DEFAULT_AI_SETTINGS.model);
  const [customModel, setCustomModel] = useState('');
  const [useCustomModel, setUseCustomModel] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const current = loadAiSettings();
    setProvider(current.provider);
    const def = getProviderDefinition(current.provider);
    const isPreset = def.models.some((m) => m.id === current.model);
    if (isPreset || !def.allowCustomModel) {
      setModel(isPreset ? current.model : def.defaultModel);
      setUseCustomModel(false);
      setCustomModel('');
    } else {
      setModel(def.defaultModel);
      setUseCustomModel(true);
      setCustomModel(current.model);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const activeDef = getProviderDefinition(provider);

  const handleProviderChange = (nextProvider: AiProviderId) => {
    const def = getProviderDefinition(nextProvider);
    setProvider(nextProvider);
    setModel(def.defaultModel);
    setUseCustomModel(false);
    setCustomModel('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalModel =
      activeDef.allowCustomModel && useCustomModel && customModel.trim()
        ? customModel.trim()
        : model;

    const next: AiUserSettings = {
      provider,
      model: finalModel,
    };
    saveAiSettings(next);
    onSaved(next);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-settings-title"
    >
      <div className="bg-white border border-[#E2E8DF] rounded-xl w-full max-w-lg my-auto overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8DF]">
          <div>
            <h2 id="ai-settings-title" className="font-display text-base font-bold text-[#18221B]">
              Pengaturan Provider &amp; Model AI
            </h2>
            <p className="text-xs text-[#526357] mt-0.5">
              Pilih penyedia dan model AI untuk pindai nota serta audit strategi BEP.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-[#526357] hover:text-[#18221B] rounded-lg hover:bg-[#F1F5F0] transition-colors"
            aria-label="Tutup pengaturan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Provider Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#18221B]">
              AI Provider
            </label>
            <div className="grid grid-cols-2 gap-2">
              {AI_PROVIDERS.map((p) => {
                const selected = p.id === provider;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleProviderChange(p.id)}
                    className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                      selected
                        ? 'bg-[#1B5E3A] text-white border-[#1B5E3A]'
                        : 'bg-[#F8FAF7] text-[#18221B] border-[#E2E8DF] hover:border-[#B5C6B7]'
                    }`}
                  >
                    <p className="text-xs font-semibold">{p.label}</p>
                    <p
                      className={`text-[11px] mt-0.5 font-mono-num ${
                        selected ? 'text-white/80' : 'text-[#526357]'
                      }`}
                    >
                      {p.envVarName}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Model Selection */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-semibold text-[#18221B]">
                Model Aktif
              </label>
              {activeDef.allowCustomModel && (
                <label className="inline-flex items-center gap-1.5 text-xs text-[#526357] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustomModel}
                    onChange={(e) => setUseCustomModel(e.target.checked)}
                    className="accent-[#1B5E3A]"
                  />
                  Gunakan ID model kustom
                </label>
              )}
            </div>

            {!useCustomModel ? (
              <div className="space-y-2">
                {activeDef.models.map((m) => {
                  const active = model === m.id;
                  return (
                    <label
                      key={m.id}
                      className={`flex items-start gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#F3F8F4] border-[#1B5E3A]'
                          : 'bg-white border-[#E2E8DF] hover:bg-[#F8FAF7]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="ai-model"
                        checked={active}
                        onChange={() => setModel(m.id)}
                        className="mt-0.5 accent-[#1B5E3A]"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#18221B]">{m.label}</p>
                        <p className="text-[11px] text-[#526357] mt-0.5">{m.note}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            ) : (
              <div>
                <input
                  type="text"
                  required
                  value={customModel}
                  onChange={(e) => setCustomModel(e.target.value)}
                  placeholder={`Contoh: ${activeDef.defaultModel}`}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                />
                <p className="text-[11px] text-[#526357] mt-1">
                  Masukkan ID model persis sesuai dokumentasi {activeDef.label}.
                </p>
              </div>
            )}
          </div>

          {/* Server Secrets Note (No API key inputs in browser UI) */}
          <div className="bg-[#F8FAF7] border border-[#E2E8DF] rounded-lg px-4 py-3 text-xs text-[#526357] leading-relaxed">
            Kunci akses server (<span className="font-mono-num text-[#18221B]">{activeDef.envVarName}</span>) dikelola secara aman di sisi server melalui <strong>Settings &gt; Secrets</strong> atau file <span className="font-mono-num">.env</span> pada server hosting Anda, bukan disimpan di browser.
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E2E8DF]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#526357] hover:text-[#18221B] hover:bg-[#F1F5F0] rounded-lg transition-colors whitespace-nowrap"
            >
              Batal
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] rounded-lg transition-colors whitespace-nowrap"
            >
              Simpan Pengaturan
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
