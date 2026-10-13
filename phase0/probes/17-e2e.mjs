import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
const logs=[]; page.on('pageerror', e => logs.push('PAGEERROR '+e.message));
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.click('#reset'); await page.waitForTimeout(100);
// clear all cells, then type the PROJECT.md example with real keystrokes
await page.evaluate(() => window.__sandbox.load({cells: Array(9).fill({source:''})}));
await page.waitForTimeout(200);
const keys = ['dens:1.2*u.kilogram/u.meter^3','g:9.81*u.meter/u.second^2','h.tank:100*u.meter','p:dens*g*h.tank','p','cm:0.01*u.meter','d:h.tank+50*cm','j:2','2a'];
const fields = page.locator('math-field');
for (let i=0;i<keys.length;i++) {
  await fields.nth(i).click(); await page.waitForFunction((i)=>document.querySelectorAll('math-field')[i].matches(':focus-within')||document.activeElement===document.querySelectorAll('math-field')[i], i); await page.waitForTimeout(250);
  await page.keyboard.type(keys[i], {delay:15});
  // exit fraction / exponent with ArrowRight is not needed at end of line
}
await page.waitForTimeout(200);
console.table(await page.evaluate(() => window.__last.map(r => ({ src:r.source, result:JSON.stringify(r.result), dim:r.dimensionText, diag:JSON.stringify(r.diagnostics.map(d=>d.code+(d.symbol?':'+d.symbol:''))) }))));
// edit upstream by keystroke: change h
await fields.nth(2).click(); await page.waitForTimeout(250); await page.keyboard.press('Meta+a'); await page.keyboard.type('h.tank:200*u.meter',{delay:15}); await page.waitForTimeout(150);
console.log('after h:=200 m ->', await page.evaluate(() => JSON.stringify(window.__last.slice(3,5).map(r=>r.result))));
await page.screenshot({ path: '/tmp/sandbox.png' });
console.log(logs);
await browser.close();
