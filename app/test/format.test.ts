import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatNumber, numText } from '../src/lang/format.ts';

const cases: [number, string][] = [
  [0.1234, '0.1234'], [0.01234, '1.234\\times10^{-2}'], [0.1, '0.1'], [0.09, '9\\times10^{-2}'],
  [0.099996, '0.1'], [0.0999949, '9.999\\times10^{-2}'], [1.23456, '1.235'], [7, '7'], [3.5, '3.5'],
  [9999, '9999'], [9999.4, '9999'], [9999.5, '1\\times10^{4}'], [12345, '1.235\\times10^{4}'],
  [101325, '1.013\\times10^{5}'], [6.674e-11, '6.674\\times10^{-11}'], [-0.5, '-0.5'],
  [-12345, '-1.235\\times10^{4}'], [0, '0'], [1177.2, '1177'], [125663.70614359171, '1.257\\times10^{5}'],
];

test('formatNumber: 4 significant figures, plain iff within 4 decimal places', () => {
  for (const [x, want] of cases) assert.equal(formatNumber(x), want, String(x));
});

test('formatNumber: non-finite', () => {
  assert.equal(formatNumber(NaN), '\\mathrm{NaN}');
  assert.equal(formatNumber(Infinity), '\\infty');
  assert.equal(formatNumber(-Infinity), '-\\infty');
});

test('numText: engine number forms', () => {
  assert.equal(numText(3.14159), '3.142');
  assert.equal(numText({ num: '3.141592653589793238462643' }), '3.142');
  assert.equal(numText(['Rational', 1, 3]), '0.3333');
  assert.equal(numText(['Complex', 0, 2]), '2\\,\\imaginaryI');
  assert.equal(numText(['Complex', 0, -1]), '-\\imaginaryI');
  assert.equal(numText(['Complex', 1.5, 2]), '1.5+2\\,\\imaginaryI');
  assert.equal(numText('x'), null);
});

test('numText: non-finite values are not numbers to display (review #2)', () => {
  assert.equal(numText({ num: '+Infinity' }), null);
  assert.equal(numText('PositiveInfinity'), null);
  assert.equal(numText('NaN'), null);
  assert.equal(numText(['Complex', 0, { num: 'NaN' }]), null);
});
