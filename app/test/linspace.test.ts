import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, type CellResult } from '../src/eval/evaluate.ts';

const run = (...sources: string[]): CellResult[] => evaluateNotebook(sources.map((source, i) => ({ id: `c${i}`, source })));
const last = (r: CellResult[]): CellResult => r[r.length - 1];

test('linspace includes both ends; 50 points by default (D039)', () => {
  assert.equal(last(run('linspace\\left(0,1,3\\right)=')).displayLatex,
    '\\operatorname{linspace}\\left(0,1,3\\right)=\\begin{pmatrix}0\\\\0.5\\\\1\\end{pmatrix}');
  const r = run('x\\coloneq linspace\\left(0,1\\right)', 'x_{50}=', 'x_{25}=');
  assert.equal(r[0].array, true);
  assert.equal(r[1].displayLatex, 'x_{50}=1');
  assert.equal(r[2].displayLatex, 'x_{25}=0.4898');
});

test('linspace takes quantities of one dimension', () => {
  assert.equal(last(run('t\\coloneq linspace\\left(0\\cdot second,10\\cdot second,3\\right)', 't=')).displayLatex,
    't=\\begin{pmatrix}0\\\\5\\\\10\\end{pmatrix}\\cdot \\mathrm{s}');
  assert.equal(last(run('linspace\\left(0\\cdot second,1\\cdot meter\\right)=')).error?.message,
    'the ends of linspace must have the same units; here they are in s and m');
});

test('the number of points must be a whole number from 2 to 10000', () => {
  for (const n of ['1', '2.5', '10001', '3\\cdot meter'])
    assert.equal(last(run(`linspace\\left(0,1,${n}\\right)=`)).error?.message, 'the number of points in linspace must be a whole number from 2 to 10000', n);
  assert.equal(last(run('linspace\\left(1,0,3\\right)=')).displayLatex?.endsWith('\\begin{pmatrix}1\\\\0.5\\\\0\\end{pmatrix}'), true);
  assert.equal(last(run('x\\coloneq linspace\\left(0,1,10000\\right)', 'x_{10000}=')).displayLatex, 'x_{10000}=1');
});

test('linspace and plot are reserved', () => {
  assert.equal(last(run('linspace\\coloneq2')).error?.message, 'cannot redefine built-in name "linspace"');
  assert.equal(last(run('plot\\coloneq2')).error?.message, 'cannot redefine built-in name "plot"');
});

test('linspace combines with vector operations', () => {
  assert.equal(last(run('2\\cdot linspace\\left(0,1,3\\right)=')).displayLatex,
    '2\\cdot \\operatorname{linspace}\\left(0,1,3\\right)=\\begin{pmatrix}0\\\\1\\\\2\\end{pmatrix}');
});
