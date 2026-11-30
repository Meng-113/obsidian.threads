// Optional read-only network check; CDN results depend on location and rate limits.
import fs from 'node:fs';
import path from 'node:path';
import { root, write } from './lib.mjs';
const references = JSON.parse(fs.readFileSync(path.join(root, 'dist/audit/external-resources.json')));
const urls = Object.keys(references).filter(url => /\.(jpg|png|svg|webp)(\?|$)|fonts\.googleapis\.com\/css|cdn\.jsdelivr/.test(url));
const results = [];
let next = 0;
await Promise.all(Array.from({ length: 8 }, async () => {
  while (next < urls.length) {
    const url = urls[next++];
    try {
      const response = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(10000) });
      results.push({ url, status: response.status, bytes: response.headers.get('content-length'), type: response.headers.get('content-type') });
    } catch (error) { results.push({ url, error: error.cause?.code || error.message }); }
  }
}));
const live = [];
for (const route of ['', 'category/clothing.html', 'category/shoes.html', 'category/accessories.html', 'product/canvas_sneaker.html', 'assets/css/theme.css', 'assets/js/storefront.js']) {
  const url = 'http://139.180.153.97:81/' + route;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    const body = await response.text();
    live.push({ url, status: response.status, bytes: Buffer.byteLength(body), type: response.headers.get('content-type') });
  } catch (error) { live.push({ url, error: error.cause?.code || error.message }); }
}
const report = { date: '2026-11-23', note: 'HEAD checks; a CDN refusal or timeout does not prove an image is missing for normal browser visitors. Public server checks inspect the existing deployed version, not this unpushed refactor.', checked: results.length, statuses: Object.fromEntries([...Map.groupBy(results, result => result.status || result.error)].map(([status, values]) => [status, values.length])), live, results };
write(path.join(root, 'dist/audit/network-full.json'), report);
write(path.join(root, 'reports/network.json'), { ...report, results: undefined, failures: results.filter(result => result.status !== 200) });
console.log({ checked: report.checked, statuses: report.statuses, live });
