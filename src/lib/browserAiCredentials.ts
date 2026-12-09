import { deleteDoc, doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { decryptAiKey, encryptAiKey, isEncryptedAiKey, validateBrowserAiKey, type EncryptedAiKey } from './aiKeyEncryption';
import { getProviderDefinition, type AiProviderId } from './aiConfig';

const unlocked = new Map<AiProviderId, { uid: string; apiKey: string; ciphertext: string }>();

export function lockBrowserAiKey(provider?: AiProviderId): void {
  if (provider) unlocked.delete(provider);
  else unlocked.clear();
}

export function requireBrowserAiAccount(expectedUid?: string): string {
  const uid = auth.currentUser?.uid;
  if (!uid || (expectedUid && uid !== expectedUid)) throw new Error('Masuk kembali untuk mengatur atau menggunakan AI.');
  return uid;
}

function credentialDoc(uid: string, provider: AiProviderId) {
  if (provider === 'openrouter') return doc(db, 'aiBrowserCredentials', uid);
  return doc(db, 'aiBrowserCredentials', uid, 'providers', provider);
}

async function loadCredential(uid: string, provider: AiProviderId): Promise<EncryptedAiKey | null> {
  requireBrowserAiAccount(uid);
  const snapshot = await getDocFromServer(credentialDoc(uid, provider));
  requireBrowserAiAccount(uid);
  if (!snapshot.exists()) return null;
  const credential: unknown = snapshot.data();
  if (!isEncryptedAiKey(credential)) throw new Error('Data API key tidak dapat dibaca. Simpan kembali API key Anda.');
  return credential;
}

export async function getBrowserAiKeyStatus(uid: string, provider: AiProviderId): Promise<'missing' | 'locked' | 'unlocked'> {
  const stored = await loadCredential(uid, provider);
  const entry = unlocked.get(provider);
  if (entry?.uid === uid && entry.ciphertext === stored?.ciphertext) return 'unlocked';
  if (entry?.uid === uid) lockBrowserAiKey(provider);
  return stored ? 'locked' : 'missing';
}

export async function saveBrowserAiKey(uid: string, provider: AiProviderId, value: string, passphrase: string): Promise<void> {
  requireBrowserAiAccount(uid);
  const apiKey = validateBrowserAiKey(provider, value);
  const stored = await encryptAiKey(uid, provider, apiKey, passphrase);
  requireBrowserAiAccount(uid);
  await setDoc(credentialDoc(uid, provider), stored);
  requireBrowserAiAccount(uid);
  unlocked.set(provider, { uid, apiKey, ciphertext: stored.ciphertext });
}

export async function unlockBrowserAiKey(uid: string, provider: AiProviderId, passphrase: string): Promise<void> {
  const stored = await loadCredential(uid, provider);
  if (!stored) throw new Error(`Tambahkan API key ${getProviderDefinition(provider).label} di Pengaturan AI.`);
  const apiKey = await decryptAiKey(uid, provider, stored, passphrase);
  requireBrowserAiAccount(uid);
  unlocked.set(provider, { uid, apiKey, ciphertext: stored.ciphertext });
}

export async function removeBrowserAiKey(uid: string, provider: AiProviderId): Promise<void> {
  requireBrowserAiAccount(uid);
  await deleteDoc(credentialDoc(uid, provider));
  if (unlocked.get(provider)?.uid === uid) lockBrowserAiKey(provider);
}

export async function getUnlockedBrowserAiKey(uid: string, provider: AiProviderId): Promise<string> {
  const status = await getBrowserAiKeyStatus(uid, provider);
  const label = getProviderDefinition(provider).label;
  if (status === 'missing') throw new Error(`Tambahkan API key ${label} di Pengaturan AI.`);
  const entry = unlocked.get(provider);
  if (status !== 'unlocked' || entry?.uid !== uid) {
    throw new Error(`Buka Pengaturan AI dan masukkan kata sandi untuk membuka API key ${label}.`);
  }
  return entry.apiKey;
}
