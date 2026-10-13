import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
const logs=[]; page.on('pageerror', e => logs.push('PAGEERROR '+e.message));
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.evaluate(() => window.__sandbox.load({cells: Array(9).fill({source:''})}));
await page.waitForTimeout(200);
const fields = page.locator('math-field');
const steps = [
  ['Alt+r', ':1.2*kilogram/meter^3'],     // rho := ...
  ['g', ':9.81*meter/second^2'],
  ['h', ':100*meter'],
  ['p', ':', 'Alt+r', '*g*h'],            // p := rho*g*h
  ['p', '='],                              // p=
  ['Alt+Shift+d', ':3*meter'],            // Delta := 3 meter
  ['Alt+Shift+d', '='],                   // Delta=
  ['rho', ':5'],                           // plain word rho: a DIFFERENT name from rho-greek
  ['Alt+r', '='],                          // rho=  (greek)
];
for (let i=0;i<steps.length;i++) {
  await fields.nth(i).click(); await page.waitForTimeout(250);
  for (const s of steps[i]) { if (/^(Alt|Shift)/.test(s)) await page.keyboard.press(s); else await page.keyboard.type(s,{delay:20}); }
}
await fields.nth(8).evaluate(f=>f.blur()); await page.waitForTimeout(250);
console.table(await page.evaluate(() => [...document.querySelectorAll('.cell')].map(el => ({ src: el.dataset.src, shown: el.querySelector('math-field').value, err: el.querySelector('.out').textContent.split('\n')[0] }))));
console.log(logs);
await browser.close();
