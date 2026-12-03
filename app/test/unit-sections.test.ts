import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, type CellResult } from '../src/eval/evaluate.ts';
import { defaultUnitTable } from '../src/eval/unit-table.ts';

type C = string | { section: string };
const run = (...cells: C[]): CellResult[] => evaluateNotebook(cells.map((c, i) =>
  typeof c === 'string' ? { id: `c${i}`, source: c } : { id: `c${i}`, source: c.section, type: 'section' as const }));
const msgs = (r: CellResult): string[] => [...r.diagnostics.map((d) => d.message), ...(r.error ? [r.error.message] : [])];
const BREAK = { section: 'Part' };

test('table units work in every section (D031)', () => {
  const r = run('a\\coloneq3\\cdot km', 'a=m', BREAK, 'b\\coloneq2\\cdot km', 'b=m');
  for (const c of r) assert.deepEqual(msgs(c), [], c.id);
  assert.deepEqual(r[1].value, ['Quantity', 3000, 'm']);
  assert.deepEqual(r[4].value, ['Quantity', 2000, 'm']);
});

test('a section may override a unit it has not used; other sections keep it', () => {
  const r = run('m\\coloneq3', 'm+1=', BREAK, 'x\\coloneq2\\cdot m', 'x=meter');
  for (const c of r) assert.deepEqual(msgs(c), [], c.id);
  assert.equal(r[1].value, 4);
  assert.deepEqual(r[4].value, ['Quantity', 2, 'm']);
});

test('overriding a unit used above warns and makes it a variable below (D032)', () => {
  const r = run('a\\coloneq2\\cdot m', 'm\\coloneq3', 'm=');
  assert.deepEqual(msgs(r[1]), ['m is used as a unit above in this section; from here on m is a variable']);
  assert.equal(r[2].value, 3);
});

test('a unit used by a function cannot be overridden below it (D027)', () => {
  const r = run('f\\left(x\\right)\\coloneq x\\cdot m', 'm\\coloneq3');
  assert.equal(r[1].error?.code, 'variable-used-by-function');
});

test('the default table is evaluated once', () => {
  assert.equal(defaultUnitTable(), defaultUnitTable());
  const cells: C[] = [];
  for (let s = 0; s < 20; s++) cells.push(BREAK, 'a\\coloneq3\\cdot km', 'a=m');
  const t = performance.now();
  run(...cells);
  // A loose limit that holds on the slow, shared VPS under npm test's parallel run: it catches gross
  // regressions, not the spec's target (measured there 2026-12-03; see docs/deploying.md).
  assert.ok(performance.now() - t < 6000);
});
