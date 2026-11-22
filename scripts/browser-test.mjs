import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium, expect } from '@playwright/test';
import { root, write, hash } from './lib.mjs';
import { pages, products } from './render.mjs';

const servers = [];
async function serve(directory, port) {
  const child = spawn(process.execPath, ['scripts/serve.mjs', directory, String(port)], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
  servers.push(child);
  await new Promise((resolve, reject) => {
    child.stdout.once('data', resolve);
    child.stderr.once('data', data => reject(new Error(data.toString())));
    child.once('error', reject);
  });
}
const report = { mode: 'Real Chromium; external photography and fonts replaced with deterministic fixtures for comparison. Bootstrap uses the original CDN script.', routes: 0, reloads: 0, screenshots: [], existingOverflow: [], checks: [], consoleErrors: [], badLocalResponses: [] };
let browser;
try {
  await serve('dist/site', 5512);
  const compare = fs.existsSync(path.join(root, 'dist/baseline'));
  if (compare) await serve('dist/baseline', 5513);
  const bootstrapFile = path.join(root, 'dist/test-assets/bootstrap.min.js');
  if (!fs.existsSync(bootstrapFile)) {
    const response = await fetch('https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/js/bootstrap.bundle.min.js');
    if (!response.ok) throw new Error(`Bootstrap fixture: ${response.status}`);
    write(bootstrapFile, await response.text());
  }
  // The Bootstrap stylesheet is also required to test the actual homepage layout.
  const bootstrapCss = path.join(root, 'dist/test-assets/bootstrap.min.css');
  if (!fs.existsSync(bootstrapCss)) {
    const response = await fetch('https://cdn.jsdelivr.net/npm/bootstrap@5.3.8/dist/css/bootstrap.min.css');
    if (!response.ok) throw new Error(`Bootstrap CSS fixture: ${response.status}`);
    write(bootstrapCss, await response.text());
  }
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  await context.route('**/*', async route => {
    const request = route.request(), url = request.url();
    if (url.startsWith('http://127.0.0.1:')) return route.continue();
    if (url.includes('bootstrap') && request.resourceType() === 'script') return route.fulfill({ contentType: 'text/javascript', body: fs.readFileSync(bootstrapFile) });
    if (url.includes('bootstrap') && request.resourceType() === 'stylesheet') return route.fulfill({ contentType: 'text/css', body: fs.readFileSync(bootstrapCss) });
    if (request.resourceType() === 'image') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="800" height="1000" fill="#bcbcbc"/></svg>' });
    if (request.resourceType() === 'stylesheet') return route.fulfill({ contentType: 'text/css', body: '' });
    return route.fulfill({ body: '' });
  });
  const page = await context.newPage();
  page.on('pageerror', error => report.consoleErrors.push(error.message));
  page.on('response', response => { if (response.url().startsWith('http://127.0.0.1:') && response.status() >= 400) report.badLocalResponses.push({ url: response.url(), status: response.status() }); });
  const go = async (route, port = 5512) => {
    const response = await page.goto(`http://127.0.0.1:${port}/${route}`, { waitUntil: 'networkidle' });
    expect(response.status()).toBe(200);
  };
  for (const route of [...pages.map(page => page.url), ...Object.values(products).map(product => product.url)]) {
    await go(route);
    report.routes++;
    const product = Object.values(products).find(product => product.url === route);
    if (product) {
      await expect(page.locator('.info-item h1')).toHaveText(product.name);
      await expect(page.locator('.info-item > p strong')).toHaveText(product.price);
      await expect(page.locator('.gallery-stage img')).toHaveAttribute('src', new URL(product.images[0], `http://127.0.0.1:5512/${route}`).href);
      if (product.images.length > 1) await expect(page.locator('.gallery-thumbs button')).toHaveCount(product.images.length);
    }
    const response = await page.reload({ waitUntil: 'domcontentloaded' });
    expect(response.status()).toBe(200);
    report.reloads++;
    if (report.routes % 25 === 0) console.log(`Checked ${report.routes} routes and refreshes`);
  }
  report.checks.push('All 137 legacy URLs navigate directly and refresh successfully; all 114 product names, prices and galleries verified.');
  await go('category/clothing.html');
  const filter = page.locator('.collection-tools input');
  await filter.fill('jeans');
  expect(await page.locator('.items .product:visible').count()).toBeGreaterThan(0);
  for (const name of await page.locator('.items .product:visible .product-info a').allTextContents()) expect(name.toLowerCase()).toContain('jeans');
  await filter.fill('no-such-product-xyz');
  await expect(page.locator('.collection-empty')).toBeVisible();
  await filter.fill('');
  for (const sort of ['low', 'high', 'default']) {
    await page.locator('.collection-tools select').selectOption(sort);
    const prices = await page.locator('.items .product .product-info > p strong').allTextContents();
    if (sort !== 'default') expect(prices.map(Number)).toEqual(prices.map(Number).sort((a, b) => sort === 'low' ? a - b : b - a));
  }
  report.checks.push('Collection search, empty state, ascending/descending price sorting and featured order.');
  await go('product/canvas_sneaker.html');
  await page.locator('.info-item > button').click();
  await expect(page.locator('#size-message')).toContainText('Choose a size');
  await page.locator('.size-option label').first().click();
  await page.locator('.gallery-thumbs button').nth(1).click();
  await expect(page.locator('.gallery-thumbs button').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await page.locator('.info-item > button').click();
  await expect(page.locator('#shop-bag')).toBeVisible();
  await page.getByRole('button', { name: 'Increase quantity of CANVAS SNEAKERS' }).click();
  await expect(page.locator('.bag-count')).toHaveText('2');
  await page.locator('#shop-bag .dialog-close').click();
  await go('category/shoes.html');
  await expect(page.locator('.bag-count')).toHaveText('2');
  await page.locator('.bag-toggle').click();
  await page.getByRole('button', { name: 'Remove CANVAS SNEAKERS', exact: true }).click();
  await expect(page.locator('.bag-empty')).toBeVisible();
  await page.locator('#shop-bag .dialog-close').click();
  await go('product/ring.html');
  await page.locator('.info-item > button').click();
  await expect(page.locator('.bag-row')).toHaveCount(1);
  report.checks.push('Size validation, gallery controls, add to bag, quantity changes, cross-page persistence, remove, and one-size products.');
  await context.clearCookies();
  await page.evaluate(() => localStorage.clear());
  await page.setViewportSize({ width: 390, height: 844 });
  await go('category/shoes.html');
  await page.locator('#menu-btn').click();
  await expect(page.locator('#store-menu')).toBeVisible();
  await page.locator('#store-menu .dialog-close').click();
  await page.locator('.language-switcher summary').click();
  await page.locator('.language-options a[lang="km"]').click();
  await expect(page.locator('html')).toHaveAttribute('lang', 'km');
  await go('index.html');
  await page.locator('#menu-btn').click();
  await expect(page.locator('#buttonSidebar')).toBeVisible();
  report.checks.push('Mobile storefront menu, Bootstrap homepage menu, language switch to Khmer.');
  const visualRoutes = ['index.html', 'category/clothing.html', 'category/shoes.html', 'category/accessories.html', 'product/canvas_sneaker.html', 'category/index-kh.html', 'category/contact.html'];
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(viewport);
    for (const route of visualRoutes) {
      const shots = [];
      const overflows = [];
      for (const port of compare ? [5513, 5512] : [5512]) {
        await go(route, port);
        await page.evaluate(() => { window.scrollTo(0, 0); window.bootstrap?.Carousel.getInstance(document.querySelector('.carousel'))?.pause(); });
        // Let IntersectionObserver settle so reveal classes are comparable.
        await page.waitForTimeout(100);
        const name = `${viewport.width}-${route.replaceAll('/', '-')}-${port === 5513 ? 'before' : 'after'}.png`;
        const screenshot = await page.screenshot({ path: path.join(root, 'dist/screenshots', name), fullPage: true, animations: 'disabled' });
        shots.push(hash(screenshot));
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
        overflows.push(overflow);
      }
      if (overflows.some(Boolean)) report.existingOverflow.push({ route, width: viewport.width, before: compare ? overflows[0] : null, after: overflows.at(-1) });
      if (compare) expect(overflows.at(-1), `Introduced horizontal overflow: ${route}`).toBe(overflows[0]);
      const equal = !compare || shots[0] === shots[1];
      report.screenshots.push({ route, width: viewport.width, identical: equal });
      expect(equal, `Visual mismatch: ${route} at ${viewport.width}`).toBe(true);
    }
  }
  expect(report.consoleErrors).toEqual([]);
  expect(report.badLocalResponses).toEqual([]);
  report.passed = true;
} catch (error) {
  report.passed = false;
  report.failure = error.stack;
  process.exitCode = 1;
} finally {
  write(path.join(root, 'reports/browser-tests.json'), report);
  await browser?.close();
  servers.forEach(server => server.kill());
  console.log(JSON.stringify(report, null, 2));
}
