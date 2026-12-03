// F042: can LaTeX in a math cell restyle the page (\htmlStyle, \cssId, \class, \htmlData), and do
// macros that drop the styling neutralize it? Needs the app's dev server: in app/, `npm run serve`
// (http://127.0.0.1:8766/web/index.html) and CHROME_PATH set to a Chrome or Chromium binary.
import { chromium } from 'playwright-core';
import { convertLatexToMarkup } from 'mathlive';

const URL = 'http://127.0.0.1:8766/web/index.html';
const STYLE = 'position:fixed;top:0;left:0;width:100vw;height:100vh;background:red';
const COMMANDS = {
  htmlStyle: `\\htmlStyle{${STYLE}}{x}`,
  cssId: '\\cssId{probe-id}{x}',
  class: '\\class{probe-class}{x}',
  htmlData: '\\htmlData{probe=1}{x}',
};
export const SAFE = { htmlStyle: { args: 2, def: '#2' }, cssId: { args: 2, def: '#2' }, class: { args: 2, def: '#2' }, htmlData: { args: 2, def: '#2' } };

// 1. MathLive's static rendering (plot labels and legends, Markdown math), in Node.
console.log('## convertLatexToMarkup');
for (const [name, latex] of Object.entries(COMMANDS)) {
  const plain = convertLatexToMarkup(latex);
  const safe = convertLatexToMarkup(latex, { macros: SAFE });
  const mark = { htmlStyle: 'position:fixed', cssId: 'probe-id', class: 'probe-class', htmlData: 'data-probe' }[name];
  console.log(`${name}: plain carries it: ${plain.includes(mark)}; with macros: ${safe.includes(mark)}; with macros still draws x: ${/>x</.test(safe)}`);
}

// 2. In the app: a math cell, its result view, and a plot's legend.
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH });
const page = await browser.newPage();
await page.goto(URL);
await page.waitForFunction(() => document.querySelectorAll('#cells .cell math-field.edit').length > 0);
const covering = () => page.evaluate(() => {
  const found = [];
  const walk = (root) => {
    for (const el of root.querySelectorAll('*')) {
      const r = el.getBoundingClientRect();
      if (getComputedStyle(el).position === 'fixed' && r.width >= innerWidth * 0.9 && r.height >= innerHeight * 0.9) found.push(el.tagName);
      if (el.id === 'probe-id' || el.classList?.contains('probe-class') || el.hasAttribute?.('data-probe')) found.push(`marked:${el.tagName}`);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(document);
  return found;
});
const cases = {
  'edit field': [COMMANDS.htmlStyle],
  'result view': [`y\\coloneq3`, `${COMMANDS.htmlStyle}+y=`],
  'plot legend': ['t\\coloneq linspace\\left(0,1,5\\right)', `\\operatorname{plot}\\left(t,${COMMANDS.htmlStyle}\\cdot t,2\\cdot t\\right)`],
  'id/class/data in edit field': [COMMANDS.cssId, COMMANDS.class, COMMANDS.htmlData],
};
console.log('## in the app (elements covering the viewport, or carrying the probe id/class/data)');
for (const [name, cells] of Object.entries(cases)) {
  await page.evaluate((c) => window.__load(c), cells);
  await page.waitForTimeout(1500);
  await page.locator('header h1').click(); // leave the cells, so result views show
  await page.waitForTimeout(800);
  console.log(`${name}: ${JSON.stringify(await covering())}`);
}
// 3. The same with the macros set on every math-field (values set again so they re-render).
await page.evaluate((safe) => {
  for (const mf of document.querySelectorAll('math-field')) { mf.macros = { ...mf.macros, ...safe }; const v = mf.value; mf.value = ''; mf.value = v; }
}, SAFE);
await page.evaluate((c) => window.__load(c), [COMMANDS.htmlStyle, COMMANDS.cssId]);
await page.waitForTimeout(800);
await page.evaluate((safe) => {
  for (const mf of document.querySelectorAll('math-field')) { mf.macros = { ...mf.macros, ...safe }; const v = mf.value; mf.value = ''; mf.value = v; }
}, SAFE);
await page.waitForTimeout(800);
console.log(`with macros, edit fields: ${JSON.stringify(await covering())}`);
const value = await page.evaluate(() => document.querySelector('#cells math-field.edit').value);
console.log(`with macros, the source is kept: ${value.includes('htmlStyle')}`);
await browser.close();
