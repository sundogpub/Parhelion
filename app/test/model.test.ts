import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newNotebook, insertCellAfter, updateCell, deleteCell, setCellType, attachmentName, addAttachment, referencedAttachments,
         type Cell, type IdFactory, type Notebook } from '../src/notebook/model.ts';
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

test('a 100-cell notebook evaluates in under 2 s (target: 300 ms)', () => {
  const sources = [`x\\coloneq\\begin{pmatrix}${Array(100).fill('0').join('\\\\')}\\end{pmatrix}`, 'x_1\\coloneq1'];
  for (let k = 2; k <= 100; k++) sources.push(`x_{${k}}\\coloneq x_{${k - 1}}+1`);
  sources.push('x_{100}=');
  const cells = sources.map((source, i) => ({ id: `c${i}`, source }));
  evaluateNotebook(cells); // warm-up
  const t0 = performance.now();
  const results = evaluateNotebook(cells);
  const ms = performance.now() - t0;
  assert.equal(results[results.length - 1].displayLatex, 'x_{100}=100');
  // A loose limit that holds on the slow, shared VPS under npm test's parallel run: it catches gross
  // regressions, not the spec's target (measured there 2026-12-03; see docs/deploying.md).
  assert.ok(ms < 2000, `took ${ms.toFixed(0)} ms`);
});

test('insertCellAfter can add a section cell; updateCell keeps the type', () => {
  const { notebook, id } = insertCellAfter(nb3, 'a', counter(), 'Part 2', 'section');
  assert.deepEqual(notebook.cells[1], { id, source: 'Part 2', type: 'section' });
  assert.deepEqual(updateCell(notebook, id, 'Part B').cells[1], { id, source: 'Part B', type: 'section' });
  assert.equal('type' in insertCellAfter(nb3, 'a', counter()).notebook.cells[1], false); // math cells carry no type
});

test('setCellType switches between math, raw and markdown, keeping source and attachments', () => {
  const nb: Notebook = { cells: [{ id: 'a', source: 'x\\coloneq3' }] };
  const md = setCellType(nb, 'a', 'markdown');
  assert.deepEqual(md.cells[0], { id: 'a', source: 'x\\coloneq3', type: 'markdown' });
  const withImg = addAttachment(md, 'a', 'd.png', 'data:image/png;base64,AA==');
  assert.deepEqual(setCellType(setCellType(withImg, 'a', 'raw'), 'a', 'markdown').cells[0].attachments, { 'd.png': 'data:image/png;base64,AA==' });
  assert.equal('type' in setCellType(md, 'a', 'math').cells[0], false);
});

test('attachmentName avoids names already used in the cell', () => {
  const cell: Cell = { id: 'a', source: '', type: 'markdown', attachments: { 'image.png': 'x', 'image-2.png': 'y' } };
  assert.equal(attachmentName(cell, 'image.png'), 'image-3.png');
  assert.equal(attachmentName(cell, 'my diagram.png'), 'my-diagram.png');
});

test('only referenced attachments of markdown cells count', () => {
  const att = { 'a.png': 'data:image/png;base64,AA==', 'b.png': 'data:image/png;base64,AA==' };
  assert.deepEqual(Object.keys(referencedAttachments({ id: 'x', type: 'markdown', source: '![a](attachment:a.png)', attachments: att })), ['a.png']);
  assert.deepEqual(referencedAttachments({ id: 'x', type: 'raw', source: '![a](attachment:a.png)', attachments: att }), {});
});
