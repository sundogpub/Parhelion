import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.click('#add'); await page.waitForTimeout(200);
const idx = (await page.locator('math-field').count()) - 1;
const field = page.locator('math-field').nth(idx);
const val = () => field.evaluate(f => f.value);
const focus = async () => { await field.click(); await page.waitForTimeout(250); };
await field.evaluate(f => { f.inlineShortcuts = { ':': '\\coloneq', '*': '\\cdot' }; f.value = 'x_{\\mathrm{abs}}'; });
await focus(); await page.keyboard.press('End'); // caret after whole expression
await page.keyboard.press('ArrowLeft');            // into the subscript?
await page.keyboard.type('z', {delay:30});
console.log('edit inside mathrm subscript, typed z:', await val());
await field.evaluate(f => { f.value = 'x_{\\mathrm{abs}}'; });
await focus(); await page.keyboard.press('End'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.type('Q', {delay:30});
console.log('typed Q one further left:', await val());
// Backspace inside
await field.evaluate(f => { f.value = 'x_{\\mathrm{abs}}'; });
await focus(); await page.keyboard.press('End'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Backspace'); 
console.log('backspace inside:', await val());
// blur conversion of raw dot names
await field.evaluate(f => { f.value=''; });
await focus(); await page.keyboard.type('x.abs:u.meter', {delay:25});
console.log('raw typed:', await val());
const conv = await field.evaluate(f => { const v=f.value.replace(/(\\?[A-Za-z][A-Za-z0-9]*)\.([A-Za-z][A-Za-z0-9]*)/g,(_,b,n)=>`${b}_{\\mathrm{${n}}}`); f.value=v; return f.value; });
console.log('after blur-style conversion:', conv);
await browser.close();
