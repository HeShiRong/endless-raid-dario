import { api } from './api.js';

const common = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path.startsWith('/api/')) {
      try {
        return await api(request, env.DB);
      } catch (error) {
        console.error('raid', path, error.name, String(error.message).split('\n')[0].slice(0, 160));
        return Response.json(
          { error: 'retry' },
          { status: 503, headers: { ...common, 'Cache-Control': 'no-store', 'Retry-After': '2' } },
        );
      }
    }
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405 });
    const name = path === '/' ? '/index.html' : path;
    const file = Object.hasOwn(assets, name) ? assets[name] : null;
    if (!file) return new Response('Not found', { status: 404 });
    const [type, content, etag] = file;
    const headers = {
      ...common,
      'Content-Type': type,
      ETag: etag,
      'Cache-Control':
        name.startsWith('/art/') || name.startsWith('/font/') ? 'public, max-age=86400' : 'no-cache',
    };
    if (name === '/index.html')
      headers['Content-Security-Policy'] =
        "default-src 'self'; base-uri 'none'; object-src 'none'; style-src 'self' 'unsafe-inline'; form-action 'self'";
    if (request.headers.get('If-None-Match') === etag) return new Response(null, { status: 304, headers });
    let data = null;
    if (request.method !== 'HEAD') {
      if (Uint8Array.fromBase64) data = Uint8Array.fromBase64(content);
      else {
        const decoded = atob(content);
        data = new Uint8Array(decoded.length);
        for (let i = 0; i < data.length; i++) data[i] = decoded.charCodeAt(i);
      }
    }
    return new Response(data, { headers });
  },
};
