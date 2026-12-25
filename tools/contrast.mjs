/**
 * The least contrast of every text with the pixels behind it: node tools/contrast.mjs [hardware] [WIDTHxHEIGHT ...]
 * Both themes, with the light in the middle, at its widest, and as far to either side as drift and pointer take it.
 */
import { PNG, hold, launch, serve } from './browser.mjs';

const sizes = process.argv.slice(2).filter((one) => /^\d+x\d+$/.test(one));
const server = await serve();
const browser = await launch('chromium', process.argv.includes('hardware'));
const light = (rgb) => rgb.reduce((sum, byte, k) => sum + [0.2126, 0.7152, 0.0722][k] * (byte <= 10.3 ? byte / 255 / 12.92 : ((byte / 255 + 0.055) / 1.055) ** 2.4), 0);
let isWrong = false;
for (const size of sizes.length ? sizes : ['1440x900', '1920x1080', '2560x1440', '1024x768', '768x1024', '390x844', '320x640', '844x390', '568x320']) {
  const [width, height] = size.split('x').map(Number);
  for (const theme of ['light', 'dark']) {
    const least = new Map();
    for (const beam of [{}, { wide: 1.13 }, { at: -0.2 }, { at: 0.2 }]) {
      const page = await browser.newPage({ viewport: { width, height } });
      await page.addInitScript((kept) => localStorage.setItem('cellucid-landing-theme', kept), theme);
      await hold(page, beam);
      await page.goto(`${server.url}/`);
      await page.waitForSelector('.is-live', { state: 'attached', timeout: 60000 });
      await page.waitForTimeout(700);
      const texts = await page.evaluate(() => {
        const found = [];
        for (const one of document.querySelectorAll('h1, .docs, footer a, .themes svg, .logo')) {
          const range = document.createRange();
          range.selectNodeContents(one);
          for (const box of one instanceof SVGElement ? [one.getBoundingClientRect()] : range.getClientRects()) {
            found.push({ name: one.textContent.trim().slice(0, 14) || one.closest('label')?.title || 'logo', needs: one.matches('svg') ? 3 : 4.5, ink: getComputedStyle(one).color.match(/[\d.]+/g).map(Number), box: [box.left, box.top, box.right, box.bottom] });
          }
        }
        for (const one of document.querySelectorAll('header, main, footer')) one.style.visibility = 'hidden';
        return found;
      });
      const { data, width: across, height: down } = PNG.sync.read(await page.screenshot({ timeout: 60000 }));
      for (const { name, needs, ink, box: [left, top, right, bottom] } of texts) {
        const own = light(ink);
        for (let y = Math.max(0, Math.floor(top)); y < Math.min(down, bottom); y += 1) {
          for (let x = Math.max(0, Math.floor(left)); x < Math.min(across, right); x += 1) {
            const under = light([...data.subarray((y * across + x) * 4, (y * across + x) * 4 + 3)]);
            const contrast = (Math.max(own, under) + 0.05) / (Math.min(own, under) + 0.05);
            if (contrast < (least.get(name)?.contrast ?? 99)) least.set(name, { contrast, needs });
          }
        }
      }
      await page.close();
    }
    isWrong ||= [...least.values()].some(({ contrast, needs }) => contrast < needs);
    console.log(`${size} ${theme}: ${[...least].map(([name, { contrast, needs }]) => `${contrast < needs ? '!! ' : ''}${name} ${contrast.toFixed(1)}`).join(' · ')}`);
  }
}
await browser.close();
server.close();
process.exitCode = isWrong ? 1 : 0;
