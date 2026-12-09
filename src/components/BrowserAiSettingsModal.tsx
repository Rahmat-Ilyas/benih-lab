import { useEffect, useState, type FormEvent } from 'react';
import { Loader2, PlugZap, X } from 'lucide-react';
import { AI_PROVIDERS, getProviderDefinition, isAiProvider, loadAiSettings, normalizeAiModel, saveAiSettings, type AiProviderId, type AiUserSettings } from '../lib/aiConfig';
import { loadActiveAiSettings } from '../lib/aiMode';
import { MAX_AI_KEY_LENGTH, MAX_AI_PASSPHRASE_LENGTH, MIN_AI_PASSPHRASE_LENGTH } from '../lib/aiKeyEncryption';
import {
  getBrowserAiKeyStatus,
  lockBrowserAiKey,
  removeBrowserAiKey,
  saveBrowserAiKey,
  unlockBrowserAiKey,
} from '../lib/browserAiCredentials';
import { testAiConnection } from '../lib/aiService';

interface BrowserAiSettingsModalProps {
  uid: string;
  onClose: () => void;
  onSaved: (settings: AiUserSettings) => void;
}

type KeyStatus = 'loading' | 'missing' | 'locked' | 'unlocked' | 'error';
type Operation = 'save' | 'unlock' | 'delete' | 'test';

const CUSTOM_MODEL = '__custom__';
const fieldClass = 'w-full rounded-lg border border-[#D4DDD3] px-3 py-2 text-sm focus:border-[#1B5E3A] focus:outline-none';

export function BrowserAiSettingsModal({ uid, onClose, onSaved }: BrowserAiSettingsModalProps) {
  const [initialSettings] = useState(() => loadActiveAiSettings(uid));
  const [providerId, setProviderId] = useState<AiProviderId>(initialSettings.provider);
  const [model, setModel] = useState(initialSettings.model);
  const [status, setStatus] = useState<KeyStatus>('loading');
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState<Operation | null>(null);
  const [replacing, setReplacing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [apiKey, setApiKey] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    setStatus('loading');
    getBrowserAiKeyStatus(uid, providerId).then((next) => {
      if (active) setStatus(next);
    }).catch(() => {
      if (active) setStatus('error');
    });
    return () => { active = false; };
  }, [uid, providerId, retry]);

  const provider = getProviderDefinition(providerId);
  const savingKey = status === 'missing' || replacing;
  const unlocking = status === 'locked' && !replacing;
  const selectedModel = normalizeAiModel(providerId, model);
  const preset = provider.models.find((option) => option.id === model);
  const busyOrUnavailable = busy !== null || status === 'loading' || status === 'error';

  function clearDraft() {
    setApiKey('');
    setPassphrase('');
    setConfirmation('');
    setFeedback(null);
  }

  function changeProvider(value: string) {
    if (!isAiProvider(value) || value === providerId) return;
    const preferences = loadAiSettings(uid);
    setProviderId(value);
    setModel(preferences.models[value] ?? getProviderDefinition(value).defaultModel);
    setStatus('loading');
    setReplacing(false);
    setConfirmDelete(false);
    clearDraft();
  }

  async function run(operation: Operation, action: () => Promise<void>) {
    if (busyOrUnavailable) return;
    setBusy(operation);
    setFeedback(null);
    try {
      await action();
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Pengaturan AI gagal diproses.' });
    } finally {
      setBusy(null);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedModel || confirmDelete) return;
    void run(unlocking ? 'unlock' : 'save', async () => {
      if (savingKey) {
        if (passphrase !== confirmation) throw new Error('Ulangi kata sandi yang sama.');
        await saveBrowserAiKey(uid, providerId, apiKey, passphrase);
      } else if (unlocking) {
        await unlockBrowserAiKey(uid, providerId, passphrase);
      }
      clearDraft();
      const next = { provider: providerId, model: selectedModel };
      saveAiSettings(uid, next);
      onSaved(next);
      onClose();
    });
  }

  function handleTest() {
    if (!selectedModel) return;
    void run('test', async () => {
      const result = await testAiConnection({
        provider: providerId,
        model: selectedModel,
        apiKey: savingKey ? apiKey : undefined,
      }, uid);
      setFeedback({ type: 'success', text: `${result.message} · ${result.latencyMs} ms` });
    });
  }

  function handleDelete() {
    void run('delete', async () => {
      await removeBrowserAiKey(uid, providerId);
      clearDraft();
      setConfirmDelete(false);
      setStatus('missing');
      setFeedback({ type: 'success', text: `API key ${provider.label} telah dihapus dari akun ini.` });
    });
  }

  const submitLabel = busy === 'save' ? 'Menyimpan…' : busy === 'unlock' ? 'Membuka kunci…'
    : savingKey ? 'Simpan API Key' : unlocking ? 'Buka Kunci' : 'Simpan Model';

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 backdrop-blur-xs sm:items-center sm:p-4 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="browser-ai-title"
      onClick={busy ? undefined : onClose}
    >
      <div
        className="flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-3xl border border-[#E2E8DF] bg-white pb-safe sm:max-w-lg sm:rounded-xl"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between border-b border-[#E2E8DF] px-6 py-4">
          <div>
            <h2 id="browser-ai-title" className="font-display text-base font-bold text-[#18221B]">Pengaturan AI</h2>
            <p className="mt-1 text-xs text-[#526357]">Pilih provider dan model untuk pindai nota dan audit BEP.</p>
          </div>
          <button type="button" aria-label="Tutup pengaturan" onClick={onClose} disabled={busy !== null}
            className="-mr-2 flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg text-[#526357] hover:bg-[#F1F5F0]">
            <X className="h-4 w-4" />
          </button>
        </header>

        <form onSubmit={handleSubmit} className="space-y-4 overflow-y-auto p-6" autoComplete="off">
          <label htmlFor="browser-ai-provider" className="block space-y-1.5 text-xs font-semibold text-[#18221B]">
            Provider AI
            <select id="browser-ai-provider" className={fieldClass} value={providerId} disabled={busy !== null}
              onChange={(event) => changeProvider(event.target.value)}>
              {AI_PROVIDERS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </label>
          <div className="rounded-lg border border-[#E2E8DF] bg-[#F8FAF7] px-3 py-2.5 text-xs text-[#526357]" aria-live="polite">
            {status === 'loading' && <span>Memuat status API key…</span>}
            {status === 'missing' && <span>API key belum tersimpan.</span>}
            {status === 'locked' && <span>API key tersimpan di akun ini. Masukkan kata sandi untuk membukanya.</span>}
            {status === 'unlocked' && <span>API key terbuka dan siap digunakan di halaman ini.</span>}
            {status === 'error' && (
              <span role="alert">
                Status API key gagal dimuat.{' '}
                <button type="button" className="font-semibold underline" onClick={() => setRetry((value) => value + 1)}>Coba lagi</button>
              </span>
            )}
          </div>

          <fieldset disabled={busyOrUnavailable || confirmDelete} className="min-w-0 space-y-3 text-xs text-[#18221B]">
            {savingKey && (
              <>
                <label className="block space-y-1.5 font-semibold" htmlFor="browser-ai-key">
                  API key {provider.label}
                  <input id="browser-ai-key" type="password" value={apiKey} required maxLength={MAX_AI_KEY_LENGTH}
                    onChange={(event) => { setApiKey(event.target.value); setFeedback(null); }} autoCapitalize="none" spellCheck={false}
                    className={fieldClass} autoComplete="off" />
                </label>
                <a href={provider.keyUrl} target="_blank" rel="noopener noreferrer" className="inline-block font-medium text-[#1B5E3A] underline">
                  Kelola API key {provider.label}
                </a>
              </>
            )}

            {(savingKey || unlocking) && (
              <label className="block space-y-1.5 font-semibold" htmlFor="browser-ai-passphrase">
                {savingKey ? 'Buat kata sandi API key' : 'Kata sandi API key'}
                <input id="browser-ai-passphrase" type="password" value={passphrase} required
                  minLength={savingKey ? MIN_AI_PASSPHRASE_LENGTH : undefined} maxLength={MAX_AI_PASSPHRASE_LENGTH}
                  onChange={(event) => setPassphrase(event.target.value)} className={fieldClass}
                  autoComplete={savingKey ? 'new-password' : 'current-password'} />
              </label>
            )}

            {savingKey && (
              <>
                <label className="block space-y-1.5 font-semibold" htmlFor="browser-ai-passphrase-confirmation">
                  Ulangi kata sandi
                  <input id="browser-ai-passphrase-confirmation" type="password" value={confirmation} required
                    maxLength={MAX_AI_PASSPHRASE_LENGTH} onChange={(event) => setConfirmation(event.target.value)}
                    className={fieldClass} autoComplete="new-password" />
                </label>
                <p className="text-[#526357]">
                  Gunakan kata sandi khusus, minimal {MIN_AI_PASSPHRASE_LENGTH} karakter. Gunakan kata sandi ini untuk membuka key setelah refresh atau di perangkat lain.
                </p>
              </>
            )}

            <label className="block space-y-1.5 font-semibold" htmlFor="browser-ai-model">
              Model AI
              <select id="browser-ai-model" className={fieldClass} value={preset ? model : CUSTOM_MODEL}
                onChange={(event) => {
                  setModel(event.target.value === CUSTOM_MODEL ? '' : event.target.value);
                  setFeedback(null);
                }}>
                {provider.models.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
                <option value={CUSTOM_MODEL}>ID model kustom</option>
              </select>
            </label>
            {preset && <p className="text-[#526357]">{preset.note}</p>}
            {!preset && (
              <label className="block space-y-1.5 font-semibold" htmlFor="browser-ai-custom-model">
                ID model kustom
                <input id="browser-ai-custom-model" value={model} required maxLength={120} className={fieldClass}
                  onChange={(event) => { setModel(event.target.value); setFeedback(null); }} placeholder={provider.defaultModel} />
              </label>
            )}
          </fieldset>

          {(status === 'locked' || status === 'unlocked') && (
            <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs font-semibold">
              {confirmDelete ? (
                <>
                  <span className="text-[#991B1B]">Hapus API key tersimpan dari akun ini?</span>
                  <button type="button" className="text-[#991B1B] underline" onClick={handleDelete} disabled={busy !== null}>
                    {busy === 'delete' ? 'Menghapus…' : 'Ya, hapus'}
                  </button>
                  <button type="button" className="text-[#526357] underline" onClick={() => setConfirmDelete(false)} disabled={busy !== null}>Batal</button>
                </>
              ) : (
                <>
                  <button type="button" className="text-[#1B5E3A] underline" disabled={busy !== null}
                    onClick={() => { clearDraft(); setReplacing(!replacing); }}>
                    {replacing ? 'Batal mengganti key' : 'Ganti API key atau atur ulang kata sandi'}
                  </button>
                  {status === 'unlocked' && !replacing && (
                    <button type="button" className="text-[#1B5E3A] underline" disabled={busy !== null}
                      onClick={() => { clearDraft(); lockBrowserAiKey(providerId); setStatus('locked'); }}>
                      Kunci
                    </button>
                  )}
                  {!replacing && (
                    <button type="button" className="text-[#991B1B] underline" disabled={busy !== null}
                      onClick={() => setConfirmDelete(true)}>
                      Hapus key
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          {feedback && (
            <p role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`rounded-lg border px-3 py-2 text-xs ${feedback.type === 'error' ? 'border-[#FECACA] bg-[#FEF2F2] text-[#991B1B]' : 'border-[#CBE0D1] bg-[#EFF6F1] text-[#14532D]'}`}>
              {feedback.text}
            </p>
          )}

          <div className="flex flex-wrap justify-between gap-2 border-t border-[#E2E8DF] pt-3">
            <button type="button" onClick={handleTest}
              disabled={busyOrUnavailable || confirmDelete || !selectedModel || (savingKey ? !apiKey.trim() : status !== 'unlocked')}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#CBE0D1] bg-[#EFF6F1] px-3 py-2 text-xs font-semibold text-[#1B5E3A] disabled:opacity-60">
              {busy === 'test' ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
              {busy === 'test' ? 'Menguji…' : 'Tes Koneksi'}
            </button>
            <button type="submit" disabled={busyOrUnavailable || confirmDelete || !selectedModel}
              className="min-h-[40px] rounded-lg bg-[#1B5E3A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14472C] disabled:opacity-60">
              {submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
