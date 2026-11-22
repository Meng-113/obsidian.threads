import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { root, files, hash, write } from './lib.mjs';
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'dist/manifest.json')));
const output = path.join(root, 'dist/site');
const actual = files(output).map(file => path.relative(output, file).replaceAll('\\', '/')).sort();
assert.deepEqual(actual, manifest.map(file => file.path).sort(), 'Output differs from manifest');
for (const file of manifest) {
  assert(/^(index\.html|(?:assets|category|item|product|image)\/[A-Za-z0-9_&./-]+)$/.test(file.path), `Unsafe path: ${file.path}`);
  assert(!file.path.split('/').some(part => part === '..' || part.startsWith('.')), `Unsafe path: ${file.path}`);
  assert(/\.(html|css|js|png|jpg|jpeg|svg|webp|avif|woff2)$/.test(file.path), `Unexpected file type: ${file.path}`);
  assert(!fs.lstatSync(path.join(output, file.path)).isSymbolicLink(), 'Symlink in output');
  assert.equal(hash(fs.readFileSync(path.join(output, file.path))), file.sha256, `Checksum mismatch: ${file.path}`);
}
fs.writeFileSync(path.join(root, 'dist/deploy-files.txt'), manifest.map(file => file.path + '\0').join(''));
write(path.join(root, 'dist/deploy-sha256.txt'), manifest.map(file => `${file.sha256}  ${file.path}`).join('\n') + '\n');
console.log(`Validated deployment allowlist: ${manifest.length} files, ${manifest.reduce((n, file) => n + file.bytes, 0)} bytes.`);
