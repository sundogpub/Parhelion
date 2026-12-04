import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, loadSources, focusCell, waitForSources, sources } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp(); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

test('" switches to text and back, and stays visible (F040)', opts, async () => {
  await loadSources(page, ['']);
  await focusCell(page, 0);
  await page.keyboard.type('a');
  await page.keyboard.press('Shift+Quote'); // a real " (Playwright's type('"') sends no Shift)
  await page.keyboard.type('Time (s)');
  await page.keyboard.press('Shift+Quote');
  await page.keyboard.type('+1');
  await waitForSources(page, ['a\\text{"Time (s)"}+1']); // the " are kept and shown (owner)
  assert.ok(true);
});

const PLOT = ['x\\coloneq linspace\\left(0,1,11\\right)', 'plot\\left(x,x,2\\cdot x,xlabel=\\text{Time}\\right)'];

test('a plot cell draws an SVG chart with labels and a legend (D039)', opts, async () => {
  await loadSources(page, PLOT);
  const chart = page.locator('#cells .cell').nth(1).locator('.chart');
  await chart.waitFor();
  assert.equal(await chart.locator('svg polyline').count(), 2);
  assert.equal(await chart.locator('.x-label').textContent(), 'Time');
  assert.equal(await chart.locator('.legend .entry').count(), 2);
  assert.ok((await chart.locator('svg .tick').count()) >= 4);
});

test('editing into an error dims the chart; leaving with the error removes it; fixing restores it', opts, async () => {
  await loadSources(page, PLOT);
  const cell = page.locator('#cells .cell').nth(1);
  await cell.locator('.chart').waitFor();
  await focusCell(page, 1);
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace'); // removes the closing parenthesis: an error
  await cell.locator('.chart.stale').waitFor();
  await page.locator('header h1').click();
  await cell.locator('.chart').waitFor({ state: 'detached' });
  await loadSources(page, PLOT);
  await page.locator('#cells .cell').nth(1).locator('.chart:not(.stale)').waitFor();
});

test('a NaN point breaks the line', opts, async () => {
  await loadSources(page, ['x\\coloneq linspace\\left(-1,1,5\\right)', 'plot\\left(x,\\sqrt{x}\\right)']);
  const chart = page.locator('#cells .cell').nth(1).locator('.chart');
  await chart.waitFor();
  assert.equal(await chart.locator('svg polyline').count(), 1); // the two negative points are skipped, one run remains
  assert.equal(await chart.locator('.legend').count(), 0); // one curve: no legend
});

test('typing stays quick in a notebook with a slow plot (D039 scheduling)', opts, async () => {
  await loadSources(page, ['x\\coloneq linspace\\left(0,1,10000\\right)', 'f\\left(t\\right)\\coloneq\\sin\\left(t\\right)\\cdot meter',
    'plot\\left(x,f\\left(x\\right),2\\cdot f\\left(x\\right),3\\cdot f\\left(x\\right)\\right)', '']);
  await page.locator('#cells .cell').nth(2).locator('.chart').waitFor({ timeout: 20000 });
  await focusCell(page, 3);
  await page.keyboard.type('a'); // the first key may still evaluate at once if the last run was quick
  await page.waitForTimeout(1500);
  const t0 = Date.now();
  await page.keyboard.type('bcd');
  await waitForSources(page, ['x\\coloneq linspace\\left(0,1,10000\\right)', 'f\\left(t\\right)\\coloneq\\sin\\left(t\\right)\\cdot meter',
    'plot\\left(x,f\\left(x\\right),2\\cdot f\\left(x\\right),3\\cdot f\\left(x\\right)\\right)', 'abcd']);
  const ms = Date.now() - t0;
  assert.ok(ms < 300, `three keys took ${ms} ms`); // evaluated at each key, this notebook takes over 500 ms
});

test('review: typing a new curve name letter by letter keeps the chart, dimmed', opts, async () => {
  await loadSources(page, PLOT);
  const cell = page.locator('#cells .cell').nth(1);
  await cell.locator('.chart').waitFor();
  // Record whether the chart is ever removed while the focused cell is edited.
  await page.evaluate(() => {
    const w = window as unknown as { __chartGone: boolean };
    w.__chartGone = false;
    new MutationObserver(() => { if (!document.querySelectorAll('#cells .cell')[1]?.querySelector('.chart')) w.__chartGone = true; })
      .observe(document.querySelector('#cells') as Node, { childList: true, subtree: true });
  });
  await focusCell(page, 1);
  await page.keyboard.press('Home');
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight'); // after "plot(x"
  await page.keyboard.type(',ab'); // ab is not defined: no plot and no error, only a diagnostic
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => (window as unknown as { __chartGone: boolean }).__chartGone), false);
  assert.equal(await cell.locator('.chart.stale').count(), 1);
});

test('" shows as visible quote marks around a label; the label is read without them', opts, async () => {
  await loadSources(page, ['t\\coloneq linspace\\left(0,1,5\\right)', '']);
  await focusCell(page, 1);
  await page.keyboard.type('plot(t,t,xlabel=');
  await page.keyboard.press('Shift+Quote');
  await page.keyboard.type('Time (s)');
  await page.keyboard.press('Shift+Quote');
  await page.keyboard.type(',ylabel='); // back in math after the closing quote
  await page.keyboard.press('Shift+Quote');
  await page.keyboard.type('Distance');
  await page.keyboard.press('Shift+Quote');
  await page.waitForTimeout(200);
  const src = (await sources(page))[1];
  assert.match(src, /xlabel=\\text\{"Time \(s\)"\},ylabel=\\text\{"Distance"\}/, src);
  const chart = page.locator('#cells .cell').nth(1).locator('.chart');
  await chart.waitFor();
  assert.equal(await chart.locator('.x-label').textContent(), 'Time (s)');
  assert.equal(await chart.locator('.y-label').textContent(), 'Distance');
});

test('a y-axis label drawn as math keeps its unit clear of the math (F044)', opts, async () => {
  await loadSources(page, ['drop\\left(t\\right)\\coloneq 5\\cdot\\frac{m}{s^2}\\cdot t^2',
    'time\\coloneq linspace\\left(0\\cdot s,3\\cdot s,31\\right)', 'plot\\left(time,drop\\left(time\\right)\\right)']);
  const label = page.locator('#cells .cell').nth(2).locator('.chart .y-label');
  await label.waitFor();
  const { math, unit, text } = await label.evaluate((y) => {
    const box = (rects: DOMRect[]) => ({ top: Math.min(...rects.map((r) => r.top)), bottom: Math.max(...rects.map((r) => r.bottom)) });
    const glyphs: DOMRect[] = []; // the drawn glyphs, which can extend past the math element's own box
    const walk = document.createTreeWalker(y.querySelector('.ML__latex')!, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const r = document.createRange(); r.selectNodeContents(n); glyphs.push(...[...r.getClientRects()].filter((g) => g.height > 0));
    }
    const u = document.createRange(); u.selectNodeContents([y, ...y.querySelectorAll('*')].map((e) => e.lastChild).find((n) => n?.nodeType === 3 && n.textContent!.includes('(m)'))!);
    return { math: box(glyphs), unit: box([...u.getClientRects()]), text: y.textContent };
  });
  assert.match(text ?? '', /\(m\)$/);
  assert.ok(unit.bottom <= math.top + 1, `the unit (${unit.top}–${unit.bottom}) overlaps the math (${math.top}–${math.bottom})`); // read bottom to top
});
