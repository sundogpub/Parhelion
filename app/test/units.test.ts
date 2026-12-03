import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, unitLatex, valueLatex, scalarOf, quantityJson, dimLatex, dimText, dimensionOf } from '../src/eval/units.ts';
import { CORE_UNITS } from '../src/eval/core-units.ts';

test('each createEngine call returns a new engine with the unit names as built-ins', () => {
  const a = createEngine();
  const b = createEngine();
  assert.notEqual(a.ce, b.ce);
  assert.ok(a.builtins.has('u_kilopascal')); // unit names are marked (D028)
  assert.equal(a.builtins.size, CORE_UNITS.length);
});

test('student e and i are marked names; the constants stay the engine\'s (D018, D028)', () => {
  const { ce } = createEngine();
  ce.assign('u_e', 3);
  ce.assign('u_i', 2);
  assert.equal(ce.parse('\\operatorname{u_e}+\\operatorname{u_i}').evaluate().json, 5);
  assert.equal(ce.parse('\\exponentialE').N().re.toFixed(3), '2.718');
});

test('units are quantities stored in SI', () => {
  const { ce, bind } = createEngine();
  bind(['u_kilometer']); // units are bound when first used
  const v = ce.parse('2\\cdot\\operatorname{u_kilometer}').evaluate();
  assert.equal(valueLatex(v), '2000\\cdot \\mathrm{meter}');
});

test('unitLatex writes full names, merges powers and builds a denominator', () => {
  assert.equal(unitLatex(['Divide', 'kg', ['Power', 'm', 3]]), '\\frac{\\mathrm{kilogram}}{\\mathrm{meter}^{3}}');
  assert.equal(unitLatex(['Multiply', 'm', 'm']), '\\mathrm{meter}^{2}');
  assert.equal(unitLatex('Pa'), '\\mathrm{pascal}');
});

test('valueLatex: quantities, numbers, and non-numeric values', () => {
  const { ce } = createEngine();
  assert.equal(valueLatex(ce.box(['Quantity', 1177.2, 'Pa']).evaluate()), '1177\\cdot \\mathrm{pascal}');
  assert.equal(valueLatex(ce.parse('\\pi').N()), '3.142');
  assert.equal(valueLatex(ce.parse('x').evaluate()), null);
  assert.doesNotThrow(() => valueLatex(ce.parse('\\frac{1}{0}').evaluate().N()));
});

test('a result is shown in one listed named unit when its dimension matches, else in SI base units (D036)', () => {
  const { ce } = createEngine();
  const shown = (m: number, unit: unknown) => valueLatex(ce.box(['Quantity', m, unit] as never).evaluate());
  const kgPerM3 = '\\frac{\\mathrm{kilogram}}{\\mathrm{meter}^{3}}';
  assert.equal(shown(1.1614, ['Divide', 'Pa', 'Gy']), `1.161\\cdot ${kgPerM3}`);
  assert.equal(shown(8610, 'Gy'), '8610\\cdot \\frac{\\mathrm{meter}^{2}}{\\mathrm{second}^{2}}');
  assert.equal(shown(1, 'Sv'), '1\\cdot \\frac{\\mathrm{meter}^{2}}{\\mathrm{second}^{2}}');
  assert.equal(shown(9.81, ['Divide', 'N', 'kg']), '9.81\\cdot \\frac{\\mathrm{meter}}{\\mathrm{second}^{2}}');
  assert.equal(shown(2, 'Hz'), '2\\cdot \\frac{1}{\\mathrm{second}}');
  assert.equal(shown(2, 'Bq'), '2\\cdot \\frac{1}{\\mathrm{second}}');
  assert.equal(shown(340, ['Divide', 'W', ['Power', 'm', 2]]), '340\\cdot \\frac{\\mathrm{kilogram}}{\\mathrm{second}^{3}}');
  assert.equal(shown(287, ['Divide', 'J', ['Multiply', 'kg', 'K']]),
    '287\\cdot \\frac{\\mathrm{meter}^{2}}{\\mathrm{second}^{2}\\cdot \\mathrm{kelvin}}');
  // Every listed named unit, however the engine wrote it.
  assert.equal(shown(3, ['Multiply', 'kg', ['Divide', 'm', ['Power', 's', 2]]]), '3\\cdot \\mathrm{newton}');
  assert.equal(shown(3, ['Multiply', 'N', 'm']), '3\\cdot \\mathrm{joule}');
  for (const [u, name] of [['W', 'watt'], ['Pa', 'pascal'], ['C', 'coulomb'], ['V', 'volt'], ['ohm', 'ohm'], ['F', 'farad'],
                           ['Wb', 'weber'], ['T', 'tesla'], ['H', 'henry']])
    assert.equal(shown(3, u), `3\\cdot \\mathrm{${name}}`, u);
  assert.equal(shown(4, ['Multiply', 'kg', 'm']), '4\\cdot \\mathrm{kilogram}\\cdot \\mathrm{meter}');
});

test('scalars as magnitude and dimension, and back (D038)', () => {
  const { ce } = createEngine();
  const N = [1, 1, -2, 0, 0, 0, 0, 0];
  assert.deepEqual(scalarOf(ce.box(['Quantity', 2, 'N'] as never).evaluate()), { mag: 2, dim: N });
  assert.deepEqual(scalarOf(ce.box(3 as never)), { mag: 3, dim: [0, 0, 0, 0, 0, 0, 0, 0] });
  assert.equal(scalarOf(ce.box('x' as never).evaluate()), null);
  assert.ok(Math.abs((scalarOf(ce.box(['Sqrt', 2] as never).evaluate())?.mag ?? 0) - Math.SQRT2) < 1e-15);
  assert.ok(Math.abs((scalarOf(ce.box(['Divide', 1, 3] as never).evaluate())?.mag ?? 0) - 1 / 3) < 1e-15);
  const kgPerM3 = dimensionOf(ce.box(['Divide', 'kg', ['Power', 'm', 3]] as never)) as number[];
  assert.deepEqual(scalarOf(ce.box(quantityJson(1.5, kgPerM3) as never).evaluate()), { mag: 1.5, dim: kgPerM3 });
  assert.equal(quantityJson(2, [0, 0, 0, 0, 0, 0, 0, 0]), 2);
  assert.equal(dimLatex(kgPerM3), '\\frac{\\mathrm{kilogram}}{\\mathrm{meter}^{3}}');
  assert.equal(dimLatex([0, 0, 0, 0, 0, 0, 0, 0]), '1');
  assert.equal(dimText(kgPerM3), 'kg/m^3');
  assert.equal(dimText(N), 'N');
  assert.equal(dimText([0, 0, -1, 0, 0, 0, 0, 0]), '1/s');
  assert.equal(dimText([2, 0, -2, 0, -1, 0, 0, 0]), 'm^2/(s^2·K)');
  assert.equal(dimText([0, 0, 0, 0, 0, 0, 0, 0]), 'no unit');
  assert.equal(dimText([1, 0, 0, 0, 0, 0, 0, 0], new Map([['m', 'meter']])), 'meter');
});
