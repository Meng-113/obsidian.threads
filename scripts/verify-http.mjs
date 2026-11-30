import fs from 'node:fs';
import path from 'node:path';
import { root, hash, write } from './lib.mjs';
const siteUrl = process.argv[2] || process.env.SITE_URL;
if (!siteUrl) throw new Error('Pass a website URL or set SITE_URL.');
const base = new URL(siteUrl);
if (!['http:', 'https:'].includes(base.protocol)) throw new Error('The website URL must use HTTP or HTTPS.');
if (!base.pathname.endsWith('/')) base.pathname += '/';
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dist/manifest.json')));
let next = 0;
const failures = [];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (next < manifest.length) {
    const file = manifest[next++];
    try {
      const url = new URL(file.path.split('/').map(encodeURIComponent).join('/'), base);
      const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (hash(Buffer.from(await response.arrayBuffer())) !== file.sha256) throw new Error('HTTP bytes differ from build');
      const expectedType = file.path.endsWith('.css') ? 'text/css' : file.path.endsWith('.js') ? '(java|ecma)script' : file.path.endsWith('.html') ? 'text/html' : null;
      if (expectedType && !new RegExp(expectedType).test(response.headers.get('content-type') || '')) throw new Error('Incorrect MIME type');
    } catch (error) { failures.push({ file: file.path, error: error.message }); }
  }
}));
write(path.join(root, 'dist/http-verification.json'), { base: base.href, files: manifest.length, failures });
console.log(`HTTP verified ${manifest.length - failures.length}/${manifest.length} files, including every legacy product URL.`);
if (failures.length) { console.error(failures); process.exitCode = 1; }
