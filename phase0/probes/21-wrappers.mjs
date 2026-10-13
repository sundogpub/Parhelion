import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.click('#add'); await page.waitForTimeout(200);
const idx = (await page.locator('math-field').count()) - 1;
const field = page.locator('math-field').nth(idx);
const clear = async () => { await field.click(); await page.waitForTimeout(250); await page.keyboard.press('Meta+a'); await page.keyboard.press('Backspace'); };
for (const w of ['\\mathrm{#?}','\\operatorname{#?}','\\text{#?}','\\mathrm{#@}','\\textrm{#?}']) {
  await field.evaluate((f,w) => { f.inlineShortcuts = { ':': '\\coloneq', '.': { value: `_{${w}}`, after: 'letter' } }; }, w);
  await clear(); await page.keyboard.type('x.abs', {delay:25});
  const r = await field.evaluate(f => [f.value, f.getValue('latex-expanded'), f.getValue('latex-unstyled')]);
  console.log(w.padEnd(20), JSON.stringify(r));
}
// does a programmatically-set value with \mathrm survive typing/edit?
await field.evaluate(f => { f.value = 'x_{\\mathrm{abs}}'; });
console.log('set value x_{\\mathrm{abs}} -> value:', await field.evaluate(f=>f.value), '| expanded:', await field.evaluate(f=>f.getValue('latex-expanded')));
await field.evaluate(f => { f.value = 'x_{\\operatorname{abs}}'; });
console.log('set value x_{\\operatorname{abs}} -> value:', await field.evaluate(f=>f.value));
await field.evaluate(f => { f.value = 'x_{\\text{abs}}'; });
console.log('set value x_{\\text{abs}} -> value:', await field.evaluate(f=>f.value));
// type via menu: letters while mathrm mode? use "mathModeSpace"/ f.executeCommand(['insert','\\mathrm{abs}'])
await clear(); await page.keyboard.type('x_', {delay:25}); await field.evaluate(f => f.executeCommand(['insert','\\mathrm{abs}'])); 
console.log('x_ + insert \\mathrm{abs}:', await field.evaluate(f=>f.value));
await browser.close();
