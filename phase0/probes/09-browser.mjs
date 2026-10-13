// Drives the sandbox in headless Chromium: real keystrokes into MathLive fields.
import { chromium } from 'playwright-core';
import { pathToFileURL } from 'node:url';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
import fs from 'node:fs';
const browser = await chromium.launch({ executablePath: fs.existsSync(exe) ? exe : undefined, channel: fs.existsSync(exe) ? undefined : 'chrome' });
const page = await browser.newPage();
const logs = []; page.on('console', m => logs.push(m.type()+': '+m.text())); page.on('pageerror', e => logs.push('PAGEERROR '+e.message));
await page.goto(pathToFileURL(process.cwd()+'/sandbox/index.html').href);
await page.waitForTimeout(500);
const state = () => page.evaluate(() => window.__last.map(r => ({ src: r.source, kind: r.kind, result: JSON.stringify(r.result), dim: r.dimensionText, diag: r.diagnostics.map(d=>d.code+(d.symbol?':'+d.symbol:'')) })));
console.log('--- demo cells loaded via .value'); console.table(await state());

// 1. Real keyboard typing into a fresh cell
await page.click('#add'); await page.waitForTimeout(100);
const n = await page.locator('math-field').count();
const field = page.locator('math-field').nth(n-1);
async function typeInto(keys) {
  await field.click(); await page.keyboard.press('Meta+a'); await page.keyboard.press('Backspace');
  await page.keyboard.type(keys, { delay: 15 });
  return page.evaluate((i) => document.querySelectorAll('math-field')[i].value, n-1);
}
const tries = [
  'q:=2*h', 'q:=rho g h', 'x:=1/2', 'x:=3/4+1', 'y=x^2+1', 'v_0:=3', 'v_0+1', 'F=m a',
  'r:=\\rho', 'a:=3 m/s^2', 'a:=3 m', '\\alpha:=2', 'alpha:=2', 'theta+1', 'sqrt(4)', 'x:=2 pi', '2^10', 'e^2', 'sin(30)', 'x<=3', 'p:=rho*g*h',
];
console.log('\n--- keystrokes -> MathLive .value (LaTeX)');
for (const k of tries) console.log(JSON.stringify(k).padEnd(20), '=>', await typeInto(k));
// 2. MathLive's own math-json export vs ours
console.log('\n--- mathfield.getValue("math-json") of the demo cells');
console.log(await page.evaluate(() => [...document.querySelectorAll('math-field')].slice(0,5).map(f => f.getValue('math-json'))));
// 3. edit upstream cell by keystrokes, check replay
await page.locator('math-field').nth(0).click();
await page.evaluate(() => { document.querySelectorAll('math-field')[0].value = String.raw`\rho := 1000\,\mathrm{kg/m^3}`; document.querySelectorAll('math-field')[0].dispatchEvent(new Event('input')); });
await page.waitForTimeout(100);
const s2 = await state(); console.log('\n--- after editing rho -> p:', s2[3].result, s2[4].result);
// 4. serialize / restore
await page.click('#reset'); await page.click('#save'); const ser = await page.textContent('#ser');
await page.evaluate(() => { document.getElementById('cells').innerHTML=''; });
await page.click('#load'); await page.waitForTimeout(100);
console.log('restored p:', (await state())[4].result, ' | serialized bytes:', ser.length);
console.log('\nconsole:', logs.filter(l=>!/Failed to load resource/.test(l)).slice(0,10));
await browser.close();
