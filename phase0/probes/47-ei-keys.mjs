// F026 / D018: Shift+Option+E / Shift+Option+I insert the constants; glyph shapes vs plain e, i. Needs `npm run serve`.
import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.click('#add'); await page.waitForTimeout(200);
const f = page.locator('math-field').last();
await f.click(); await page.waitForTimeout(100);
await page.keyboard.type('x:2*'); await page.keyboard.press('Shift+Alt+KeyE');
await page.keyboard.type('+3*'); await page.keyboard.press('Shift+Alt+KeyI');
await page.keyboard.type('+e+i'); await page.keyboard.press('Alt+KeyE'); await page.keyboard.press('Shift+Alt+KeyD'); await page.waitForTimeout(100);
console.log('typed value:', await f.evaluate(mf => mf.value));
console.log('glyph styles:', (await f.evaluate(mf => [...mf.shadowRoot.querySelectorAll('span')]
  .filter(s => /^[ei]$/.test(s.textContent) && !s.children.length).map(s => s.textContent + ':' + getComputedStyle(s).fontStyle))).join(' '));
await browser.close();
