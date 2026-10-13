import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
const logs=[]; page.on('console', m => logs.push(m.type()+': '+m.text())); page.on('pageerror', e => logs.push('PAGEERROR '+e.message));
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.click('#add'); await page.waitForTimeout(200);
const idx = (await page.locator('math-field').count()) - 1;
const field = page.locator('math-field').nth(idx);
const val = () => field.evaluate(f => f.value);
const clear = async () => { await field.click(); await page.waitForTimeout(60); await page.keyboard.press('Meta+a'); await page.keyboard.press('Backspace'); };
const typeKeys = async (k) => { await clear(); await page.keyboard.type(k, {delay:20}); return val(); };

console.log('baseline  "x:10":', await typeKeys('x:10'));
// Option A: inline shortcut for ':'
await field.evaluate(f => { f.inlineShortcuts = { ...f.inlineShortcuts, ':': '\\coloneq' }; });
console.log('A inlineShortcuts[":"] "x:10":', await typeKeys('x:10'));
// Option B: intercept beforeinput
await field.evaluate(f => { f.inlineShortcuts = { ...f.inlineShortcuts }; delete f.inlineShortcuts[':']; });
await field.evaluate(f => f.addEventListener('beforeinput', (e) => { if (e.data === ':') { e.preventDefault(); f.insert('\\coloneq', { format: 'latex' }); } }, true));
console.log('B beforeinput "x:10":', await typeKeys('x:10'));
console.log('B  "kg:10*meter":', await typeKeys('x:10*kg'));
console.log('B  v_0 + Right:', await typeKeys('v_0') );
console.log('B  "x:=3" (user types both):', await typeKeys('x:=3'));
console.log('B  "x:3/4":', await typeKeys('x:3/4'));
console.log('B  "rho:1.2*kg/meter^3":', await typeKeys('rho:1.2*kg/meter^3'));
console.log('B  "cm:0.01*meter":', await typeKeys('cm:0.01*meter'));
console.log('B  "p:rho*g*h":', await typeKeys('p:rho*g*h'));
console.log('B  "ab":', await typeKeys('ab'), '| "abc*d":', await typeKeys('abc*d'), '| "N2":', await typeKeys('N2'));
console.log('B  "kg" alone:', await typeKeys('kg'), '| "meter":', await typeKeys('meter'), '| "second":', await typeKeys('second'),'| "pascal":', await typeKeys('pascal'));
console.log('B  "mm","cm","km","min","sin","cos","pi","rho","mu","nu","xi","in":', JSON.stringify(await (async()=>{const o={}; for (const k of ['mm','cm','km','min','sin','cos','pi','rho','mu','nu','xi','in','to','ft','ln','log','exp','Pa','mol']) o[k]=await typeKeys(k); return o;})()));
console.log('rendered text of last field:', await field.evaluate(f => f.getValue('ascii-math')));
console.log('console:', logs.filter(l=>!/Failed to load/.test(l)).slice(0,5));
await browser.close();
