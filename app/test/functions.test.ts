import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ComputeEngine } from '@cortex-js/compute-engine';
import { parseCell } from '../src/lang/cell.ts';
import { CellError, type ErrorCode } from '../src/lang/errors.ts';
import type { IndexEvaluator } from '../src/lang/names.ts';

// parseCell requires every function in the table to be bound in the engine (raw parsing depends on it).
const ce = new ComputeEngine();
ce.assign('u_f', ce.box(['Function', ['Power', 'x', 2], 'x'] as never));
ce.assign('u_KE', ce.box(['Function', ['Multiply', 'm', 'v'], 'm', 'v'] as never));
const fns = new Map([['u_f', 1], ['u_KE', 2]]);
const builtins = new Set(['u_meter']);
const noIndex: IndexEvaluator = () => { throw new Error('evalIndex must not be called'); };
const parse = (s: string) => parseCell(s, ce, noIndex, builtins, fns);

function assertError(source: string, code: ErrorCode, message?: string): void {
  assert.throws(() => parse(source), (e: unknown) => {
    assert.ok(e instanceof CellError, `${source}: not a CellError: ${String(e)}`);
    assert.equal(e.code, code, source);
    if (message !== undefined) assert.equal(e.message, message, source);
    return true;
  });
}

test('calls are recognised in MathLive and plain forms, nested and inside fractions', () => {
  for (const s of ['f\\left(2\\right)=', 'f(2)=', '2\\cdot f\\left(3\\right)^2=', '\\frac{f\\left(2\\right)}{3}=', 'f\\left(f\\left(2\\right)\\right)='])
    assert.deepEqual(parse(s).calls, ['u_f'], s);
  assert.deepEqual(parse('KE\\left(\\frac{1}{2},3\\right)=').calls, ['u_KE']);
  assert.deepEqual(parse('x\\coloneq f\\left(2\\right)').calls, ['u_f']);
});

test('a call needs a function with the right number of arguments (D024)', () => {
  assertError('a\\left(b\\right)', 'not-a-function', 'a is not a function. For a product, use a*(…)');
  assertError('a(b)', 'not-a-function', 'a is not a function. For a product, use a*(…)');
  assertError('meter\\left(2\\right)=', 'not-a-function', 'meter is not a function. For a product, use meter*(…)');
  assertError('\\rho\\left(2\\right)=', 'not-a-function', 'ρ is not a function. For a product, use ρ*(…)');
  assertError('f\\left(1,2\\right)=', 'function-arity', 'f requires 1 argument');
  assertError('f\\left(\\right)=', 'function-arity', 'f requires 1 argument');
  assertError('KE\\left(2\\right)=', 'function-arity', 'KE requires 2 arguments');
  assertError('f=', 'function-arity', 'f requires 1 argument');
  assertError('x\\coloneq f+1', 'function-arity', 'f requires 1 argument');
});

test('implied multiplication is still caught next to a call', () => {
  assertError('f\\left(3\\right)\\left(2\\right)=', 'implied-multiplication');
});

test('built-in functions are unaffected', () => {
  assert.equal(parse('\\sin\\left(x\\right)').kind, 'expression');
  assert.equal(parse('sin(x)').kind, 'expression');
});

test('a function definition has a name, parameters, body names and calls', () => {
  const g = parse('g\\left(x\\right)\\coloneq a\\cdot x');
  assert.equal(g.kind, 'function-definition');
  assert.equal(g.target, 'u_g');
  assert.deepEqual(g.params, ['u_x']);
  assert.deepEqual(g.names, ['u_a']); // parameters are not names the body needs
  assert.deepEqual(g.calls, []);
  const ke = parse('KE\\left(m,v\\right)\\coloneq\\frac{m\\cdot v^2}{2}');
  assert.deepEqual([ke.params, ke.names], [['u_m', 'u_v'], []]);
  const q = parse('q\\left(\\rho\\right)\\coloneq f\\left(\\rho\\right)+1');
  assert.deepEqual([q.params, q.calls], [['rho__'], ['u_f']]);
  // A second definition of f parses; D026 is enforced by the evaluator, which knows the notebook.
  assert.equal(parse('f\\left(t\\right)\\coloneq3\\cdot t').kind, 'function-definition');
});

test('a function may not use itself', () => {
  const msg = (n: string) => `${n} cannot refer to itself (recursive functions are not supported)`;
  assertError('r\\left(n\\right)\\coloneq n\\cdot r\\left(n-1\\right)', 'recursive-function', msg('r'));
  assertError('f\\left(x\\right)\\coloneq f\\left(x\\right)+1', 'recursive-function', msg('f'));
  assertError('f\\left(x\\right)\\coloneq f+x', 'recursive-function', msg('f'));
});

test('parameters must be distinct plain names, not units or functions', () => {
  const msg = 'the parameters of h must be different names, none of them a unit or a function';
  for (const s of ['h\\left(2\\right)\\coloneq3', 'h\\left(x,x\\right)\\coloneq x', 'h\\left(meter\\right)\\coloneq meter',
                   'h\\left(f\\right)\\coloneq f+1', 'h\\left(x+1\\right)\\coloneq x'])
    assertError(s, 'function-parameters', msg);
  assertError('meter\\left(x\\right)\\coloneq x', 'builtin-redefinition', 'cannot redefine built-in name "meter"');
});

test('a call inside a matrix is found (D038)', () => {
  assert.deepEqual(parse('x\\coloneq\\begin{pmatrix}f\\left(2\\right)\\\\ 1\\end{pmatrix}').calls, ['u_f']);
  assertError('x\\coloneq\\begin{pmatrix}a\\left(2\\right)\\\\ 1\\end{pmatrix}', 'not-a-function');
});
