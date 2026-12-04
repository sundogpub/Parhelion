import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, defaultEnvironment, type CellResult } from '../src/eval/evaluate.ts';

const cells = (sources: string[]) => sources.map((source, i) => ({ id: `c${i}`, source }));
const run = (...sources: string[]): CellResult[] => evaluateNotebook(cells(sources));
const last = (r: CellResult[]): CellResult => r[r.length - 1];
const notes = (r: CellResult): string[] => r.diagnostics.map((d) => d.message);
const X = 'x\\coloneq\\begin{pmatrix}0\\\\ 1\\\\ 2\\end{pmatrix}';

test('built-in and user functions apply element by element (D039)', () => {
  assert.equal(last(run(X, '\\exp\\left(x\\right)=')).displayLatex, '\\exp\\left(x\\right)=\\begin{pmatrix}1\\\\2.718\\\\7.389\\end{pmatrix}');
  assert.equal(last(run(X, 'g\\left(t\\right)\\coloneq t^2', 'y\\coloneq g\\left(x\\right)', 'y=')).displayLatex, 'y=\\begin{pmatrix}0\\\\1\\\\4\\end{pmatrix}');
  assert.equal(last(run(X, 'f\\left(t,v\\right)\\coloneq v\\cdot t', 'f\\left(x,3\\cdot meter\\right)=')).displayLatex,
    'f\\left(x,3\\cdot \\mathrm{meter}\\right)=\\begin{pmatrix}0\\\\3\\\\6\\end{pmatrix}\\cdot \\mathrm{m}');
  assert.equal(last(run(X, 'f\\left(t,v\\right)\\coloneq v\\cdot t', 'f\\left(x,\\begin{pmatrix}1\\\\ 2\\end{pmatrix}\\right)=')).error?.message,
    'the vectors given to f must have the same length (3 and 2)');
  assert.equal(last(run(X, '\\sin\\left(x\\cdot meter\\right)=')).error?.message, 'the argument of sin must be dimensionless; here it is in m');
  assert.equal(last(run(X, '\\sin\\left(x\\right)\\cdot\\sin\\left(x\\right)=')).displayLatex?.endsWith('=1.535'), true); // still a dot product
  assert.equal(last(run(X, '\\sqrt{x}=')).displayLatex, '\\sqrt{x}=\\begin{pmatrix}0\\\\1\\\\1.414\\end{pmatrix}');
  assert.equal(last(run(X, '\\sin\\left(\\frac{\\left|x\\right|}{2}\\right)=')).displayLatex?.endsWith('=0.8992'), true); // a scalar made from a vector
});

test('a non-real element is NaN with a diagnostic; units come from the real elements', () => {
  const r = run(X, 'y\\coloneq\\ln\\left(x\\right)', 'y=');
  assert.deepEqual(notes(r[1]), ['ln(x) is not a real number for x_1 = 0 (1 element is NaN)']);
  assert.equal(r[1].error, undefined);
  assert.equal(r[2].displayLatex, 'y=\\begin{pmatrix}\\mathrm{NaN}\\\\0\\\\0.6931\\end{pmatrix}');
  assert.equal(last(run('z\\coloneq\\begin{pmatrix}-1\\\\ -2\\end{pmatrix}', '\\ln\\left(z\\right)=')).error?.message, 'ln(z) is not a real number for any element of z');
  assert.deepEqual(notes(last(run(X, '\\frac{x}{0}='))), ['3 elements of the result are not real numbers (NaN)']);
  assert.deepEqual(notes(last(run(X, 'y\\coloneq\\ln\\left(x\\right)', '\\exp\\left(y\\right)='))), []); // reported where y was made (review)
  const m = last(run(X, '\\sqrt{x-\\begin{pmatrix}1\\\\ 1\\\\ 1\\end{pmatrix}}\\cdot meter='));
  assert.equal(m.displayLatex?.endsWith('=\\begin{pmatrix}\\mathrm{NaN}\\\\0\\\\1\\end{pmatrix}\\cdot \\mathrm{m}'), true, m.displayLatex);
  // Inside a user function's body the engine's √(−1)·m = 0 m is not caught yet (F041).
});

test('origin 0 names the element from 0', () => {
  const r = evaluateNotebook(cells([X, '\\ln\\left(x\\right)=']), defaultEnvironment(), { origin: 0 });
  assert.deepEqual(notes(r[1]), ['ln(x) is not a real number for x_0 = 0 (1 element is NaN)']);
});

// If the engine will not define h this way, use any user function whose result's units depend on its argument's value.
test('a function whose units depend on the value is refused', () => {
  assert.equal(last(run(X, 'h\\left(t\\right)\\coloneq meter^{t}', 'h\\left(x\\right)=')).error?.message,
    'h(x) gives elements with different units (no unit and m)');
});

test('an imaginary number times a unit is not a number, not 0 (F041)', () => {
  assert.deepEqual(notes(last(run('\\sqrt{-1}\\cdot meter='))), ['this does not evaluate to a number']);
  assert.equal(last(run('0\\cdot meter=')).displayLatex, '0\\cdot \\mathrm{meter}=0\\cdot \\mathrm{m}');
});

test('a unit times an exact transcendental value evaluates (F043)', () => {
  const shown = (s: string): string | undefined => last(run(s)).displayLatex?.split('=').pop();
  assert.equal(shown('40\\cdot K\\cdot\\exp\\left(-1\\right)='), '14.72\\cdot \\mathrm{K}');
  assert.equal(shown('2\\cdot m\\cdot\\sin\\left(1\\right)='), '1.683\\cdot \\mathrm{m}');
  assert.equal(shown('2\\cdot m\\cdot\\ln\\left(2\\right)='), '1.386\\cdot \\mathrm{m}');
  assert.equal(shown('\\exp\\left(-1\\right)\\cdot K='), '0.3679\\cdot \\mathrm{K}');
  // element-wise, through a user function: no NaN at whole-number arguments
  const r = last(run('a\\left(u\\right)\\coloneq300\\cdot K-40\\cdot K\\cdot\\exp\\left(-u\\right)', 'z\\coloneq linspace\\left(0,2,3\\right)', 'a\\left(z\\right)='));
  assert.deepEqual(notes(r), []);
  assert.doesNotMatch(r.displayLatex ?? '', /NaN/, r.displayLatex);
  assert.equal(last(run('a\\left(u\\right)\\coloneq40\\cdot K\\cdot\\exp\\left(-u\\right)', 'a\\left(1\\right)=')).displayLatex?.split('=').pop(), '14.72\\cdot \\mathrm{K}');
});
