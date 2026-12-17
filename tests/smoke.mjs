// Ad-hoc smoke test: load the built page in local Chrome, print console errors, take a screenshot.
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdir } from 'node:fs/promises';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'tests', 'artifacts');
await mkdir(outDir, { recursive: true });

const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const browser = await chromium.launch({
  executablePath: chrome,
  headless: true,
  args: (process.env.OFFICE_CHROME_ARGS || '--enable-gpu,--ignore-gpu-blocklist,--use-angle=default').split(',').filter(Boolean),
});
const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const logs = [];
page.on('console', (m) => logs.push(`[${m.type()}] ${m.text()}`));
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack || ''}`));
page.on('requestfailed', (r) => logs.push(`[requestfailed] ${r.url()} ${r.failure()?.errorText || ''}`));

const url = pathToFileURL(path.join(root, 'assets', 'office.html')).href;
const t0 = Date.now();
await page.goto(url, { waitUntil: 'load', timeout: 60000 });
try {
  await page.waitForFunction(() => window.__LETS_OFFICE__ && window.__LETS_OFFICE__.ready, null, { timeout: 45000 });
  console.log('ready after', Date.now() - t0, 'ms');
} catch (e) {
  console.log('NOT READY:', e.message);
}
await page.waitForTimeout(Number(process.env.SMOKE_WAIT || 1500));
const info = await page.evaluate(() => {
  const c = document.getElementById('scene-canvas');
  const gl = c ? (c.getContext('webgl2') || null) : null;
  return {
    hasDebug: !!window.__LETS_OFFICE__,
    state: window.__LETS_OFFICE__ ? window.__LETS_OFFICE__.getState() : null,
    canvas: c ? { w: c.width, h: c.height, cw: c.clientWidth, ch: c.clientHeight } : null,
    loaderText: document.getElementById('loader-note')?.textContent,
    loaderClass: document.getElementById('loader')?.className,
    labels: document.querySelectorAll('.nameplate').length,
    renderer: (() => { try { const g = c.getContext('webgl2'); const ext = g.getExtension('WEBGL_debug_renderer_info'); return ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : 'n/a'; } catch (e) { return 'err ' + e.message; } })(),
  };
});
console.log(JSON.stringify(info, null, 1).slice(0, 2500));
await page.screenshot({ path: path.join(outDir, process.env.SMOKE_OUT || 'smoke.png') });
console.log('--- logs ---');
console.log(logs.join('\n') || '(none)');
await browser.close();
