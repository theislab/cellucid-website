// What www.cellucid.com serves: `node --test tests/`, with nothing to install. The logo is compared with the web app's
// repository, theislab/cellucid: at CELLUCID_WEB_ROOT, else in the folder beside this one.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const SITE = fileURLToPath(new URL('../site/', import.meta.url));
const APP = 'https://app.cellucid.com';
const read = name => readFileSync(path.join(SITE, name), 'utf8');
const scripts = page => [...page.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)].map(([, about, text]) => ({ about, text }));

/** Where `code` sends a browser that opens `address` (null: it stays), and what it takes away of `kept`. */
async function open(code, address, kept = { workers: [], caches: [] }) {
  let to = null;
  const gone = [];
  const location = Object.assign(new URL(address), { replace(next) { to = new URL(next, address).href; } });
  const navigator = { serviceWorker: { getRegistrations: async () => kept.workers.map(name => ({ unregister: async () => gone.push(name) })) } };
  const caches = { keys: async () => kept.caches, delete: async name => gone.push(name) };
  vm.runInNewContext(code, { window: { location }, location, navigator, caches, console });
  await new Promise(resolve => { setImmediate(resolve); });
  return { to, gone };
}

test('the page asks where a link goes before it does anything else', () => {
  const page = read('index.html');
  const [first] = scripts(page);
  assert.match(first.about, /^ src="arrival\.js"$/, 'the first script is arrival.js, which the browser waits for');
  assert.match(page.slice(0, page.indexOf('<script')), /<head>\s*<meta charset="utf-8">\s*$/, 'only the encoding stands before it');
});

test('a link that names something goes to the app, whole', async () => {
  for (const asked of ['?dataset=pancreas&source=local-demo', '?data=gh%3Aa%2Fb%2Fc.h5ad&cells=5000#x=1&y=%2F', '?annotations=theislab/cellucid-annotation',
    '?session=https%3A%2F%2Fexample.org%2Fa%20b.cellucid-session', '#cellucid_connect=AB12-CD34', '?viewer=embedded']) {
    for (const start of ['/', '/index.html']) assert.equal((await open(read('arrival.js'), `https://www.cellucid.com${start}${asked}`)).to, `${APP}/${asked}`);
  }
});

test('every other address goes to the same one of the app', async () => {
  const [{ text }] = scripts(read('404.html'));
  for (const asked of ['/privacy.html', '/setup.md', '/assets/img/open-in-cellucid.svg', '/a%20b/c?d=e#f']) assert.equal((await open(text, `https://www.cellucid.com${asked}`)).to, APP + asked);
});

test('the front page stays, ends the service worker the app left in the browser, and takes nothing a person kept', async () => {
  const kept = { workers: ['the worker'], caches: ['cellucid-code-2026-12-24.884c6d6b', 'a person\'s own'] };
  assert.deepEqual(await open(read('arrival.js'), 'https://www.cellucid.com/', kept), { to: null, gone: ['the worker', 'cellucid-code-2026-12-24.884c6d6b'] });
});

test('a cellucid package that takes the app from here is told to update', () => {
  // cellucid up to 0.9.9 reads lists of version 1, and says of another that it needs an update.
  assert.deepEqual(JSON.parse(read('cellucid-web-assets.json')), { version: 2 });
});

test('the page asks no other host for anything, and every file it names is there', () => {
  const page = read('index.html');
  assert.ok(page.includes(`href="${APP}/"`), 'the way to the app');
  const loaded = [...page.matchAll(/<(?!a\b)[a-z]+\b[^>]*?\s(?:src|href)="([^"#]+)"/g)].map(([tag, name]) => ({ tag, name })).filter(({ tag }) => !/rel="canonical"/.test(tag));
  for (const { name } of loaded) assert.ok(name.startsWith('data:') || (!/^(?:[a-z]+:)?\//.test(name) && existsSync(path.join(SITE, name.split('?')[0]))), `${name}: a file of site/, named without a leading slash`);
  for (const file of readdirSync(SITE, { recursive: true }).filter(name => /\.(?:html|css|m?js)$/.test(name))) {
    assert.doesNotMatch(read(file), /googletagmanager|google-analytics|fonts\.g(?:oogleapis|static)|@import|url\(['"]?(?:https?:)?\/\//, file);
  }
});

test('the logo and the icons are the web app\'s', t => {
  const app = process.env.CELLUCID_WEB_ROOT ?? fileURLToPath(new URL('../../cellucid/', import.meta.url));
  if (process.env.CELLUCID_WEB_ROOT === undefined && !existsSync(app)) { t.skip(`theislab/cellucid is not at ${app}`); return; }
  for (const [here, there] of [['favicon.ico', 'favicon.ico'], ['favicon.svg', 'assets/img/favicon.svg']]) {
    assert.ok(readFileSync(path.join(SITE, here)).equals(readFileSync(path.join(app, there))), `site/${here} is not theislab/cellucid's ${there}: copy it from there`);
  }
  // The page holds the drawing, not the file: its letters take the page's ink.
  const lines = svg => [...svg.matchAll(/\sd="([^"]+)"/g)].map(([, line]) => line);
  const [logo] = read('index.html').match(/<svg class="logo"[\s\S]*?<\/svg>/);
  assert.deepEqual(lines(logo), lines(readFileSync(path.join(app, 'assets/img/cellucid-logo.svg'), 'utf8')), 'the lines of <svg class="logo"> are those of theislab/cellucid\'s assets/img/cellucid-logo.svg');
});
