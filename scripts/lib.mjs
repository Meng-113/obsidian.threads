import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

export const root = path.resolve(import.meta.dirname, '..');
export function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const target = path.join(dir, entry.name);
    return entry.isDirectory() ? files(target) : [target];
  }).sort();
}
export const relative = file => path.relative(root, file).replaceAll('\\', '/');
export const hash = data => crypto.createHash('sha256').update(data).digest('hex');
export function write(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n');
}
export function inventory(list) {
  return list.map(file => {
    const bytes = fs.readFileSync(file);
    return { path: relative(file), bytes: bytes.length, sha256: hash(bytes) };
  });
}
