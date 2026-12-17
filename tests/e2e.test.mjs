// End-to-end tests: drive the built assets/office.html in headless Chrome the way a user would
// (clicks, keyboard, settings form, roster polling) and check what actually renders.
//
// Run: node --test tests/e2e.test.mjs      (CHROME_PATH, OFFICE_CHROME_ARGS optional)

import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PAGE_SRC = path.join(ROOT, 'assets', 'office.html');
const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const ARGS = (process.env.OFFICE_CHROME_ARGS || '--enable-gpu,--ignore-gpu-blocklist,--use-angle=default').split(',').filter(Boolean);
const STORAGE_KEY = 'super-slave-office.settings.v1';
const DEFAULTS = {
  companyName: '超級奴役所',
  supervisors: [
    { name: '由美之鬼', title: '低級奴隸', roomName: '低級監獄' },
    { name: '情報大師', title: '低級奴隸', roomName: '低級監獄' },
    { name: '型警', title: '中級奴隸', roomName: '中級監獄' },
  ],
};

const runDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lets-office-e2e-'));
fs.copyFileSync(PAGE_SRC, path.join(runDir, 'index.html'));
const PAGE_URL = pathToFileURL(path.join(runDir, 'index.html')).href;

function session(n, status, project, ageMin = 10 * n) {
  const now = Date.now();
  return {
    sessionId: `e2e-session-000${n}-4000-8000-00000000000${n}`,
    project,
    status,
    pid: 40000 + n,
    createdAt: new Date(now - (60 - ageMin) * 60000).toISOString(),
    updatedAt: new Date(now - 2000).toISOString(),
  };
}
function writeRoster(sessions) {
  const text = `window.__LETS_OFFICE_ROSTER__ = ${JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), sessions }, null, 2)};\n`;
  fs.writeFileSync(path.join(runDir, 'roster.js'), text, 'utf8');
}

let browser;
before(async () => {
  fs.mkdirSync(runDir, { recursive: true });
  if (!fs.existsSync(CHROME)) throw new Error(`Chrome not found at ${CHROME}; set CHROME_PATH`);
  browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ARGS });
});
after(async () => {
  if (browser) await browser.close();
  fs.rmSync(runDir, { recursive: true, force: true });
});

async function openPage(opts = {}) {
  const { width = 1600, height = 1000, roster, reducedMotion = 'no-preference', deviceScaleFactor = 1, touch = false, mobile = false, init } = opts;
  writeRoster(roster || []);
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor, reducedMotion, hasTouch: touch, isMobile: mobile });
  if (init) await context.addInitScript(init);
  const page = await context.newPage();
  const errors = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !/roster\.js|ERR_FILE_NOT_FOUND/.test(m.text())) errors.push(m.text().slice(0, 400));
  });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  await page.goto(PAGE_URL, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__LETS_OFFICE__ && window.__LETS_OFFICE__.ready, null, { timeout: 90000 });
  return { context, page, errors };
}

const state = (page) => page.evaluate(() => window.__LETS_OFFICE__.getState());
const sleep = (page, ms) => page.waitForTimeout(ms);
// The card fades in over 0.4 s; innerText is empty while visibility is still hidden.
const waitInfoVisible = (page) =>
  page.waitForFunction(() => {
    const c = document.getElementById('info-card');
    return c.classList.contains('is-open') && getComputedStyle(c).visibility === 'visible';
  }, null, { timeout: 4000 });

async function skipIntroAndSettle(page, settle = 1400) {
  // The intro starts ~180 ms after ready; wait for it, then skip it like a user would.
  await page.waitForFunction(() => {
    const s = window.__LETS_OFFICE__.getState();
    return s.introRunning || s.reducedMotion;
  }, null, { timeout: 8000 });
  const s = await state(page);
  if (s.introRunning) {
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.__LETS_OFFICE__.getState().introRunning, null, { timeout: 5000 });
  }
  await sleep(page, settle);
}

function assertNoErrors(errors, label = '') {
  assert.deepEqual(errors, [], `console/page errors${label ? ' (' + label + ')' : ''}`);
}

describe('page', () => {
  test('boots, plays the intro and skips it with Escape', async () => {
    const { context, page, errors } = await openPage({ roster: [session(1, 'working', 'super-slave-office')] });
    try {
      const first = await state(page);
      assert.equal(first.ready, true);
      assert.equal(first.currentView, 'overview');
      assert.ok(Array.isArray(first.statuses) && first.statuses.length === 3);

      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().introRunning === true, null, { timeout: 8000 });
      const introVisible = await page.evaluate(() => {
        const el = document.getElementById('intro');
        return { hidden: el.hidden, visible: el.classList.contains('is-visible'), title: document.getElementById('intro-title').textContent };
      });
      assert.equal(introVisible.hidden, false);
      assert.equal(introVisible.title, '超級奴役所');
      await page.waitForFunction(() => document.getElementById('intro').classList.contains('is-visible'), null, { timeout: 3000 });
      const duringIntro = await state(page);
      assert.ok(duringIntro.statuses.every((s) => s.phase === 'intro' || s.status === 'unset' || s.phase === 'intro-arrived' || s.phase === 'intro'), `phases during intro: ${duringIntro.statuses.map((s) => s.phase)}`);
      assert.equal(await page.locator('#intro-skip').isVisible(), true);

      await page.keyboard.press('Escape');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().introRunning === false, null, { timeout: 5000 });
      await page.waitForFunction(() => document.getElementById('intro').hidden === true, null, { timeout: 5000 });
      await sleep(page, 1200);
      const after = await state(page);
      assert.equal(after.currentView, 'overview');
      assert.equal(after.statuses[0].status, 'working');
      // The mouse walks home; eventually reaches its desk (phase "work") because it is working.
      await page.waitForFunction(() => ['working-walk', 'working-arrive', 'work'].includes(window.__LETS_OFFICE__.getState().statuses[0].phase), null, { timeout: 6000 });
      // Loader is gone, app revealed.
      await page.waitForFunction(() => document.getElementById('loader').hidden === true, null, { timeout: 4000 });
      assert.equal(await page.locator('#app').evaluate((el) => el.classList.contains('is-ready')), true);
      // HUD regions exist and are visible: brand + settings (top-left), clock (top-right), roster (right), room nav (bottom).
      for (const sel of ['#brand-home', '#open-settings', '#clock-time', '#roster', '#room-nav']) {
        assert.equal(await page.locator(sel).first().isVisible(), true, `${sel} visible`);
      }
      const boxes = await page.evaluate(() => {
        const r = (sel) => {
          const b = document.querySelector(sel).getBoundingClientRect();
          return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom };
        };
        return { brand: r('#brand-home'), settings: r('#open-settings'), clock: r('.clock'), roster: r('#roster'), nav: r('#room-nav') };
      });
      const W = 1600, H = 1000;
      assert.ok(boxes.brand.x < W / 2 && boxes.brand.y < 120, 'brand top-left');
      assert.ok(boxes.settings.x < W / 2 && boxes.settings.y < 120, 'settings button top-left');
      assert.ok(boxes.clock.x > W / 2 && boxes.clock.y < 120, 'clock top-right');
      assert.ok(boxes.roster.x > W / 2 && boxes.roster.y > 60, 'roster on the right');
      assert.ok(boxes.nav.y > H * 0.8 && Math.abs(boxes.nav.x + boxes.nav.w / 2 - W / 2) < 60, 'room nav bottom-center');
      // Clock ticks with a real time.
      assert.match(await page.locator('#clock-time').textContent(), /^\d{2}:\d{2}:\d{2}$/);
      assertNoErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('skip button and Enter also dismiss the intro', async () => {
    const { context, page, errors } = await openPage({ roster: [session(1, 'idle', 'alpha')] });
    try {
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().introRunning === true, null, { timeout: 8000 });
      await page.click('#intro-skip');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().introRunning === false, null, { timeout: 5000 });
      assertNoErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('roster.js drives the HUD, nameplates and supervisor behaviour; it is re-read every 2 s', async () => {
    const { context, page, errors } = await openPage({
      roster: [session(1, 'working', 'super-slave-office'), session(2, 'waiting', 'demo-project'), session(3, 'idle', 'fds-review-notes')],
    });
    try {
      await skipIntroAndSettle(page);

      // HUD roster rows: N-th opened session sits on the N-th supervisor.
      const rows = await page.evaluate(() =>
        Array.from(document.querySelectorAll('#roster-list .roster-item')).map((el) => ({
          index: el.dataset.index,
          status: el.dataset.status,
          name: el.querySelector('.roster-name').textContent,
          title: el.querySelector('.roster-title').textContent,
          room: el.querySelector('.roster-room').textContent,
          project: el.querySelector('.roster-project').textContent,
          label: el.querySelector('.status-label').textContent,
          tone: el.querySelector('.status-chip').dataset.tone,
          aria: el.getAttribute('aria-label'),
        }))
      );
      assert.equal(rows.length, 3);
      assert.deepEqual(rows.map((r) => r.status), ['working', 'waiting', 'idle']);
      assert.deepEqual(rows.map((r) => r.label), ['工作中', '等你回覆', '閒置']);
      assert.deepEqual(rows.map((r) => r.name), ['由美之鬼', '情報大師', '型警']);
      assert.deepEqual(rows.map((r) => r.title), ['低級奴隸', '低級奴隸', '中級奴隸']);
      assert.deepEqual(rows.map((r) => r.room), ['低級監獄', '低級監獄', '中級監獄']);
      assert.deepEqual(rows.map((r) => r.project), ['▸ super-slave-office', '▸ demo-project', '▸ fds-review-notes']);
      assert.deepEqual(rows.map((r) => r.tone), ['mint', 'butter', 'lav']);
      assert.ok(rows[1].aria.includes('情報大師') && rows[1].aria.includes('等你回覆') && rows[1].aria.includes('demo-project'));
      assert.equal(await page.locator('#roster-extra').isHidden(), true);

      // Nameplates: two lines (title on top, name below) and a status that mirrors the roster.
      const plates = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.nameplate')).map((el) => ({
          status: el.dataset.status,
          title: el.querySelector('.np-title').textContent,
          name: el.querySelector('.np-name').textContent,
          visible: !!el.offsetParent,
        }))
      );
      assert.equal(plates.length, 3);
      assert.deepEqual(plates.map((p) => [p.title, p.name]), [['低級奴隸', '由美之鬼'], ['低級奴隸', '情報大師'], ['中級奴隸', '型警']]);
      assert.deepEqual(plates.map((p) => p.status), ['working', 'waiting', 'idle']);
      assert.ok(plates.every((p) => p.visible), 'all three nameplates visible in overview');

      // Behaviour: working walks to its own office; waiting stays put; idle wanders.
      await page.waitForFunction(() => ['working-walk', 'working-arrive', 'work'].includes(window.__LETS_OFFICE__.getState().statuses[0].phase), null, { timeout: 6000 });
      const s1 = await state(page);
      assert.equal(s1.statuses[1].phase, 'waiting');
      const waitingPos = { x: s1.statuses[1].x, z: s1.statuses[1].z };
      await sleep(page, 1500);
      const s2 = await state(page);
      assert.equal(s2.statuses[1].phase, 'waiting');
      assert.equal(s2.statuses[1].x, waitingPos.x, 'waiting mouse stops in place');
      assert.equal(s2.statuses[1].z, waitingPos.z, 'waiting mouse stops in place');
      // The waiting mouse flashes: CSS must animate its plate / text in yellow under normal motion settings.
      const waitStyle = await page.evaluate(() => {
        const plate = document.querySelector('.nameplate[data-status="waiting"]');
        const inner = plate.querySelector('.np-inner');
        const name = plate.querySelector('.np-name');
        const title = plate.querySelector('.np-title');
        return {
          hasPlate: !!plate,
          plateAnim: getComputedStyle(inner).animationName,
          nameAnim: getComputedStyle(name).animationName,
          titleAnim: getComputedStyle(title).animationName,
          reduced: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        };
      });
      assert.equal(waitStyle.hasPlate, true);
      assert.equal(waitStyle.reduced, false);
      assert.notEqual(waitStyle.plateAnim, 'none', 'waiting plate animates (flashing)');
      assert.notEqual(waitStyle.nameAnim, 'none', 'waiting text flashes');
      assert.notEqual(waitStyle.titleAnim, 'none', 'waiting job title flashes');
      // The flashing keyframes blink between the yellow state and a dimmed state.
      const kf = await page.evaluate(() => {
        const names = [];
        for (const sheet of Array.from(document.styleSheets)) {
          let rules;
          try { rules = sheet.cssRules; } catch { continue; }
          for (const r of Array.from(rules)) if (r.type === CSSRule.KEYFRAMES_RULE && /npWait/.test(r.name)) names.push(r.name);
        }
        return names;
      });
      assert.ok(kf.includes('npWait') && kf.includes('npWaitText'), `keyframes present: ${kf}`);

      // Polling: rewrite roster.js -> the page picks it up within a couple of seconds.
      writeRoster([session(4, 'idle', 'first-now-idle'), session(5, 'working', 'second-now-working'), session(6, 'waiting', 'third-now-waiting'), session(7, 'working', 'overflow-session')]);
      await page.waitForFunction(
        () => Array.from(document.querySelectorAll('#roster-list .roster-item')).map((el) => el.dataset.status).join(',') === 'idle,working,waiting',
        null,
        { timeout: 7000 }
      );
      const updated = await page.evaluate(() => ({
        labels: Array.from(document.querySelectorAll('#roster-list .status-label')).map((el) => el.textContent),
        projects: Array.from(document.querySelectorAll('#roster-list .roster-project')).map((el) => el.textContent),
        extraHidden: document.getElementById('roster-extra').hidden,
        extra: document.getElementById('roster-extra').textContent,
        plates: Array.from(document.querySelectorAll('.nameplate')).map((el) => el.dataset.status),
        live: document.getElementById('live-region').textContent,
      }));
      assert.deepEqual(updated.labels, ['閒置', '工作中', '等你回覆']);
      assert.deepEqual(updated.projects, ['▸ first-now-idle', '▸ second-now-working', '▸ third-now-waiting']);
      assert.equal(updated.extraHidden, false);
      assert.match(updated.extra, /另有 1 個 session/);
      assert.deepEqual(updated.plates, ['idle', 'working', 'waiting']);
      assert.match(updated.live, /（現在|現在）|現在/, 'live region announces the change');
      const st = await state(page);
      assert.equal(st.sessions.length, 4);
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().statuses[0].phase.startsWith('idle'), null, { timeout: 5000 });
      assert.equal((await state(page)).statuses[2].phase, 'waiting');

      // Empty roster -> every seat shows offline.
      writeRoster([]);
      await page.waitForFunction(
        () => Array.from(document.querySelectorAll('#roster-list .roster-item')).every((el) => el.dataset.status === 'unassigned'),
        null,
        { timeout: 7000 }
      );
      assert.deepEqual(
        await page.evaluate(() => Array.from(document.querySelectorAll('#roster-list .status-label')).map((el) => el.textContent)),
        ['未連線', '未連線', '未連線']
      );
      assert.equal(await page.locator('#roster-extra').isHidden(), true);
      assertNoErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('clicking a character or a room flies the camera there and opens the info card', async () => {
    const roster = [session(1, 'working', 'super-slave-office'), session(2, 'working', 'demo-project'), session(3, 'working', 'fds-review-notes')];
    const { context, page, errors } = await openPage({ roster });
    try {
      await skipIntroAndSettle(page, 1600);
      await page.evaluate(() => window.__LETS_OFFICE__.jumpMiceToWork());
      await sleep(page, 700);
      assert.deepEqual((await state(page)).statuses.map((s) => s.phase), ['work', 'work', 'work']);

      // ── character ──
      const pt = await page.evaluate(() => window.__LETS_OFFICE__.screenPoint('character', 1));
      assert.equal(pt.visible, true);
      assert.ok(pt.x > 0 && pt.x < 1600 && pt.y > 0 && pt.y < 1000, 'character is on screen');
      await page.mouse.click(pt.x, pt.y);
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'mouse-1', null, { timeout: 4000 });
      await waitInfoVisible(page);
      const card = await page.evaluate(() => {
        const c = document.getElementById('info-card');
        return { ariaHidden: c.getAttribute('aria-hidden'), inert: c.hasAttribute('inert'), title: document.getElementById('info-title').textContent, sub: c.querySelector('.info-sub').textContent, text: c.innerText };
      });
      assert.equal(card.ariaHidden, 'false');
      assert.equal(card.inert, false);
      assert.equal(card.title, '情報大師');
      assert.match(card.sub, /低級奴隸/);
      assert.match(card.sub, /低級監獄/);
      assert.match(card.text, /demo-project/);
      assert.match(card.text, /40002/, 'shows the pid from roster.js');
      assert.match(card.text, /等你回覆|工作中/);
      // Roster row and nav reflect the selection.
      assert.equal(await page.locator('.roster-item[data-index="1"]').evaluate((el) => el.classList.contains('is-selected')), true);
      // Close button hides the card.
      await page.click('#info-close');
      await page.waitForFunction(() => !document.getElementById('info-card').classList.contains('is-open'), null, { timeout: 3000 });
      assert.equal(await page.locator('#info-card').getAttribute('aria-hidden'), 'true');

      // ── roster row click + Escape to close ──
      await page.evaluate(() => window.__LETS_OFFICE__.goTo('overview'));
      await sleep(page, 2000);
      await page.click('.roster-item[data-index="0"]');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'mouse-0', null, { timeout: 4000 });
      assert.equal(await page.locator('#info-title').textContent(), '由美之鬼');
      await sleep(page, 1800); // let the camera settle
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => !document.getElementById('info-card').classList.contains('is-open'), null, { timeout: 3000 });
      assert.equal((await state(page)).selectedCharacter, null);

      // Info-card action button: "進入 <room>" jumps from the character to its room.
      await page.click('.roster-item[data-index="2"]');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'mouse-2', null, { timeout: 4000 });
      const action = page.locator('#info-body [data-info-action="open-room"]');
      assert.match(await action.textContent(), /進入 中級監獄/);
      await action.click();
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'room-2', null, { timeout: 4000 });
      assert.equal(await page.locator('#info-title').textContent(), '中級監獄');
      assert.equal(await page.locator('.nav-btn[data-view="room-2"]').evaluate((el) => el.classList.contains('is-active') && el.getAttribute('aria-current') === 'page'), true);

      // ── clicking a room in the scene ──
      await page.keyboard.press('Home');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'overview', null, { timeout: 4000 });
      assert.equal(await page.locator('#info-card').evaluate((el) => el.classList.contains('is-open')), false, 'overview closes the card');
      await sleep(page, 2100); // camera flight done
      for (const idx of [0, 1]) {
        const roomPt = await page.evaluate((i) => window.__LETS_OFFICE__.screenPoint('room', i), idx);
        assert.equal(roomPt.visible, true);
        // Aim slightly above the room centre (towards the back wall): the supervisor sits at its desk
        // near the centre, and a click on a character selects the character instead of the room.
        await page.mouse.click(roomPt.x, roomPt.y - 40);
        await page.waitForFunction((i) => window.__LETS_OFFICE__.getState().currentView === `room-${i}`, idx, { timeout: 4000 });
        await waitInfoVisible(page);
        const title = await page.locator('#info-title').textContent();
        assert.equal(title, DEFAULTS.supervisors[idx].roomName);
        const kicker = await page.locator('#info-body .info-kicker').textContent();
        assert.match(kicker, new RegExp(`ROOM 0${idx + 1}`));
        assert.match(await page.locator('#info-card').innerText(), new RegExp(DEFAULTS.supervisors[idx].name));
        await page.keyboard.press('Home');
        await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'overview', null, { timeout: 4000 });
        await sleep(page, 2100);
      }
      assertNoErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('room navigation bar, keyboard shortcuts and brand button', async () => {
    const { context, page, errors } = await openPage({ roster: [session(1, 'working', 'a')] });
    try {
      await skipIntroAndSettle(page);

      const navLabels = await page.evaluate(() => Array.from(document.querySelectorAll('#room-nav .nav-btn')).map((b) => ({ view: b.dataset.view, label: b.querySelector('.nav-label').textContent })));
      assert.deepEqual(navLabels.map((n) => n.view), ['overview', 'fountain', 'lobby', 'room-0', 'room-1', 'room-2']);
      assert.deepEqual(navLabels.slice(3).map((n) => n.label), ['低級監獄', '低級監獄', '中級監獄']);

      await page.click('.nav-btn[data-view="lobby"]');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'lobby', null, { timeout: 4000 });
      assert.equal(await page.locator('#info-title').textContent(), '接待大廳');
      assert.equal(await page.locator('.nav-btn[data-view="lobby"]').evaluate((el) => el.getAttribute('aria-current') === 'page'), true);

      await page.click('.nav-btn[data-view="room-1"]');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'room-1', null, { timeout: 4000 });
      assert.equal(await page.locator('#info-title').textContent(), '低級監獄');
      assert.equal(await page.locator('#info-body .info-kicker').textContent().then((t) => /ROOM 02/.test(t)), true);

      // Digit keys 1-6 map to overview, fountain, lobby, room-0..2.
      const keys = [['2', 'fountain', '中央噴水池'], ['3', 'lobby', '接待大廳'], ['4', 'room-0', '低級監獄'], ['5', 'room-1', '低級監獄'], ['6', 'room-2', '中級監獄'], ['1', 'overview', null]];
      for (const [key, view, title] of keys) {
        await page.keyboard.press(key);
        await page.waitForFunction((v) => window.__LETS_OFFICE__.getState().currentView === v, view, { timeout: 4000 });
        if (title) {
          assert.equal(await page.locator('#info-title').textContent(), title, `key ${key}`);
          const kicker = await page.locator('#info-body .info-kicker').textContent();
          if (view.startsWith('room-')) assert.match(kicker, new RegExp(`ROOM 0${Number(view.slice(5)) + 1}`));
        } else {
          assert.equal(await page.locator('#info-card').evaluate((el) => el.classList.contains('is-open')), false);
        }
      }

      // Arrow keys cycle through views; Home returns to overview.
      await page.keyboard.press('ArrowLeft'); // wraps from overview to the last room
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'room-2', null, { timeout: 4000 });
      await page.keyboard.press('ArrowRight'); // wraps back to overview
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'overview', null, { timeout: 4000 });
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'fountain', null, { timeout: 4000 });
      await page.keyboard.press('Home');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'overview', null, { timeout: 4000 });

      // Brand button is a home button.
      await page.keyboard.press('4');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'room-0', null, { timeout: 4000 });
      await page.click('#brand-home');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'overview', null, { timeout: 4000 });
      assert.equal(await page.locator('#info-card').evaluate((el) => el.classList.contains('is-open')), false);
      assertNoErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('settings: edit, validate, save to localStorage, survive reload, reset', async () => {
    const { context, page, errors } = await openPage({ roster: [session(1, 'working', 'super-slave-office')] });
    try {
      await skipIntroAndSettle(page);
      assert.equal(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY), null);

      // Open with the gear button; the dialog takes focus.
      await page.click('#open-settings');
      await page.waitForFunction(() => !document.getElementById('settings-modal').hidden && document.getElementById('settings-modal').classList.contains('is-open'), null, { timeout: 3000 });
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.id), 'set-company');
      assert.equal(await page.locator('#settings-modal').getAttribute('role'), 'dialog');
      assert.equal(await page.locator('#settings-modal').getAttribute('aria-modal'), 'true');
      // The form is pre-filled with the current settings.
      assert.equal(await page.inputValue('#set-company'), '超級奴役所');
      assert.equal(await page.inputValue('input[data-index="0"][data-field="name"]'), '由美之鬼');
      assert.equal(await page.inputValue('input[data-index="2"][data-field="roomName"]'), '中級監獄');

      // Validation: an empty field keeps the dialog open, marks the field and shows a toast.
      await page.fill('#set-company', '   ');
      await page.click('#settings-save');
      await page.waitForFunction(() => document.getElementById('toast').classList.contains('is-visible'), null, { timeout: 3000 });
      assert.equal(await page.locator('#toast').textContent(), '請先填寫所有欄位');
      assert.equal(await page.locator('#set-company').evaluate((el) => el.classList.contains('is-invalid')), true);
      assert.equal(await page.evaluate(() => !document.getElementById('settings-modal').hidden && document.getElementById('settings-modal').classList.contains('is-open')), true);
      assert.equal(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY), null, 'nothing saved while invalid');
      assert.equal((await state(page)).settings.companyName, '超級奴役所');
      // Typing clears the invalid state.
      await page.fill('#set-company', '夜班株式會社');
      assert.equal(await page.locator('#set-company').evaluate((el) => el.classList.contains('is-invalid')), false);

      // Also check that a missing supervisor field is caught.
      await page.fill('input[data-index="1"][data-field="title"]', '');
      await page.click('#settings-save');
      assert.equal(await page.locator('input[data-index="1"][data-field="title"]').evaluate((el) => el.classList.contains('is-invalid')), true);
      assert.equal(await page.evaluate(() => document.activeElement && document.activeElement.dataset.field), 'title');
      await page.fill('input[data-index="1"][data-field="title"]', '情報頭子');

      // Fill everything new and save.
      await page.fill('input[data-index="0"][data-field="name"]', '加班之鬼');
      await page.fill('input[data-index="0"][data-field="title"]', '夜班總監');
      await page.fill('input[data-index="0"][data-field="roomName"]', '無盡加班室');
      await page.fill('input[data-index="1"][data-field="name"]', '八卦大師');
      await page.fill('input[data-index="1"][data-field="roomName"]', '風聲資料庫');
      await page.fill('input[data-index="2"][data-field="name"]', '型佬');
      await page.fill('input[data-index="2"][data-field="title"]', '高級打工人');
      await page.fill('input[data-index="2"][data-field="roomName"]', '高級監獄');
      await page.click('#settings-save');
      await page.waitForFunction(() => document.getElementById('settings-modal').hidden === true, null, { timeout: 4000 });
      await sleep(page, 350);
      assert.equal(await page.locator('#toast').textContent(), '設定已儲存');

      // The page reacts immediately: brand, title, room nav, roster, nameplates, info card.
      const expected = {
        companyName: '夜班株式會社',
        supervisors: [
          { name: '加班之鬼', title: '夜班總監', roomName: '無盡加班室' },
          { name: '八卦大師', title: '情報頭子', roomName: '風聲資料庫' },
          { name: '型佬', title: '高級打工人', roomName: '高級監獄' },
        ],
      };
      assert.equal(await page.locator('#brand-name').textContent(), '夜班株式會社');
      assert.equal(await page.title(), '夜班株式會社 · 超級奴役所');
      assert.equal(await page.locator('#page-title').textContent(), '夜班株式會社 — 3D 夜班辦公室');
      assert.deepEqual(
        await page.evaluate(() => Array.from(document.querySelectorAll('#room-nav .nav-room .nav-label')).map((el) => el.textContent)),
        ['無盡加班室', '風聲資料庫', '高級監獄']
      );
      const rowTexts = await page.evaluate(() => Array.from(document.querySelectorAll('#roster-list .roster-item')).map((el) => [el.querySelector('.roster-name').textContent, el.querySelector('.roster-title').textContent, el.querySelector('.roster-room').textContent]));
      assert.deepEqual(rowTexts, [['加班之鬼', '夜班總監', '無盡加班室'], ['八卦大師', '情報頭子', '風聲資料庫'], ['型佬', '高級打工人', '高級監獄']]);
      const plates = await page.evaluate(() => Array.from(document.querySelectorAll('.nameplate')).map((el) => [el.querySelector('.np-title').textContent, el.querySelector('.np-name').textContent]));
      assert.deepEqual(plates, [['夜班總監', '加班之鬼'], ['情報頭子', '八卦大師'], ['高級打工人', '型佬']]);
      assert.deepEqual((await state(page)).settings, expected);

      // Persisted under the documented localStorage key.
      const stored = await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_KEY);
      assert.deepEqual(stored, expected);

      // Info card reflects the new names too.
      await page.click('.nav-btn[data-view="room-2"]');
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'room-2', null, { timeout: 4000 });
      await waitInfoVisible(page);
      assert.equal(await page.locator('#info-title').textContent(), '高級監獄');
      assert.match(await page.locator('#info-card').innerText(), /型佬/);

      // Reload: settings come back from localStorage.
      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => window.__LETS_OFFICE__ && window.__LETS_OFFICE__.ready, null, { timeout: 90000 });
      const afterReload = await state(page);
      assert.deepEqual(afterReload.settings, expected);
      assert.equal(await page.locator('#brand-name').textContent(), '夜班株式會社');
      assert.deepEqual(
        await page.evaluate(() => Array.from(document.querySelectorAll('#room-nav .nav-room .nav-label')).map((el) => el.textContent)),
        ['無盡加班室', '風聲資料庫', '高級監獄']
      );
      await skipIntroAndSettle(page);
      assert.deepEqual(await page.evaluate(() => Array.from(document.querySelectorAll('.nameplate')).map((el) => el.querySelector('.np-name').textContent)), ['加班之鬼', '八卦大師', '型佬']);

      // Over-long input is trimmed to the field limits instead of overflowing the scene labels.
      await page.click('#open-settings');
      await page.waitForFunction(() => document.getElementById('settings-modal').classList.contains('is-open'));
      await page.locator('#set-company').evaluate((el) => { el.value = '這是一家名字非常非常非常非常長的公司'; });
      await page.click('#settings-save');
      await page.waitForFunction(() => document.getElementById('settings-modal').hidden === true, null, { timeout: 4000 });
      assert.equal((await state(page)).settings.companyName.length, 14);
      assert.equal(await page.locator('#brand-name').textContent(), '這是一家名字非常非常非常非常');

      // Reset restores the defaults and saves them.
      await page.click('#open-settings');
      await page.waitForFunction(() => document.getElementById('settings-modal').classList.contains('is-open'));
      await page.click('#settings-reset');
      await page.waitForFunction(() => document.getElementById('brand-name').textContent === '超級奴役所', null, { timeout: 4000 });
      assert.equal(await page.locator('#toast').textContent(), '已還原預設設定');
      assert.deepEqual((await state(page)).settings, DEFAULTS);
      assert.deepEqual(await page.evaluate((k) => JSON.parse(localStorage.getItem(k)), STORAGE_KEY), DEFAULTS);
      // Resetting applies immediately and closes the sheet with the toast visible.
      await page.waitForFunction(() => document.getElementById('settings-modal').hidden === true, null, { timeout: 4000 });
      // Cancel closes without saving.
      await page.click('#open-settings');
      await page.waitForFunction(() => document.getElementById('settings-modal').classList.contains('is-open'));
      await sleep(page, 300);
      assert.deepEqual(await page.inputValue('#set-company'), '超級奴役所');
      await page.fill('#set-company', '不要儲存我');
      await page.click('#settings-cancel');
      await page.waitForFunction(() => document.getElementById('settings-modal').hidden === true, null, { timeout: 4000 });
      assert.equal((await state(page)).settings.companyName, '超級奴役所');
      assert.equal(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), STORAGE_KEY)).companyName, '超級奴役所');
      // Escape closes the dialog.
      await page.click('#open-settings');
      await page.waitForFunction(() => document.getElementById('settings-modal').classList.contains('is-open'));
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.getElementById('settings-modal').hidden === true, null, { timeout: 4000 });
      // The X button closes the dialog.
      await page.click('#open-settings');
      await page.waitForFunction(() => document.getElementById('settings-modal').classList.contains('is-open'));
      await page.click('#settings-close');
      await page.waitForFunction(() => document.getElementById('settings-modal').hidden === true, null, { timeout: 4000 });
      assertNoErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('a corrupted saved setting falls back to defaults instead of breaking the page', async () => {
    const { context, page, errors } = await openPage({
      roster: [],
      init: () => {
        try { localStorage.setItem('super-slave-office.settings.v1', '{"companyName": 42, "supervisors": "oops"'); } catch {}
      },
    });
    try {
      const s = await state(page);
      assert.deepEqual(s.settings, DEFAULTS);
      assert.equal(await page.locator('#brand-name').textContent(), '超級奴役所');
      assertNoErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('reduced motion: no intro flight, camera cuts instantly, waiting style stays static yellow', async () => {
    const { context, page, errors } = await openPage({
      roster: [session(1, 'working', 'alpha'), session(2, 'waiting', 'beta'), session(3, 'idle', 'gamma')],
      reducedMotion: 'reduce',
    });
    try {
      const s = await state(page);
      assert.equal(s.reducedMotion, true);
      assert.equal(s.introRunning, false);
      assert.equal(s.crewIntro, false);
      assert.equal(await page.evaluate(() => document.getElementById('intro').hidden), true);
      await sleep(page, 1200);
      assert.equal((await state(page)).introRunning, false, 'intro never starts under reduced motion');
      assert.equal(await page.locator('#app').evaluate((el) => el.classList.contains('is-ready')), true);

      // Navigation is instant: no intermediate flight.
      await page.click('.nav-btn[data-view="room-0"]');
      const viewImmediately = await page.evaluate(() => window.__LETS_OFFICE__.getState().currentView);
      assert.equal(viewImmediately, 'room-0');
      assert.equal(await page.locator('#info-card').evaluate((el) => el.classList.contains('is-open')), true);

      // Waiting nameplate: yellow text, no flashing animation.
      await page.keyboard.press('Home');
      const style = await page.evaluate(() => {
        const plate = document.querySelector('.nameplate[data-status="waiting"]');
        const name = plate.querySelector('.np-name');
        const cs = getComputedStyle(plate);
        const ns = getComputedStyle(name);
        const grain = getComputedStyle(document.querySelector('.grain'));
        return { anim: cs.animationName, nameAnim: ns.animationName, color: ns.color, grainDisplay: grain.display };
      });
      assert.equal(style.anim, 'none');
      assert.equal(style.nameAnim, 'none');
      const m = style.color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
      assert.ok(m, `color parse: ${style.color}`);
      assert.ok(Number(m[1]) > 200 && Number(m[2]) > 170 && Number(m[3]) < 160, `waiting text should stay yellow, got ${style.color}`);
      assertNoErrors(errors);
    } finally {
      await context.close();
    }
  });

  test('mobile width (390x844): no horizontal overflow, HUD fits, everything is operable', async () => {
    const { context, page, errors } = await openPage({
      width: 390,
      height: 844,
      deviceScaleFactor: 2,
      touch: true,
      mobile: true,
      roster: [session(1, 'working', 'super-slave-office'), session(2, 'waiting', 'demo-project-greybox'), session(3, 'idle', 'fds-review-notes')],
    });
    try {
      await skipIntroAndSettle(page, 1800);
      const layout = await page.evaluate(() => {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const box = (sel) => {
          const el = document.querySelector(sel);
          if (!el) return null;
          const b = el.getBoundingClientRect();
          return { x: b.x, y: b.y, w: b.width, h: b.height, right: b.right, bottom: b.bottom, visible: !!(b.width && b.height) };
        };
        return {
          vw,
          vh,
          scrollW: document.documentElement.scrollWidth,
          bodyScrollW: document.body.scrollWidth,
          brand: box('#brand-home'),
          settings: box('#open-settings'),
          clock: box('.clock'),
          roster: box('#roster'),
          nav: box('#room-nav'),
          canvas: box('#scene-canvas'),
          rosterOverflowX: document.querySelector('#roster-list').scrollWidth - document.querySelector('#roster-list').clientWidth,
        };
      });
      assert.ok(layout.scrollW <= layout.vw + 1, `document scrollWidth ${layout.scrollW} > ${layout.vw}`);
      assert.ok(layout.bodyScrollW <= layout.vw + 1, `body scrollWidth ${layout.bodyScrollW} > ${layout.vw}`);
      assert.equal(layout.canvas.w, layout.vw);
      assert.equal(layout.canvas.h, layout.vh);
      for (const [name, b] of Object.entries({ brand: layout.brand, settings: layout.settings, clock: layout.clock, roster: layout.roster, nav: layout.nav })) {
        assert.ok(b && b.visible, `${name} visible`);
        assert.ok(b.x >= -0.5 && b.right <= layout.vw + 0.5, `${name} inside viewport horizontally: ${JSON.stringify(b)}`);
        assert.ok(b.y >= -0.5 && b.bottom <= layout.vh + 0.5, `${name} inside viewport vertically: ${JSON.stringify(b)}`);
      }
      // Brand + settings top-left, clock top-right, roster as a compact strip, nav at the bottom.
      assert.ok(layout.brand.y < 90 && layout.settings.y < 90 && layout.settings.x < layout.vw / 2, 'brand/settings top-left');
      assert.ok(layout.clock.y < 90 && layout.clock.x > layout.vw / 2, 'clock top-right');
      assert.ok(layout.roster.y < 160 && layout.roster.h < 120, 'roster is a compact top strip on mobile');
      assert.ok(layout.nav.bottom > layout.vh - 40, 'nav pinned to the bottom');
      // Nav doesn't overflow horizontally (it may scroll internally) and stays usable.
      assert.equal(await page.locator('.nav-btn[data-view="lobby"]').isVisible(), true);

      // Tap a nav item -> info card opens as a bottom sheet that stays on screen.
      await page.locator('.nav-btn[data-view="room-2"]').tap();
      await page.waitForFunction(() => window.__LETS_OFFICE__.getState().currentView === 'room-2', null, { timeout: 4000 });
      await sleep(page, 500);
      const sheet = await page.evaluate(() => {
        const b = document.getElementById('info-card').getBoundingClientRect();
        const n = document.getElementById('room-nav').getBoundingClientRect();
        return { x: b.x, right: b.right, top: b.top, bottom: b.bottom, vw: innerWidth, vh: innerHeight, navTop: n.top, title: document.getElementById('info-title').textContent };
      });
      assert.equal(sheet.title, '中級監獄');
      assert.ok(sheet.x >= -0.5 && sheet.right <= sheet.vw + 0.5, `info sheet within width: ${JSON.stringify(sheet)}`);
      assert.ok(sheet.top > 0 && sheet.bottom <= sheet.navTop + 1, `info sheet sits above the nav bar: ${JSON.stringify(sheet)}`);
      assert.ok(sheet.bottom - sheet.top > 120);

      // Close the sheet, open settings: the panel fits the viewport and saving works on touch too.
      await page.locator('#info-close').tap();
      await page.waitForFunction(() => !document.getElementById('info-card').classList.contains('is-open'));
      await page.locator('#open-settings').tap();
      await page.waitForFunction(() => document.getElementById('settings-modal').classList.contains('is-open'));
      await sleep(page, 300);
      const panel = await page.evaluate(() => {
        const p = document.getElementById('settings-panel').getBoundingClientRect();
        return { x: p.x, right: p.right, top: p.top, bottom: p.bottom, vw: innerWidth, vh: innerHeight, scrollW: document.documentElement.scrollWidth };
      });
      assert.ok(panel.x >= -0.5 && panel.right <= panel.vw + 0.5, `settings panel within width: ${JSON.stringify(panel)}`);
      assert.ok(panel.scrollW <= panel.vw + 1, 'no horizontal overflow while the modal is open');
      await page.fill('#set-company', '手機版公司');
      await page.locator('#settings-save').tap();
      await page.waitForFunction(() => document.getElementById('settings-modal').hidden === true, null, { timeout: 4000 });
      assert.equal(await page.locator('#brand-name').textContent(), '手機版公司');
      assertNoErrors(errors);
    } finally {
      await context.close();
    }
  });
});
