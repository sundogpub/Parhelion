import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.evaluate(() => window.__sandbox.load({cells: [
  {source: 'a=b'}, {source: 'a\\mathbf{=}b'}, {source: 'a\\boldsymbol{=}b'}, {source: 'a\\mathrel{\\mathbf{=}}b'}, {source: 'a\\pmb{=}b'}, {source: 'a\\equiv b'}, {source: ''},
]}));
await page.waitForTimeout(400);
const info = await page.evaluate(() => [...document.querySelectorAll('.cell math-field')].slice(0,6).map(f => {
  const eq = [...f.shadowRoot.querySelectorAll('.ML__latex span')].filter(s => s.children.length===0 && /[=≡]/.test(s.textContent))[0];
  const cs = eq && getComputedStyle(eq);
  const r = eq?.getBoundingClientRect(); const a = [...f.shadowRoot.querySelectorAll('.ML__latex span')].filter(s=>s.children.length===0&&s.textContent==='a')[0]?.getBoundingClientRect();
  const b = [...f.shadowRoot.querySelectorAll('.ML__latex span')].filter(s=>s.children.length===0&&s.textContent==='b')[0]?.getBoundingClientRect();
  return { value: f.value, glyph: eq?.textContent, weight: cs?.fontWeight, family: cs?.fontFamily.split(',')[0], gapLeft: r && a ? +(r.left - a.right).toFixed(1) : null, gapRight: r && b ? +(b.left - r.right).toFixed(1) : null };
}));
console.table(info);
await page.screenshot({ path: '/tmp/boldeq.png', clip: { x: 0, y: 0, width: 900, height: 420 } });
// keybinding test
const field = page.locator('math-field').nth(6);
await field.evaluate(f => { f.keybindings = [...f.keybindings, { key: 'ctrl+[Equal]', command: ['insert', '\\mathrel{\\mathbf{=}}'] }]; });
await field.click(); await page.waitForTimeout(250);
await page.keyboard.type('a', {delay:20}); await page.keyboard.press('Control+Equal'); await page.keyboard.type('b', {delay:20});
console.log('Ctrl+= ->', await field.evaluate(f => f.value));
await field.evaluate(f => { f.value = ''; });
await field.click(); await page.waitForTimeout(150);
await page.keyboard.type('a=b', {delay:20}); console.log('plain = ->', await field.evaluate(f => f.value));
await browser.close();
