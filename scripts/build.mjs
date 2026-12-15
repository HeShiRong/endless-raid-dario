import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync, cpSync } from 'node:fs';
import { extname } from 'node:path';
import { createHash } from 'node:crypto';
// Package the existing vanilla ES modules into a single Worker. No runtime filesystem or Node imports.
const assets = {};
const types = {
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain',
};
for (const file of readdirSync('public', { recursive: true }).sort()) {
  const type = types[extname(file)];
  if (!type) continue;
  const buf = readFileSync('public/' + file);
  const hash = createHash('sha256').update(buf).digest('hex').slice(0, 20);
  assets['/' + file] = [type, buf.toString('base64'), '"' + hash + '"'];
}
const files = [
  'public/names.js',
  'public/skills.js',
  'public/formation.js',
  'src/battle.js',
  'src/world.js',
  'src/api.js',
  'src/worker.js',
];
const worker = files
  .map((file) =>
    readFileSync(file, 'utf8')
      .replace(/^import\s+[^;]+;/gm, '')
      .replace(/^export (?!default)/gm, ''),
  )
  .join('\n');
mkdirSync('dist/server', { recursive: true });
const manifest = '.openai/hosting.json';
if (existsSync(manifest)) {
  cpSync(manifest, 'dist/' + manifest);
} else if (existsSync('dist/' + manifest)) {
  throw new Error('Stale Sites manifest in dist. Move dist aside before building a local copy.');
} else {
  console.log('Local build. To deploy with Sites, supply .openai/hosting.json.');
}
cpSync('drizzle', 'dist/drizzle', { recursive: true });
writeFileSync('dist/server/index.js', worker + '\nconst assets=' + JSON.stringify(assets) + ';\n');
console.log('Built', Object.keys(assets).length, 'assets');
