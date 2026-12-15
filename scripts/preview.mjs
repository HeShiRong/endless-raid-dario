// Local preview only. Everything except the HTTP and SQLite adapters is the production Worker.
import './build.mjs';
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import { database } from './memory-db.mjs';

const { default: worker } = await import('../dist/server/index.js');
const env = { DB: database() };
const port = Number(process.env.PORT || 3000);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Invalid PORT');
const host = '127.0.0.1:' + port;
const origin = 'http://' + host;
const server = createServer(async (req, res) => {
  try {
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== origin)) {
      res.writeHead(403).end();
      return;
    }
    // A single local test player. Ignore any account headers supplied by a browser.
    const headers = new Headers({ 'oai-authenticated-user-id': 'local-preview' });
    for (const key of ['content-type', 'content-length', 'x-raid', 'sec-fetch-site', 'if-none-match']) {
      if (req.headers[key]) headers.set(key, req.headers[key]);
    }
    const method = req.method;
    const request = new Request(origin + req.url, {
      method, headers,
      ...(method === 'POST' ? { body: Readable.toWeb(req), duplex: 'half' } : {}),
    });
    const path = new URL(request.url).pathname;
    if (path === '/signout-with-chatgpt' || path === '/signin-with-chatgpt') {
      res.writeHead(303, { Location: '/' }).end();
      return;
    }
    const response = await worker.fetch(request, env);
    const bytes = Buffer.from(await response.arrayBuffer());
    res.writeHead(response.status, Object.fromEntries(response.headers)).end(bytes);
  } catch (error) {
    console.error(error.message);
    res.writeHead(500).end();
  }
});
server.listen(port, '127.0.0.1', () => {
  console.log('Endless Raid · local preview with one simulated account and in-memory data');
  console.log(origin + '/');
});
