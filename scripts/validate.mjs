import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { parseHTML } from 'linkedom';
import { root, files, write, hash } from './lib.mjs';
import { products, pages } from './render.mjs';

const output = path.join(root, 'dist/site');
const baseline = path.join(root, 'dist/baseline');
const routes = [...pages.map(page => page.url), ...Object.values(products).map(product => product.url)];
assert.equal(new Set(routes.map(route => route.toLowerCase())).size, routes.length, 'Duplicate or case-conflicting route');
for (const [id, product] of Object.entries(products)) {
  assert.equal(product.id, id);
  assert.equal(product.url, `product/${id}.html`);
  assert(product.name && /^\d+\.\d{2}$/.test(product.price), `Invalid product data: ${id}`);
  assert(product.images.length > 0, `No product photography: ${id}`);
}
const issues = [], references = new Map();
let localReferences = 0, comparisons = 0;
// Compare meaningful DOM, normalizing only HTML whitespace and equivalent relative URLs.
function canonical(node, route) {
  if (node.nodeType === 3) return node.textContent.replace(/\s+/g, ' ').trim() || null;
  if (node.nodeType !== 1) return null;
  const attrs = [...node.attributes].filter(({ name }) => !['loading', 'decoding'].includes(name)).map(({ name, value }) => {
    if (['href', 'src'].includes(name)) value = new URL(value, 'https://site.test/' + route).href;
    return [name, value];
  }).sort(([a], [b]) => a.localeCompare(b));
  const children = [];
  const icons = new Set();
  let text = '';
  const flush = () => { const value = text.replace(/\s+/g, ' ').trim(); if (value) children.push(value); text = ''; };
  for (const child of node.childNodes) {
    // Identical repeated favicon declarations have no separate visual meaning.
    if (node.localName === 'head' && child.localName === 'link' && child.getAttribute('rel') === 'icon') {
      if (icons.has(child.outerHTML)) continue;
      icons.add(child.outerHTML);
    }
    if (child.nodeType === 3) text += child.textContent;
    else { flush(); const value = canonical(child, route); if (value !== null) children.push(value); }
  }
  flush();
  return [node.localName, attrs, children];
}
for (const route of routes) {
  const html = fs.readFileSync(path.join(output, route), 'utf8');
  assert(!html.includes('{{'), `Unresolved placeholder: ${route}`);
  const document = parseHTML(html).document;
  if (!process.argv.includes('--skip-baseline') && fs.existsSync(path.join(baseline, route))) {
    const before = parseHTML(fs.readFileSync(path.join(baseline, route), 'utf8')).document;
    try { assert.deepEqual(canonical(document.documentElement, route), canonical(before.documentElement, route)); comparisons++; }
    catch (error) { issues.push({ route, problem: 'DOM differs from baseline', detail: error.message.slice(0, 1000) }); }
  }
  for (const node of document.querySelectorAll('[href], [src]')) {
    const value = node.getAttribute('src') || node.getAttribute('href');
    if (!value || /^(mailto:|tel:|data:|javascript:)/i.test(value)) continue;
    const url = new URL(value, 'https://site.test/' + route);
    if (url.origin !== 'https://site.test') {
      if (!references.has(url.href)) references.set(url.href, []);
      references.get(url.href).push(route);
      continue;
    }
    let target = decodeURIComponent(url.pathname).replace(/^\//, '');
    if (!target || target.endsWith('/')) target += 'index.html';
    localReferences++;
    if (!fs.existsSync(path.join(output, target))) issues.push({ route, problem: 'Missing local resource', target });
    else if (url.hash && target.endsWith('.html')) {
      const destination = parseHTML(fs.readFileSync(path.join(output, target), 'utf8')).document;
      if (!destination.getElementById(decodeURIComponent(url.hash.slice(1)))) issues.push({ route, problem: 'Missing anchor', target: target + url.hash });
    }
  }
}
// Validate CSS imports/images and ESM imports as well as document references.
for (const file of files(path.join(output, 'assets'))) {
  const text = fs.readFileSync(file, 'utf8');
  const matches = file.endsWith('.css') ? [...text.matchAll(/url\(['"]?([^)'"\s]+)['"]?\)/g)] : [...text.matchAll(/(?:from\s+|import\s*)['"](\.[^'"]+)['"]/g)];
  for (const [, reference] of matches) {
    if (/^(https?:|data:)/.test(reference)) continue;
    if (!fs.existsSync(path.resolve(path.dirname(file), reference))) issues.push({ file, problem: 'Missing asset dependency', reference });
  }
}
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dist/manifest.json')));
assert.equal(new Set(manifest.map(file => file.path)).size, manifest.length, 'Duplicate output paths');
assert(manifest.every(file => /^(index\.html|(?:assets|category|item|product|image)\/)/.test(file.path)), 'Unexpected deployment entry');
for (const entry of manifest) assert.equal(hash(fs.readFileSync(path.join(output, entry.path))), entry.sha256);
const report = { products: Object.keys(products).length, routes: routes.length, baselineComparisons: comparisons, localReferences, externalUrls: references.size, issues };
write(path.join(root, 'reports/validation.json'), report);
write(path.join(root, 'dist/audit/external-resources.json'), Object.fromEntries(references));
console.log({ ...report, issues: issues.length });
if (issues.length) console.log(issues.slice(0, 3));
if (issues.length) process.exitCode = 1;
