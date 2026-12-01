import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ComputeEngine } from '@cortex-js/compute-engine';
import { lex } from '../src/lang/lexer.ts';
import { resolveNames, internalName, displayName, type IndexEvaluator } from '../src/lang/names.ts';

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

test('index subscripts are evaluated; literal integers are not', () => {
  const seen: string[] = [];
  const three = (s: string): number => { seen.push(s); return 3; };
  assert.equal(target('x_{j+1}', three), 'u_x_3');
  assert.equal(seen.length, 1);
  assert.equal(target('x_2'), 'u_x_2');
  assert.equal(target('x_{12}'), 'u_x_12');
  assert.equal(parsed('x_j', three), 'u_x_3');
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
  assert.equal(displayName('rho__'), '\\rho');
  assert.equal(displayName('u_x_abs'), 'x.abs');
  assert.equal(displayName('u_u_x'), 'u.x'); // a student name u with the label x
  assert.equal(displayName('rho___air'), '\\rho.air');
  assert.equal(displayName('rho___2'), '\\rho_2');
  assert.equal(displayName('u_x_2'), 'x_2');
  assert.equal(displayName('u_meter'), 'meter');
  assert.equal(displayName('Pi'), '\\pi'); // unmarked engine names keep their readable spelling
});

test('Δ and δ directly followed by a name form one name (D025)', () => {
  assert.equal(target('\\Delta x'), 'Delta__x');
  assert.equal(target('\\delta q'), 'delta__q');
  assert.equal(target('\\Delta x_1'), 'Delta__x_1');
  assert.equal(target('\\Delta.x'), 'Delta___x'); // Δ with the label "x" is a different name
  assert.equal(target('\\Delta'), 'Delta__');
  assert.equal(parsed('\\Delta t'), 'Delta__t');
  assert.equal(displayName('Delta__x'), '\\Delta x');
  assert.equal(displayName('delta__q'), '\\delta q');
  assert.equal(displayName('Delta__x_1'), '\\Delta x_1');
  assert.equal(displayName('Delta__x_max'), '\\Delta x.max');
});
