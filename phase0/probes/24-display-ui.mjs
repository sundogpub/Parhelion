import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
const logs=[]; page.on('pageerror', e => logs.push('PAGEERROR '+e.message)); page.on('console', m => m.type()==='error' && !/Failed to load/.test(m.text()) && logs.push(m.text()));
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.evaluate(() => window.__sandbox.load({cells: Array(7).fill({source:''})}));
await page.waitForTimeout(200);
const fields = page.locator('math-field');
const focusField = async (i) => { await fields.nth(i).click(); await page.waitForTimeout(250); };
const keys = ['x:2*meter', 'x=', 'dens:1.2*kilogram/meter^3', 'dens=', 'meter:3', 'y:x*x', 'y='];
for (let i=0;i<keys.length;i++){ await focusField(i); await page.keyboard.type(keys[i],{delay:20}); }
await focusField(0); await page.keyboard.press('Meta+a'); await page.waitForTimeout(100); // blur last field, refocus first
await page.waitForTimeout(200);
const snap = () => page.evaluate(() => [...document.querySelectorAll('.cell')].map(el => ({ field: el.querySelector('math-field').value, src: el.dataset.src, err: el.querySelector('.out').textContent.split('\n')[0] })));
console.log('--- after typing (cell 0 focused)'); console.table(await snap());
// change upstream: x := 5 meter, then blur
await page.keyboard.type('x:5*meter',{delay:20}); 
await focusField(6); await page.waitForTimeout(150);
await page.evaluate(() => document.activeElement.blur()); await page.waitForTimeout(200);
console.log('--- after x:=5 meter, all blurred'); console.table(await snap());
// refocus a display cell: source restored?
await focusField(1); console.log('focused display cell field value:', await fields.nth(1).evaluate(f=>f.value));
// serialize: decoration must not leak
await page.click('#save'); const ser = JSON.parse(await page.textContent('#ser'));
console.log('serialized sources:', ser.cells.map(c=>c.source));
console.log(logs);
await page.screenshot({path:'/tmp/display.png'});
await browser.close();
