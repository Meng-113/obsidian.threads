import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir } from 'node:fs/promises';
import { dirname, extname, join, resolve } from 'node:path';

const types = {
  '.html': /^text\/html\b/i,
  '.css': /^text\/css\b/i,
  '.js': /^(?:application|text)\/javascript\b/i,
  '.png': /^image\/png\b/i,
  '.jpg': /^image\/jpeg\b/i,
  '.jpeg': /^image\/jpeg\b/i,
  '.webp': /^image\/webp\b/i,
  '.svg': /^image\/svg\+xml\b/i,
  '.ico': /^image\/(?:x-icon|vnd\.microsoft\.icon)\b/i
};

async function filesIn(root, folder, predicate) {
  const entries = await readdir(join(root, folder), { withFileTypes: true });
  return entries.filter(entry => entry.isFile() && predicate(entry.name)).map(entry => folder + '/' + entry.name);
}

function references(file, content) {
  if (file.endsWith('.html')) {
    return [...content.matchAll(/\b(?:href|src)="([^"]*)"|http-equiv="refresh" content="\d+;\s*url=([^"]+)"/gi)]
      .map(match => (match[1] ?? match[2]).replaceAll('&amp;', '&'));
  }
  if (file.endsWith('.css')) {
    return [...content.matchAll(/url\(\s*(?:"([^"]+)"|'([^']+)'|([^\s)"']+))\s*\)/g)]
      .map(match => match[1] ?? match[2] ?? match[3]);
  }
  return [...content.matchAll(/^import\b[^\n]*?\bfrom\s+['"]([^'"]+)['"];?\s*$/gm)]
    .map(match => match[1]);
}

async function inventory(root) {
  const folders = ['category', 'item', 'product'];
  const pages = (await Promise.all(folders.map(folder => filesIn(root, folder, name => name.endsWith('.html'))))).flat();
  const files = ['index.html', ...pages,
    ...await filesIn(root, 'assets/css', name => name.endsWith('.css')),
    ...await filesIn(root, 'assets/js', name => name.endsWith('.js'))];
  const knownFiles = new Set(files);
  const publicImages = new Set(await filesIn(root, 'image', name => Boolean(types[extname(name)]) && !/\.(html|css|js)$/.test(name)));
  const usedImages = new Set();
  const origin = 'https://site.test';

  for (const required of ['assets/css/home.css', 'assets/css/storefront.css', 'assets/css/luxury.css',
    'assets/css/footer.css', 'assets/js/home.js', 'assets/js/storefront.js']) {
    assert(knownFiles.has(required), 'Missing required file: ' + required);
  }

  for (const file of files) {
    const content = await readFile(join(root, file), 'utf8');
    if (file.endsWith('.js')) {
      const check = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: content, encoding: 'utf8' });
      assert.equal(check.status, 0, file + '\n' + check.stderr);
    }
    const pageUrl = new URL('/preview/' + file, origin);
    for (const reference of references(file, content)) {
      assert(!/^(?:file:|[A-Za-z]:[\\/]|https?:\/\/(?:localhost|127\.0\.0\.1)(?:[/:]|$))/i.test(reference),
        file + ': local-only URL ' + reference);
      const target = new URL(reference, pageUrl);
      if (target.origin !== origin) continue;
      assert(target.pathname.startsWith('/preview/'), file + ': URL leaves the site: ' + reference);
      const relative = decodeURIComponent(target.pathname.slice('/preview/'.length)) || 'index.html';
      assert(knownFiles.has(relative) || publicImages.has(relative), file + ': missing file or incorrect case: ' + relative);
      if (publicImages.has(relative)) usedImages.add(relative);
    }
  }
  return [...files, ...usedImages].sort();
}

async function stage(source, destination) {
  const files = await inventory(source);
  await mkdir(dirname(destination), { recursive: true });
  await mkdir(destination);
  for (const file of files) {
    const target = join(destination, file);
    await mkdir(dirname(target), { recursive: true });
    await copyFile(join(source, file), target);
  }
  console.log('Prepared ' + files.length + ' public files after checking paths, case, and JavaScript syntax.');
}

const hash = bytes => createHash('sha256').update(bytes).digest('hex');

async function verifyHttp(root, baseUrl) {
  const base = new URL(baseUrl);
  if (!base.pathname.endsWith('/')) base.pathname += '/';
  const files = await inventory(root);
  const routes = [...files, ''];
  const failures = [];
  for (let offset = 0; offset < routes.length; offset += 12) {
    await Promise.all(routes.slice(offset, offset + 12).map(async route => {
      const file = route || 'index.html';
      const url = new URL(route, base);
      try {
        const response = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: 'error' });
        assert.equal(response.status, 200, 'HTTP ' + response.status);
        assert.match(response.headers.get('content-type') || '', types[extname(file)], 'Incorrect Content-Type');
        const bytes = Buffer.from(await response.arrayBuffer());
        assert.equal(hash(bytes), hash(await readFile(join(root, file))), 'Response differs from the staged file');
      } catch (error) {
        failures.push(url.href + ': ' + error.message.split('\n')[0]);
      }
    }));
  }
  if (failures.length) {
    throw new Error(failures.length + ' public HTTP checks failed:\n' + failures.slice(0, 20).join('\n'));
  }
  console.log('Verified HTTP 200, Content-Type, and content for ' + routes.length + ' URLs at ' + base.href);
}

const [command, root, destination] = process.argv.slice(2);
try {
  assert(root && destination && (command === 'stage' || command === 'http'),
    'Usage: node scripts/verify-site.mjs stage <source> <new-directory> | http <site-directory> <base-url>');
  if (command === 'stage') await stage(resolve(root), resolve(destination));
  else await verifyHttp(resolve(root), destination);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
