// F030 / D021: after focusing a display cell, can Cmd+Z bring the displayed value INTO the cell source?
// Before D021 (result written into the editable field): yes, "2*3=" became "2*3=6". After D021: must not.
import { chromium } from 'playwright-core';
const browser = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const page = await browser.newPage();
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(1000);
const state = async (label) => console.log(label.padEnd(22), JSON.stringify(await page.evaluate(() => {
  const el = [...document.querySelectorAll('.cell')].at(-1);
  return { src: el.dataset.src, edit: el.querySelector('math-field.edit').value, view: el.querySelector('math-field.view').value,
    showing: el.querySelector('.slot').classList.contains('showing-view') ? 'view' : 'edit' };
})));
await page.click('#add'); await page.waitForTimeout(200);
const slot = page.locator('.cell').last().locator('.slot');
await slot.click(); await page.waitForTimeout(100);
await page.keyboard.type('2*3='); await page.waitForTimeout(100); await state('typed');
await page.click('h3'); await page.waitForTimeout(150); await state('click out');
await slot.click(); await page.waitForTimeout(150); await state('click in');
for (let k = 1; k <= 3; k++) { await page.keyboard.press('Meta+KeyZ'); await page.waitForTimeout(150); await state(`Cmd+Z #${k}`); }
for (let k = 1; k <= 3; k++) { await page.keyboard.press('Shift+Meta+KeyZ'); await page.waitForTimeout(150); }
await state('Shift+Cmd+Z x3');
await page.click('h3'); await page.waitForTimeout(150); await state('click out');
// Tab into a display cell from the previous one must also show the editable source
await page.locator('.cell').nth(3).locator('.slot').click(); await page.keyboard.press('Tab'); await page.waitForTimeout(150);
console.log('Tab into demo p=      ', await page.evaluate(() => {
  const el = document.querySelectorAll('.cell')[4];
  return document.activeElement === el.querySelector('math-field.edit') && !el.querySelector('.slot').classList.contains('showing-view') ? 'editing source' : 'NOT editing'; }));
console.log('demo display          ', await page.evaluate(() => document.querySelectorAll('.cell')[4].querySelector('math-field.view').value));
console.log('serialized:', await page.evaluate(() => JSON.stringify(window.__sandbox.model().cells.at(-1))));
await browser.close();
