import { test } from 'node:test';
import assert from 'node:assert/strict';
import { niceTicks, tickText } from '../src/ui/ticks.ts';

test('nice ticks: steps of 1, 2 or 5 × 10ⁿ that cover the data (D039)', () => {
  assert.deepEqual(niceTicks(0, 10), { lo: 0, hi: 10, step: 2, ticks: [0, 2, 4, 6, 8, 10] });
  assert.equal(niceTicks(0.13, 0.87).step, 0.1);
  assert.deepEqual(niceTicks(0.13, 0.87).ticks.slice(0, 3), [0.1, 0.2, 0.3]); // no 0.30000000000000004
  assert.equal(niceTicks(-3, 7).ticks[0], -4);
  assert.deepEqual(niceTicks(5, 5), { lo: 4, hi: 6, step: 0.5, ticks: [4, 4.5, 5, 5.5, 6] });
  assert.equal(niceTicks(0, 0).lo, -1);
  assert.equal(niceTicks(0, 0).hi, 1);
  assert.equal(niceTicks(10, 0).lo, 0); // reversed bounds are sorted
});

test('tick labels: 4 significant figures, scientific outside 0.0001 to 99999', () => {
  assert.deepEqual([0, 2, 0.5, -4, 1500, 0.0002].map(tickText), ['0', '2', '0.5', '−4', '1500', '0.0002']);
  assert.equal(tickText(2e6), '2×10⁶');
  assert.equal(tickText(1.5e-7), '1.5×10⁻⁷');
});
