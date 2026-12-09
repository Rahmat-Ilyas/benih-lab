import { deleteDoc, doc, getDocFromServer, setDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { decryptAiKey, encryptAiKey, isEncryptedAiKey, validateOpenRouterKey, type EncryptedAiKey } from './aiKeyEncryption';

let unlocked: { uid: string; apiKey: string; ciphertext: string } | null = null;

export function lockBrowserAiKey(): void {
  unlocked = null;
}

export function requireBrowserAiAccount(expectedUid?: string): string {
  const uid = auth.currentUser?.uid;
  if (!uid || (expectedUid && uid !== expectedUid)) throw new Error('Masuk kembali untuk mengatur atau menggunakan AI.');
  return uid;
}

function credentialDoc(uid: string) {
  return doc(db, 'aiBrowserCredentials', uid);
}

async function loadCredential(uid: string): Promise<EncryptedAiKey | null> {
  requireBrowserAiAccount(uid);
  const snapshot = await getDocFromServer(credentialDoc(uid));
  requireBrowserAiAccount(uid);
  if (!snapshot.exists()) return null;
  const credential: unknown = snapshot.data();
  if (!isEncryptedAiKey(credential)) throw new Error('Data API key tidak dapat dibaca. Simpan kembali API key Anda.');
  return credential;
}

export async function getBrowserAiKeyStatus(uid: string): Promise<'missing' | 'locked' | 'unlocked'> {
  const stored = await loadCredential(uid);
  if (unlocked?.uid === uid && unlocked.ciphertext === stored?.ciphertext) return 'unlocked';
  if (unlocked?.uid === uid) lockBrowserAiKey();
  return stored ? 'locked' : 'missing';
}

export async function saveBrowserAiKey(uid: string, value: string, passphrase: string): Promise<void> {
  requireBrowserAiAccount(uid);
  const apiKey = validateOpenRouterKey(value);
  const stored = await encryptAiKey(uid, apiKey, passphrase);
  requireBrowserAiAccount(uid);
  await setDoc(credentialDoc(uid), stored);
  requireBrowserAiAccount(uid);
  unlocked = { uid, apiKey, ciphertext: stored.ciphertext };
}

export async function unlockBrowserAiKey(uid: string, passphrase: string): Promise<void> {
  const stored = await loadCredential(uid);
  if (!stored) throw new Error('Tambahkan API key OpenRouter di Pengaturan AI.');
  const apiKey = await decryptAiKey(uid, stored, passphrase);
  requireBrowserAiAccount(uid);
  unlocked = { uid, apiKey, ciphertext: stored.ciphertext };
}

export async function removeBrowserAiKey(uid: string): Promise<void> {
  requireBrowserAiAccount(uid);
  await deleteDoc(credentialDoc(uid));
  if (unlocked?.uid === uid) lockBrowserAiKey();
}

export async function getUnlockedBrowserAiKey(uid: string): Promise<string> {
  const status = await getBrowserAiKeyStatus(uid);
  if (status === 'missing') throw new Error('Tambahkan API key OpenRouter di Pengaturan AI.');
  if (status === 'locked' || unlocked?.uid !== uid) {
    throw new Error('Buka Pengaturan AI dan masukkan kata sandi untuk membuka API key OpenRouter.');
  }
  return unlocked.apiKey;
}
