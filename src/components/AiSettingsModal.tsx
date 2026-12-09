import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Loader2, PlugZap, X } from 'lucide-react';
import {
  AI_PROVIDERS,
  getProviderDefinition,
  loadAiSettings,
  normalizeAiModel,
  saveAiSettings,
  type AiCredentialStatuses,
  type AiProviderId,
  type AiUserSettings,
} from '../lib/aiConfig';
import {
  loadAiCredentials,
  removeAiCredential,
  saveAiCredential,
  testAiConnection,
} from '../lib/aiService';

interface AiSettingsModalProps {
  uid: string;
  onClose: () => void;
  onSaved: (settings: AiUserSettings) => void;
}

type Feedback = { type: 'success' | 'error'; message: string };
const CUSTOM_MODEL = '__custom__';

export function AiSettingsModal({ uid, onClose, onSaved }: AiSettingsModalProps) {
  const [preferences] = useState(() => loadAiSettings(uid));
  const [provider, setProvider] = useState(preferences.provider);
  const [models, setModels] = useState(preferences.models);
  const [apiKey, setApiKey] = useState('');
  const [credentials, setCredentials] = useState<AiCredentialStatuses>({});
  const [statusError, setStatusError] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [statusRetry, setStatusRetry] = useState(0);
  const [busy, setBusy] = useState<'test' | 'save' | 'delete' | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let open = true;
    setIsLoading(true);
    setStatusError('');
    loadAiCredentials(uid)
      .then((result) => {
        if (open) setCredentials(result);
      })
      .catch((err: unknown) => {
        if (open) {
          setStatusError(err instanceof Error ? err.message : 'Status API key tidak dapat dimuat.');
        }
      })
      .finally(() => {
        if (open) setIsLoading(false);
      });
    return () => { open = false; };
  }, [uid, statusRetry]);

  const activeProvider = getProviderDefinition(provider);
  const model = models[provider] ?? activeProvider.defaultModel;
  const preset = activeProvider.models.find((option) => option.id === model);
  const activeModel = normalizeAiModel(provider, model);
  const draftKey = apiKey.trim();
  const hasStoredKey = Boolean(credentials[provider]);
  const credentialsAvailable = !isLoading && !statusError;

  function changeProvider(next: AiProviderId) {
    if (next === provider) return;
    setProvider(next);
    setApiKey('');
    setConfirmDelete(false);
    setFeedback(null);
  }

  function changeModel(next: string) {
    setModels((previous) => ({ ...previous, [provider]: next }));
    setFeedback(null);
  }

  async function handleTestConnection() {
    if (busy || !activeModel || !credentialsAvailable) return;
    setBusy('test');
    setFeedback(null);
    try {
      const result = await testAiConnection({ provider, model: activeModel, apiKey: draftKey || undefined }, uid);
      setFeedback({ type: 'success', message: `${result.message} · ${result.latencyMs} ms` });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Koneksi AI gagal.' });
    } finally {
      setBusy(null);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !activeModel || (draftKey && !credentialsAvailable)) return;
    setBusy('save');
    setFeedback(null);
    try {
      if (draftKey) await saveAiCredential(uid, provider, draftKey);
      const next = { provider, model: activeModel };
      saveAiSettings(uid, next);
      onSaved(next);
      onClose();
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'Pengaturan AI gagal disimpan.' });
    } finally {
      setBusy(null);
    }
  }

  async function handleDelete() {
    if (busy || !credentialsAvailable) return;
    setBusy('delete');
    setFeedback(null);
    try {
      await removeAiCredential(uid, provider);
      setCredentials((previous) => ({ ...previous, [provider]: undefined }));
      setApiKey('');
      setConfirmDelete(false);
      setFeedback({ type: 'success', message: `API key ${activeProvider.label} dihapus.` });
    } catch (err) {
      setFeedback({ type: 'error', message: err instanceof Error ? err.message : 'API key gagal dihapus.' });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-settings-title"
      onClick={busy === 'save' ? undefined : onClose}
    >
      <div
        className="bg-white border border-[#E2E8DF] rounded-t-3xl sm:rounded-xl w-full sm:max-w-lg max-h-[92vh] flex flex-col my-auto overflow-hidden pb-safe"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8DF] shrink-0">
          <div>
            <h2 id="ai-settings-title" className="font-display text-base font-bold text-[#18221B]">
              Pengaturan AI
            </h2>
            <p className="text-xs text-[#526357] mt-0.5">
              Pilih penyedia dan model untuk pindai nota dan audit BEP.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy === 'save'}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center -mr-2 text-[#526357] hover:bg-[#F1F5F0] rounded-lg"
            aria-label="Tutup pengaturan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto" autoComplete="off">
          <fieldset disabled={busy !== null} className="min-w-0 space-y-2">
            <legend className="text-xs font-semibold text-[#18221B] mb-2">Penyedia AI</legend>
            <div className="grid grid-cols-2 gap-2">
              {AI_PROVIDERS.map((option) => (
                <label
                  key={option.id}
                  className={`flex gap-2 items-start px-3 py-2.5 rounded-lg border cursor-pointer ${option.id === provider ? 'bg-[#EFF6F1] border-[#1B5E3A]' : 'bg-[#F8FAF7] border-[#E2E8DF]'}`}
                >
                  <input
                    type="radio"
                    name="ai-provider"
                    checked={option.id === provider}
                    onChange={() => changeProvider(option.id)}
                    className="mt-0.5 accent-[#1B5E3A]"
                  />
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold text-[#18221B]">{option.label}</span>
                    <span className="block text-[11px] text-[#526357] mt-0.5">
                      {credentials[option.id] ? 'Key tersimpan' : isLoading ? 'Memeriksa key…' : statusError ? 'Status key belum tersedia' : 'Belum ada key'}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {statusError && (
            <div role="alert" className="flex flex-wrap items-baseline gap-x-3 text-xs text-[#991B1B]">
              <span>{statusError}</span>
              <button type="button" disabled={busy !== null} onClick={() => setStatusRetry((count) => count + 1)} className="font-semibold underline">
                Coba lagi
              </button>
            </div>
          )}

          <fieldset disabled={busy !== null || !credentialsAvailable} className="min-w-0 space-y-2">
            <label htmlFor="ai-api-key" className="block text-xs font-semibold text-[#18221B]">
              API key {activeProvider.label}
            </label>
            <input
              id="ai-api-key"
              type="password"
              value={apiKey}
              onChange={(event) => {
                setApiKey(event.target.value);
                setFeedback(null);
              }}
              maxLength={512}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby="ai-api-key-hint"
              placeholder={hasStoredKey ? 'Masukkan API key baru untuk mengganti' : 'Tempel API key Anda'}
              className="w-full px-3 py-2 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
            />
            <p id="ai-api-key-hint" className="text-[11px] text-[#526357]">
              {hasStoredKey
                ? 'Kosongkan kolom ini untuk tetap memakai key yang tersimpan.'
                : 'API key tersimpan terenkripsi dan terhubung ke akun Anda.'}
            </p>
            {hasStoredKey && (
              confirmDelete ? (
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#991B1B]">
                  <span>Hapus API key {activeProvider.label} dari akun ini?</span>
                  <button type="button" onClick={handleDelete} className="font-semibold underline">
                    {busy === 'delete' ? 'Menghapus…' : 'Ya, hapus'}
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="text-[#526357] underline">
                    Batal
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmDelete(true)} className="text-xs font-semibold text-[#991B1B] hover:underline">
                  Hapus API key
                </button>
              )
            )}
          </fieldset>

          <fieldset disabled={busy !== null} className="min-w-0 space-y-2">
            <label htmlFor="ai-model" className="block text-xs font-semibold text-[#18221B]">
              Model AI
            </label>
            <select
              id="ai-model"
              value={preset?.id ?? CUSTOM_MODEL}
              onChange={(event) => changeModel(event.target.value === CUSTOM_MODEL ? '' : event.target.value)}
              className="w-full px-3 py-2 text-sm bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
            >
              {activeProvider.models.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
              <option value={CUSTOM_MODEL}>ID model kustom</option>
            </select>
            {preset ? (
              <p className="text-[11px] text-[#526357]">{preset.note}</p>
            ) : (
              <>
                <label htmlFor="ai-model-custom" className="block text-xs font-medium text-[#526357]">ID model kustom</label>
                <input
                  id="ai-model-custom"
                  type="text"
                  required
                  maxLength={127}
                  value={model}
                  onChange={(event) => changeModel(event.target.value)}
                  placeholder={activeProvider.defaultModel}
                  className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-[#D4DDD3] rounded-lg focus:outline-none focus:border-[#1B5E3A]"
                />
                <p className="text-[11px] text-[#526357]">
                  {model.trim() && !activeModel ? 'Format ID model tidak valid.' : 'Untuk pindai nota, pilih model yang mendukung input gambar.'}
                </p>
              </>
            )}
          </fieldset>

          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`flex gap-2 px-3 py-2.5 border rounded-lg text-xs ${feedback.type === 'error' ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]' : 'bg-[#EFF6F1] border-[#CBE0D1] text-[#14532D]'}`}
            >
              {feedback.type === 'error'
                ? <AlertCircle className="w-4 h-4 shrink-0" />
                : <CheckCircle2 className="w-4 h-4 shrink-0" />}
              {feedback.message}
            </div>
          )}

          <div className="flex flex-wrap justify-between gap-2.5 pt-3 border-t border-[#E2E8DF]">
            <button
              type="button"
              disabled={busy !== null || !activeModel || !credentialsAvailable || (!draftKey && !hasStoredKey)}
              onClick={handleTestConnection}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-2 text-xs font-semibold text-[#1B5E3A] bg-[#EFF6F1] hover:bg-[#E1EFE5] border border-[#CBE0D1] disabled:opacity-60 rounded-lg"
            >
              {busy === 'test' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <PlugZap className="w-3.5 h-3.5" />}
              {busy === 'test' ? 'Menguji…' : 'Tes Koneksi'}
            </button>

            <button
              type="submit"
              disabled={busy !== null || !activeModel || Boolean(draftKey && !credentialsAvailable)}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#1B5E3A] hover:bg-[#14472C] disabled:opacity-60 rounded-lg"
            >
              {busy === 'save' ? 'Menyimpan…' : 'Simpan Pengaturan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
