import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import type { Page } from 'playwright-core';
import { startApp, skipWithoutChrome, loadSources, focusCell, sources, waitForSources } from './harness.ts';

let app: { page: Page; close(): Promise<void> };
let page: Page;
before(async () => { if (!skipWithoutChrome) { app = await startApp(); page = app.page; } });
after(async () => { await app?.close(); });
const opts = { skip: skipWithoutChrome };

// Keys typed into a fresh, empty math cell: a string is typed; ' ' alone is a press of Space; { press } is a key or chord.
type Step = string | { press: string };
async function typeSteps(steps: Step[]): Promise<void> {
  await loadSources(page, ['']);
  await focusCell(page, 0);
  for (const s of steps) {
    if (typeof s !== 'string') await page.keyboard.press(s.press);
    else if (s === ' ') await page.keyboard.press('Space');
    else await page.keyboard.type(s);
  }
}
const expectSource = async (steps: Step[], source: string): Promise<void> => {
  await typeSteps(steps);
  await waitForSources(page, [source]);
  assert.deepEqual(await sources(page), [source]);
};

// D045: each Space marks a larger group left of the caret; / and ^ take the marked group.
test('Space marks the last factor, then the product, for /', opts, async () => {
  await expectSource(['a*b', ' ', '/c'], 'a\\cdot\\frac{b}{c}');
  await expectSource(['a*b', ' ', ' ', '/c'], '\\frac{a\\cdot b}{c}');
});

test('Space widens from the product to the terms', opts, async () => {
  await expectSource(['x+a*b', ' ', ' ', '/c'], 'x+\\frac{a\\cdot b}{c}');
  await expectSource(['x+a*b', ' ', ' ', ' ', '/c'], '\\frac{x+a\\cdot b}{c}');
});

test('the mark never goes past :=', opts, async () => {
  await expectSource(['y:k*sin(t)', ' ', ' ', '/2'], 'y\\coloneq\\frac{k\\cdot sin\\left(t\\right)}{2}');
});

test('after :=, the mark starts at the operand, not inside the := symbol', opts, async () => {
  await expectSource(['y:k*t', ' ', ' ', '/2'], 'y\\coloneq\\frac{k\\cdot t}{2}');
});

test('in a denominator, Space widens to the whole fraction', opts, async () => {
  await expectSource(['1/a*b', ' ', ' ', ' ', '/2'], '\\frac{\\frac{1}{a\\cdot b}}{2}');
});

test('with nothing left of the caret, Space marks the enclosing group', opts, async () => {
  await typeSteps(['a/', ' ', '2']);
  await page.waitForTimeout(300);
  assert.ok((await sources(page))[0].startsWith('\\frac{a}{'), (await sources(page))[0]);
});

test('^ takes the marked group, in parentheses when it is more than one operand', opts, async () => {
  await expectSource(['a', ' ', '^2'], 'a^2'); // MathLive writes a one-character exponent without braces
  await expectSource(['a*b', ' ', ' ', '^2'], '\\left(a\\cdot b\\right)^2');
});

test('typing on drops the mark instead of replacing it', opts, async () => {
  await expectSource(['a*b', ' ', '+c'], 'a\\cdot b+c');
  await expectSource(['a*b', ' ', { press: 'Escape' }, 'c'], 'a\\cdot bc');
  await expectSource(['a*b', ' ', { press: 'ArrowLeft' }, 'c'], 'a\\cdot bc');
});

test('Backspace removes the marked group', opts, async () => {
  await expectSource(['a*b', ' ', ' ', { press: 'Backspace' }, 'c'], 'c');
});

test('Space past the widest group puts the caret back', opts, async () => {
  await expectSource(['a*b', ' ', ' ', ' ', 'c'], 'a\\cdot bc');
});

test('a chord such as Ctrl+C keeps the mark', opts, async () => {
  await expectSource(['a*b', ' ', { press: 'Control+c' }, '/c'], 'a\\cdot\\frac{b}{c}');
});

test('after a click, Space starts again from the new caret', opts, async () => {
  await typeSteps(['a*b', ' ', ' ']);
  const field = page.locator('#cells .cell').nth(0).locator('math-field.edit');
  const box = (await field.boundingBox())!;
  await field.click({ position: { x: Math.min(150, box.width / 2), y: box.height / 2 } }); // right of the math: the caret at its end
  await page.keyboard.press('Space');
  await page.keyboard.type('/c');
  await waitForSources(page, ['a\\cdot\\frac{b}{c}']);
  assert.deepEqual(await sources(page), ['a\\cdot\\frac{b}{c}']);
});

test('Space in a comment still types a space', opts, async () => {
  await typeSteps(['x:1#', ' hi']);
  await page.waitForTimeout(300);
  assert.match((await sources(page))[0], /\\text\{ hi\}/);
});
