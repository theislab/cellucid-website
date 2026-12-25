/**
 * Draws site/landing/preview.jpg, the picture a link to Cellucid shows, 1200 by 630: node tools/preview.mjs [hardware]
 * It is the page by day with its light risen: the logo and the headline, larger, and nothing one could click.
 * index.html describes it in words (og:image:alt): change them with it. The web app's own link picture is the same file.
 */
import { resolve } from 'node:path';
import { hold, launch, root, serve } from './browser.mjs';

const server = await serve();
const browser = await launch('chromium', process.argv.includes('hardware'));
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await hold(page);
await page.goto(`${server.url}/`);
await page.waitForSelector('.is-live', { state: 'attached', timeout: 60000 });
// Set on the elements themselves: the page's policy allows no style from elsewhere.
await page.evaluate(() => {
  for (const one of document.querySelectorAll('.themes, .ways, footer')) one.style.visibility = 'hidden';
  document.querySelector('.ways').style.cssText = 'height: 0; margin: 0; visibility: hidden';
  document.documentElement.style.setProperty('--type', '74px');
  document.querySelector('.logo').style.height = '58px';
  document.querySelector('header').style.paddingTop = '44px';
});
await page.waitForTimeout(1200);
const path = resolve(root, 'site/landing/preview.jpg');
await page.screenshot({ path, type: 'jpeg', quality: 90, timeout: 60000 });
console.log(path);
await browser.close();
server.close();
