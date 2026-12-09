import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { GoogleAuth } from 'google-auth-library';
import type { AiCredentialStatuses, AiProviderId } from '../src/lib/aiConfig.ts';
import { isAiProvider } from '../src/lib/aiConfig.ts';

const googleAuth = new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/datastore'] });
const NONCE_LENGTH = 12;
const TAG_LENGTH = 16;

interface CredentialDocument {
  name: string;
  fields?: {
    encryptedKey?: { bytesValue: string };
    updatedAt?: { timestampValue: string };
  };
}

export class AiCredentialError extends Error {
  readonly code: 'KEY_MISSING' | 'INVALID_KEY_FORMAT' | 'KEY_STORE_UNAVAILABLE';

  constructor(code: AiCredentialError['code']) {
    super(code);
    this.code = code;
  }
}

export function parseApiKey(value: unknown): string {
  const apiKey = typeof value === 'string' ? value.trim() : '';
  if (!/^[!-~]{8,512}$/.test(apiKey)) {
    throw new AiCredentialError('INVALID_KEY_FORMAT');
  }
  return apiKey;
}

export function createAiCredentialStore(projectId: string, databaseId: string) {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents`;

  function collectionPath(uid: string): string {
    return `/aiAccounts/${Buffer.from(uid).toString('base64url')}/credentials`;
  }

  function encryptionKey(): Buffer {
    const configured = process.env.AI_CREDENTIAL_ENCRYPTION_KEY?.trim() ?? '';
    const key = Buffer.from(configured, 'base64');
    if (key.length !== 32 || key.toString('base64') !== configured) {
      throw new AiCredentialError('KEY_STORE_UNAVAILABLE');
    }
    return key;
  }

  function credentialContext(uid: string, provider: AiProviderId): Buffer {
    return Buffer.from(JSON.stringify(['benihlab-ai-key-v1', uid, provider]));
  }

  async function request(path: string, method: 'GET' | 'PATCH' | 'DELETE', fields?: CredentialDocument['fields']) {
    try {
      if (!projectId || !databaseId) throw new Error('Missing Firestore configuration');
      const accessToken = await googleAuth.getAccessToken();
      if (!accessToken) throw new Error('Missing Firestore access token');
      return await fetch(`${baseUrl}${path}`, {
        method,
        headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
        body: fields ? JSON.stringify({ fields }) : undefined,
        signal: AbortSignal.timeout(10000),
      });
    } catch {
      throw new AiCredentialError('KEY_STORE_UNAVAILABLE');
    }
  }

  return {
    async list(uid: string): Promise<AiCredentialStatuses> {
      encryptionKey();
      const response = await request(`${collectionPath(uid)}?mask.fieldPaths=updatedAt&pageSize=10`, 'GET');
      if (!response.ok) throw new AiCredentialError('KEY_STORE_UNAVAILABLE');
      const { documents = [] } = (await response.json()) as { documents?: CredentialDocument[] };
      const credentials: AiCredentialStatuses = {};
      for (const document of documents) {
        const provider = document.name.split('/').pop();
        const updatedAt = document.fields?.updatedAt?.timestampValue;
        if (isAiProvider(provider) && updatedAt) credentials[provider] = updatedAt;
      }
      return credentials;
    },

    async save(uid: string, provider: AiProviderId, apiKey: string): Promise<string> {
      const nonce = randomBytes(NONCE_LENGTH);
      const cipher = createCipheriv('aes-256-gcm', encryptionKey(), nonce);
      cipher.setAAD(credentialContext(uid, provider));
      const ciphertext = Buffer.concat([cipher.update(apiKey, 'utf8'), cipher.final()]);
      const encryptedKey = Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]).toString('base64');
      const updatedAt = new Date().toISOString();
      const response = await request(`${collectionPath(uid)}/${provider}`, 'PATCH', {
        encryptedKey: { bytesValue: encryptedKey },
        updatedAt: { timestampValue: updatedAt },
      });
      if (!response.ok) throw new AiCredentialError('KEY_STORE_UNAVAILABLE');
      return updatedAt;
    },

    async remove(uid: string, provider: AiProviderId): Promise<void> {
      const response = await request(`${collectionPath(uid)}/${provider}`, 'DELETE');
      if (!response.ok && response.status !== 404) throw new AiCredentialError('KEY_STORE_UNAVAILABLE');
    },

    async get(uid: string, provider: AiProviderId): Promise<string> {
      const key = encryptionKey();
      const response = await request(`${collectionPath(uid)}/${provider}`, 'GET');
      if (response.status === 404) throw new AiCredentialError('KEY_MISSING');
      if (!response.ok) throw new AiCredentialError('KEY_STORE_UNAVAILABLE');

      try {
        const document = (await response.json()) as CredentialDocument;
        const encrypted = Buffer.from(document.fields?.encryptedKey?.bytesValue ?? '', 'base64');
        const nonce = encrypted.subarray(0, NONCE_LENGTH);
        const tag = encrypted.subarray(NONCE_LENGTH, NONCE_LENGTH + TAG_LENGTH);
        const ciphertext = encrypted.subarray(NONCE_LENGTH + TAG_LENGTH);
        const decipher = createDecipheriv('aes-256-gcm', key, nonce, { authTagLength: TAG_LENGTH });
        decipher.setAAD(credentialContext(uid, provider));
        decipher.setAuthTag(tag);
        return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
      } catch {
        throw new AiCredentialError('KEY_STORE_UNAVAILABLE');
      }
    },
  };
}
