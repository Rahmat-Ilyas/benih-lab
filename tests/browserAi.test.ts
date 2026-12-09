import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decryptAiKey, encryptAiKey, isEncryptedAiKey } from '../src/lib/aiKeyEncryption.ts';
import { requestOpenRouter } from '../src/lib/openRouterBrowser.ts';
import { parseAuditTaskResult, parseReceiptTaskResult, prepareAuditTask, prepareReceiptTask } from '../src/lib/aiTasks.ts';

const fixtureKey = 'sk-or-v1-fixture-key-for-tests';
const passphrase = 'kebun sungai langit ladang';

test('browser key survives serialization and can only be unlocked with the correct passphrase and account', async () => {
  const uid = 'test-account';
  const encrypted = await encryptAiKey(uid, fixtureKey, passphrase);
  assert.deepEqual(Object.keys(encrypted).sort(), ['ciphertext', 'iv', 'salt', 'version']);
  const stored = JSON.stringify(encrypted);
  assert.equal(stored.includes(fixtureKey), false);
  assert.equal(stored.includes(passphrase), false);
  const fromFirestore: unknown = JSON.parse(stored);
  assert.ok(isEncryptedAiKey(fromFirestore));
  assert.equal(await decryptAiKey(uid, fromFirestore, passphrase), fixtureKey);
  await assert.rejects(decryptAiKey(uid, fromFirestore, 'kata sandi keliru'), /Kata sandi salah/);
  await assert.rejects(decryptAiKey('another-account', fromFirestore, passphrase), /Kata sandi salah/);

  const differentStart = fromFirestore.ciphertext.startsWith('A') ? 'B' : 'A';
  const tampered = { ...fromFirestore, ciphertext: differentStart + fromFirestore.ciphertext.slice(1) };
  await assert.rejects(decryptAiKey(uid, tampered, passphrase), /Kata sandi salah/);

  const replacement = await encryptAiKey(uid, fixtureKey, passphrase);
  assert.notEqual(replacement.ciphertext, encrypted.ciphertext);
  assert.notEqual(replacement.iv, encrypted.iv);
  assert.notEqual(replacement.salt, encrypted.salt);
  await assert.rejects(encryptAiKey(uid, fixtureKey, 'pendek'), /kata sandi khusus/);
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
  const common = { model, apiKey: fixtureKey };
  const receiptJson = await requestOpenRouter({
    ...common, systemPrompt: receipt.instruction, userPrompt: receipt.userPrompt,
    imageBase64: receipt.imageBase64, imageMimeType: receipt.imageMimeType,
  });
  const transactions = parseReceiptTaskResult(receiptJson, receipt).transactions;
  assert.equal(transactions[0].amount, 25000);
  assert.equal(transactions[0].date, '2026-12-09');
  const auditJson = await requestOpenRouter({ ...common, systemPrompt: audit.systemInstruction, userPrompt: audit.userPrompt });
  assert.equal(parseAuditTaskResult(auditJson).temuanRab[0].tingkat, 'aman');
  await assert.rejects(requestOpenRouter({ ...common, userPrompt: 'OK', test: true }), (error: Error) =>
    /API key OpenRouter ditolak/.test(error.message) && !error.message.includes(fixtureKey),
  );
});
