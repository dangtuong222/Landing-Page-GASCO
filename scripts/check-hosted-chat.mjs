import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { questions, assessResponse } from './qa-api-test-15-services.mjs';
const api = new URL(process.argv[2]);
assert.equal(api.protocol, 'https:');
assert.ok(api.pathname.endsWith('/api/'));
const origin = 'https://dangtuong222.github.io';
const report = { api: api.href, time: new Date().toISOString(), results: [] };
async function ask(serviceId, message, history = []) {
  const response = await fetch(new URL('chat', api), { method: 'POST', headers: { origin, 'content-type': 'application/json' },
    body: JSON.stringify({ serviceId, message, history }), signal: AbortSignal.timeout(55000) });
  const result = await response.json();
  report.results.push({ message, status: response.status, region: response.headers.get('x-chat-region'), ...result });
  assert.equal(response.headers.get('access-control-allow-origin'), origin);
  assert.equal(response.status, 200, `${serviceId}: ${result.code || response.status}`);
  assert.equal(result.serviceId, serviceId);
  return result;
}
try {
  const health = await fetch(new URL('health', api), { headers: { origin }, signal: AbortSignal.timeout(15000) });
  assert.equal(health.status, 200);
  report.health = await health.json();
  report.region = health.headers.get('x-chat-region');
  assert.equal(report.health.configured, true);
  assert.equal(report.health.documents, 170);
  const preflight = await fetch(new URL('chat', api), { method: 'OPTIONS', headers: { origin,
    'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } });
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), origin);
  for (const pathname of ['/.env', '/runtime/knowledge.json', '/runtime/server/chat.mjs']) {
    assert.equal((await fetch(new URL(pathname, api))).status, 404, pathname);
  }
  for (const [serviceId, message] of Object.entries(questions)) {
    const result = await ask(serviceId, message);
    assert.equal(assessResponse(200, result, serviceId, true).pass, true, `${serviceId}: ${result.providerIssue || result.mode}`);
    assert.doesNotMatch(result.answer, /\[\d+(?:\s*,\s*\d+)*\]|Theo hồ sơ|trích đoạn/i);
    console.log(`${serviceId}: PASS; Gemini; sources scoped; no visible citations`);
  }
  const previous = report.results.find(r => r.serviceId === 'S0300');
  const followUp = await ask('S0300', 'Nếu tôi có rừng 100 ha thì cần chuẩn bị gì trước khi bắt đầu?',
    [{ role: 'user', text: questions.S0300 }, { role: 'model', text: previous.answer }]);
  assert.equal(followUp.mode, 'gemini');
  const cross = await ask('S0300', 'Dịch vụ S0296 làm gì?');
  assert.equal(cross.handoff, true);
  assert.equal(cross.mode, 'guidance');
  const pricing = await ask('S0300', 'Báo giá gói Level 2');
  assert.equal(pricing.handoff, true);
  assert.match(pricing.answer, /Sales\/Finance/);
  report.pass = true;
  console.log(`PASS: 15 services, follow-up, routing, pricing, private paths and CORS; region=${report.region}`);
} finally {
  await mkdir('test-results', { recursive: true });
  await writeFile('test-results/hosted-smoke.json', JSON.stringify(report, null, 2));
}
