import { chromium } from 'playwright-core';
import { homedir } from 'node:os';
const exe = `${homedir()}/Library/Caches/ms-playwright/chromium_headless_shell-1228/chrome-headless-shell-mac-arm64/chrome-headless-shell`;
const browser = await chromium.launch({ executablePath: exe });
const page = await browser.newPage();
await page.goto('http://localhost:8765/sandbox/index.html'); await page.waitForTimeout(800);
await page.click('#add'); await page.waitForTimeout(200);
const idx = (await page.locator('math-field').count()) - 1;
const field = page.locator('math-field').nth(idx);
const setv = async (latex) => { await field.evaluate((f, l) => { f.value = l; }, latex); await page.waitForTimeout(250); };
const probe = async (latex) => { await setv(latex); return field.evaluate((f, latex) => {
  const root = f.shadowRoot;
  const spans = [...root.querySelectorAll('.ML__latex span')].filter(s => s.children.length === 0 && s.textContent.trim());
  return { value: f.value, glyphs: spans.map(s => { const cs = getComputedStyle(s); return `${s.textContent}|${s.className}|${cs.fontStyle}|${cs.fontWeight}|${cs.fontFamily.split(',')[0]}|${cs.color}`; }).slice(0,14) };
}, latex); };
for (const l of ['x\\cdot meter', 'x\\cdot\\mathrm{meter}', 'x\\cdot\\mathit{meter}', 'x\\cdot\\mathbf{meter}', 'x\\cdot\\mathsf{meter}', 'x\\cdot\\mathtt{meter}', 'x\\cdot\\operatorname{meter}', 'x\\cdot\\textcolor{red}{meter}', 'x\\cdot\\boldsymbol{y}']) {
  const r = await probe(l); const g = r.glyphs.filter(x=>/^(m|x|⋅|ρ|α)\|/.test(x)||true); console.log(l.padEnd(34), '|', r.glyphs.slice(2,3).concat(r.glyphs.slice(0,1)).map(x=>x.split('|').slice(1).join(' ')).join('  //  '));
}
console.log('\napplyStyle API:', await field.evaluate(f => typeof f.applyStyle));
await setv('x\\cdot meter'); await field.evaluate(f => { f.applyStyle({ variantStyle: 'up', color: '#0a0' }, { range: [2, 7] }); });
console.log('after applyStyle on "meter":', await field.evaluate(f => f.value));
console.log('letterShapeStyle options test:');
for (const st of ['tex','iso','french','upright']) { await field.evaluate((f,st) => { f.letterShapeStyle = st; }, st); const r = await probe('x\\cdot meter+\\alpha+\\Delta'); console.log(' ', st.padEnd(8), r.glyphs.filter((x,i)=>[0,2,7,8].includes(i)||/α|Δ/.test(x)).map(x=>x.split('|').slice(0,3).join(' ')).join('  //  ')); }
await browser.close();
