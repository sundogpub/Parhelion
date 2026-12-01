import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, type CellResult } from '../src/eval/evaluate.ts';

const run = (...sources: string[]): CellResult[] =>
  evaluateNotebook(sources.map((source, i) => ({ id: `c${i}`, source })));
const last = (results: CellResult[]): CellResult => results[results.length - 1];
const codes = (r: CellResult): string[] => r.diagnostics.map((d) => d.code);

const NOT_DEFINED = (n: string) => `${n} is not defined: its latest definition has an error`;

test('define and call; units pass through (D024)', () => {
  assert.equal(last(run('f\\left(x\\right)\\coloneq x^2', 'f\\left(2\\right)=')).displayLatex, 'f\\left(2\\right)=4');
  assert.equal(last(run('f\\left(x\\right)\\coloneq x^2', '2\\cdot f\\left(3\\right)=')).displayLatex, '2\\cdot f\\left(3\\right)=18');
  const ke = run('KE\\left(m,v\\right)\\coloneq\\frac{m\\cdot v^2}{2}', 'KE\\left(2\\cdot kilogram,3\\cdot\\frac{meter}{second}\\right)=');
  assert.equal(ke[0].kind, 'function-definition');
  assert.deepEqual(ke[0].defines, ['KE']);
  assert.equal(ke[0].displayLatex, undefined);
  assert.equal(ke[1].displayLatex, 'KE\\left(2\\cdot kilogram,3\\cdot\\frac{meter}{second}\\right)=9\\cdot joule');
  assert.equal(last(run('f\\left(x\\right)\\coloneq x^2', 'y\\coloneq f\\left(3\\right)', 'y=')).displayLatex, 'y=9');
});

test('a function uses the latest value above it; parameters hide outer names; functions call functions', () => {
  assert.equal(last(run('a\\coloneq2', 'a\\coloneq3', 'g\\left(x\\right)\\coloneq a\\cdot x', 'g\\left(3\\right)=')).displayLatex, 'g\\left(3\\right)=9');
  assert.equal(last(run('x\\coloneq100', 'h\\left(x\\right)\\coloneq x+1', 'h\\left(2\\right)=')).displayLatex, 'h\\left(2\\right)=3');
  assert.equal(last(run('f\\left(x\\right)\\coloneq x^2', 'q\\left(x\\right)\\coloneq f\\left(x\\right)+1', 'q\\left(2\\right)=')).displayLatex, 'q\\left(2\\right)=5');
  assert.equal(last(run('x\\coloneq100', 'h\\left(x\\right)\\coloneq x+1', 'x\\coloneq5', 'x=')).displayLatex, 'x=5'); // a parameter is not a used variable (D027)
});

test('body names must be defined above the definition', () => {
  const r = run('g\\left(x\\right)\\coloneq a\\cdot x', 'a\\coloneq2', 'g\\left(3\\right)=');
  assert.deepEqual(codes(r[0]), ['undefined-symbol', 'not-bound']);
  assert.equal(r[0].diagnostics[0].message, 'a is not defined');
  assert.equal(r[2].displayLatex, undefined);
  assert.equal(r[2].diagnostics[0].message, NOT_DEFINED('g'));
});

test('a variable a function uses cannot be redefined below it (D027, review focus 1)', () => {
  const msg = 'a is used by the function g above and cannot be redefined. Pass it as a parameter, g(x, a), or edit the definition of a above.';
  const r = run('a\\coloneq2', 'g\\left(x\\right)\\coloneq a\\cdot x', 'a\\coloneq5', 'g\\left(3\\right)=', 'a=');
  assert.equal(r[2].error?.code, 'variable-used-by-function');
  assert.equal(r[2].error?.message, msg);
  assert.deepEqual([r[3].displayLatex, r[4].displayLatex], ['g\\left(3\\right)=6', 'a=2']);
  const failing = run('a\\coloneq2', 'g\\left(x\\right)\\coloneq a\\cdot x', 'a\\coloneq z+1', 'g\\left(3\\right)=', 'a=');
  assert.equal(failing[2].error?.message, msg);
  assert.deepEqual([failing[3].displayLatex, failing[4].displayLatex], ['g\\left(3\\right)=6', 'a=2']);
  const indexed = run('x_1\\coloneq2', 'g\\left(t\\right)\\coloneq x_1\\cdot t', 'i\\coloneq1', 'x_i\\coloneq5');
  assert.equal(indexed[3].error?.code, 'variable-used-by-function');
  const twoParams = run('a\\coloneq2', 'KE\\left(m,v\\right)\\coloneq a\\cdot m\\cdot v', 'a\\coloneq1');
  assert.match(twoParams[2].error?.message ?? '', /Pass it as a parameter, KE\(m, v, a\),/);
});

test('a function is defined once, even if the first definition failed (D026, review focus 2)', () => {
  const twice = run('f\\left(x\\right)\\coloneq x^2', 'f\\left(t\\right)\\coloneq t^3', 'f\\left(2\\right)=');
  assert.equal(twice[1].error?.message, 'f is already defined as a function above. Edit that definition instead.');
  assert.equal(twice[2].displayLatex, 'f\\left(2\\right)=4');
  const brokenFirst = run('f\\left(x\\right)\\coloneq z', 'f\\left(x\\right)\\coloneq x^2', 'f\\left(2\\right)=');
  assert.equal(brokenFirst[1].error?.code, 'function-redefined');
  assert.equal(brokenFirst[2].diagnostics[0].message, NOT_DEFINED('f'));
  const unparsedFirst = run('f\\left(2\\right)\\coloneq3', 'f\\left(x\\right)\\coloneq x^2');
  assert.equal(unparsedFirst[0].error?.code, 'function-parameters');
  assert.equal(unparsedFirst[1].error?.code, 'function-redefined');
});

test('a name cannot be both a function and a variable (D026, review focus 3)', () => {
  const r = run('f\\left(x\\right)\\coloneq x^2', 'f\\coloneq3', 'f\\left(2\\right)=');
  assert.equal(r[1].error?.message, 'f is already defined as a function above. Edit that definition instead.');
  assert.equal(r[2].displayLatex, 'f\\left(2\\right)=4');
  const v = run('y\\coloneq2', 'y\\left(t\\right)\\coloneq2\\cdot t', 'y=');
  assert.equal(v[1].error?.message, 'y is already defined as a variable above, so it cannot also be a function');
  assert.equal(v[2].displayLatex, 'y=2');
  assert.equal(last(run('f\\left(x\\right)\\coloneq x^2', 'f=')).error?.message, 'f requires 1 argument');
});

test('calls to a function whose definition failed are diagnostics, not parse errors (review focus 4)', () => {
  const r = run('f\\left(x\\right)\\coloneq z', '2\\cdot f\\left(3\\right)=');
  assert.equal(r[1].kind, 'display');
  assert.equal(r[1].diagnostics[0].message, NOT_DEFINED('f'));
  const chain = run('g\\left(x\\right)\\coloneq z', 'f\\left(x\\right)\\coloneq g\\left(x\\right)', 'f\\left(1\\right)=');
  assert.equal(chain[1].diagnostics[0].message, NOT_DEFINED('g'));
  assert.equal(chain[2].diagnostics[0].message, NOT_DEFINED('f'));
});

test('a function defined below its call is not yet known', () => {
  assert.equal(run('f\\left(2\\right)=', 'f\\left(x\\right)\\coloneq x^2')[0].error?.code, 'not-a-function');
});
