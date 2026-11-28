import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { config } from '../server/netlify.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const host = path.join(root, '.netlify-host');
const data = JSON.parse(await readFile(path.join(root, '.knowledge/index.json'), 'utf8'));
if (data.failures.length || data.services.length !== 15) throw new Error('Kho tài liệu chưa đầy đủ.');
data.chunks = data.chunks.filter(c => !c.evaluation && !c.pricing && !/07_Service_/.test(c.file) && !/sheet .*test_cases/i.test(c.locator));
delete data.testCases;
data.publicReference = JSON.parse(await readFile(path.join(root, 'assets/service-faq.json'), 'utf8'));
for (const dir of ['public', 'functions', 'runtime/server', 'runtime/assets']) await mkdir(path.join(host, dir), { recursive: true });
for (const name of ['gemini', 'knowledge', 'chat', 'worker', 'netlify']) {
  await copyFile(path.join(root, 'server', `${name}.mjs`), path.join(host, 'runtime/server', `${name}.mjs`));
}
await copyFile(path.join(root, 'assets/document-chat.mjs'), path.join(host, 'runtime/assets/document-chat.mjs'));
await writeFile(path.join(host, 'runtime/knowledge.json'), JSON.stringify(data));
await writeFile(path.join(host, 'functions/chat.mjs'), `import { Knowledge } from '../runtime/server/knowledge.mjs';
import { createNetlifyHandler } from '../runtime/server/netlify.mjs';
import data from '../runtime/knowledge.json' with { type: 'json' };
export const config = ${JSON.stringify(config)};
export default createNetlifyHandler(new Knowledge(data));
`);
await writeFile(path.join(host, 'package.json'), JSON.stringify({ name: 'gascolae-chat-backend', private: true, type: 'module', engines: { node: '>=22' } }, null, 2));
await writeFile(path.join(host, 'netlify.toml'), `[build]
  publish = "public"
[functions]
  directory = "functions"
  node_bundler = "esbuild"
`);
await writeFile(path.join(host, 'public/index.html'), '<!doctype html><html lang="vi"><meta charset="utf-8"><title>GASCOLAE Chat API</title><p>Máy chủ trợ lý GASCOLAE.</p></html>');
console.log(`Prepared private Netlify backend: ${data.services.length} services, ${data.documents.length} documents; default region (verify X-Chat-Region after deployment). No API key is included.`);
