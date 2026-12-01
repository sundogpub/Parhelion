import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, type CellResult } from '../src/eval/evaluate.ts';

const run = (...sources: string[]): CellResult[] =>
  evaluateNotebook(sources.map((source, i) => ({ id: `c${i}`, source })));
const last = (results: CellResult[]): CellResult => results[results.length - 1];

// D028: student names carry a marker inside the engine, so no name collides with an engine name.
test('engine words are ordinary variable names (F024 no longer applies)', () => {
  const r = run('lb\\coloneq2', 'deg\\coloneq3', 'mod\\coloneq4', 'and\\coloneq5', 'Pi\\coloneq5',
    'lb\\cdot deg\\cdot mod=', 'Pi=', '\\pi=');
  assert.deepEqual(r.slice(0, 5).map((c) => c.kind), Array(5).fill('definition'));
  assert.deepEqual(r.slice(5).map((c) => c.displayLatex), ['lb\\cdot deg\\cdot mod=24', 'Pi=5', '\\pi=3.142']);
});

test('engine function names are ordinary function names (Power, N, D)', () => {
  const r = run('V\\coloneq2', 'I\\coloneq3', 'Power\\left(V,I\\right)\\coloneq V\\cdot I', '2^3=', 'Power\\left(2,3\\right)=',
    'N\\left(t\\right)\\coloneq3\\cdot t', 'N\\left(2\\right)=', 'D\\left(x\\right)\\coloneq x+1', 'D\\left(1\\right)=');
  assert.equal(r[2].kind, 'function-definition');
  assert.deepEqual([r[3], r[4], r[6], r[8]].map((c) => c.displayLatex),
    ['2^3=8', 'Power\\left(2,3\\right)=6', 'N\\left(2\\right)=6', 'D\\left(1\\right)=2']);
});

test('single letters are marked too, so e and i stay names next to the constants', () => {
  const r = run('e\\coloneq3', 'i\\coloneq2', 'e\\cdot i=', '\\exponentialE^{\\imaginaryI\\cdot\\pi}=', 'e\\left(x\\right)\\coloneq x', 'f\\left(x\\right)\\coloneq2\\cdot x');
  assert.equal(r[2].displayLatex, 'e\\cdot i=6');
  assert.equal(r[3].displayLatex, '\\exponentialE^{\\imaginaryI\\cdot\\pi}=-1');
  assert.equal(r[4].error?.code, 'variable-not-function'); // e is already a variable here (D026)
});

test('messages never show the marker', () => {
  assert.equal(last(run('y\\coloneq z+1')).diagnostics[0].message, 'z is not defined');
  assert.equal(last(run('v.max\\coloneq w.min')).diagnostics[0].message, 'w.min is not defined');
  assert.equal(last(run('f\\left(x\\right)\\coloneq x', 'f=')).error?.message, 'f requires 1 argument');
  assert.deepEqual(last(run('a\\coloneq1', 'KE\\left(m,v\\right)\\coloneq a\\cdot m\\cdot v')).references, ['a']);
});
