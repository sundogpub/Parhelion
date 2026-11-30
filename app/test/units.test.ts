import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, unitLatex, valueLatex, UNITS } from '../src/eval/units.ts';

test('each createEngine call returns a new engine with the unit names as built-ins', () => {
  const a = createEngine();
  const b = createEngine();
  assert.notEqual(a.ce, b.ce);
  assert.ok(a.builtins.has('kilopascal'));
  assert.equal(a.builtins.size, UNITS.length);
});

test('plain e and i are ordinary names (D018)', () => {
  const { ce } = createEngine();
  ce.assign('e', 3);
  ce.assign('i', 2);
  assert.equal(ce.parse('e+i').evaluate().json, 5);
});

test('units are quantities stored in SI', () => {
  const { ce } = createEngine();
  const v = ce.parse('2\\cdot\\operatorname{kilometer}').evaluate();
  assert.equal(valueLatex(v), '2000\\cdot meter');
});

test('unitLatex writes full names, merges powers and builds a denominator', () => {
  assert.equal(unitLatex(['Divide', 'kg', ['Power', 'm', 3]]), '\\frac{kilogram}{meter^{3}}');
  assert.equal(unitLatex(['Multiply', 'm', 'm']), 'meter^{2}');
  assert.equal(unitLatex('Pa'), 'pascal');
});

test('valueLatex: quantities, numbers, and non-numeric values', () => {
  const { ce } = createEngine();
  assert.equal(valueLatex(ce.box(['Quantity', 1177.2, 'Pa']).evaluate()), '1177\\cdot pascal');
  assert.equal(valueLatex(ce.parse('\\pi').N()), '3.142');
  assert.equal(valueLatex(ce.parse('x').evaluate()), null);
  assert.doesNotThrow(() => valueLatex(ce.parse('\\frac{1}{0}').evaluate().N()));
});
