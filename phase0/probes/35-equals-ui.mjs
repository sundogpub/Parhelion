import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1000, height: 640 } });
const logs=[]; page.on('pageerror', e => logs.push('PAGEERROR '+e.message));
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.evaluate(() => window.__sandbox.load({cells: Array(9).fill({source:''})}));
await page.waitForTimeout(200);
const fields = page.locator('math-field');
const steps = [
  ['p:1177.2*pascal'], ['p='], ['p=kilopascal'], ['cm:0.01*meter'], ['L:3*meter'], ['L=cm'],
  ['L', 'Control+Equal', '3*meter'],      // L (bold =) 3 meter  -> True
  ['L', 'Control+Equal', '4*meter'],      // False
  ['L=h'],                                // undefined h
];
for (let i=0;i<steps.length;i++) {
  await fields.nth(i).click(); await page.waitForTimeout(250);
  for (const s of steps[i]) { if (s.startsWith('Control')) await page.keyboard.press(s); else await page.keyboard.type(s,{delay:20}); }
}
await fields.nth(8).evaluate(f=>f.blur()); await page.waitForTimeout(300);
console.table(await page.evaluate(() => [...document.querySelectorAll('.cell')].map((el,i) => ({ src: el.dataset.src, shown: el.querySelector('math-field').value, out: el.querySelector('.out').textContent.split('\n').slice(0,2).join(' ') }))));
await page.screenshot({ path: '/tmp/equals-ui.png' });
console.log(logs);
await browser.close();
