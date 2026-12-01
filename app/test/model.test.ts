import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newNotebook, insertCellAfter, updateCell, deleteCell, type IdFactory, type Notebook } from '../src/notebook/model.ts';
import { evaluateNotebook } from '../src/eval/evaluate.ts';

const counter = (): IdFactory => { let n = 0; return () => `n${++n}`; };
const nb3: Notebook = { cells: [{ id: 'a', source: 'x' }, { id: 'b', source: 'y' }, { id: 'c', source: 'z' }] };
const ids = (nb: Notebook): string[] => nb.cells.map((c) => c.id);

test('a new notebook has one empty cell', () => {
  assert.deepEqual(newNotebook(counter()), { cells: [{ id: 'n1', source: '' }] });
});

test('insertCellAfter puts the cell directly after the given one, or first for null', () => {
  const after = insertCellAfter(nb3, 'a', counter(), 'w');
  assert.deepEqual(ids(after.notebook), ['a', 'n1', 'b', 'c']);
  assert.equal(after.id, 'n1');
  assert.equal(after.notebook.cells[1].source, 'w');
  assert.deepEqual(ids(insertCellAfter(nb3, null, counter()).notebook), ['n1', 'a', 'b', 'c']);
  assert.deepEqual(ids(nb3), ['a', 'b', 'c']); // input unchanged
});

test('updateCell changes one cell and returns a new notebook', () => {
  const next = updateCell(nb3, 'b', 'y2');
  assert.deepEqual(next.cells.map((c) => c.source), ['x', 'y2', 'z']);
  assert.equal(nb3.cells[1].source, 'y');
  assert.notEqual(next, nb3);
});

test('deleteCell focuses the previous cell, else the next; never leaves zero cells', () => {
  const mid = deleteCell(nb3, 'b', counter());
  assert.deepEqual(ids(mid.notebook), ['a', 'c']);
  assert.equal(mid.focusId, 'a');
  assert.equal(deleteCell(nb3, 'a', counter()).focusId, 'b');
  const only = deleteCell({ cells: [{ id: 'a', source: 'x' }] }, 'a', counter());
  assert.deepEqual(only.notebook, { cells: [{ id: 'n1', source: '' }] });
  assert.equal(only.focusId, 'n1');
});

test('a 100-cell notebook evaluates in under 300 ms', () => {
  const sources = ['x_1\\coloneq1'];
  for (let k = 2; k <= 100; k++) sources.push(`x_{${k}}\\coloneq x_{${k - 1}}+1`);
  sources.push('x_{100}=');
  const cells = sources.map((source, i) => ({ id: `c${i}`, source }));
  evaluateNotebook(cells); // warm-up
  const t0 = performance.now();
  const results = evaluateNotebook(cells);
  const ms = performance.now() - t0;
  assert.equal(results[results.length - 1].displayLatex, 'x_{100}=100');
  assert.ok(ms < 300, `took ${ms.toFixed(0)} ms`);
});

test('insertCellAfter can add a section cell; updateCell keeps the type', () => {
  const { notebook, id } = insertCellAfter(nb3, 'a', counter(), 'Part 2', 'section');
  assert.deepEqual(notebook.cells[1], { id, source: 'Part 2', type: 'section' });
  assert.deepEqual(updateCell(notebook, id, 'Part B').cells[1], { id, source: 'Part B', type: 'section' });
  assert.equal('type' in insertCellAfter(nb3, 'a', counter()).notebook.cells[1], false); // math cells carry no type
});
