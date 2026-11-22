import fs from 'node:fs';
import path from 'node:path';
import { parseHTML } from 'linkedom';
import { root } from './lib.mjs';

export const products = JSON.parse(fs.readFileSync(path.join(root, 'src/data/products.json'), 'utf8'));
export const pages = JSON.parse(fs.readFileSync(path.join(root, 'src/data/pages.json'), 'utf8'));
export const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const cache = new Map();
function template(name) {
  if (!cache.has(name)) cache.set(name, fs.readFileSync(path.join(root, 'src/templates', name), 'utf8').trim());
  return cache.get(name);
}
export function render(source, fields) {
  return source.replace(/\{\{> ([\w/.-]+)\}\}/g, (_, name) => {
    let content = render(template(name), fields);
    if (name.startsWith('tabs/') && fields.route) content = content.replace(/<a href="([^"]+)"/g, (anchor, href) => {
      const target = new URL(href.replaceAll('&amp;', '&'), 'https://site.test/' + fields.route).pathname.slice(1);
      return anchor + (target === fields.route ? ' aria-current="page"' : '');
    });
    return content;
  })
    .replace(/\{\{(\w+)\}\}/g, (_, key) => {
      if (!(key in fields)) throw new Error(`Missing template field: ${key}`);
      return fields[key];
    });
}
export function renderProduct(product) {
  const gallery = render(template(product.gallery), Object.fromEntries(product.images.map((src, i) => ['image' + i, escape(src)])));
  const main = render(template(product.layout), {
    name: escape(product.name), price: escape(product.price), memberPrice: escape(product.memberPrice),
    gallery, sizes: product.sizes ? template(product.sizes) : ''
  });
  const document = parseHTML(render(template('product-page.html'), { title: escape(product.title), main })).document;
  document.querySelectorAll('.img-item img').forEach((image, index) => {
    image.setAttribute('decoding', 'async');
    if (index > 0) image.setAttribute('loading', 'lazy');
  });
  return document.toString();
}
export function renderCard(card, route) {
  const product = products[card.product];
  if (!product) throw new Error(`Unknown product: ${card.product}`);
  const presentation = card.presentation ? product.presentations?.[card.presentation] : {};
  if (!presentation) throw new Error(`Unknown presentation: ${card.product}/${card.presentation}`);
  const prefix = '../'.repeat(route.split('/').length - 1) || './';
  return render(template(card.template), {
    name: escape(product.name), price: escape(product.price), memberPrice: escape(product.memberPrice), image: escape(product.images[0]),
    ...Object.fromEntries(Object.entries(presentation).map(([key, value]) => [key, key === 'image' ? escape(value) : value])),
    url: escape(prefix + product.url)
  });
}
export function renderPage(page) {
  const fields = { title: escape(page.title), route: page.url };
  // Product selection and ordering are explicit data; category membership is never guessed from a filename.
  page.cards.forEach((card, i) => { fields['card' + i] = renderCard(card, page.url); });
  return render(fs.readFileSync(path.join(root, page.source), 'utf8'), fields);
}
