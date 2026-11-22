import fs from 'node:fs';
import path from 'node:path';
import { root, files, inventory, write } from './lib.mjs';

const site = path.join(root, 'dist/site');
const source = files(site).filter(file => /\.(html|css|js|json)$/.test(file)).map(file => fs.readFileSync(file, 'utf8')).join('\n');
const images = inventory(files(path.join(root, 'image')));
const groups = Map.groupBy(images, image => image.sha256);
const references = [...source.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(match => match[1]);
const report = {
  localImages: images,
  duplicates: [...groups.values()].filter(group => group.length > 1),
  unused: images.filter(image => !source.includes(image.path.split('/').at(-1))),
  over500KB: images.filter(image => image.bytes > 500000),
  repeatedExternalImages: [...Map.groupBy(references.filter(value => /https?:.*\.(jpg|png|webp)/.test(value)), value => value)].filter(([, values]) => values.length > 1).map(([url, values]) => ({ url, references: values.length })),
  decision: 'Keep referenced photography and icons. Seven verified unused local images were removed during cleanup; see reports/cleanup.json. External photography is audited separately and never replaced.'
};
write(path.join(root, 'dist/audit/assets-full.json'), report);
write(path.join(root, 'reports/assets.json'), { ...report, repeatedExternalImages: report.repeatedExternalImages.length });
console.log({ images: images.length, bytes: images.reduce((n, image) => n + image.bytes, 0), duplicates: report.duplicates.length, unused: report.unused.map(image => image.path), over500KB: report.over500KB.length });
