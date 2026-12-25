/**
 * The page as a visitor meets it, in the browsers named (else all three): node tools/walk.mjs [chromium] [firefox] [webkit]
 * Firefox needs a window: xvfb-run --auto-servernum -- node tools/walk.mjs
 */
import assert from 'node:assert/strict';
import { PNG, launch, serve, withCard } from './browser.mjs';

const WINDOWS = [[1440, 900], [1920, 1080], [2560, 1440], [1024, 768], [768, 1024], [390, 844], [320, 640], [844, 390]];
const LINKS = ['Open Cellucid', 'Documentation', 'Helmholtz Munich', 'GitHub', 'Terms', 'Privacy'];
const PAPER = { light: 'rgb(251, 250, 248)', dark: 'rgb(9, 10, 14)' };
const server = await serve();

/** Waits until `ask` in the page answers with `wanted`. */
async function until(page, ask, wanted = true, about) {
  const end = Date.now() + 30000;
  for (;;) {
    const answer = await page.evaluate(ask, about);
    try { assert.deepEqual(answer, wanted); return; } catch (error) { if (Date.now() > end) throw error; }
    await page.waitForTimeout(50);
  }
}
const isLive = () => document.documentElement.classList.contains('is-live');
const draws = () => window.draws;
const looks = () => [document.documentElement.dataset.theme, document.querySelector('input:checked').value, getComputedStyle(document.documentElement).backgroundColor];
/** Pictures drawn while the browser shows `count` frames. */
const drawsIn = async (count) => {
  const before = window.draws;
  for (let k = 0; k < count; k += 1) await new Promise((done) => { requestAnimationFrame(done); });
  return window.draws - before;
};
/** True where the words stand above the cell's edge, whole in the window's width, and nothing covers a link. */
const isWhole = () => {
  const box = (one) => one.getBoundingClientRect();
  const above = box(document.querySelector('main')).bottom <= box(document.querySelector('.picture')).top + 1;
  const parts = [...document.querySelectorAll('h1, a, .logo, .themes label')].map(box);
  const within = parts.every(({ left, right }) => left >= 0 && right <= innerWidth + 0.5);
  const apart = parts.every((a, i) => parts.every((b, k) => i === k || a.right <= b.left + 0.5 || b.right <= a.left + 0.5 || a.bottom <= b.top + 0.5 || b.bottom <= a.top + 0.5));
  return { above, within, apart };
};
const WHOLE = { above: true, within: true, apart: true };

const WALKS = {
  async 'the words and the still need no script of the picture; every window holds the page'({ open }) {
    const page = await open({ route: (one) => one.route('**/horizon.js', (route) => route.fulfill({ contentType: 'text/javascript', body: '' })) });
    assert.equal(await page.getByRole('heading', { level: 1 }).innerText().then((text) => text.replace(/\s+/g, ' ')), 'Explore and analyze single-cell data in your browser');
    assert.ok(await page.getByRole('img', { name: 'Cellucid' }).isVisible());
    for (const name of LINKS) assert.ok(await page.getByRole('link', { name, exact: true }).isVisible(), name);
    await until(page, () => ['400 40px "STIX Two Text"', '500 16px Inter'].map((face) => document.fonts.check(face)), [true, true]);
    await until(page, () => getComputedStyle(document.querySelector('.day'), '::before').opacity, '1');
    for (const [width, height] of WINDOWS) {
      await page.setViewportSize({ width, height });
      await until(page, isWhole, WHOLE);
      assert.equal(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight), 0, `${width}x${height} scrolls`);
    }
    // Type twice as large, as people set it in their browser.
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    for (const [width, height] of [[1440, 900], [390, 844], [844, 390]]) {
      await page.setViewportSize({ width, height });
      await until(page, () => document.querySelector('main').getBoundingClientRect().bottom <= document.querySelector('.picture').getBoundingClientRect().top + 1);
    }
  },

  async 'the logo is round at the top and at the bottom, in windows that give it a fraction of a pixel too'({ open, forgive }) {
    const page = await open({});
    const cut = [];
    for (const width of [320, 390, 900, 1000, 1100, 1200, 1280, 1366, 1440, 1536, 1600, 1728, 1920]) {
      await page.setViewportSize({ width, height: 800 });
      const { x, y, height } = await page.locator('.logo').boundingBox();
      forgive(/^Refused to apply a stylesheet/);
      const { data, width: across, height: down } = PNG.sync.read(await page.screenshot({ clip: { x: Math.floor(x) - 2, y: Math.floor(y) - 2, width: Math.ceil(height) + 2, height: Math.ceil(height) + 5 } }));
      const isCoral = (at) => data[at] - data[at + 2] > 40;
      const rows = Array.from({ length: down }, (_, row) => Array.from({ length: across }, (_unused, k) => isCoral((row * across + k) * 4)).filter(Boolean).length).filter(Boolean);
      // How deep in a circle of this size a row so wide lies: the outermost one of a whole circle is not a pixel deep.
      for (const [side, row] of [['top', rows[0]], ['bottom', rows.at(-1)]]) if (row * row / (4 * rows.length) > 1.15) cut.push(`${width}: ${side}, ${row} pixels wide`);
    }
    assert.deepEqual(cut, []);
  },

  async 'light, dark, system: by pointer and by keyboard, kept, and there before the first paint'({ open, engine }) {
    const page = await open({ context: { colorScheme: 'dark' } });
    assert.deepEqual(await page.evaluate(looks), ['light', 'light', PAPER.light]);
    const tab = engine === 'webkit' ? 'Alt+Tab' : 'Tab';
    await page.keyboard.press(tab);
    assert.equal(await page.evaluate(() => `${document.activeElement.value} ${getComputedStyle(document.activeElement.parentElement, '::before').outlineStyle}`), 'light solid');
    await page.keyboard.press('ArrowRight');
    await until(page, looks, ['dark', 'dark', PAPER.dark]);
    for (const name of LINKS) {
      await page.keyboard.press(tab);
      assert.equal(await page.evaluate(() => `${document.activeElement.textContent.trim()} ${getComputedStyle(document.activeElement).outlineStyle}`), `${name} solid`);
    }
    await page.reload();
    assert.deepEqual(await page.evaluate(looks), ['dark', 'dark', PAPER.dark]);
    await page.locator('.themes label').nth(2).click();
    await page.emulateMedia({ colorScheme: 'light' });
    await until(page, looks, ['light', 'system', PAPER.light]);
    await page.locator('.themes label').nth(0).click();
    await page.emulateMedia({ colorScheme: 'dark' });
    await until(page, looks, ['light', 'light', PAPER.light]);
  },

  async 'the light rises and moves, turns with the theme, and leaves the still when the card gives up'({ open, forgive }) {
    const page = await open({ route: withCard });
    await until(page, isLive);
    await until(page, () => window.draws > 20);
    assert.ok(await page.evaluate(drawsIn, 30) > 0);
    // What is on the screen just above the rim: coral light by day, and by night.
    const light = async () => {
      const [x, y] = await page.evaluate(() => { const box = document.querySelector('.picture').getBoundingClientRect(); return [Math.round(box.width / 2), Math.round(box.top) - 6]; });
      forgive(/^Refused to apply a stylesheet/);
      const { data } = PNG.sync.read(await page.screenshot({ clip: { x, y, width: 1, height: 1 }, timeout: 60000 }));
      return [...data.subarray(0, 3)];
    };
    const reaches = async (is, what) => { const end = Date.now() + 30000; for (;;) { const seen = await light(); if (is(seen)) return; if (Date.now() > end) throw new Error(`${what}: rgb(${seen})`); await page.waitForTimeout(100); } };
    await reaches(([r, g, b]) => r > 235 && g < 170 && b < 150, 'the light by day');
    await page.locator('.themes label').nth(1).click();
    await reaches(([r, g, b]) => r > 200 && g < 140 && b < 110, 'the light by night');
    await page.evaluate(() => { document.querySelector('canvas').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext(); });
    await until(page, () => [document.documentElement.classList.contains('is-live'), document.querySelectorAll('canvas').length, getComputedStyle(document.querySelector('.night')).visibility], [false, 0, 'visible']);
  },

  async 'who wants no motion has a still frame, and a theme that changes at once'({ open }) {
    const page = await open({ route: withCard, context: { reducedMotion: 'reduce' } });
    await until(page, () => window.draws > 0);
    await page.waitForTimeout(500);
    assert.deepEqual(await page.evaluate(() => [document.documentElement.classList.contains('is-live'), document.getAnimations().length, getComputedStyle(document.querySelector('.day'), '::before').opacity]), [false, 0, '1']);
    assert.equal(await page.evaluate(drawsIn, 30), 0);
    await page.locator('.themes label').nth(1).click();
    assert.deepEqual(await page.evaluate(looks), ['dark', 'dark', PAPER.dark]);
    // The wish can change while the page is open.
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await until(page, isLive);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await until(page, isLive, false);
  },

  async 'without WebGL2 the still stands with its light risen'({ open }) {
    const page = await open({ script: () => { HTMLCanvasElement.prototype.getContext = () => null; } });
    await until(page, () => getComputedStyle(document.querySelector('.day'), '::before').opacity, '1');
    assert.deepEqual(await page.evaluate(() => [document.documentElement.classList.contains('is-live'), document.querySelectorAll('canvas').length]), [false, 0]);
    await page.locator('.themes label').nth(1).click();
    await until(page, () => getComputedStyle(document.querySelector('.night')).opacity, '1');
  },

  async 'on paper the words are dark on white; in a contrast theme the picture is gone'({ open }) {
    const page = await open({ script: () => localStorage.setItem('cellucid-landing-theme', 'dark') });
    await page.emulateMedia({ media: 'print' });
    await until(page, () => [getComputedStyle(document.documentElement).backgroundColor, getComputedStyle(document.querySelector('h1')).color, getComputedStyle(document.querySelector('.picture')).display], ['rgb(255, 255, 255)', 'rgb(20, 23, 31)', 'none']);
    await page.emulateMedia({ media: 'screen', forcedColors: 'active' });
    await until(page, () => getComputedStyle(document.querySelector('.picture')).display, 'none');
  },

  async 'behind another page it draws nothing, and goes on when it is back'({ open, engine }) {
    // The page draws only in frames the browser gives it: Chromium gives a covered page about one a second, Firefox none.
    // This WebKit has no windows that could cover one another.
    if (engine === 'webkit') return 'not to be seen in this build';
    const page = await open({ route: withCard, headed: true });
    await until(page, isLive);
    await until(page, () => window.draws > 5);
    const other = await page.context().newPage();
    await other.goto(`${server.url}/favicon.svg`);
    await other.bringToFront();
    const drawn = async (milliseconds) => { const before = await page.evaluate(draws); await page.waitForTimeout(milliseconds); return await page.evaluate(draws) - before; };
    await drawn(1000);
    const behind = await drawn(3000);
    assert.ok(behind < 10, `${behind} pictures in 3 seconds that nobody sees`);
    const before = await page.evaluate(draws);
    await page.bringToFront();
    await until(page, (count) => window.draws > count + 10, true, before);
    return `${behind} pictures in 3 seconds`;
  },

  async 'as this machine is'({ open }) {
    const page = await open({ context: { viewport: { width: 1440, height: 900 } }, script: () => {
      window.beats = [];
      const beat = () => { window.beats.push(performance.now()); requestAnimationFrame(beat); };
      requestAnimationFrame(beat);
    } });
    await page.waitForTimeout(6000);
    return page.evaluate(async () => {
      const { beats } = window;
      const within = (from, to) => { const gaps = beats.slice(1).map((at, k) => [at, at - beats[k]]).filter(([at]) => at > from && at <= to).map(([, gap]) => gap); return `${(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length).toFixed(0)} ms a frame, longest ${Math.max(...gaps).toFixed(0)}`; };
      const paint = performance.getEntriesByName('first-contentful-paint')[0]?.startTime;
      const from = performance.now();
      document.querySelectorAll('.themes input')[1].click();
      await new Promise((done) => { setTimeout(done, 1500); });
      return `${document.documentElement.classList.contains('is-live') ? 'living picture' : 'still'}; first paint ${paint?.toFixed(0)} ms; first 4 s ${within(0, 4000)}; then ${within(4000, 6000)}; theme shown after ${(beats.filter((at) => at > from)[1] - from).toFixed(0)} ms, its turn ${within(from, from + 900)}`;
    });
  },
};

const named = process.argv.slice(2);
let failed = 0;
for (const engine of named.length ? named : ['chromium', 'firefox', 'webkit']) {
  for (const [name, walk] of Object.entries(WALKS)) {
    const wrong = [];
    let browser;
    const open = async ({ context = {}, route, script, headed = false }) => {
      browser = await launch(engine, false, headed);
      const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, ...context })).newPage();
      page.on('console', (message) => { if (message.type() === 'error') wrong.push(message.text()); });
      page.on('pageerror', (error) => wrong.push(String(error)));
      page.on('request', (request) => { if (!request.url().startsWith(server.url)) wrong.push(`asked ${request.url()}`); });
      await page.addInitScript(() => {
        window.draws = 0;
        const { drawArrays } = WebGL2RenderingContext.prototype;
        WebGL2RenderingContext.prototype.drawArrays = function (...all) { window.draws += 1; drawArrays.apply(this, all); };
      });
      if (script) await page.addInitScript(script);
      if (route) await route(page);
      await page.goto(`${server.url}/`);
      return page;
    };
    try {
      // For a screenshot of WebKit, Playwright adds a style of its own, which the page's policy refuses.
      const forgiven = [];
      const said = await walk({ open, engine, forgive: (what) => forgiven.push(what) });
      if (engine === 'webkit') for (const what of forgiven) { const k = wrong.findIndex((one) => what.test(one)); if (k >= 0) wrong.splice(k, 1); }
      assert.deepEqual(wrong, []);
      console.log(`ok   ${engine}: ${name}${said ? `: ${said}` : ''}`);
    } catch (error) {
      failed += 1;
      console.log(`FAIL ${engine}: ${name}\n${String(error.stack).slice(0, 900)}\n${wrong.join('\n')}`);
    }
    await browser?.close();
  }
}
server.close();
process.exitCode = failed ? 1 : 0;
