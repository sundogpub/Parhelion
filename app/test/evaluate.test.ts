import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, type CellResult } from '../src/eval/evaluate.ts';

const run = (...sources: string[]): CellResult[] =>
  evaluateNotebook(sources.map((source, i) => ({ id: `c${i}`, source })));
const last = (results: CellResult[]): CellResult => results[results.length - 1];
const codes = (r: CellResult): string[] => r.diagnostics.map((d) => d.code);

const RHO = '\\rho\\coloneq1.2\\cdot\\frac{kilogram}{meter^3}';
const DEMO = [RHO, 'g\\coloneq9.81\\cdot\\frac{meter}{second^2}', 'h\\coloneq100\\cdot meter', 'p\\coloneq\\rho\\cdot g\\cdot h'];

test('the PROJECT.md example displays p, and follows an upstream edit', () => {
  assert.equal(last(run(...DEMO, 'p=')).displayLatex, 'p=1177\\cdot \\mathrm{Pa}');
  const edited = [RHO.replace('1.2', '1000'), ...DEMO.slice(1), 'p='];
  assert.equal(last(run(...edited)).displayLatex, 'p=9.81\\times10^{5}\\cdot \\mathrm{Pa}');
});

test('display in units, with leftovers and student-defined units', () => {
  assert.equal(last(run(...DEMO, 'p=kilopascal')).displayLatex, 'p=1.177\\cdot \\mathrm{kilopascal}');
  const L = 'L\\coloneq3\\cdot meter';
  assert.equal(last(run(L, 'L=second')).displayLatex, 'L=3\\cdot \\mathrm{second}\\cdot \\frac{\\mathrm{m}}{\\mathrm{s}}');
  assert.equal(last(run(L, 'L=centimeter')).displayLatex, 'L=300\\cdot \\mathrm{centimeter}');
  assert.equal(last(run(L, 'cm\\coloneq0.01\\cdot meter', 'L=cm')).displayLatex, 'L=300\\cdot cm');
});

test('= always shows a number; stored values stay exact (D019)', () => {
  const r = run('x\\coloneq\\pi', 'x=');
  assert.equal(r[1].displayLatex, 'x=3.142');
  assert.equal(r[0].value, 'Pi');
  assert.equal(last(run('\\frac{1}{3}=')).displayLatex, '\\frac{1}{3}=0.3333');
  assert.equal(last(run('\\sqrt{-4}=')).displayLatex, '\\sqrt{-4}=2\\,\\imaginaryI');
  assert.equal(last(run('\\sin\\left(\\frac{\\pi}{6}\\right)=')).displayLatex, '\\sin\\left(\\frac{\\pi}{6}\\right)=0.5');
  assert.equal(last(run('6.674\\cdot10^{-11}=')).displayLatex, '6.674\\cdot10^{-11}=6.674\\times10^{-11}');
});

test('plain e and i are names; the constants are separate (D018)', () => {
  const r = run('e\\coloneq3', 'i\\coloneq2', 'x\\coloneq\\begin{pmatrix}0\\\\ 0\\end{pmatrix}', 'x_i\\coloneq5', 'x_2=', '\\exponentialE^{\\imaginaryI\\cdot\\pi}=');
  assert.equal(r[4].displayLatex, 'x_2=5');
  assert.equal(r[5].displayLatex, '\\exponentialE^{\\imaginaryI\\cdot\\pi}=-1');
  const used = run('e\\coloneq3', 'i\\coloneq2', 'e=', 'i=', 'e\\cdot i=');
  assert.deepEqual(used.slice(2).map((c) => c.displayLatex), ['e=3', 'i=2', 'e\\cdot i=6']);
});

test('comparisons show true or false (D022)', () => {
  assert.equal(last(run('x\\coloneq1', 'y\\coloneq1', 'x\\mathrel{\\bm{=}}y')).displayLatex, 'x\\mathrel{\\bm{=}}y\\quad\\text{true}');
  assert.equal(last(run('x\\coloneq1', 'x\\mathrel{\\bm{=}}2')).displayLatex, 'x\\mathrel{\\bm{=}}2\\quad\\text{false}');
  const L = 'L\\coloneq3\\cdot meter';
  assert.equal(last(run(L, 'L\\mathrel{\\bm{=}}300\\cdot centimeter')).displayLatex,
    'L\\mathrel{\\bm{=}}300\\cdot \\mathrm{centimeter}\\quad\\text{true}');
  const undecided = last(run(L, 'L\\mathrel{\\bm{=}}3\\cdot second'));
  assert.equal(undecided.displayLatex, undefined);
  assert.deepEqual(codes(undecided), ['comparison-undecided']);
});

test('Greek letters, words and named subscripts are distinct names in student spelling', () => {
  const r = run('\\rho\\coloneq1', 'rho\\coloneq2', '\\rho=', 'rho=', 'v.max\\coloneq3', 'v_{\\mathrm{max}}=');
  assert.equal(r[2].displayLatex, '\\rho=1');
  assert.equal(r[3].displayLatex, 'rho=2');
  assert.equal(r[5].displayLatex, 'v_{\\mathrm{max}}=3');
  assert.deepEqual(r[0].defines, ['ρ']);
  assert.deepEqual(r[4].defines, ['v.max']);
  assert.deepEqual(r[2].references, ['ρ']);
});

test('index subscript errors', () => {
  const undef = last(run('x_j'));
  assert.equal(undef.kind, 'invalid');
  assert.equal(undef.error?.code, 'subscript-undefined');
  assert.equal(undef.error?.message, 'subscript uses undefined variable j');
  assert.equal(last(run('j\\coloneq1.5', 'x_j')).error?.code, 'subscript-not-integer');
});

test('undefined names, not-bound definitions and forward references', () => {
  const r = run('y\\coloneq z+1', 'y=');
  assert.deepEqual(r[0].diagnostics, [
    { code: 'undefined-symbol', symbol: 'z', message: 'z is not defined' },
    { code: 'not-bound', symbol: 'y', message: 'y was not defined because this cell uses undefined names' },
  ]);
  assert.deepEqual(codes(r[1]), ['undefined-symbol']);
  assert.equal(r[1].displayLatex, undefined);
  assert.deepEqual(codes(run('a=', 'a\\coloneq1')[0]), ['undefined-symbol']);
});

test('messages use the student spelling of Greek names', () => {
  assert.equal(last(run('\\psi=')).diagnostics[0].message, 'ψ is not defined');
});

test('a later definition replaces an earlier one for the cells below it', () => {
  const r = run('a\\coloneq1', 'a=', 'a\\coloneq2', 'a=');
  assert.equal(r[1].displayLatex, 'a=1');
  assert.equal(r[3].displayLatex, 'a=2');
});

test('built-in units cannot be redefined and stay intact', () => {
  const r = run('meter\\coloneq3', '2\\cdot meter=');
  assert.equal(r[0].kind, 'invalid');
  assert.equal(r[1].displayLatex, '2\\cdot \\mathrm{meter}=2\\cdot \\mathrm{m}');
});

test('results that are not numbers give a diagnostic, not a crash', () => {
  for (const s of ['\\frac{1}{0}=', 'meter+second=']) {
    const r = last(run(s));
    assert.equal(r.displayLatex, undefined, s);
    assert.deepEqual(codes(r), ['not-a-number'], s);
  }
});

test('an invalid cell does not stop the cells below it', () => {
  const r = run('2a', 'b\\coloneq2', 'b=');
  assert.equal(r[0].kind, 'invalid');
  assert.equal(r[0].error?.code, 'implied-multiplication');
  assert.equal(r[2].displayLatex, 'b=2');
});

test('an empty cell is empty', () => {
  const r = run('');
  assert.equal(r[0].kind, 'empty');
  assert.deepEqual(r[0].diagnostics, []);
});

test('each evaluation is independent', () => {
  run('a\\coloneq1');
  assert.deepEqual(codes(last(run('a='))), ['undefined-symbol']);
});

// Final review fixes
test('undefined names are found before the engine simplifies (review #1)', () => {
  const r = last(run('\\frac{x}{x}='));
  assert.equal(r.displayLatex, undefined);
  assert.deepEqual(codes(r), ['undefined-symbol']);
  assert.deepEqual(codes(run('y\\coloneq\\frac{x}{x}')[0]), ['undefined-symbol', 'not-bound']);
});

test('results that are not finite numbers are not displayed (review #2)', () => {
  for (const cells of [['a\\coloneq0', '\\frac{a}{a}='], ['\\frac{1}{0}\\cdot meter='], ['\\ln\\left(0\\right)='],
    ['\\sqrt{-2}\\cdot meter=']]) {
    const r = last(run(...cells));
    assert.equal(r.displayLatex, undefined, cells.join(' ; '));
    assert.deepEqual(codes(r), ['not-a-number'], cells.join(' ; '));
  }
});

test('engine-internal names never appear in messages (review #3)', () => {
  const zero = last(run('\\frac{0}{0}='));
  assert.deepEqual(codes(zero), ['not-a-number']);
  assert.equal(last(run('\\pi_1=')).diagnostics[0].message, 'π_1 is not defined');
  assert.equal(last(run('ln=')).diagnostics[0].message, 'ln is not defined');
});

test('a name whose latest definition failed is flagged below it (review #4)', () => {
  for (const broken of ['y\\coloneq z+1', 'y\\coloneq2a']) {
    const r = last(run('y\\coloneq1', broken, 'y='));
    assert.equal(r.displayLatex, undefined, broken);
    assert.deepEqual(r.diagnostics, [{ code: 'undefined-symbol', symbol: 'y',
      message: 'y is not defined: its latest definition has an error' }], broken);
  }
  assert.equal(last(run('y\\coloneq1', 'y\\coloneq z+1', 'y\\coloneq3', 'y=')).displayLatex, 'y=3');
});

test('implied multiplication inside an index subscript is an error (review #6)', () => {
  const r = last(run('j\\coloneq1', 'x_{2j}\\coloneq4'));
  assert.equal(r.error?.code, 'implied-multiplication');
});

test('Δx and Δt are names; other Greek letters before a name are still implied products (D025)', () => {
  const r = run('\\Delta x\\coloneq2\\cdot meter', '\\Delta t\\coloneq4\\cdot second', 'v\\coloneq\\frac{\\Delta x}{\\Delta t}', 'v=',
    '\\Delta\\coloneq1', '\\Delta=', '\\Delta x=');
  assert.equal(r[3].displayLatex, 'v=0.5\\cdot \\frac{\\mathrm{m}}{\\mathrm{s}}');
  assert.deepEqual(r[0].defines, ['Δx']);
  assert.equal(r[5].displayLatex, '\\Delta=1');
  assert.equal(r[6].displayLatex, '\\Delta x=2\\cdot \\mathrm{m}');
  assert.equal(last(run('\\Delta y=')).diagnostics[0].message, 'Δy is not defined');
  assert.equal(last(run('\\omega\\coloneq2', 't\\coloneq3', '\\omega t=')).error?.code, 'implied-multiplication');
});

test('labels with digits: the screenshot case defines ρ(Z) from ρ.0 without a recursion error', () => {
  const r = run('\\rho.0\\coloneq2', '\\rho\\left(Z\\right)\\coloneq\\rho.0\\cdot Z', '\\rho\\left(3\\right)=', '\\rho.0=', 'X.12\\coloneq5', 'X.12=');
  assert.deepEqual(r.flatMap((c) => [...c.diagnostics.map((d) => d.message), ...(c.error ? [c.error.message] : [])]), []);
  assert.equal(r[2].displayLatex, '\\rho\\left(3\\right)=6');
  assert.equal(r[3].displayLatex, '\\rho_{\\mathrm{0}}=2');
  assert.equal(r[0].displayLatex, '\\rho_{\\mathrm{0}}\\coloneq2');
  assert.equal(r[5].displayLatex, 'X_{\\mathrm{12}}=5');
});

test('messages spell Greek names with Greek letters', () => {
  assert.equal(last(run('\\rho\\left(Z\\right)\\coloneq\\rho\\cdot Z')).error?.message, 'ρ cannot refer to itself (recursive functions are not supported)');
  assert.equal(last(run('\\rho=')).diagnostics[0].message, 'ρ is not defined');
});

test('the gas-law density is shown in kilograms per cubic meter, not pascals per gray (D036)', () => {
  const r = run('R.d\\coloneq287\\cdot\\frac{J}{kg\\cdot K}', 'T\\coloneq300\\cdot K', 'p\\coloneq100000\\cdot Pa',
    '\\frac{p}{R.d\\cdot T}=', 'R.d\\cdot T=');
  assert.match(r[3].displayLatex ?? '', /=1\.161\\cdot \\frac\{\\mathrm\{kg\}\}\{\\mathrm\{m\}\^\{3\}\}$/);
  assert.match(r[4].displayLatex ?? '', /=8\.61\\times10\^\{4\}\\cdot \\frac\{\\mathrm\{m\}\^\{2\}\}\{\\mathrm\{s\}\^\{2\}\}$/);
});

test('a leftover unit after the requested one follows the same rule (D036)', () => {
  const r = run('v\\coloneq3\\cdot\\frac{meter}{second}', 'v^2=kilogram');
  assert.equal(last(r).displayLatex, 'v^2=9\\cdot \\mathrm{kilogram}\\cdot \\frac{\\mathrm{m}^{2}}{\\mathrm{kg}\\cdot \\mathrm{s}^{2}}');
});

test('a comment is reported as text and never evaluated (D037)', () => {
  const r = run('x\\coloneq2\\#\\text{ initial value}', 'x=', 'x=\\#\\text{ shown}', '\\#\\text{ just a note}', 'y\\coloneq z\\#\\text{ z is missing}');
  assert.equal(r[0].displayLatex, 'x\\coloneq2');
  assert.equal(r[0].comment, 'initial value');
  assert.equal(r[1].displayLatex, 'x=2');
  assert.equal(r[1].comment, undefined);
  assert.deepEqual([r[2].displayLatex, r[2].comment], ['x=2', 'shown']);
  assert.deepEqual([r[3].displayLatex, r[3].comment, r[3].error, r[3].diagnostics], ['', 'just a note', undefined, []]);
  assert.equal(r[4].diagnostics[0].message, 'z is not defined');
  assert.equal(r[4].comment, 'z is missing');
});

test('a function such as exp, ln or sin, or an exponent, must have a dimensionless argument', () => {
  const M0 = 'm0\\coloneq2\\cdot kilogram';
  const msg = (...cells: string[]): string | undefined => last(run(...cells)).error?.message;
  assert.equal(msg(M0, 'exp\\left(m0\\right)='), 'the argument of exp must be dimensionless; here it is in kg');
  assert.equal(msg(M0, 'y\\coloneq\\exp\\left(m0\\right)'), 'the argument of exp must be dimensionless; here it is in kg'); // was accepted silently
  assert.equal(msg('\\ln\\left(2\\cdot meter\\right)='), 'the argument of ln must be dimensionless; here it is in m');
  assert.equal(msg('\\sin\\left(2\\cdot\\frac{meter}{second}\\right)='), 'the argument of sin must be dimensionless; here it is in m/s');
  assert.equal(msg(M0, '\\exponentialE^{m0}='), 'the argument of exp must be dimensionless; here it is in kg'); // the engine writes exp(x) as e^x
  assert.equal(msg(M0, '2^{m0}='), 'an exponent must be dimensionless; here it is in kg');
  assert.equal(msg(M0, 'z\\coloneq m0', 'exp\\left(z\\right)=gram'), 'the argument of exp must be dimensionless; here it is in kg');
  assert.equal(msg(M0, 'exp\\left(\\sin\\left(m0\\right)\\right)='), 'the argument of sin must be dimensionless; here it is in kg');
  // Still fine: ratios of like quantities, angles, and powers of quantities.
  assert.equal(last(run(M0, 'exp\\left(\\frac{m0}{1\\cdot kilogram}\\right)=')).displayLatex, '\\exp\\left(\\frac{m0}{1\\cdot \\mathrm{kilogram}}\\right)=7.389');
  assert.equal(last(run('\\sin\\left(30\\cdot degree\\right)=')).displayLatex, '\\sin\\left(30\\cdot \\mathrm{degree}\\right)=0.5');
  assert.equal(last(run(M0, 'm0^2=')).displayLatex, 'm0^2=4\\cdot \\mathrm{kg}^{2}');
});

test('min and max take quantities of one dimension', () => {
  const X = 'x\\coloneq2\\cdot meter';
  assert.equal(last(run(X, '\\max\\left(x,30\\cdot centimeter\\right)=')).displayLatex, '\\max\\left(x,30\\cdot \\mathrm{centimeter}\\right)=2\\cdot \\mathrm{m}');
  assert.equal(last(run(X, 'min\\left(x,30\\cdot centimeter,5\\cdot meter\\right)=')).displayLatex, '\\min\\left(x,30\\cdot \\mathrm{centimeter},5\\cdot meter\\right)=0.3\\cdot \\mathrm{m}'.replace('5\\cdot meter', '5\\cdot \\mathrm{meter}'));
  assert.equal(last(run(X, 'y\\coloneq\\max\\left(x,1\\cdot meter\\right)', 'y=')).displayLatex, 'y=2\\cdot \\mathrm{m}');
  assert.equal(last(run('\\max\\left(2,3\\right)=')).displayLatex, '\\max\\left(2,3\\right)=3');
  assert.match(last(run(X, '\\max\\left(x,1\\cdot meter\\right)\\mathrel{\\bm{=}}2\\cdot meter')).displayLatex ?? '', /\\text\{true\}$/);
  assert.equal(last(run('m0\\coloneq2\\cdot kilogram', '\\ln\\left(m0\\right)\\mathrel{\\bm{=}}1')).error?.message, 'the argument of ln must be dimensionless; here it is in kg');
  assert.equal(last(run(X, '\\max\\left(x,3\\cdot second\\right)=')).error?.message, 'the arguments of max must have the same units; here they are in m and s');
  assert.equal(last(run(X, '\\max\\left(x,3\\right)=')).error?.message, 'the arguments of max must have the same units; here they are in m and no unit');
});

test('a display in requested units shows a label as a subscript (F046)', () => {
  assert.equal(last(run('\\Gamma.avg\\coloneq4.303\\cdot\\frac{K}{km}', '\\Gamma.avg=\\frac{K}{km}')).displayLatex,
    '\\Gamma_{\\mathrm{avg}}=4.303\\cdot \\frac{\\mathrm{K}}{\\mathrm{km}}');
  assert.equal(last(run('m.air\\coloneq2\\cdot kg', 'm.air=g')).displayLatex, 'm_{\\mathrm{air}}=2000\\cdot \\mathrm{g}');
  assert.equal(last(run('m.air\\coloneq2\\cdot kg', 'm.air\\cdot2=g')).displayLatex, 'm_{\\mathrm{air}}\\cdot 2=4000\\cdot \\mathrm{g}');
});
