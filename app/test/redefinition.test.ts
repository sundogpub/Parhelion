import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, type CellResult } from '../src/eval/evaluate.ts';

type C = string | { section: string };
const run = (...cells: C[]): CellResult[] => evaluateNotebook(cells.map((c, i) =>
  typeof c === 'string' ? { id: `c${i}`, source: c } : { id: `c${i}`, source: c.section, type: 'section' as const }));
const msgs = (r: CellResult): string[] => [...r.diagnostics.map((d) => d.message), ...(r.error ? [r.error.message] : [])];
const WARN = (n: string) => `${n} was used above in this section; cells above keep its earlier value`;

test('redefining a variable used above warns; the cell still defines it (D032)', () => {
  const r = run('x\\coloneq1', 'y\\coloneq x+1', 'x\\coloneq2', 'x=');
  assert.deepEqual(msgs(r[2]), [WARN('x')]);
  assert.equal(r[3].value, 2);
});

test('redefining a variable nothing above used is silent', () => {
  assert.deepEqual(msgs(run('x\\coloneq1', 'x\\coloneq2')[1]), []);
});

test('any use above counts: a definition, a display, a display unit; a function body is D027', () => {
  assert.deepEqual(msgs(run('x\\coloneq1', 'z\\coloneq x', 'x\\coloneq2')[2]), [WARN('x')]);
  assert.deepEqual(msgs(run('x\\coloneq1', '2\\cdot x=', 'x\\coloneq2')[2]), [WARN('x')]);
  assert.deepEqual(msgs(run('L\\coloneq3\\cdot m', 'u\\coloneq2\\cdot m', 'L=u', 'u\\coloneq4\\cdot m')[3]), [WARN('u')]);
  assert.equal(run('x\\coloneq1', 'h\\left(t\\right)\\coloneq t\\cdot x', 'x\\coloneq2')[2].error?.code, 'variable-used-by-function');
});

test('a cell with an error does not count as a use', () => {
  assert.deepEqual(msgs(run('x\\coloneq1', 'y\\coloneq2x', 'x\\coloneq2')[2]), []);
});

test('warnings never cross a section break', () => {
  assert.deepEqual(msgs(run('x\\coloneq1', 'x=', { section: 'S' }, 'x\\coloneq2')[3]), []);
});

test('a name that was not defined when a cell above used it does not count (review #2)', () => {
  assert.deepEqual(msgs(run('y\\coloneq x\\cdot2', 'x\\coloneq3')[1]), []);
});
