// Takes the game's screenshots with Playwright's Chromium: serves game/ already
// running on localhost, opens each ?shot= scene, waits for window.__shotReady and
// saves a JPEG. Usage: node shot.mjs <port> (shots.json lists name + query).
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';

const port = process.argv[2] ?? '8123';
const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (err) => console.error('pageerror:', String(err)));
page.on('console', (msg) => {
  if (msg.type() === 'error') console.error('console error:', msg.text());
});
for (const shot of shots) {
  const url = `http://localhost:${port}/index.html${shot.query}`;
  await page.goto(url, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 15000 });
  } catch {
    console.error(`shot ${shot.name}: __shotReady never set, saving anyway`);
  }
  await page.waitForTimeout(300);
  const jpg = await page.screenshot({ type: 'jpeg', quality: 85 });
  writeFileSync(new URL(`./screenshots/${shot.name}`, import.meta.url), jpg);
  console.log(shot.name, '->', jpg.length, 'bytes');
}
await browser.close();
