import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import { GoogleAuth } from 'google-auth-library';

interface StoredCredential {
  fields: {
    encryptedKey: { bytesValue: string };
    updatedAt: { timestampValue: string };
  };
}

test('AI routes use credentials scoped to the signed-in account and provider', async (t) => {
  const httpFetch = globalThis.fetch;
  const encryptionKey = process.env.AI_CREDENTIAL_ENCRYPTION_KEY;
  const nodeEnv = process.env.NODE_ENV;
  process.env.AI_CREDENTIAL_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  process.env.NODE_ENV = 'production';
  t.after(() => {
    if (encryptionKey === undefined) delete process.env.AI_CREDENTIAL_ENCRYPTION_KEY;
    else process.env.AI_CREDENTIAL_ENCRYPTION_KEY = encryptionKey;
    if (nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = nodeEnv;
  });

  const accountA = 'account-a';
  const accountB = 'account-b';
  const oldKey = 'test-fixture-first-key';
  const newKey = 'test-fixture-replacement-key';
  const rejectedKey = 'test-fixture-rejected-key';
  const otherKey = 'test-fixture-other-provider';
  const uidPath = (uid: string) => Buffer.from(uid).toString('base64url');
  const stored = new Map<string, StoredCredential>();
  const routed: Array<{ key: string | null; model: string | null }> = [];
  t.mock.method(GoogleAuth.prototype, 'getAccessToken', async () => 'test-service-identity');

  t.mock.method(globalThis, 'fetch', async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input.toString());
    const headers = new Headers(init?.headers);
    const method = init?.method ?? 'GET';
    if (url.hostname === 'identitytoolkit.googleapis.com') {
      const { idToken } = JSON.parse(String(init?.body));
      if (idToken !== accountA && idToken !== accountB) return new Response(null, { status: 401 });
      return Response.json({ users: [{ localId: idToken }] });
    }

    if (url.hostname === 'firestore.googleapis.com') {
      assert.equal(headers.get('authorization'), 'Bearer test-service-identity');
      const storagePath = url.pathname.split('/documents/')[1];
      if (method === 'PATCH') {
        const document = JSON.parse(String(init?.body)) as StoredCredential;
        stored.set(storagePath, document);
        return Response.json(document);
      }
      if (method === 'DELETE') {
        stored.delete(storagePath);
        return Response.json({});
      }
      if (storagePath.endsWith('/credentials')) {
        assert.equal(url.searchParams.get('mask.fieldPaths'), 'updatedAt');
        return Response.json({
          documents: [...stored.entries()]
            .filter(([path]) => path.startsWith(storagePath + '/'))
            .map(([name, document]) => ({ name, fields: { updatedAt: document.fields.updatedAt } })),
        });
      }
      const document = stored.get(storagePath);
      return document ? Response.json(document) : new Response(null, { status: 404 });
    }

    if (url.hostname === 'api.openai.com') {
      const key = headers.get('authorization')?.replace('Bearer ', '') ?? null;
      const { model } = JSON.parse(String(init?.body));
      routed.push({ key, model });
      if (key === rejectedKey) {
        return Response.json({ error: { message: `Incorrect API key: ${key}` } }, { status: 401 });
      }
      return Response.json({ choices: [{ message: { content: '{}' } }] });
    }
    if (url.hostname === 'generativelanguage.googleapis.com') {
      const model = url.pathname.split('/').pop()?.split(':')[0] ?? null;
      routed.push({ key: headers.get('x-goog-api-key'), model });
      return Response.json({ candidates: [{ content: { parts: [{ text: 'OK' }] } }] });
    }
    throw new Error(`Unexpected host in integration test: ${url.hostname}`);
  });

  const { createApp } = await import('../server.ts');
  const app = await createApp();
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const address = server.address();
  assert.ok(address && typeof address !== 'string');
  const port = address.port;

  function request(path: string, method: string, uid?: string, body?: object) {
    return httpFetch(`http://127.0.0.1:${port}/api/ai${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(uid ? { Authorization: `Bearer ${uid}` } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  const keyRoute = '/credentials/openai';
  const testConnection = '/test-connection';
  const openaiModel = { provider: 'openai', model: 'gpt-custom-fixture' };
  assert.equal((await request('/credentials', 'GET')).status, 401);
  assert.equal((await request(keyRoute, 'PUT', accountA, { apiKey: 'key with spaces' })).status, 400);
  assert.equal(stored.size, 0);

  const saved = await request(keyRoute, 'PUT', accountA, { apiKey: oldKey, uid: accountB });
  assert.equal(saved.status, 200);
  assert.equal(saved.headers.get('cache-control'), 'private, no-store');
  const savedData = await saved.json();
  assert.deepEqual(Object.keys(savedData).sort(), ['provider', 'updatedAt']);
  const accountAPath = `aiAccounts/${uidPath(accountA)}/credentials/openai`;
  const accountBPath = `aiAccounts/${uidPath(accountB)}/credentials/openai`;
  const credential = stored.get(accountAPath);
  assert.ok(credential);
  assert.equal(stored.has(accountBPath), false);
  assert.ok(!Buffer.from(credential.fields.encryptedKey.bytesValue, 'base64').includes(oldKey));

  const list = await request('/credentials', 'GET', accountA);
  assert.deepEqual(await list.json(), { credentials: { openai: savedData.updatedAt } });
  assert.deepEqual(await (await request('/credentials', 'GET', accountB)).json(), { credentials: {} });
  const missing = await request(testConnection, 'POST', accountB, openaiModel);
  assert.equal((await missing.json()).code, 'KEY_MISSING');
  assert.equal(routed.length, 0);

  stored.set(accountBPath, credential);
  assert.equal((await request(testConnection, 'POST', accountB, openaiModel)).status, 503);
  assert.equal(routed.length, 0);
  stored.delete(accountBPath);

  const draft = await request(testConnection, 'POST', accountA, { ...openaiModel, apiKey: rejectedKey });
  assert.equal(draft.status, 401);
  const draftResult = await draft.text();
  assert.ok(draftResult.includes('INVALID_KEY') && !draftResult.includes(rejectedKey));
  assert.equal(stored.get(accountAPath), credential);

  assert.equal((await request(testConnection, 'POST', accountA, openaiModel)).status, 200);
  assert.deepEqual(routed.at(-1), { key: oldKey, model: openaiModel.model });
  assert.equal((await request(keyRoute, 'PUT', accountA, { apiKey: newKey })).status, 200);
  assert.equal((await request('/credentials/gemini', 'PUT', accountA, { apiKey: otherKey })).status, 200);
  assert.equal((await request(testConnection, 'POST', accountA, { provider: 'gemini', model: 'models/gemini-custom' })).status, 200);
  assert.deepEqual(routed.at(-1), { key: otherKey, model: 'gemini-custom' });

  const receipt = await request('/parse-transactions', 'POST', accountA, { ...openaiModel, text: 'Beli bibit 20000' });
  assert.equal(receipt.status, 200);
  assert.deepEqual(routed.at(-1), { key: newKey, model: openaiModel.model });
  const audit = await request('/strategy-audit', 'POST', accountA, { ...openaiModel, projectName: 'Kebun A' });
  assert.equal(audit.status, 200);
  assert.deepEqual(routed.at(-1), { key: newKey, model: openaiModel.model });

  assert.equal((await request(keyRoute, 'DELETE', accountB)).status, 204);
  assert.equal(stored.has(accountAPath), true);
  assert.equal((await request(keyRoute, 'DELETE', accountA)).status, 204);
  assert.equal((await request('/parse-transactions', 'POST', accountA, { ...openaiModel, text: 'Beli bibit 20000', apiKey: oldKey })).status, 409);
  assert.equal((await request('/strategy-audit', 'POST', accountA, { ...openaiModel, projectName: 'Kebun A' })).status, 409);
  const remaining = await (await request('/credentials', 'GET', accountA)).json();
  assert.deepEqual(Object.keys(remaining.credentials), ['gemini']);
});
