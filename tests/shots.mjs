// Visual QA: renders the built page in local Chrome across views/viewports and writes screenshots.
// Usage: node tests/shots.mjs [scenario,scenario...]   (env: SHOTS_DIR, SHOTS_PREFIX, CHROME_PATH)
import { chromium } from 'playwright-core';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdir, copyFile, writeFile, rm } from 'node:fs/promises';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifacts = path.join(root, 'tests', 'artifacts');
const outDir = process.env.SHOTS_DIR || artifacts;
const prefix = process.env.SHOTS_PREFIX || '';
const runDir = path.join(artifacts, `run-${process.pid}`);
await mkdir(outDir, { recursive: true });
await mkdir(runDir, { recursive: true });
await copyFile(path.join(root, 'assets', 'office.html'), path.join(runDir, 'index.html'));

const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ARGS = (process.env.OFFICE_CHROME_ARGS || '--enable-gpu,--ignore-gpu-blocklist,--use-angle=default').split(',').filter(Boolean);

function rosterJs(sessions) {
  return `window.__LETS_OFFICE_ROSTER__ = ${JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), sessions }, null, 2)};\n`;
}

const now = Date.now();
const demo = [
  { sessionId: 'a1b2c3d4-0001-4000-8000-000000000001', project: 'super-slave-office', status: 'working', pid: 48212, createdAt: new Date(now - 52 * 60000).toISOString(), updatedAt: new Date(now - 3000).toISOString() },
  { sessionId: 'a1b2c3d4-0002-4000-8000-000000000002', project: 'demo-project', status: 'waiting', pid: 51904, createdAt: new Date(now - 31 * 60000).toISOString(), updatedAt: new Date(now - 9000).toISOString() },
  { sessionId: 'a1b2c3d4-0003-4000-8000-000000000003', project: 'fds-review-notes', status: 'idle', pid: 60477, createdAt: new Date(now - 12 * 60000).toISOString(), updatedAt: new Date(now - 26000).toISOString() },
];
const workingOnly = [
  { sessionId: 'b1b2c3d4-0001-4000-8000-000000000001', project: 'super-slave-office', status: 'working', pid: 48212, createdAt: new Date(now - 52 * 60000).toISOString(), updatedAt: new Date(now - 3000).toISOString() },
  { sessionId: 'b1b2c3d4-0002-4000-8000-000000000002', project: 'demo-project-greybox', status: 'working', pid: 51904, createdAt: new Date(now - 31 * 60000).toISOString(), updatedAt: new Date(now - 9000).toISOString() },
  { sessionId: 'b1b2c3d4-0003-4000-8000-000000000003', project: 'fds-review-notes', status: 'working', pid: 60477, createdAt: new Date(now - 12 * 60000).toISOString(), updatedAt: new Date(now - 26000).toISOString() },
];

async function openPage(browser, { width = 1600, height = 1000, roster, reducedMotion = 'no-preference', deviceScaleFactor = 1, touch = false, mobile = false }) {
  await writeFile(path.join(runDir, 'roster.js'), roster ? rosterJs(roster) : 'window.__LETS_OFFICE_ROSTER__ = { version: 1, updatedAt: null, sessions: [] };\n', 'utf8');
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, reducedMotion, hasTouch: touch, isMobile: mobile });
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error' && !/roster\.js|ERR_FILE_NOT_FOUND/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(pathToFileURL(path.join(runDir, 'index.html')).href, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__LETS_OFFICE__ && window.__LETS_OFFICE__.ready, null, { timeout: 90000 });
  return { context, page, errors };
}

const state = (page) => page.evaluate(() => window.__LETS_OFFICE__.getState());
const sleep = (page, ms) => page.waitForTimeout(ms);

const scenarios = {
  async overview(browser) {
    const { context, page, errors } = await openPage(browser, { roster: demo });
    await sleep(page, 500);
    // mid-intro title card
    await page.screenshot({ path: path.join(outDir, `${prefix}01-intro-title.png`) });
    await sleep(page, 1800);
    await page.screenshot({ path: path.join(outDir, `${prefix}02-intro-flight.png`) });
    await page.evaluate(() => window.__LETS_OFFICE__.skipIntro());
    await sleep(page, 3400);
    await page.screenshot({ path: path.join(outDir, `${prefix}03-overview.png`) });
    console.log('overview state', JSON.stringify((await state(page)).statuses));
    console.log('errors', errors);
    await context.close();
  },
  async rooms(browser) {
    const { context, page, errors } = await openPage(browser, { roster: demo });
    await page.evaluate(() => window.__LETS_OFFICE__.skipIntro());
    await sleep(page, 3200);
    await page.evaluate(() => window.__LETS_OFFICE__.jumpMiceToWork());
    await sleep(page, 900);
    const views = ['fountain', 'lobby', 'room-0', 'room-1', 'room-2'];
    for (const v of views) {
      await page.evaluate((view) => window.__LETS_OFFICE__.goTo(view), v);
      await sleep(page, 2300);
      await page.screenshot({ path: path.join(outDir, `${prefix}10-${v}.png`) });
    }
    await page.evaluate(() => window.__LETS_OFFICE__.selectCharacter(1));
    await sleep(page, 2300);
    await page.screenshot({ path: path.join(outDir, `${prefix}20-character-1.png`) });
    await page.evaluate(() => window.__LETS_OFFICE__.selectCharacter(0));
    await sleep(page, 2300);
    await page.screenshot({ path: path.join(outDir, `${prefix}21-character-0.png`) });
    console.log('errors', errors);
    await context.close();
  },
  async settings(browser) {
    const { context, page, errors } = await openPage(browser, { roster: demo });
    await page.evaluate(() => window.__LETS_OFFICE__.skipIntro());
    await sleep(page, 3200);
    await page.click('#open-settings');
    await sleep(page, 700);
    await page.screenshot({ path: path.join(outDir, `${prefix}30-settings.png`) });
    console.log('errors', errors);
    await context.close();
  },
  async mobile(browser) {
    const { context, page, errors } = await openPage(browser, { width: 390, height: 844, roster: demo, deviceScaleFactor: 2, touch: true, mobile: true });
    await page.evaluate(() => window.__LETS_OFFICE__.skipIntro());
    await sleep(page, 3600);
    await page.screenshot({ path: path.join(outDir, `${prefix}40-mobile-overview.png`) });
    await page.evaluate(() => window.__LETS_OFFICE__.selectCharacter(1));
    await sleep(page, 2400);
    await page.screenshot({ path: path.join(outDir, `${prefix}41-mobile-character.png`) });
    await page.evaluate(() => window.__LETS_OFFICE__.goTo('room-2'));
    await sleep(page, 2400);
    await page.screenshot({ path: path.join(outDir, `${prefix}42-mobile-room.png`) });
    await page.click('#open-settings');
    await sleep(page, 700);
    await page.screenshot({ path: path.join(outDir, `${prefix}43-mobile-settings.png`) });
    console.log('errors', errors);
    await context.close();
  },
  async reduced(browser) {
    const { context, page, errors } = await openPage(browser, { roster: demo, reducedMotion: 'reduce' });
    await sleep(page, 1200);
    await page.screenshot({ path: path.join(outDir, `${prefix}50-reduced.png`) });
    console.log('reduced state', JSON.stringify({ intro: (await state(page)).introRunning, phases: (await state(page)).statuses.map((s) => s.phase) }));
    console.log('errors', errors);
    await context.close();
  },
  async tablet(browser) {
    const { context, page, errors } = await openPage(browser, { width: 1024, height: 768, roster: demo });
    await page.evaluate(() => window.__LETS_OFFICE__.skipIntro());
    await sleep(page, 3400);
    await page.screenshot({ path: path.join(outDir, `${prefix}60-tablet-overview.png`) });
    console.log('errors', errors);
    await context.close();
  },
};

const want = (process.argv[2] || 'overview').split(',').map((s) => s.trim()).filter(Boolean);
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ARGS });
try {
  for (const name of want) {
    if (!scenarios[name]) { console.log('unknown scenario', name); continue; }
    const t = Date.now();
    await scenarios[name](browser);
    console.log(`scenario ${name} done in ${Date.now() - t} ms`);
  }
} finally {
  await browser.close();
  await rm(runDir, { recursive: true, force: true }).catch(() => {});
}
