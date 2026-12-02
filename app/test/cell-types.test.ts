import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook } from '../src/eval/evaluate.ts';

test('raw and markdown cells are never evaluated and do not start a section', () => {
  const r = evaluateNotebook([
    { id: 'a', source: 'a\\coloneq3' },
    { id: 'r', source: 'b\\coloneq4', type: 'raw' },
    { id: 'm', source: '$c\\coloneq5$', type: 'markdown' },
    { id: 'd', source: 'a=' },
    { id: 'e', source: 'b=' }]);
  assert.deepEqual([r[1].kind, r[2].kind], ['text', 'text']);
  assert.deepEqual([r[1].diagnostics, r[2].diagnostics], [[], []]);
  assert.equal(r[3].displayLatex, 'a=3');
  assert.deepEqual(r[4].diagnostics.map((d) => d.message), ['b is not defined']);
});
