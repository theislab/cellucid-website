/** How far the still is from the living picture, in 256ths: node tools/seam.mjs [hardware] */
import { PNG, hold, launch, serve } from './browser.mjs';

const server = await serve();
const browser = await launch('chromium', process.argv.includes('hardware'));
for (const [width, height, deviceScaleFactor] of [[1440, 900, 1], [390, 844, 3], [768, 1024, 2], [844, 390, 3], [2560, 1440, 1]]) {
  for (const theme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor });
    const page = await context.newPage();
    await page.addInitScript((kept) => localStorage.setItem('cellucid-landing-theme', kept), theme);
    await hold(page);
    await page.goto(`${server.url}/`);
    await page.waitForSelector('.is-live', { state: 'attached', timeout: 60000 });
    await page.waitForTimeout(4000);
    const shot = async () => PNG.sync.read(await page.screenshot({ timeout: 60000 }));
    await page.evaluate(() => { for (const one of document.querySelectorAll('header, main, footer')) one.style.visibility = 'hidden'; });
    const live = await shot();
    await page.evaluate(() => { document.querySelector('canvas').remove(); document.documentElement.classList.remove('is-live', 'is-settled'); });
    await page.waitForTimeout(300);
    const still = await shot();
    let [sum, most, where, many] = [0, 0, '', 0];
    for (let k = 0; k < live.data.length; k += 4) {
      const off = Math.max(...[0, 1, 2].map((c) => Math.abs(live.data[k + c] - still.data[k + c])));
      sum += off;
      many += off > 4 ? 1 : 0;
      if (off > most) [most, where] = [off, `${(k / 4) % live.width},${Math.floor(k / 4 / live.width)}`];
    }
    const pixels = live.data.length / 4;
    console.log(`${width}x${height}@${deviceScaleFactor} ${theme}: mean ${(sum / pixels).toFixed(2)}, over 4 in ${(100 * many / pixels).toFixed(2)} % of the pixels, most ${most} at ${where}`);
    await context.close();
  }
}
await browser.close();
server.close();
