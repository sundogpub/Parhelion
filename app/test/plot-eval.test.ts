import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, type CellResult } from '../src/eval/evaluate.ts';

const run = (...sources: string[]): CellResult[] => evaluateNotebook(sources.map((source, i) => ({ id: `c${i}`, source })));
const last = (r: CellResult[]): CellResult => r[r.length - 1];
const T = 't\\coloneq linspace\\left(0\\cdot second,2\\cdot second,3\\right)';

test('plot data, default labels with units (D039)', () => {
  const r = last(run(T, 'v\\coloneq\\frac{t}{second}\\cdot meter\\cdot\\frac{1}{second}', 'plot\\left(t,v\\right)'));
  assert.equal(r.error, undefined);
  assert.deepEqual(r.plot?.x, [0, 1, 2]);
  assert.deepEqual(r.plot?.ys, [[0, 1, 2]]);
  assert.deepEqual(r.plot?.xLabel, { latex: 't', unit: 's' });
  assert.deepEqual(r.plot?.yLabel, { latex: 'v', unit: 'm/s' });
  assert.deepEqual(r.plot?.curves, ['v']);
  assert.equal(r.displayLatex, '\\operatorname{plot}\\left(t,v\\right)');
  assert.deepEqual(r.defines, []);
});

test('keyword labels as typed; several curves give the unit alone', () => {
  const r = last(run(T, 'plot\\left(\\frac{t}{minute},\\frac{t}{second},2\\cdot\\frac{t}{second},xlabel=\\text{Time (min)},title=\\text{A}\\right)'));
  assert.deepEqual(r.plot?.xLabel, { text: 'Time (min)' });
  assert.deepEqual(r.plot?.yLabel, { latex: '' });
  assert.equal(r.plot?.title, 'A');
  assert.equal(r.plot?.curves.length, 2);
});

test('plot errors on values', () => {
  const msg = (...c: string[]): string | undefined => last(run(...c)).error?.message;
  assert.equal(msg(T, 'v0\\coloneq3', 'plot\\left(t,v0\\right)'), 'the arguments of plot must be vectors; v0 is a number');
  assert.equal(msg(T, 'plot\\left(t,linspace\\left(0,1,4\\right)\\right)'), 't has 3 values but linspace(0,1,4) has 4');
  assert.equal(msg(T, 'plot\\left(t,t,\\frac{t}{second}\\right)'), 'the curves of a plot must have the same units; here they are in s and no unit');
  assert.equal(msg('x\\coloneq\\begin{pmatrix}-1\\\\ -2\\end{pmatrix}', 'plot\\left(x,\\sqrt{x}\\right)'), 'sqrt(x) is not a real number for any element of x');
  assert.equal(msg('x\\coloneq\\begin{pmatrix}1\\\\ 2\\end{pmatrix}', 'y\\coloneq\\frac{x}{0}', 'plot\\left(x,y\\right)'), 'y has no values that can be plotted');
  assert.equal(msg('x\\coloneq\\begin{pmatrix}1\\end{pmatrix}', 'plot\\left(x,x\\right)'), 'a plot needs at least 2 points');
  assert.equal(msg('M\\coloneq\\begin{pmatrix}1 & 2\\\\ 3 & 4\\end{pmatrix}', 'plot\\left(M,M\\right)'), 'the arguments of plot must be vectors; M is a matrix');
  assert.equal(last(run('plot\\left(w,w\\right)')).diagnostics[0]?.message, 'w is not defined');
});

test('NaN points are kept as NaN for the renderer to skip; diagnostics still shown', () => {
  const r = last(run('x\\coloneq linspace\\left(0,1,5\\right)', 'plot\\left(x,\\ln\\left(x\\right)\\right)'));
  assert.equal(r.error, undefined);
  assert.ok(Number.isNaN(r.plot?.ys[0][0]));
  assert.equal(r.diagnostics.length, 1);
});

test('a row vector is accepted', () => {
  const r = last(run('x\\coloneq\\begin{pmatrix}1 & 2 & 3\\end{pmatrix}', 'plot\\left(x,x\\right)'));
  assert.deepEqual(r.plot?.x, [1, 2, 3]);
});

test('three 1000-point curves of user functions evaluate in under 5 s (spec target: half a second)', () => {
  const t0 = performance.now();
  const r = run('x\\coloneq linspace\\left(0,1,1000\\right)', 'f\\left(t\\right)\\coloneq\\sin\\left(t\\right)\\cdot meter',
      'plot\\left(x,f\\left(x\\right),2\\cdot f\\left(x\\right),3\\cdot f\\left(x\\right)\\right)');
  const ms = performance.now() - t0;
  assert.equal(last(r).plot?.ys.length, 3);
  // A loose limit that holds on the slow, shared VPS under npm test's parallel run: it catches gross
  // regressions, not the spec's target (measured there 2026-12-03; see docs/deploying.md).
  assert.ok(ms < 5000, `${ms.toFixed(0)} ms`);
});

test('review: a # inside a plot label is part of the label, not a comment', () => {
  const r = last(run(T, 'plot\\left(t,t,title=\\text{Run \\#2}\\right)'));
  assert.equal(r.error, undefined);
  assert.equal(r.plot?.title, 'Run #2');
  assert.equal(r.comment, undefined);
  const c = last(run(T, 'plot\\left(t,t,title=\\text{Run \\#2}\\right)\\#\\text{ trial}'));
  assert.equal(c.plot?.title, 'Run #2');
  assert.equal(c.comment, 'trial');
});

test('review: a NaN carried from a vector above is not reported again', () => {
  const r = run('x\\coloneq\\begin{pmatrix}0\\\\ 1\\end{pmatrix}', 'y\\coloneq\\ln\\left(x\\right)', 'y=', 'plot\\left(x,y\\right)', '2\\cdot y=');
  assert.equal(r[1].diagnostics.length, 1);
  assert.deepEqual([r[2], r[3], r[4]].map((c) => c.diagnostics.length), [0, 0, 0]);
});

test('review: ±∞ elements are carried as NaN by functions', () => {
  const r = last(run('x\\coloneq\\begin{pmatrix}-1\\\\ 1\\end{pmatrix}', 'y\\coloneq\\frac{x}{0}', '\\sin\\left(y\\right)='));
  assert.equal(r.error, undefined);
  assert.equal(r.displayLatex, '\\sin\\left(y\\right)=\\begin{pmatrix}\\mathrm{NaN}\\\\\\mathrm{NaN}\\end{pmatrix}');
});

test('review: a definition using a whole vector says what is and is not supported', () => {
  assert.equal(last(run('x\\coloneq\\begin{pmatrix}1\\\\ 2\\end{pmatrix}', 'g\\left(t\\right)\\coloneq x\\cdot t')).error?.message,
    "a function's definition cannot use a whole vector or matrix yet; a function can be called with one");
});
