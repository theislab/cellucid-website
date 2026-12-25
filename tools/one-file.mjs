/** Writes the page as one file that asks for nothing, to look at anywhere: node tools/one-file.mjs FILE */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { root } from './browser.mjs';

const read = (name) => readFile(resolve(root, 'site', name), 'utf8');
const data = async (name, type) => `data:${type};base64,${(await readFile(resolve(root, 'site', name))).toString('base64')}`;
const replaced = async (text, pattern, make) => {
  const found = [...text.matchAll(pattern)];
  if (found.length === 0) throw new Error(`nothing matches ${pattern}`);
  const parts = await Promise.all(found.map((match) => make(...match)));
  return text.replace(pattern, () => parts.shift());
};

let page = await read('index.html');
// Left out: what speaks of the address the page has in the end, and what fetches ahead.
page = page.replace(/^ *<(?:script src="arrival\.js"|meta http-equiv|link rel="(?:preload|icon|canonical)"|meta (?:property|name)="(?:og|twitter):).*\n/gm, '');
page = await replaced(page, /<link rel="stylesheet" href="([^"]+)">/g, async (_, name) => `<style>\n${await replaced(`${await read(name)}/**/`, /url\('([^']+)'\)|\/\*\*\/$/g, async (all, font) => (font ? `url('${await data(`landing/${font}`, 'font/woff2')}')` : ''))}</style>`);
page = await replaced(page, /<script( type="module")? src="([^"]+)"><\/script>/g, async (_, kind = '', name) => `<script${kind}>\n${await read(name)}</script>`);

const file = resolve(process.argv[2]);
await mkdir(dirname(file), { recursive: true });
await writeFile(file, page);
console.log(`${file} ${(page.length / 1000).toFixed(1)} KB`);
