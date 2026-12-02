import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, unitLatex, valueLatex } from '../src/eval/units.ts';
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
