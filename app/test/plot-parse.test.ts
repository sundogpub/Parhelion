import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ComputeEngine } from '@cortex-js/compute-engine';
import { parseCell } from '../src/lang/cell.ts';
import { CellError } from '../src/lang/errors.ts';

const ce = new ComputeEngine();
const parse = (s: string) => parseCell(s, ce, () => { throw new Error('no index'); }, new Set(['u_meter']));
const errorOf = (s: string): string | undefined => {
  try { parse(s); return undefined; } catch (e) { if (e instanceof CellError) return e.message; throw e; }
};

test('plot(x, y1, y2, keywords) parses into curves and keywords (D039)', () => {
  const p = parse('plot\\left(t,v,2\\cdot v,xlabel=\\text{Time (min)},title=\\text{Run 1}\\right)');
  assert.equal(p.kind, 'plot');
  assert.deepEqual(p.curveLatex, ['t', 'v', '2\\cdot v']);
  assert.deepEqual(p.keywords, { xlabel: 'Time (min)', title: 'Run 1' });
  assert.deepEqual(p.names, ['u_t', 'u_v']);
  assert.equal(p.curves?.length, 3);
  assert.equal(parse('plot(t,v)').kind, 'plot');
});

test('plot errors', () => {
  const cases: [string, string][] = [
    ['y\\coloneq plot\\left(x,y\\right)', 'plot(…) must be the whole cell'],
    ['plot\\left(x,y\\right)=', 'plot(…) must be the whole cell'],
    ['2\\cdot\\frac{plot\\left(x,y\\right)}{2}', 'plot(…) must be the whole cell'],
    ['plot\\left(x\\right)', 'plot needs x and at least one y: plot(x, y)'],
    ['plot\\left(x,y,colour=\\text{red}\\right)', 'plot has no keyword colour; use xlabel, ylabel or title'],
    ['plot\\left(x,xlabel=\\text{a},y\\right)', 'keywords come after the curves'],
    ['plot\\left(x,y,xlabel=\\text{a},xlabel=\\text{b}\\right)', 'xlabel is given twice'],
    ['plot\\left(x,y,xlabel=3\\right)', 'xlabel needs text in quotes, like xlabel="Time (s)"'],
    ['plot\\left(x,\\text{y}\\right)', 'text is only allowed as a plot label'],
  ];
  for (const [src, msg] of cases) assert.equal(errorOf(src), msg, src);
});

test('a plot cell may end with a comment', () => {
  assert.equal(parse('plot\\left(x,y\\right)\\#\\text{ data}').kind, 'plot');
});

test('visible quote marks around a label are not part of it', () => {
  assert.deepEqual(parse('plot\\left(t,v,xlabel=\\text{"Time (s)"},title=\\text{Plain}\\right)').keywords, { xlabel: 'Time (s)', title: 'Plain' });
  assert.deepEqual(parse('plot\\left(t,v,title=\\text{"The "best" run"}\\right)').keywords, { title: 'The "best" run' });
});
