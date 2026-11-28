import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../server/gemini.mjs';

test('temporary Gemini server failures retry under one shared deadline', async () => {
  let calls = 0;
  const signals = [];
  const answer = await generate({}, { apiKey: 'test-key', fetchImpl: async (url, options) => {
    signals.push(options.signal);
    if (++calls < 3) return Response.json({ error: { message: 'Temporary upstream error' } }, { status: 503 });
    return Response.json({ candidates: [{ content: { parts: [{ text: 'Đã kết nối.' }] } }] });
  } });
  assert.equal(answer, 'Đã kết nối.');
  assert.equal(calls, 3);
  assert.ok(signals.every(signal => signal === signals[0]));
});

test('region, authentication and quota errors are never retried; server retries are bounded', async () => {
  for (const [status, message, code, expectedCalls] of [[400, 'User location is not supported', 'GEMINI_REGION', 1],
    [401, 'Invalid key', 'GEMINI_AUTH', 1], [429, 'Quota exhausted', 'GEMINI_QUOTA', 1],
    [503, 'Temporary upstream secret', 'GEMINI_UNAVAILABLE', 3]]) {
    let calls = 0;
    await assert.rejects(generate({}, { apiKey: 'test-key', fetchImpl: async () => {
      calls++;
      return Response.json({ error: { message } }, { status });
    } }), error => error.code === code && !error.message.includes('upstream secret'));
    assert.equal(calls, expectedCalls);
  }
});
