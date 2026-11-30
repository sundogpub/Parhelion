import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ComputeEngine } from '@cortex-js/compute-engine';
import { parseCell } from '../src/lang/cell.ts';
import { CellError, type ErrorCode } from '../src/lang/errors.ts';
import type { IndexEvaluator } from '../src/lang/names.ts';

const ce = new ComputeEngine();
const builtins = new Set(['meter']);
const noIndex: IndexEvaluator = () => { throw new Error('evalIndex must not be called'); };
const parse = (s: string) => parseCell(s, ce, noIndex, builtins);

function assertError(source: string, code: ErrorCode, message?: string): void {
  assert.throws(() => parse(source), (e: unknown) => {
    assert.ok(e instanceof CellError, `${source}: not a CellError: ${String(e)}`);
    assert.equal(e.code, code, source);
    if (message !== undefined) assert.equal(e.message, message, source);
    return true;
  });
}

test('cell kinds', () => {
  assert.equal(parse('').kind, 'empty');
  assert.equal(parse('  ').kind, 'empty');
  const def = parse('x\\coloneq3');
  assert.equal(def.kind, 'definition');
  assert.equal(def.target, 'x');
  assert.equal(def.rhs, 3);
  assert.equal(parse('x=').kind, 'display');
  const inUnits = parse('x=centimeter');
  assert.equal(inUnits.kind, 'display-in-units');
  assert.equal(inUnits.lhsLatex, 'x');
  assert.equal(inUnits.rhsLatex, 'centimeter');
  assert.equal(parse('x\\mathrel{\\bm{=}}y').kind, 'comparison');
  assert.equal(parse('x+1').kind, 'expression');
});

test('a typed := parses like \\coloneq', () => {
  for (const s of ['x\\coloneq=3', 'x:=3']) {
    const c = parse(s);
    assert.equal(c.kind, 'definition', s);
    assert.equal(c.target, 'x', s);
    assert.equal(c.rhs, 3, s);
  }
});

test('MathLive \\left( \\right) parentheses', () => {
  const c = parse('\\left(1+2\\right)\\cdot3');
  assert.equal(c.kind, 'expression');
  assert.equal(ce.box(c.lhs as never).evaluate().json, 9);
});

test('implied multiplication is an error', () => {
  for (const s of ['2a', '2\\left(a+b\\right)', '\\left(a+b\\right)\\left(a-b\\right)', 'a\\ b'])
    assertError(s, 'implied-multiplication',
      'implied multiplication is not allowed (use * between factors); names cannot start with a digit');
});

test('definition targets', () => {
  assertError('3a\\coloneq4', 'name-starts-with-digit', 'invalid variable name (names cannot start with a digit)');
  assertError('meter\\coloneq3', 'builtin-redefinition', 'cannot redefine built-in name "meter"');
  assertError('sin\\coloneq3', 'builtin-redefinition', 'cannot redefine built-in name "sin"');
  assertError('lb\\coloneq2', 'engine-reserved',
    '"lb" is a built-in function or word of the math engine and cannot be a variable name');
  assertError('x+1\\coloneq3', 'invalid-definition-target', 'the left side of := must be a name');
});

test('relation operators', () => {
  const multiple = 'more than one "=": use the bold = (Ctrl+=) for comparisons';
  assertError('b=b=', 'multiple-equals', multiple);
  assertError('a\\mathrel{\\bm{=}}b\\mathrel{\\bm{=}}c', 'multiple-equals', multiple);
  const combined = '":=" and "=" cannot be combined in one cell';
  assertError('b\\coloneq3=', 'define-combined', combined);
  assertError('b\\coloneq c\\mathrel{\\bm{=}}d', 'define-combined', combined);
});

test('a name followed by ( is function notation', () => {
  for (const s of ['a\\left(b\\right)', 'a(b)'])
    assertError(s, 'function-syntax',
      'a(…) is function notation, and user-defined functions are not supported yet. For a product, use a*(…)');
});

test('built-in functions are not function notation errors', () => {
  assert.equal(parse('\\sin\\left(x\\right)').kind, 'expression');
  assert.equal(parse('sin(x)').kind, 'expression');
});

test('unsupported constructs', () => {
  assertError('\\begin{pmatrix}1\\end{pmatrix}', 'unsupported', 'matrices are not supported yet');
  assertError('A\\coloneq\\begin{pmatrix}1 & 2\\\\ 3 & 4\\end{pmatrix}', 'unsupported', 'matrices are not supported yet');
  assertError('\\int_0^1x', 'unsupported', 'integrals are not supported yet');
  assertError('\\sum_{n=1}^3n', 'unsupported', 'sums are not supported yet');
  assertError('\\prod_{n=1}^3n', 'unsupported', 'products are not supported yet');
  assertError('\\lim_{x\\to0}x', 'unsupported', 'limits are not supported yet');
});

test('unparseable input', () => {
  assertError('\\frac{', 'unparseable', 'cannot parse this expression');
  assertError('x\\coloneq', 'unparseable', 'cannot parse this expression');
});
