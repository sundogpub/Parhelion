import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scopeTokens, isTopLevelSuffix, scopeLevels } from '../src/lang/scope.ts';

// Each Space marks the next level: how many tokens left of the caret it spans (D045).
const levels = (latex: string): number[] => scopeLevels(scopeTokens(latex)!);

const CASES: [string, number[], string][] = [
  ['a\\cdot b', [1, 3], 'b; a·b (terms are the product)'],
  ['x+a\\cdot b', [1, 3, 5], 'b; a·b; x+a·b'],
  ['p+2a^{2}', [3, 4, 6], 'a²; 2a²; all'],
  ['p+2a^2', [3, 4, 6], 'the same after normalizing'],
  ['x+\\frac{a}{b}\\cdot c', [1, 5, 7], 'c; frac·c; all'],
  ['y\\coloneq k\\cdot\\sin\\left(t\\right)', [6, 8], 'sin(t); k·sin(t); never past :='],
  ['k\\cdot sin\\left(t\\right)', [6, 8], 'a typed name before \\left( is a call'],
  ['m.air\\cdot g', [1, 5], 'a label stays with its name'],
  ['g\\cdot m.air', [3, 5], 'a label at the caret'],
  ['\\Gamma.avg', [3], 'a Greek name with a label'],
  ['-a\\cdot b', [1, 3, 4], 'the product leaves out a unary minus; the terms take it'],
  ['z-\\left(a+b\\right)', [7, 9], 'parentheses are one operand'],
  ['x,a\\cdot b', [1, 3], 'stops at a comma'],
  ['a\\cdot b=', [], 'nothing after a relation'],
  ['\\sqrt{y}', [2], 'a root'],
  ['abc', [1], 'one name'],
  ['', [], 'nothing'],
];

for (const [latex, expected, why] of CASES) {
  test(`scope levels of ${latex || '(empty)'}: ${why}`, () => assert.deepEqual(levels(latex), expected));
}

test('scopeTokens does not throw on a fragment', () => {
  const t = scopeTokens('\\frac{a}');
  assert.ok(t === null || Array.isArray(t));
});

test('isTopLevelSuffix rejects a fragment from inside a nested group', () => {
  const whole = scopeTokens('x+\\frac{a}{b}\\cdot c')!;
  assert.equal(isTopLevelSuffix(whole, scopeTokens('b\\cdot c')!), false);
  assert.equal(isTopLevelSuffix(whole, scopeTokens('\\frac{a}{b}\\cdot c')!), true);
});

test('isTopLevelSuffix treats a^2 and a^{2} alike', () => {
  assert.equal(isTopLevelSuffix(scopeTokens('p+2a^{2}')!, scopeTokens('a^2')!), true);
});
