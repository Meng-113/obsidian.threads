import fs from 'node:fs';
import path from 'node:path';
import { root, files, write } from './lib.mjs';
import { products, pages, renderPage, renderProduct } from './render.mjs';

const output = path.join(root, 'dist/site');
// Clear only the generated website output.
if (path.resolve(output) !== path.join(root, 'dist', 'site')) throw new Error('Unsafe output path');
fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });
fs.cpSync(path.join(root, 'assets'), path.join(output, 'assets'), { recursive: true });
const compact = html => html.replace(/>\s+</g, '><').trim() + '\n';
for (const page of pages) write(path.join(output, page.url), compact(renderPage(page)));
for (const product of Object.values(products)) write(path.join(output, product.url), compact(renderProduct(product)));
// Copy only local images referenced by the generated website.
const markup = files(output).map(file => fs.readFileSync(file, 'utf8')).join('\n');
for (const image of files(path.join(root, 'image'))) {
  if (markup.includes(path.basename(image))) {
    const target = path.join(output, 'image', path.basename(image));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(image, target);
  }
}
const outputFiles = files(output);
const bytes = outputFiles.reduce((total, file) => total + fs.statSync(file).size, 0);
console.log(`Built ${Object.keys(products).length} product URLs and ${pages.length} other pages: ${outputFiles.length} files, ${bytes} bytes.`);
