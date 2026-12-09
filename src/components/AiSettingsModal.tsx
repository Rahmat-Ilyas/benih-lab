import React, { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle2, Loader2, PlugZap, X } from 'lucide-react';
import {
  AI_PROVIDERS,
  DEFAULT_AI_SETTINGS,
  getProviderDefinition,
  loadAiSettings,
  saveAiSettings,
  type AiProviderId,
  type AiUserSettings,
} from '../lib/aiConfig';
import { testAiConnection } from '../lib/aiService';

interface AiSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaved: (settings: AiUserSettings) => void;
}

type TestState =
  | { status: 'idle' }
  | { status: 'testing' }
  | { status: 'success'; message: string; latencyMs: number }
  | { status: 'error'; message: string };

export function AiSettingsModal({ isOpen, onClose, onSaved }: AiSettingsModalProps) {
  const [provider, setProvider] = useState<AiProviderId>('gemini');
  const [model, setModel] = useState<string>(DEFAULT_AI_SETTINGS.model);
  const [customModel, setCustomModel] = useState('');
  const [useCustomModel, setUseCustomModel] = useState(false);
  const [testState, setTestState] = useState<TestState>({ status: 'idle' });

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
    setTestState({ status: 'idle' });
  }, [isOpen]);

  if (!isOpen) return null;

  const activeDef = getProviderDefinition(provider);

  const resolveActiveModel = () =>
    activeDef.allowCustomModel && useCustomModel && customModel.trim()
      ? customModel.trim()
      : model;

  const handleProviderChange = (nextProvider: AiProviderId) => {
    const def = getProviderDefinition(nextProvider);
    setProvider(nextProvider);
    setModel(def.defaultModel);
    setUseCustomModel(false);
    setCustomModel('');
    setTestState({ status: 'idle' });
  };

  const handleTestConnection = async () => {
    const targetModel = resolveActiveModel();
    setTestState({ status: 'testing' });
    try {
      const res = await testAiConnection({ provider, model: targetModel });
      setTestState({
        status: 'success',
        message: res.message,
        latencyMs: res.latencyMs,
      });
    } catch (err) {
      setTestState({
        status: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Koneksi ke layanan AI gagal. Periksa pengaturan kunci API di server.',
      });
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const finalModel = resolveActiveModel();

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
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-settings-title"
      onClick={onClose}
    >
      <div
        className="bg-white border border-[#E2E8DF] rounded-t-3xl sm:rounded-xl w-full sm:max-w-lg max-h-[92vh] flex flex-col my-auto overflow-hidden pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-2.5 sm:hidden">
          <div className="w-10 h-1.5 bg-[#D4DDD3] rounded-full mx-auto" />
        </div>

        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8DF] shrink-0">
          <div>
            <h2 id="ai-settings-title" className="font-display text-base font-bold text-[#18221B]">
              Pengaturan Provider &amp; Model AI
            </h2>
            <p className="text-xs text-[#526357] mt-0.5">
              Pilih penyedia, model AI, dan uji koneksi sebelum menyimpan.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center -mr-2 text-[#526357] hover:text-[#18221B] rounded-lg hover:bg-[#F1F5F0] transition-colors"
            aria-label="Tutup pengaturan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 overflow-y-auto">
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
                      className={`text-[11px] mt-0.5 font-mono-num truncate ${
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
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-semibold text-[#18221B]">
                Model Aktif
              </label>
              {activeDef.allowCustomModel && (
                <label className="inline-flex items-center gap-1.5 text-xs text-[#526357] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustomModel}
                    onChange={(e) => {
                      setUseCustomModel(e.target.checked);
                      setTestState({ status: 'idle' });
                    }}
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
                        onChange={() => {
                          setModel(m.id);
                          setTestState({ status: 'idle' });
                        }}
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
                  onChange={(e) => {
                    setCustomModel(e.target.value);
                    setTestState({ status: 'idle' });
                  }}
                  placeholder={`Contoh: ${activeDef.defaultModel}`}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                />
                <p className="text-[11px] text-[#526357] mt-1">
                  Masukkan ID model persis sesuai dokumentasi {activeDef.label}.
                </p>
              </div>
            )}
          </div>

          {/* Connection Test Feedback */}
          {testState.status === 'success' && (
            <div
              role="status"
              className="flex items-start gap-2.5 bg-[#EFF6F1] border border-[#CBE0D1] rounded-lg px-3.5 py-3 text-xs text-[#14532D]"
            >
              <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-semibold">{testState.message}</p>
                <p className="text-[11px] text-[#1B5E3A] font-mono-num mt-0.5">
                  Waktu respons: {testState.latencyMs} ms · Siap digunakan
                </p>
              </div>
            </div>
          )}

          {testState.status === 'error' && (
            <div
              role="alert"
              className="flex items-start gap-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-lg px-3.5 py-3 text-xs text-[#991B1B] leading-relaxed"
            >
              <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="font-semibold">Koneksi AI Belum Berhasil</p>
                <p className="mt-0.5">{testState.message}</p>
              </div>
            </div>
          )}

          {/* Server Secrets Note (No API key inputs in browser UI) */}
          <div className="bg-[#F8FAF7] border border-[#E2E8DF] rounded-lg px-4 py-3 text-xs text-[#526357] leading-relaxed">
            Kunci akses server (<span className="font-mono-num text-[#18221B]">{activeDef.envVarName}</span>) dikelola aman di sisi server melalui <strong>Settings &gt; Secrets</strong> atau file <span className="font-mono-num">.env</span> pada server hosting Anda, bukan disimpan di browser.
          </div>

          {/* Footer Actions with Tes Koneksi */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[#E2E8DF]">
            <button
              type="button"
              disabled={testState.status === 'testing'}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-[#1B5E3A] bg-[#EFF6F1] hover:bg-[#E1EFE5] border border-[#CBE0D1] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap"
            >
              {testState.status === 'testing' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Menguji Koneksi...
                </>
              ) : (
                <>
                  <PlugZap className="w-3.5 h-3.5" />
                  Tes Koneksi
                </>
              )}
            </button>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 text-xs font-medium text-[#526357] hover:text-[#18221B] hover:bg-[#F1F5F0] rounded-lg transition-colors whitespace-nowrap"
              >
                Batal
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] rounded-lg transition-colors whitespace-nowrap"
              >
                Simpan Pengaturan
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
