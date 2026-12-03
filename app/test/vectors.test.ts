import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, defaultEnvironment, type CellResult } from '../src/eval/evaluate.ts';

const cells = (sources: string[]) => sources.map((source, i) => ({ id: `c${i}`, source }));
const run = (...sources: string[]): CellResult[] => evaluateNotebook(cells(sources));
const runFrom0 = (...sources: string[]): CellResult[] => evaluateNotebook(cells(sources), defaultEnvironment(), { origin: 0 });
const last = (r: CellResult[]): CellResult => r[r.length - 1];
const problem = (r: CellResult): string | undefined => r.error?.message ?? r.diagnostics[0]?.message;

const X = 'x\\coloneq\\begin{pmatrix}3\\\\ 4\\end{pmatrix}\\cdot m';
const PM = (...rows: string[]): string => `\\begin{pmatrix}${rows.join('\\\\')}\\end{pmatrix}`;

test('a vector with a unit is defined, displayed, measured and indexed (D038)', () => {
  const r = run(X, 'x=', '\\left|x\\right|=', 'x_1=', 'x_0=');
  assert.deepEqual(r.map((c) => c.error?.message), [undefined, undefined, undefined, undefined, 'x has 2 elements, numbered from 1; x_0 does not exist']);
  assert.equal(r[1].displayLatex, `x=${PM('3', '4')}\\cdot \\mathrm{m}`);
  assert.equal(r[2].displayLatex, '\\left|x\\right|=5\\cdot \\mathrm{m}');
  assert.equal(r[3].displayLatex, 'x_1=3\\cdot \\mathrm{m}');
  assert.equal(r[0].array, true);
  assert.equal(r[1].array, undefined);
});

test('the index origin may be 0', () => {
  const r = runFrom0(X, 'x_0=', 'x_2=');
  assert.equal(r[1].displayLatex, 'x_0=3\\cdot \\mathrm{m}');
  assert.equal(r[2].error?.message, 'x has 2 elements, numbered from 0; x_2 does not exist');
});

test('an index may be a variable', () => {
  assert.equal(last(run(X, 'j\\coloneq2', 'x_j=')).displayLatex, 'x_j=4\\cdot \\mathrm{m}');
  assert.equal(last(run(X, 'y\\coloneq\\begin{pmatrix}1\\\\ 2\\end{pmatrix}', 'z_{y}=')).error?.code, 'subscript-not-integer');
});

test('assigning an element changes the vector; the unit must match', () => {
  assert.equal(last(run(X, 'x_2\\coloneq5\\cdot m', 'x=')).displayLatex, `x=${PM('3', '5')}\\cdot \\mathrm{m}`);
  const bad = run(X, 'x_2\\coloneq5\\cdot s', 'x=');
  assert.equal(bad[1].error?.message, 'the elements of x are in m; this value is in s');
  assert.equal(bad[2].displayLatex, `x=${PM('3', '4')}\\cdot \\mathrm{m}`); // x is left as it was
  assert.equal(run(X, 'x_2\\coloneq5\\cdot m')[1].array, true);
});

test('a subscript on something that is not a vector says how to write a name with a subscript', () => {
  assert.equal(last(run('y_1\\coloneq3')).error?.message, 'y is not a vector or matrix; for a name with a subscript, use y.1');
  assert.equal(last(run('z\\coloneq2', 'z_1=')).error?.message, 'z is not a vector or matrix; for a name with a subscript, use z.1');
  assert.equal(problem(last(run('w_1='))), 'w is not defined');
});

test('matrices: elements, determinant, and solving a linear system', () => {
  const r = run('M\\coloneq\\begin{pmatrix}2 & 0\\\\ 0 & 4\\end{pmatrix}\\cdot m', `b\\coloneq${PM('2', '8')}\\cdot N`,
    'M^{-1}\\cdot b=', '\\det\\left(M\\right)=', 'M_{2,2}=', 'M_2=', 'M_{3,1}=', 'x\\coloneq M^{-1}\\cdot b', 'x_2=');
  assert.equal(r[2].displayLatex, `M^{-1}\\cdot b=${PM('1', '2')}\\cdot \\frac{\\mathrm{kg}}{\\mathrm{s}^{2}}`);
  assert.equal(r[3].displayLatex, '\\det\\left(M\\right)=8\\cdot \\mathrm{m}^{2}');
  assert.equal(r[4].displayLatex, 'M_{2,2}=4\\cdot \\mathrm{m}');
  assert.equal(r[5].error?.message, 'M is a matrix: give a row and a column, M_{i,j}');
  assert.equal(r[6].error?.message, 'M has 2 rows and 2 columns, numbered from 1; M_{3,1} does not exist');
  assert.equal(r[8].displayLatex, 'x_2=2\\cdot \\frac{\\mathrm{kg}}{\\mathrm{s}^{2}}');
  assert.equal(last(run(X, 'x_{1,1}=')).error?.message, 'x is a vector: give one index, x_i');
});

test('dot and cross products; a 2-vector has no cross product', () => {
  assert.equal(last(run(X, 'x\\cdot x=')).displayLatex, 'x\\cdot x=25\\cdot \\mathrm{m}^{2}');
  assert.equal(last(run(X, 'x\\times x=')).error?.message, '× needs two vectors of 3 elements');
  const torque = last(run(`r\\coloneq${PM('0', '1', '0')}\\cdot m`, `F\\coloneq${PM('1', '0', '0')}\\cdot N`, 'r\\times F='));
  assert.equal(torque.displayLatex, `r\\times F=${PM('0', '0', '-1')}\\cdot \\mathrm{J}`);
});

test('display in units and comparison', () => {
  assert.equal(last(run(X, 'x=cm')).displayLatex, `x=${PM('300', '400')}\\cdot \\mathrm{cm}`);
  assert.equal(last(run(X, `x\\mathrel{\\bm{=}}${PM('300', '400')}\\cdot cm`)).displayLatex, `x\\mathrel{\\bm{=}}${PM('300', '400')}\\cdot \\mathrm{cm}\\quad\\text{true}`);
  assert.match(last(run(X, 'x\\mathrel{\\bm{=}}3\\cdot m')).displayLatex ?? '', /\\text\{false\}$/);
});

test('functions may use elements but not whole vectors; D027 protects the vector', () => {
  const r = run(X, 'f\\left(t\\right)\\coloneq x_1\\cdot t', 'f\\left(2\\right)=', X);
  assert.equal(r[2].displayLatex, 'f\\left(2\\right)=6\\cdot \\mathrm{m}');
  assert.match(r[3].error?.message ?? '', /^x is used by the function f above and cannot be redefined/);
  assert.equal(last(run(X, 'g\\left(t\\right)\\coloneq x\\cdot t')).error?.message, "a function's definition cannot use a whole vector or matrix yet; a function can be called with one");
  assert.equal(last(run(X, 'h\\left(t\\right)\\coloneq2\\cdot t', 'h\\left(x\\right)=')).displayLatex, `h\\left(x\\right)=${PM('6', '8')}\\cdot \\mathrm{m}`); // element by element (D039)
});

test('a name may change between vector and scalar; the latest definition wins', () => {
  const r = run(X, 'x\\coloneq2', 'x=', 'x_1=', `x\\coloneq${PM('1', '2')}`, 'x=');
  assert.equal(r[2].displayLatex, 'x=2');
  assert.equal(r[3].error?.message, 'x is not a vector or matrix; for a name with a subscript, use x.1');
  assert.equal(r[5].displayLatex, `x=${PM('1', '2')}`);
});

test('a failed vector redefinition leaves the name broken, not the old vector', () => {
  const r = run(X, `x\\coloneq${PM('1\\cdot m', '2\\cdot s')}`, 'x_1=');
  assert.equal(r[1].error?.message, 'units do not match: m and s');
  assert.equal(problem(r[2]), 'x is not defined: its latest definition has an error');
});

test('a scalar computed from vectors is an ordinary value', () => {
  const r = run(X, 'L\\coloneq\\left|x\\right|', 'L=', 'L\\cdot2=');
  assert.equal(r[1].array, undefined);
  assert.equal(r[2].displayLatex, 'L=5\\cdot \\mathrm{m}');
  assert.equal(r[3].displayLatex, 'L\\cdot2=10\\cdot \\mathrm{m}');
});

test('a transpose T is not tesla', () => {
  assert.equal(last(run(X, 'x^{T}\\cdot x=')).displayLatex, 'x^{\\mathrm{T}}\\cdot x=25\\cdot \\mathrm{m}^{2}');
});

test('review: ^T on a number is a power of T; only on a vector is it the transpose', () => {
  assert.equal(last(run('T\\coloneq3', '2^{T}=')).displayLatex, '2^{T}=8');
  assert.equal(last(run('T\\coloneq3', 'a\\coloneq2', 'a^{T}=')).displayLatex, 'a^{T}=8');
  assert.equal(last(run('T\\coloneq3', X, 'x^{T}\\cdot x=')).displayLatex, 'x^{T}\\cdot x=25\\cdot \\mathrm{m}^{2}');
});

test('review: a function parameter may have the name of a vector defined above', () => {
  const r = run(X, 'f\\left(x\\right)\\coloneq x^2', 'f\\left(3\\right)=');
  assert.equal(r[1].error, undefined);
  assert.equal(r[2].displayLatex, 'f\\left(3\\right)=9');
});
