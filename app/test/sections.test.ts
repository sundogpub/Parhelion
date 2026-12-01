import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, type CellResult } from '../src/eval/evaluate.ts';

type C = string | { section: string };
const run = (...cells: C[]): CellResult[] => evaluateNotebook(cells.map((c, i) =>
  typeof c === 'string' ? { id: `c${i}`, source: c } : { id: `c${i}`, source: c.section, type: 'section' as const }));
const msgs = (r: CellResult): string[] => [...r.diagnostics.map((d) => d.message), ...(r.error ? [r.error.message] : [])];
const BREAK = { section: 'Part 2' };

test('nothing defined above a break is visible below it', () => {
  const r = run('a\\coloneq3', BREAK, 'a=');
  assert.equal(r[1].kind, 'section');
  assert.deepEqual(msgs(r[1]), []);
  assert.deepEqual(msgs(r[2]), ['a is not defined in this section']);
});

test('names can be defined again after a break, functions included (D026/D027 per section)', () => {
  const r = run('a\\coloneq1', 'f\\left(x\\right)\\coloneq a\\cdot x', BREAK,
                'a\\coloneq2', 'f\\left(x\\right)\\coloneq x+a', 'f\\left(1\\right)=');
  for (const c of r) assert.deepEqual(msgs(c), [], c.id);
  assert.equal(r[5].displayLatex, 'f\\left(1\\right)=3');
});

test('above any break the wording is unchanged; broken definitions say "in this section" below a break', () => {
  assert.deepEqual(msgs(run('b=')[0]), ['b is not defined']);
  const r = run(BREAK, 'b\\coloneq2a', 'b=');
  assert.deepEqual(msgs(r[2]), ['b is not defined in this section: its latest definition has an error']);
});

test('a call to a function from an earlier section is "not a function" (owner: calls unchanged)', () => {
  const r = run('f\\left(x\\right)\\coloneq x', BREAK, 'f\\left(2\\right)=');
  assert.deepEqual(msgs(r[2]), ['f is not a function. For a product, use f*(…)']);
});

test('breaks first, last, twice in a row, and with an empty title are harmless', () => {
  const r = run({ section: '' }, 'a\\coloneq1', BREAK, BREAK, 'a\\coloneq2', 'a=', { section: 'end' });
  for (const c of r) assert.deepEqual(msgs(c), [], c.id);
  assert.equal(r[5].displayLatex, 'a=2');
});

test('a title is never evaluated', () => {
  const r = run({ section: 'x\\coloneq3' }, 'x=');
  assert.deepEqual(msgs(r[1]), ['x is not defined in this section']);
});

test('subscripts after a break do not see names from above it', () => {
  const r = run('n\\coloneq2', BREAK, 'x_{n}\\coloneq5');
  assert.equal(r[2].kind, 'invalid');
  assert.equal(r[2].error?.code, 'subscript-undefined');
});
