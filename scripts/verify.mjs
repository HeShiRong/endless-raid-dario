import worker from '../dist/server/index.js';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
const check = async (path, options = {}) =>
  worker.fetch(new Request('https://raid.test' + path, options), {});
for (const url of [
  '/',
  '/app.js',
  '/art/dario.webp',
  '/art/heroes.png',
  '/art/sakura.png',
  '/style.css',
  '/font/fusion-tw.woff2',
]) {
  const r = await check(url);
  assert.equal(r.status, 200, url);
  assert.deepEqual(
    Buffer.from(await r.arrayBuffer()),
    readFileSync('public' + (url === '/' ? '/index.html' : url)),
  );
}
assert.equal((await check('/api/guest', { method: 'POST' })).status, 404);
assert.equal(
  (await check('/api/join?tab=' + 'a'.repeat(32), { method: 'POST', headers: { 'X-Raid': '1' } })).status,
  401,
);
assert.equal((await check('/.openai/hosting.json')).status, 404);
console.log('Verified packaged assets and anonymous boundary');
