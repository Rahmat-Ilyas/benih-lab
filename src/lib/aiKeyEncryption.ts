import { getProviderDefinition, type AiProviderId } from './aiConfig.ts';

export interface EncryptedAiKey {
  version: 1;
  salt: string;
  iv: string;
  ciphertext: string;
}

export const MIN_AI_PASSPHRASE_LENGTH = 12;
export const MAX_AI_PASSPHRASE_LENGTH = 256;
export const MAX_AI_KEY_LENGTH = 512;
const encoder = new TextEncoder();

function encodeBase64(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes));
}

function decodeBase64(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}

function isBase64(value: unknown, min: number, max: number): value is string {
  return typeof value === 'string' && value.length >= min && value.length <= max &&
    value.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(value);
}

export function isEncryptedAiKey(value: unknown): value is EncryptedAiKey {
  if (!value || typeof value !== 'object') return false;
  const { version, salt, iv, ciphertext } = value as Partial<EncryptedAiKey>;
  return version === 1 && typeof salt === 'string' && /^[A-Za-z0-9+/]{22}==$/.test(salt) &&
    typeof iv === 'string' && /^[A-Za-z0-9+/]{16}$/.test(iv) && isBase64(ciphertext, 32, 704);
}

export function validateBrowserAiKey(provider: AiProviderId, value: string): string {
  const apiKey = value.trim();
  if (apiKey.length < 8 || apiKey.length > MAX_AI_KEY_LENGTH || !/^[!-~]+$/.test(apiKey)) {
    throw new Error(`Masukkan API key ${getProviderDefinition(provider).label} yang lengkap.`);
  }
  if (provider === 'openrouter' && !/^sk-or-[A-Za-z0-9_-]+$/.test(apiKey)) {
    throw new Error('API key OpenRouter dimulai dengan sk-or-.');
  }
  return apiKey;
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, usage: 'encrypt' | 'decrypt') {
  const keyMaterial = await crypto.subtle.importKey('raw', encoder.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: 600_000, hash: 'SHA-256' },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage],
  );
}

function encryptionParams(uid: string, provider: AiProviderId, iv: Uint8Array<ArrayBuffer>): AesGcmParams {
  // Existing OpenRouter keys were encrypted with this exact context.
  const purpose = provider === 'openrouter' ? 'benihlab-openrouter-v1' : `benihlab-${provider}-v1`;
  return { name: 'AES-GCM', iv, tagLength: 128, additionalData: encoder.encode(JSON.stringify([purpose, uid])) };
}

export async function encryptAiKey(uid: string, provider: AiProviderId, value: string, passphrase: string): Promise<EncryptedAiKey> {
  const apiKey = validateBrowserAiKey(provider, value);
  if (passphrase.trim().length < MIN_AI_PASSPHRASE_LENGTH || passphrase.length > MAX_AI_PASSPHRASE_LENGTH) {
    throw new Error(`Gunakan kata sandi khusus sepanjang ${MIN_AI_PASSPHRASE_LENGTH} hingga ${MAX_AI_PASSPHRASE_LENGTH} karakter.`);
  }
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt, 'encrypt');
  const encrypted = await crypto.subtle.encrypt(encryptionParams(uid, provider, iv), key, encoder.encode(apiKey));
  return { version: 1, salt: encodeBase64(salt), iv: encodeBase64(iv), ciphertext: encodeBase64(new Uint8Array(encrypted)) };
}

export async function decryptAiKey(uid: string, provider: AiProviderId, encrypted: EncryptedAiKey, passphrase: string): Promise<string> {
  if (!isEncryptedAiKey(encrypted)) throw new Error('Data API key tidak dapat dibaca. Simpan kembali API key Anda.');
  if (!passphrase.length || passphrase.length > MAX_AI_PASSPHRASE_LENGTH) throw new Error('Masukkan kata sandi API key Anda.');
  try {
    const key = await deriveKey(passphrase, decodeBase64(encrypted.salt), 'decrypt');
    const decrypted = await crypto.subtle.decrypt(
      encryptionParams(uid, provider, decodeBase64(encrypted.iv)), key, decodeBase64(encrypted.ciphertext),
    );
    return validateBrowserAiKey(provider, new TextDecoder().decode(decrypted));
  } catch {
    throw new Error('Kata sandi salah atau data API key rusak.');
  }
}
