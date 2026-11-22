import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { chromium, expect } from '@playwright/test';
import { root, write } from './lib.mjs';

const server = spawn(process.execPath, ['scripts/serve.mjs', 'dist/site', '5514'], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'] });
let browser;
const report = { mode: 'Unmocked Chromium with original CDN photography, fonts and Bootstrap', pages: [], errors: [], badResponses: [], failedRequests: [] };
try {
  await new Promise((resolve, reject) => { server.stdout.once('data', resolve); server.stderr.once('data', data => reject(Error(data.toString()))); server.once('error', reject); });
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  page.on('pageerror', error => report.errors.push(error.message));
  page.on('requestfailed', request => report.failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
  page.on('response', response => { if (response.status() >= 400) report.badResponses.push({ url: response.url(), status: response.status() }); });
  for (const route of ['index.html', 'product/canvas_sneaker.html', 'category/index-kh.html']) {
    const response = await page.goto('http://127.0.0.1:5514/' + route, { waitUntil: 'networkidle', timeout: 60000 });
    expect(response.status()).toBe(200);
    await page.evaluate(() => document.fonts.ready);
    const state = await page.evaluate(() => ({
      background: getComputedStyle(document.body).backgroundColor,
      fonts: [...document.fonts].map(font => ({ family: font.family, status: font.status })),
      loadedImages: [...document.images].filter(image => image.complete && image.naturalWidth > 0).length,
      brokenImages: [...document.images].filter(image => image.complete && !image.naturalWidth && image.currentSrc).map(image => image.currentSrc)
    }));
    expect(state.background).toBe('rgb(255, 255, 255)');
    if (route.startsWith('product/')) {
      const thumbnail = page.locator('.gallery-thumbs img').first();
      await expect(thumbnail).toHaveAttribute('src', /imwidth=1536/);
      state.originalThumbnailLoaded = await thumbnail.evaluate(image => image.complete && image.naturalWidth > 0);
    }
    await page.screenshot({ path: path.join(root, 'dist/screenshots/real-' + route.replaceAll('/', '-') + '.png'), fullPage: true, animations: 'disabled' });
    report.pages.push({ route, ...state });
  }
  expect(report.errors).toEqual([]);
  expect(report.badResponses).toEqual([]);
  report.passed = report.pages.every(page => !page.brokenImages.length && page.originalThumbnailLoaded !== false) && !report.failedRequests.length;
  if (!report.passed) { report.limitation = 'External resource loads failed in unmocked Chromium; photography was preserved and the failures must not be reported as passing image tests.'; process.exitCode = 1; }
} catch (error) { report.passed = false; report.failure = error.stack; process.exitCode = 1; }
finally {
  await browser?.close();
  server.kill();
  write(path.join(root, 'dist/audit/real-browser-full.json'), report);
  const compact = { ...report, pages: report.pages.map(page => ({ ...page, fonts: [...Map.groupBy(page.fonts, font => font.family + ': ' + font.status)].map(([state, faces]) => ({ state, faces: faces.length })) })) };
  write(path.join(root, 'reports/real-browser.json'), compact);
  console.log({ pages: report.pages.length, passed: report.passed, failedRequests: report.failedRequests.length, badResponses: report.badResponses.length, errors: report.errors.length });
}
