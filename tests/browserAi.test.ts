import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decryptAiKey, encryptAiKey, isEncryptedAiKey } from '../src/lib/aiKeyEncryption.ts';
import { requestBrowserAi } from '../src/lib/browserAiProvider.ts';
import { parseAuditTaskResult, parseReceiptTaskResult, prepareAuditTask, prepareReceiptTask } from '../src/lib/aiTasks.ts';

const fixtureKey = 'sk-or-v1-fixture-key-for-tests';
const passphrase = 'kebun sungai langit ladang';

test('browser key survives serialization and can only be unlocked with the correct passphrase and account', async () => {
  const uid = 'test-account';
  const encrypted = await encryptAiKey(uid, 'openrouter', fixtureKey, passphrase);
  assert.deepEqual(Object.keys(encrypted).sort(), ['ciphertext', 'iv', 'salt', 'version']);
  const stored = JSON.stringify(encrypted);
  assert.equal(stored.includes(fixtureKey), false);
  assert.equal(stored.includes(passphrase), false);
  const fromFirestore: unknown = JSON.parse(stored);
  assert.ok(isEncryptedAiKey(fromFirestore));
  assert.equal(await decryptAiKey(uid, 'openrouter', fromFirestore, passphrase), fixtureKey);
  await assert.rejects(decryptAiKey(uid, 'openrouter', fromFirestore, 'kata sandi keliru'), /Kata sandi salah/);
  await assert.rejects(decryptAiKey('another-account', 'openrouter', fromFirestore, passphrase), /Kata sandi salah/);

  const differentStart = fromFirestore.ciphertext.startsWith('A') ? 'B' : 'A';
  const tampered = { ...fromFirestore, ciphertext: differentStart + fromFirestore.ciphertext.slice(1) };
  await assert.rejects(decryptAiKey(uid, 'openrouter', tampered, passphrase), /Kata sandi salah/);

  const newPassphrase = 'Benih123';
  const replacement = await encryptAiKey(uid, 'openrouter', fixtureKey, newPassphrase);
  assert.equal(await decryptAiKey(uid, 'openrouter', replacement, newPassphrase), fixtureKey);
  assert.notEqual(replacement.ciphertext, encrypted.ciphertext);
  assert.notEqual(replacement.iv, encrypted.iv);
  assert.notEqual(replacement.salt, encrypted.salt);
  await assert.rejects(encryptAiKey(uid, 'openrouter', fixtureKey, 'Benih12'), /kata sandi khusus sepanjang 8/);
});

test('browser uses OpenRouter directly for receipt and audit tasks with the personal key only in the auth header', async (t) => {
  const model = 'openai/gpt-4o-mini';
  const receipt = prepareReceiptTask({
    imageBase64: 'Zml4dHVyZQ==',
    imageMimeType: 'image/jpeg',
    projectType: 'pertanian',
    defaultDate: '2026-12-09',
  });
  const audit = prepareAuditTask({ projectName: 'Kebun Uji', totalExpense: 25000 });
  let requests = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    assert.equal(init.credentials, 'omit');
    assert.equal(new Headers(init.headers).get('authorization'), `Bearer ${fixtureKey}`);
    const body = String(init.body);
    assert.ok(!body.includes(fixtureKey));
    assert.equal(JSON.parse(body).model, model);
    requests += 1;
    if (requests === 1) {
      assert.ok(body.includes('data:image/jpeg;base64,'));
      return Response.json({ choices: [{ message: { content: '{"transactions":[{"title":"Bibit","category":"bibit","unitPrice":25000,"quantity":1}]}' } }] });
    }
    if (requests === 2) {
      assert.ok(body.includes('25000') && body.includes('Kebun Uji'));
      return Response.json({ choices: [{ message: { content: '{"statusKesehatan":"sehat","temuanRab":[{"kategori":"Bibit","tingkat":"aman","catatan":"Sesuai anggaran."}]}' } }] });
    }
    return Response.json({ error: { message: `Invalid key ${fixtureKey}` } }, { status: 401 });
  });
  const common = { provider: 'openrouter' as const, model, apiKey: fixtureKey };
  const receiptJson = await requestBrowserAi({
    ...common, systemPrompt: receipt.instruction, userPrompt: receipt.userPrompt,
    imageBase64: receipt.imageBase64, imageMimeType: receipt.imageMimeType,
  });
  const transactions = parseReceiptTaskResult(receiptJson, receipt).transactions;
  assert.equal(transactions[0].amount, 25000);
  assert.equal(transactions[0].date, '2026-12-09');
  const auditJson = await requestBrowserAi({ ...common, systemPrompt: audit.systemInstruction, userPrompt: audit.userPrompt });
  assert.equal(parseAuditTaskResult(auditJson).temuanRab[0].tingkat, 'aman');
  await assert.rejects(requestBrowserAi({ ...common, userPrompt: 'OK', test: true }), (error: Error) =>
    /API key OpenRouter ditolak/.test(error.message) && !error.message.includes(fixtureKey),
  );
});

test('deployed OpenRouter ciphertext still unlocks and cannot be moved to another provider', async () => {
  const previousVersion = {
    version: 1 as const,
    salt: 'T1wxKCMD0GjW20R2UYLgQw==',
    iv: 'KVlb1hF/C38sA3fA',
    ciphertext: '8eHhPaNVsp+dswxqkaUBbMXLlct+jO2NBV46MoepG0Fpa+kebRaygoA85vqPeQ==',
  };
  assert.equal(await decryptAiKey('test-account', 'openrouter', previousVersion, passphrase), fixtureKey);
  await assert.rejects(decryptAiKey('test-account', 'openai', previousVersion, passphrase), /Kata sandi salah/);
  const geminiKey = await encryptAiKey('test-account', 'gemini', 'gemini-fixture-key', passphrase);
  assert.equal(await decryptAiKey('test-account', 'gemini', geminiKey, passphrase), 'gemini-fixture-key');
  await assert.rejects(decryptAiKey('test-account', 'deepseek', geminiKey, passphrase), /Kata sandi salah/);
});

test('each direct provider gets its own endpoint, authentication header, and request format', async (t) => {
  const cases = [
    { provider: 'gemini', model: 'gemini-3.1-flash-lite', host: 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-lite:generateContent' },
    { provider: 'openai', model: 'gpt-4o-mini', host: 'https://api.openai.com/v1/chat/completions' },
    { provider: 'openrouter', model: 'openai/gpt-4o-mini', host: 'https://openrouter.ai/api/v1/chat/completions' },
    { provider: 'groq', model: 'qwen/qwen3.8-27b', host: 'https://api.groq.com/openai/v1/chat/completions' },
    { provider: 'mistral', model: 'mistral-small-latest', host: 'https://api.mistral.ai/v1/chat/completions' },
    { provider: 'deepseek', model: 'deepseek-flash', host: 'https://api.deepseek.com/chat/completions' },
  ] as const;
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    const { provider, model, host } = cases[calls++];
    assert.equal(url, host);
    const key = provider === 'openrouter' ? fixtureKey : `fixture-key-${provider}`;
    const headers = new Headers(init.headers);
    assert.equal(init.redirect, 'error');
    assert.equal(init.credentials, 'omit');
    assert.ok(!String(init.body).includes(key));
    const body = JSON.parse(String(init.body));
    if (provider === 'gemini') {
      assert.equal(headers.get('x-goog-api-key'), key);
      assert.equal(headers.get('authorization'), null);
      assert.equal(body.generationConfig.responseMimeType, 'application/json');
      assert.deepEqual(body.contents[0].parts[1], { inlineData: { mimeType: 'image/jpeg', data: 'Zml4dHVyZQ==' } });
      return Response.json({ candidates: [{ content: { parts: [{ text: 'private thought', thought: true }, { text: '{}' }] } }] });
    }
    assert.equal(headers.get('authorization'), `Bearer ${key}`);
    assert.equal(headers.get('x-goog-api-key'), null);
    assert.equal(body.model, model);
    assert.equal(body.response_format.type, 'json_object');
    assert.equal(body.messages[1].content[1].image_url.url, 'data:image/jpeg;base64,Zml4dHVyZQ==');
    return Response.json({ choices: [{ message: { content: [{ type: 'text', text: '{}' }] } }] });
  });

  for (const { provider, model } of cases) {
    const apiKey = provider === 'openrouter' ? fixtureKey : `fixture-key-${provider}`;
    const result = await requestBrowserAi({
      provider, model, apiKey, systemPrompt: 'Return JSON', userPrompt: 'Baca foto nota',
      imageBase64: 'Zml4dHVyZQ==', imageMimeType: 'image/jpeg',
    });
    assert.equal(result, '{}');
  }
  assert.equal(calls, cases.length);

  await assert.rejects(requestBrowserAi({
    provider: 'deepseek', model: 'deepseek-v4-pro', apiKey: 'fixture-key-deepseek', userPrompt: 'Baca foto nota',
    imageBase64: 'Zml4dHVyZQ==', imageMimeType: 'image/jpeg',
  }), /pilih model DeepSeek Flash/);
  assert.equal(calls, cases.length);
});
