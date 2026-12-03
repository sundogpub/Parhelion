import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evalArray, usesArrays, det, inverse, matmul, type ArrayValue, type Val } from '../src/eval/arrays.ts';
import { createEngine } from '../src/eval/units.ts';
import { lex } from '../src/lang/lexer.ts';
import { resolveNames } from '../src/lang/names.ts';
import { CellError, type ErrorCode } from '../src/lang/errors.ts';

const { ce, bind } = createEngine();
bind(['u_meter', 'u_centimeter', 'u_newton', 'u_second']);
ce.assign('u_f', ce.box(['Function', ['Multiply', 2, 't'], 't'] as never)); // the raw parse reads f(x) as a call only for a known function (F035)
const noIndex = (): number => { throw new Error('no index'); };
const raw = (latex: string): unknown => ce.parse(resolveNames(lex(latex), noIndex, { transpose: true }), { form: 'raw' }).json; // as an array side

const NONE = [0, 0, 0, 0, 0, 0, 0, 0];
const M = [1, 0, 0, 0, 0, 0, 0, 0];
const N = [1, 1, -2, 0, 0, 0, 0, 0];
const S = [0, 0, 1, 0, 0, 0, 0, 0];
const add = (a: readonly number[], b: readonly number[]): number[] => a.map((x, i) => x + b[i]);
const col = (data: number[], dim: readonly number[] = NONE): ArrayValue => ({ rows: data.length, cols: 1, data, dim });
const mat = (rows: number[][], dim: readonly number[] = NONE): ArrayValue => ({ rows: rows.length, cols: rows[0].length, data: rows.flat(), dim });

const arrays = new Map<string, ArrayValue>([
  ['u_x', col([1, 2, 3])], ['u_y', col([4, 5, 6])], ['u_v', col([3, 4], M)], ['u_w', col([1, 2])],
  ['u_A', mat([[1, 2], [3, 4]])], ['u_K', mat([[2, 0], [0, 4]], M)], ['u_b', col([2, 8], N)], ['u_S', mat([[1, 2], [2, 4]])],
  ['u_F', col([1, 0, 0], N)], ['u_r', col([0, 1, 0], M)],
]);
const ctx = { arrays, functions: new Set(['u_f']), scalar: (j: unknown) => ce.box(j as never).evaluate() };
const ev = (latex: string): Val => evalArray(raw(latex), ctx);

const close = (actual: readonly number[], expected: readonly number[]): void => {
  assert.equal(actual.length, expected.length);
  actual.forEach((x, i) => assert.ok(Math.abs(x - expected[i]) < 1e-12, `${actual} vs ${expected}`));
};
function arr(v: Val): ArrayValue { assert.equal(v.kind, 'array'); return v as ArrayValue; }
function sc(v: Val): { mag: number; dim: readonly number[] } { assert.equal(v.kind, 'scalar'); return v as { mag: number; dim: readonly number[] }; }
function fails(latex: string, code: ErrorCode, message?: string): void {
  assert.throws(() => ev(latex), (e: unknown) => {
    assert.ok(e instanceof CellError, `${latex}: ${String(e)}`);
    assert.equal(e.code, code, latex);
    if (message !== undefined) assert.equal(e.message, message, latex);
    return true;
  });
}

test('matrix literals: elements may carry one unit, factored out; a plain 0 fits any unit', () => {
  const v = arr(ev('\\begin{pmatrix}1\\\\ 2\\end{pmatrix}\\cdot meter'));
  assert.deepEqual([v.rows, v.cols, v.dim], [2, 1, M]);
  close(v.data, [1, 2]);
  close(arr(ev('\\begin{pmatrix}1\\cdot meter\\\\ 20\\cdot centimeter\\end{pmatrix}')).data, [1, 0.2]);
  assert.deepEqual(arr(ev('\\begin{pmatrix}0\\\\ 2\\cdot meter\\end{pmatrix}')).dim, M);
  close(arr(ev('\\begin{pmatrix}\\sqrt{2}\\\\ \\frac{1}{3}\\end{pmatrix}')).data, [Math.SQRT2, 1 / 3]);
  const m = arr(ev('\\begin{bmatrix}1 & 2\\\\ 3 & 4\\end{bmatrix}'));
  assert.deepEqual([m.rows, m.cols, m.data], [2, 2, [1, 2, 3, 4]]);
  fails('\\begin{pmatrix}1\\cdot meter\\\\ 2\\cdot second\\end{pmatrix}', 'array-units', 'units do not match: m and s');
  fails('\\begin{pmatrix}1 & 2\\\\ 3\\end{pmatrix}', 'array-shape', 'every row of a matrix needs the same number of entries');
});

test('adding, subtracting, negating and scaling', () => {
  close(arr(ev('x+y')).data, [5, 7, 9]);
  close(arr(ev('y-x')).data, [3, 3, 3]);
  close(arr(ev('-x')).data, [-1, -2, -3]);
  close(arr(ev('2\\cdot x')).data, [2, 4, 6]);
  close(arr(ev('x\\cdot2')).data, [2, 4, 6]);
  close(arr(ev('\\frac{x}{2}')).data, [0.5, 1, 1.5]);
  const scaled = arr(ev('3\\cdot newton\\cdot v'));
  assert.deepEqual(scaled.dim, add(N, M));
  close(scaled.data, [9, 12]);
  fails('x+1', 'array-scalar-add', 'cannot add a number to a vector or matrix');
  fails('x+w', 'array-shape', '+ needs vectors or matrices of the same size (3×1 and 2×1)');
  fails('v+w', 'array-units', 'units do not match: m and no unit');
  fails('\\frac{2}{x}', 'array-unsupported');
});

test('dot, matrix and cross products keep their order', () => {
  const d = sc(ev('x\\cdot y'));
  assert.equal(d.mag, 32);
  const vv = sc(ev('v\\cdot v'));
  assert.deepEqual([vv.mag, vv.dim], [25, [2, 0, 0, 0, 0, 0, 0, 0]]);
  close(arr(ev('A\\cdot w')).data, [5, 11]);
  close(arr(ev('A\\cdot A')).data, [7, 10, 15, 22]);
  assert.equal(sc(ev('w^{T}\\cdot A\\cdot w')).mag, 27);
  fails('x\\cdot w', 'array-shape', 'the dot product needs vectors of the same length (3 and 2)');
  fails('A\\cdot x', 'array-shape', '· needs as many columns on the left as rows on the right (2 and 3)');
  const outer = arr(ev('w\\cdot x^T'));
  assert.deepEqual([outer.rows, outer.cols], [2, 3]);
  const c = arr(ev('x\\star y'));
  close(c.data, [-3, 6, -3]);
  const torque = arr(ev('r\\star F'));
  assert.deepEqual(torque.dim, add(M, N));
  close(torque.data, [0, 0, -1]);
  fails('w\\star w', 'array-shape', '× needs two vectors of 3 elements');
  fails('2\\star x', 'array-shape', '× needs two vectors of 3 elements');
});

test('length, determinant, transpose and inverse', () => {
  const len = sc(ev('\\left|v\\right|'));
  assert.deepEqual([len.mag, len.dim], [5, M]);
  assert.equal(sc(ev('\\left\\Vert v\\right\\Vert')).mag, 5);
  const dt = sc(ev('det\\left(K\\right)'));
  assert.deepEqual([dt.mag, dt.dim], [8, [2, 0, 0, 0, 0, 0, 0, 0]]);
  assert.equal(sc(ev('\\left|A\\right|')).mag, -2);
  const t = arr(ev('x^{T}'));
  assert.deepEqual([t.rows, t.cols], [1, 3]);
  const inv = arr(ev('A^{-1}'));
  close(inv.data, [-2, 1, 1.5, -0.5]);
  assert.deepEqual(arr(ev('K^{-1}')).dim, [-1, 0, 0, 0, 0, 0, 0, 0]);
  fails('S^{-1}', 'array-singular', 'the matrix is singular (its determinant is 0) and has no inverse');
  fails('x^{-1}', 'array-shape', 'only a square matrix has an inverse');
  fails('x^2', 'array-unsupported', 'this operation is not supported for vectors and matrices yet');
});

test('solving a linear system with the inverse; units follow', () => {
  const x = arr(ev('K^{-1}\\cdot b'));
  close(x.data, [1, 2]);
  assert.deepEqual(x.dim, [0, 1, -2, 0, 0, 0, 0, 0]); // N/m = kg/s²
});

test('scalars made from arrays work with powers and roots', () => {
  const sq = sc(ev('\\left|v\\right|^2'));
  assert.deepEqual([sq.mag, sq.dim], [25, [2, 0, 0, 0, 0, 0, 0, 0]]);
  const root = sc(ev('\\sqrt{v\\cdot v}'));
  assert.deepEqual([root.mag, root.dim], [5, M]);
});

test('functions of arrays are not supported yet', () => {
  fails('\\sin\\left(x\\right)', 'array-unsupported');
  fails('f\\left(x\\right)', 'array-function', 'functions of vectors and matrices are not supported yet');
});

test('usesArrays finds array names and matrix literals anywhere', () => {
  assert.equal(usesArrays(raw('2\\cdot x+1'), arrays), true);
  assert.equal(usesArrays(raw('\\begin{pmatrix}1\\end{pmatrix}'), arrays), true);
  assert.equal(usesArrays(raw('2\\cdot z+1'), arrays), false);
});

test('numeric helpers', () => {
  assert.equal(det(2, [1, 2, 3, 4]), -2);
  assert.equal(det(3, [2, 0, 0, 0, 3, 0, 0, 0, 4]), 24);
  close(inverse(2, [4, 7, 2, 6]) as number[], [0.6, -0.7, -0.2, 0.4]);
  assert.equal(inverse(2, [1, 2, 2, 4]), null);
  assert.deepEqual(matmul(mat([[1, 2]]), mat([[3], [4]])).data, [11]);
});
