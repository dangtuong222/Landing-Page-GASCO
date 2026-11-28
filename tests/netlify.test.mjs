import test from 'node:test';
import assert from 'node:assert/strict';
import { Knowledge } from '../server/knowledge.mjs';
import { createNetlifyHandler, config } from '../server/netlify.mjs';

const knowledge = Knowledge.load('.knowledge/index.json');
const origin = 'https://dangtuong222.github.io';
const api = 'https://gascolae.example.net/api/';

test('Netlify uses one US region and keeps the existing API, CORS and private route protections', async () => {
  assert.deepEqual(config, { path: '/api/*', region: 'cmh' });
  const handler = createNetlifyHandler(knowledge);
  const context = { ip: '192.0.2.1', server: { region: 'us-east-2' } };
  const response = await handler(new Request(api + 'health', { headers: { origin } }), context);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('X-Chat-Region'), 'us-east-2');
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  assert.equal((await response.json()).documents, 170);
  const preflight = await handler(new Request(api + 'chat', { method: 'OPTIONS', headers: { origin,
    'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } }), context);
  assert.equal(preflight.status, 204);
  assert.equal((await handler(new Request('https://gascolae.example.net/runtime/knowledge.json'), context)).status, 404);
});

test('Netlify cannot bypass per-client limits using forged forwarding headers', async () => {
  const handler = createNetlifyHandler(knowledge, { rateLimit: 1, provider: async () => JSON.stringify({ answer: 'Bạn có thể nhận bản đồ và báo cáo.', sourceIds: [1] }) });
  const ask = (ip, forged) => handler(new Request(api + 'chat', { method: 'POST', headers: {
    origin, 'content-type': 'application/json', 'cf-connecting-ip': forged, 'x-forwarded-for': forged,
  }, body: JSON.stringify({ serviceId: 'S0300', message: 'Nhận sản phẩm bàn giao nào?' }) }), { ip });
  const first = await ask('192.0.2.1', 'fake-one');
  assert.equal(first.status, 200);
  assert.equal((await first.json()).mode, 'gemini');
  assert.equal((await ask('192.0.2.1', 'fake-two')).status, 429);
  assert.equal((await ask('192.0.2.2', 'fake-two')).status, 200);
});
