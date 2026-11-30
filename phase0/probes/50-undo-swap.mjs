// F030: does Cmd+Z after focusing a display cell bring the displayed value back INTO the cell source?
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage();
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(1000);
await page.click('#add'); await page.waitForTimeout(200);
const f = page.locator('math-field').last(); // new cell, typed into
await f.click(); await page.waitForTimeout(100); await page.keyboard.type('2*3='); await page.waitForTimeout(100); await page.click('h3'); await page.waitForTimeout(150);
const state = async (label) => console.log(label.padEnd(26), JSON.stringify(await page.evaluate(() => {
  const el = [...document.querySelectorAll('.cell')].at(-1);
  return { src: el.dataset.src, field: el.querySelector('math-field').value, out: el.querySelector('.out').textContent.split('\n')[0] };
})));
await state('unfocused');
await f.click(); await page.waitForTimeout(150); await state('after click in');
for (let k = 1; k <= 3; k++) { await page.keyboard.press('Meta+KeyZ'); await page.waitForTimeout(150); await state(`after Cmd+Z #${k}`); }
await page.click('h3'); await page.waitForTimeout(150); await state('after click out');
console.log('serialized:', await page.evaluate(() => JSON.stringify(window.__sandbox.model().cells.at(-1))));
await browser.close();
