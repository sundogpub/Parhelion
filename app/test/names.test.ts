import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ComputeEngine } from '@cortex-js/compute-engine';
import { lex } from '../src/lang/lexer.ts';
import { resolveNames, internalName, displayName, sourceName, elementOf, elementSymbol, type IndexEvaluator } from '../src/lang/names.ts';
import { CellError } from '../src/lang/errors.ts';

const ce = new ComputeEngine();
const noIndex: IndexEvaluator = () => { throw new Error('evalIndex must not be called'); };
const parsed = (latex: string, evalIndex: IndexEvaluator = noIndex): unknown => ce.parse(resolveNames(lex(latex), evalIndex)).json;
const target = (latex: string, evalIndex: IndexEvaluator = noIndex): string | null => internalName(lex(latex), evalIndex);

test('multi-letter names are single symbols, not products', () => {
  assert.deepEqual(parsed('ab\\cdot x2'), ['Multiply', 'u_ab', 'u_x2']);
});

test('function words and commands become the engine function', () => {
  assert.deepEqual(parsed('\\sin\\left(x\\right)'), ['Sin', 'u_x']);
  assert.deepEqual(parsed('sin(x)'), ['Sin', 'u_x']);
});

test('a Greek letter and its spelled-out word are different names; \\pi stays the constant', () => {
  assert.equal(parsed('\\rho'), 'rho__');
  assert.equal(parsed('rho'), 'u_rho');
  assert.equal(parsed('\\pi'), 'Pi');
});

test('named subscripts', () => {
  assert.equal(target('x.abs'), 'u_x_abs');
  assert.equal(target('x_{\\mathrm{abs}}'), 'u_x_abs');
  assert.equal(target('\\rho.air'), 'rho___air');
  assert.equal(target('\\rho_{\\mathrm{air}}'), 'rho___air');
  assert.equal(parsed('v.max'), 'u_v_max');
});

test('"_" is an index: evaluated, encoded after the base name; literal integers are not evaluated (D038)', () => {
  const seen: string[] = [];
  const three = (s: string): number => { seen.push(s); return 3; };
  assert.equal(target('x_{j+1}', three), 'u_x__i3');
  assert.equal(seen.length, 1);
  assert.equal(target('x_2'), 'u_x__i2');
  assert.equal(target('x_{12}'), 'u_x__i12');
  assert.equal(parsed('x_j', three), 'u_x__i3');
  assert.equal(target('\\rho_0'), 'rho____i0');
  assert.equal(target('M_{1,2}'), 'u_M__i1_2');
  assert.equal(target('M_{i,2}', three), 'u_M__i3_2');
  assert.equal(target('x.abs_2'), 'u_x_abs__i2'); // a label, then an index
});

test('a negative index is an error', () => {
  assert.throws(() => target('x_{-1}', () => -1), (e: unknown) => e instanceof CellError && e.code === 'index-negative');
});

test('elementOf reads only well-formed element symbols; labels that look like indices are not elements', () => {
  assert.deepEqual(elementOf('u_x__i2'), { base: 'u_x', index: [2] });
  assert.deepEqual(elementOf('u_M__i1_2'), { base: 'u_M', index: [1, 2] });
  assert.deepEqual(elementOf('rho____i0'), { base: 'rho__', index: [0] });
  assert.deepEqual(elementOf('rho___air__i3'), { base: 'rho___air', index: [3] });
  assert.deepEqual(elementOf('Delta__x__i2'), { base: 'Delta__x', index: [2] });
  assert.deepEqual(elementOf('u_x_abs__i2'), { base: 'u_x_abs', index: [2] });
  for (const label of ['u_x_i2', 'rho___i2', 'Delta__i2', 'u_x', 'rho__', 'Pi']) assert.equal(elementOf(label), null, label);
  assert.equal(elementSymbol('u_M', [1, 2]), 'u_M__i1_2');
  assert.equal(elementSymbol('rho__', [0]), 'rho____i0');
});

test('a superscript T is the transpose when asked (array sides, D038); otherwise T is a name', () => {
  assert.deepEqual(ce.parse(resolveNames(lex('x^T'), noIndex, { transpose: true }), { form: 'raw' }).json, ['Transpose', 'u_x']);
  assert.deepEqual(ce.parse(resolveNames(lex('x^{T}'), noIndex, { transpose: true }), { form: 'raw' }).json, ['Transpose', 'u_x']);
  assert.deepEqual(ce.parse(resolveNames(lex('x^{\\top}'), noIndex, { transpose: true }), { form: 'raw' }).json, ['Transpose', 'u_x']);
  assert.deepEqual(ce.parse(resolveNames(lex('x^{T}\\cdot y'), noIndex, { transpose: true }), { form: 'raw' }).json, ['Multiply', ['Transpose', 'u_x'], 'u_y']);
  assert.deepEqual(ce.parse(resolveNames(lex('x^T'), noIndex), { form: 'raw' }).json, ['Power', 'u_x', 'u_T']);
});

test('det is a function word', () => {
  assert.deepEqual(ce.parse(resolveNames(lex('det\\left(M\\right)'), noIndex), { form: 'raw' }).json, ['Determinant', 'u_M']);
});

test('upright \\mathrm and \\operatorname names read as plain names', () => {
  assert.equal(parsed('\\mathrm{meter}'), 'u_meter');
  assert.equal(parsed('\\operatorname{meter}'), 'u_meter');
});

test('internalName is null when the tokens are not a single name', () => {
  assert.equal(target('x+1'), null);
  assert.equal(target('2'), null);
});

test('displayName gives the student spelling of an internal name', () => {
  assert.equal(displayName('rho__'), 'ρ');
  assert.equal(displayName('u_x_abs'), 'x.abs');
  assert.equal(displayName('u_u_x'), 'u.x'); // a student name u with the label x
  assert.equal(displayName('rho___air'), 'ρ.air');
  assert.equal(displayName('rho___2'), 'ρ.2'); // a label, even of digits (D038)
  assert.equal(displayName('u_x_2'), 'x.2');
  assert.equal(displayName('u_x__i2'), 'x_2');
  assert.equal(displayName('u_M__i1_2'), 'M_{1,2}');
  assert.equal(displayName('rho____i0'), 'ρ_0');
  assert.equal(displayName('u_x_abs__i2'), 'x.abs_2');
  assert.equal(sourceName('rho____i0'), '\\rho_0');
  assert.equal(displayName('u_meter'), 'meter');
  assert.equal(displayName('Pi'), 'π'); // unmarked engine names keep their readable spelling
});

test('Δ and δ directly followed by a name form one name (D025)', () => {
  assert.equal(target('\\Delta x'), 'Delta__x');
  assert.equal(target('\\delta q'), 'delta__q');
  assert.equal(target('\\Delta x_1'), 'Delta__x__i1');
  assert.equal(target('\\Delta.x'), 'Delta___x'); // Δ with the label "x" is a different name
  assert.equal(target('\\Delta'), 'Delta__');
  assert.equal(parsed('\\Delta t'), 'Delta__t');
  assert.equal(displayName('Delta__x'), 'Δx');
  assert.equal(displayName('delta__q'), 'δq');
  assert.equal(displayName('Delta__x__i1'), 'Δx_1');
  assert.equal(displayName('Delta__x_1'), 'Δx.1');
  assert.equal(displayName('Delta__x_max'), 'Δx.max');
});

test('a label is any run of letters and digits after "."; it is never an index (D035, D038)', () => {
  assert.equal(target('\\rho.0'), 'rho___0');
  assert.notEqual(target('\\rho.0'), target('\\rho_0'));
  assert.equal(target('X.12'), 'u_X_12');
  assert.equal(target('T.2b'), 'u_T_2b');
  assert.equal(displayName('u_T_2b'), 'T.2b');
  assert.equal(target('\\Delta t.0'), 'Delta__t_0');
  assert.equal(target('x\\cdot.5'), null); // a number after an operator is still a number
});

test('student spellings use Greek letters, never backslash commands', () => {
  assert.equal(displayName('omega__'), 'ω');
  assert.equal(displayName('Omega___max'), 'Ω.max');
  assert.equal(displayName('varphi__'), 'φ');
});
