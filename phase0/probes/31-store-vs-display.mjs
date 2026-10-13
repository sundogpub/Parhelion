import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
const logs=[]; page.on('pageerror', e => logs.push('PAGEERROR '+e.message)); page.on('console', m => m.type()==='error' && !/Failed to load/.test(m.text()) && logs.push(m.text()));
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.click('#add'); await page.waitForTimeout(200);
const idx = (await page.locator('math-field').count()) - 1;
const field = page.locator('math-field').nth(idx);
const glyph = () => field.evaluate(f => { const s=[...f.shadowRoot.querySelectorAll('.ML__latex span')].filter(s=>s.children.length===0&&/[a-z]/.test(s.textContent)); return s.slice(0,6).map(x=>x.textContent+':'+getComputedStyle(x).fontStyle).join(' '); });
const clear = async () => { await field.click(); await page.waitForTimeout(250); await page.keyboard.press('Meta+a'); await page.keyboard.press('Backspace'); };

console.log('=== 1. macros: source holds a macro, display expands it');
await field.evaluate(f => { f.macros = { ...f.macros, meter: '\\mathrm{meter}' }; f.value = 'x\\cdot\\meter'; });
await page.waitForTimeout(250);
console.log(' .value                :', await field.evaluate(f => f.value));
console.log(" 'latex-expanded'      :", await field.evaluate(f => f.getValue('latex-expanded')));
console.log(' rendered glyph styles :', await glyph());

console.log('=== 2. onExport: rewrite what getValue/.value return (display tree unchanged)');
await field.evaluate(f => { f.onExport = (from, latex, range) => latex.replace(/\\cdot/g, '*'); f.macros = {...f.macros}; f.value = 'a\\cdot b'; });
await page.waitForTimeout(150);
console.log(' .value                :', await field.evaluate(f => f.value));
console.log(" getValue('latex')     :", await field.evaluate(f => f.getValue('latex')));
console.log(" getValue('latex-expanded'):", await field.evaluate(f => f.getValue('latex-expanded')));
await field.evaluate(f => { f.onExport = (from, latex) => latex; });

console.log('=== 3. typed text intercepted before insertion (beforeinput) -> any string');
await field.evaluate(f => f.addEventListener('beforeinput', (e) => { if (e.data === '#') { e.preventDefault(); f.insert('\\mathrm{PLACEHOLDER}', { format: 'latex' }); } }, true));
await clear(); await page.keyboard.type('a#b', {delay:25});
console.log(' typed "a#b" ->', await field.evaluate(f => f.value));

console.log('=== 4. programmatic write of display without firing input');
let inputs = 0; await field.evaluate(f => { window.__n = 0; f.addEventListener('input', () => window.__n++); });
await field.evaluate(f => { f.value = 'q=7'; }); await page.waitForTimeout(100);
console.log(' input events after f.value=… :', await page.evaluate(() => window.__n), '(0 = silent)');
await field.evaluate(f => f.setValue('r=8', { silenceNotifications: false })); await page.waitForTimeout(100);
console.log(' input events after setValue(…, {silenceNotifications:false}):', await page.evaluate(() => window.__n));

console.log('=== 5. undo after a programmatic value swap');
await clear(); await page.keyboard.type('abc', {delay:25});
await field.evaluate(f => { f.value = 'abc=123'; }); await page.waitForTimeout(100);
await page.keyboard.press('Meta+z'); await page.waitForTimeout(150);
console.log(' after swap then Cmd+Z ->', await field.evaluate(f => f.value));

console.log('=== 6. copy of decorated content');
await field.evaluate(f => { f.value = 'x=2\\cdot meter'; f.select(); });
console.log(' selection getValue(selection):', await field.evaluate(f => f.getValue(f.selection, 'latex')));
console.log(logs);
await browser.close();
