import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
const logs=[]; page.on('pageerror', e => logs.push('PAGEERROR '+e.message));
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.evaluate(() => window.__sandbox.load({cells: Array(12).fill({source:''})}));
await page.waitForTimeout(200);
const fields = page.locator('math-field');
const steps = [
  ['Alt+r', ':1.2*kilogram/meter^3'], ['g:9.81*meter/second^2'], ['h:100*meter'], ['p:', 'Alt+r', '*g*h'],
  ['pound:0.45359237*kilogram'], ['poundf:pound*9.80665*meter/second^2'], ['psi:poundf/inch^2'],
  ['p=psi'],                              // plain word psi: the pressure unit
  ['Alt+y', ':3'],                        // greek psi := 3, a different name
  ['psi', 'Control+Equal', 'Alt+y'],      // psi == greek psi ? -> False
  ['Alt+y', '='],                         // greek psi = -> 3
  ['psi='],                               // plain word psi -> 6894.76 pascal
];
for (let i=0;i<steps.length;i++) {
  await fields.nth(i).click(); await page.waitForTimeout(250);
  for (const s of steps[i]) { if (/^(Alt|Control)/.test(s)) await page.keyboard.press(s); else await page.keyboard.type(s,{delay:20}); }
}
await fields.nth(11).evaluate(f=>f.blur()); await page.waitForTimeout(300);
console.table(await page.evaluate(() => [...document.querySelectorAll('.cell')].map(el => ({ src: el.dataset.src, shown: el.querySelector('math-field').value, out: el.querySelector('.out').textContent.split('\n').slice(0,1).join(' ') }))));
await page.screenshot({ path: '/tmp/psi-ui.png' });
console.log(logs);
await browser.close();
