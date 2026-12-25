// The front page itself: its letters, its theme, its picture. `node --test tests/`, with nothing to install.
// How it behaves in the browsers is tools/walk.mjs.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { brotliDecompressSync } from 'node:zlib';

const at = name => fileURLToPath(new URL(`../${name}`, import.meta.url));
const page = readFileSync(at('site/index.html'), 'utf8');
const words = html => html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const [, headline] = page.match(/<h1>([\s\S]*?)<\/h1>/);

/** The characters a WOFF2 file has a drawing for (https://www.w3.org/TR/WOFF2/; its cmap table, format 4). */
function characters(name) {
  const file = readFileSync(at(`site/landing/${name}`));
  const tables = file.readUInt16BE(12);
  let head = 48;
  const number = () => { let value = 0; for (;;) { const byte = file[head++]; value = value * 128 + (byte & 127); if (byte < 128) return value; } };
  let [start, cmap] = [0, null];
  for (let k = 0; k < tables; k += 1) {
    const flags = file[head++];
    const tag = flags & 63;
    const own = tag === 63 ? file.toString('latin1', head, head += 4) : '';
    // glyf (10) and loca (11) are packed unless their version is 3, every other table unless it is 0.
    const isPacked = tag === 10 || tag === 11 ? flags >> 6 !== 3 : flags >> 6 !== 0;
    const whole = number();
    const length = isPacked ? number() : whole;
    if (tag === 0 || own === 'cmap') cmap = start;
    start += length;
  }
  const table = brotliDecompressSync(file.subarray(head, head + file.readUInt32BE(20))).subarray(cmap);
  const found = new Set();
  for (let k = 0; k < table.readUInt16BE(2); k += 1) {
    const map = table.subarray(table.readUInt32BE(4 + k * 8 + 4));
    if (map.readUInt16BE(0) !== 4) continue;
    const twice = map.readUInt16BE(6);
    for (let s = 0; s < twice; s += 2) {
      const [last, first] = [map.readUInt16BE(14 + s), map.readUInt16BE(16 + twice + s)];
      for (let code = first; code <= last && code < 0xFFFF; code += 1) found.add(String.fromCharCode(code));
    }
  }
  return found;
}

test('the page\'s own typefaces have every letter it writes', () => {
  const missing = (text, name) => [...new Set(text)].filter(letter => !characters(name).has(letter));
  assert.deepEqual(missing(words(headline), 'stix-two-text-headline.woff2'), [], 'the headline changed: run tools/fonts.py');
  const rest = [...page.matchAll(/<(a|legend)\b[^>]*>([\s\S]*?)<\/\1>/g)].map(([, , text]) => words(text)).join('');
  assert.deepEqual(missing(rest, 'inter-latin.woff2'), [], 'a letter outside Basic Latin: add it in tools/fonts.py');
});

/** theme.js in a page of its own: what it shows, and ways to choose. */
function themes({ kept = null, isDark = false, keeps = true } = {}) {
  const store = new Map(kept === null ? [] : [['cellucid-landing-theme', kept]]);
  const heard = {};
  const listen = (event, work) => { (heard[event] ??= []).push(work); };
  const inputs = ['light', 'dark', 'system'].map(value => ({ name: 'theme', value, checked: value === 'light' }));
  const bar = { content: '' };
  const system = { matches: isDark, addEventListener: (_, work) => listen('system', work) };
  const root = { dataset: {}, classList: { add() {} } };
  const refuse = () => { throw new Error('refused'); };
  vm.runInNewContext(readFileSync(at('site/landing/theme.js'), 'utf8'), {
    document: { documentElement: root, querySelectorAll: () => inputs, querySelector: () => bar, addEventListener: listen, dispatchEvent() {} },
    localStorage: keeps ? { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) } : { getItem: refuse, setItem: refuse },
    matchMedia: () => system, addEventListener: listen, requestAnimationFrame: work => work(), Event: class {},
  });
  const say = (event, about) => heard[event].forEach(work => work(about));
  return {
    shows: () => [root.dataset.theme, inputs.find(one => one.checked).value, bar.content],
    choose: value => say('change', { target: { name: 'theme', value } }),
    computerTurns(dark) { system.matches = dark; say('system'); },
    otherTab: value => say('storage', { key: 'cellucid-landing-theme', newValue: value }),
    kept: () => store.get('cellucid-landing-theme') ?? null,
  };
}

test('the theme is light until a person chooses, and a choice is kept', () => {
  const css = readFileSync(at('site/landing/page.css'), 'utf8');
  const [light, dark] = [...css.matchAll(/--paper: (#\w+);/g)].map(([, color]) => color);
  const first = themes({ isDark: true });
  assert.deepEqual(first.shows(), ['light', 'light', light]);
  assert.equal(first.kept(), null, 'nothing is kept before a choice');
  first.choose('dark');
  assert.deepEqual([...first.shows(), first.kept()], ['dark', 'dark', dark, 'dark']);
  assert.deepEqual(themes({ kept: 'dark' }).shows(), ['dark', 'dark', dark]);
  assert.deepEqual(themes({ kept: 'purple', isDark: true }).shows(), ['light', 'light', light], 'what is not a choice is light');
});

test('"as the system" follows the computer, only then; tabs agree; a browser that keeps nothing still switches', () => {
  const one = themes({ kept: 'system' });
  assert.equal(one.shows()[0], 'light');
  one.computerTurns(true);
  assert.deepEqual(one.shows().slice(0, 2), ['dark', 'system']);
  one.choose('light');
  one.computerTurns(false);
  one.computerTurns(true);
  assert.deepEqual(one.shows().slice(0, 2), ['light', 'light']);
  one.otherTab('dark');
  assert.deepEqual(one.shows().slice(0, 2), ['dark', 'dark']);
  const closed = themes({ keeps: false });
  closed.choose('dark');
  assert.equal(closed.shows()[0], 'dark');
});

test('the still is what tools/still.mjs writes', () => {
  execFileSync(process.execPath, [at('tools/still.mjs'), '--check'], { stdio: 'pipe' });
});

test('the picture a link shows is there, in the size and with the words the page says', () => {
  const said = name => page.match(new RegExp(`<meta property="og:${name}" content="([^"]+)">`))[1];
  const home = page.match(/<link rel="canonical" href="([^"]+)">/)[1];
  assert.ok(said('image').startsWith(home));
  const file = readFileSync(at(`site/${said('image').slice(home.length)}`));
  // The size stands in a JPEG's frame header, behind its other segments.
  let k = 2;
  while (![0xC0, 0xC1, 0xC2].includes(file[k + 1])) k += 2 + file.readUInt16BE(k + 2);
  assert.deepEqual([file.readUInt16BE(k + 7), file.readUInt16BE(k + 5)].map(String), [said('image:width'), said('image:height')]);
  assert.ok(said('image:alt').includes(words(headline)));
});
