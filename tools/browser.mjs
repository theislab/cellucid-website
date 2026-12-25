/** A server for site/, the browsers, and the picture held at one moment: what the tools here share. */
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The browsers are those of the web app's repository, a folder beside this one or named by CELLUCID_WEB_ROOT.
const playwrightHome = resolve(process.env.CELLUCID_WEB_ROOT ?? resolve(root, '../cellucid'), 'package.json');
const playwright = createRequire(playwrightHome)('playwright-core');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

export async function serve(folder = 'site') {
  const server = createServer(async (request, response) => {
    try {
      const path = join(root, folder, new URL(request.url, 'http://x').pathname.replace(/\/$/, '/index.html'));
      response.setHeader('content-type', TYPES[extname(path)] ?? 'application/octet-stream');
      response.end(await readFile(path));
    } catch {
      response.statusCode = 404;
      response.end();
    }
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  return { root, url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

export async function launch(engine, hardware = false, headed = engine === 'firefox') {
  const gl = hardware ? ['--enable-gpu', '--use-gl=angle', '--use-angle=gl-egl'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  // Firefox has WebGL2 here only with a window, under Xvfb.
  return playwright[engine].launch({
    args: engine === 'chromium' ? ['--ignore-gpu-blocklist', ...gl] : [],
    headless: !headed,
    firefoxUserPrefs: { 'webgl.force-enabled': true, 'webgl.forbid-software': false },
  });
}

export const { PNG } = createRequire(playwrightHome)('playwright-core/lib/utilsBundle');

async function rewrite(page, changes) {
  await page.route('**/horizon.js', async (route) => {
    const response = await route.fetch();
    let body = await response.text();
    for (const [from, to] of changes) {
      if (body.replace(from, () => to) === body) throw new Error(`horizon.js has no ${from} any more`);
      body = body.replace(from, () => to);
    }
    await route.fulfill({ response, body });
  });
}

/** What the page leaves to its still on a machine without a graphics card: here the processor may draw, however long it takes. */
const AS_A_CARD = [[/const NO_CARD = .*/, 'const NO_CARD = /^$/;'], ['failIfMajorPerformanceCaveat: true', ''], [/const SLOW = \d+/, 'const SLOW = 1e9']];
export const withCard = (page) => rewrite(page, AS_A_CARD);

/** Holds the living picture with its light risen: `at` its angle on the rim (it drifts from -0.1 to 0.1, and a pointer adds as much), `wide` its width (0.87 to 1.13). */
export const hold = (page, { at = 0, wide = 1 } = {}) => rewrite(page, [
  ...AS_A_CARD, [/risen = Math\.min\(1, risen \+ [^;]+;/, 'risen = 1;'],
  ['0.1 * Math.sin(drift * 0.09) + lead.at', String(at)], ['(1 + 0.13 * Math.sin(drift * 0.13))', String(wide)],
]);
