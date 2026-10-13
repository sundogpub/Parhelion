import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
const logs=[]; page.on('pageerror', e => logs.push('PAGEERROR '+e.message));
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.click('#add'); await page.waitForTimeout(200);
const idx = (await page.locator('math-field').count()) - 1;
const field = page.locator('math-field').nth(idx);
const dropped = await field.evaluate(f => f.__dropped ?? null);
console.log('dropped default bindings:', JSON.stringify(dropped));
const clear = async () => { await field.click(); await page.waitForTimeout(250); await page.keyboard.press('Meta+a'); await page.keyboard.press('Backspace'); };
const press = async (combo) => { await clear(); await page.keyboard.press(combo); return field.evaluate(f => f.value); };
const res = {};
for (const c of ['Alt+a','Alt+b','Alt+g','Alt+d','Alt+e','Alt+q','Alt+w','Alt+p','Alt+r','Alt+s','Alt+m','Alt+n','Alt+u','Alt+i','Alt+Shift+d','Alt+Shift+q','Alt+Shift+w','Alt+Shift+p','Alt+Shift+s','Alt+v','Alt+o','Alt+j','Alt+Shift+a']) res[c] = await press(c);
console.log(JSON.stringify(res, null, 1));
// in context: alpha := 2 * theta, via keys
await clear();
await page.keyboard.press('Alt+a'); await page.keyboard.type(':2*', {delay:20}); await page.keyboard.press('Alt+q');
console.log('Alt+a, ":2*", Alt+q ->', await field.evaluate(f => f.value));
// subscripts and exponents with Greek
await clear(); await page.keyboard.press('Alt+r'); await page.keyboard.type('.air:1.2', {delay:20});
console.log('Alt+r ".air:1.2" ->', await field.evaluate(f => f.value));
console.log(logs);
await browser.close();
