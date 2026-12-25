/**
 * Pictures of the page: node tools/look.mjs FOLDER [key=value ...]
 *   size=1440x900,390x844@3  theme=light,dark  wait=3600 (milliseconds after opening)  engine=chromium|firefox|webkit
 *   gl=software|hardware|none (none: the still)  text=no (the picture alone)
 */
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { launch, serve } from './browser.mjs';

const [folder, ...rest] = process.argv.slice(2);
const options = { size: '1440x900,1920x1080,2560x1440,1024x768,768x1024,390x844,320x640,844x390', theme: 'light,dark', wait: '3600', engine: 'chromium', gl: 'hardware', text: 'yes', ...Object.fromEntries(rest.map((one) => one.split('='))) };
const server = await serve();
const browser = await launch(options.engine, options.gl === 'hardware');
await mkdir(folder, { recursive: true });
for (const size of options.size.split(',')) {
  const [, width, height, density] = /^(\d+)x(\d+)(?:@([\d.]+))?$/.exec(size);
  for (const theme of options.theme.split(',')) {
    const context = await browser.newContext({ viewport: { width: +width, height: +height }, deviceScaleFactor: +(density ?? 1) });
    const page = await context.newPage();
    page.on('console', (message) => ['warning', 'error'].includes(message.type()) && !/GL Driver|GPU stall/i.test(message.text()) && console.log(message.text().slice(0, 600)));
    page.on('pageerror', (error) => console.log(String(error)));
    await page.addInitScript((kept) => localStorage.setItem('cellucid-landing-theme', kept), theme);
    if (options.gl === 'none') await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null; });
    await page.goto(`${server.url}/`);
    if (options.text === 'no') await page.evaluate(() => { for (const one of document.querySelectorAll('header, main, footer')) one.style.visibility = 'hidden'; });
    for (const wait of options.wait.split(',')) {
      await page.waitForTimeout(Math.max(0, +wait - await page.evaluate(() => performance.now())));
      await page.screenshot({ path: resolve(folder, `${size}-${theme}-${wait}.png`) });
    }
    console.log(size, theme, await page.evaluate(() => `${document.documentElement.className} ${document.fonts.check('40px "STIX Two Text"')} ${document.documentElement.scrollHeight - innerHeight}`));
    await context.close();
  }
}
await browser.close();
server.close();
