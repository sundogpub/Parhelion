import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serializeNotebook, parseNotebookFile, FileFormatError, type FileErrorCode } from '../src/notebook/file-format.ts';
import { ENGINE_VERSION } from '../src/version.ts';
import { DEFAULT_UNITS_VERSION } from '../src/eval/default-units.ts';
import type { IdFactory, Notebook } from '../src/notebook/model.ts';

const counter = (): IdFactory => { let n = 0; return () => `n${++n}`; };
const nb: Notebook = { cells: [{ id: 'a', source: 'x\\coloneq3' }, { id: 'b', source: '\\frac{' }] };
const file = (o: object): string => JSON.stringify({ format: 'semantic-math-notebook', formatVersion: 1, app: '0.1.0', engine: ENGINE_VERSION, ...o });

function assertFileError(text: string, code: FileErrorCode): void {
  assert.throws(() => parseNotebookFile(text, counter()), (e: unknown) => e instanceof FileFormatError && e.code === code, text);
}

test('serialize writes exactly the D017 header and the cells', () => {
  const json = JSON.parse(serializeNotebook(nb));
  assert.deepEqual(Object.keys(json).sort(), ['app', 'cells', 'engine', 'format', 'formatVersion', 'units']);
  assert.equal(json.format, 'semantic-math-notebook');
  assert.equal(json.formatVersion, 1);
  assert.equal(json.app, '0.1.0');
  assert.equal(json.engine, ENGINE_VERSION);
  assert.deepEqual(json.cells, nb.cells.map((c) => ({ id: c.id, type: 'math', source: c.source })));
});

test('round trip keeps cells, including unparseable sources', () => {
  const loaded = parseNotebookFile(serializeNotebook(nb), counter());
  assert.deepEqual(loaded.notebook, nb);
  assert.equal(loaded.engineChanged, false);
});

test('missing ids are generated; an empty cell list loads as one empty cell', () => {
  assert.deepEqual(parseNotebookFile(file({ cells: [{ source: 'x' }] }), counter()).notebook.cells, [{ id: 'n1', source: 'x' }]);
  assert.deepEqual(parseNotebookFile(file({ cells: [] }), counter()).notebook.cells, [{ id: 'n1', source: '' }]);
});

test('bad files are rejected with a specific error', () => {
  assertFileError('{', 'not-json');
  assertFileError('{"a":1}', 'not-a-notebook');
  assertFileError(file({ cells: [{ id: 'a', source: 3 }] }), 'not-a-notebook');
  assertFileError(file({ formatVersion: 2, cells: [] }), 'newer-format');
  assert.throws(() => parseNotebookFile('{', counter()), { message: 'This file is not a notebook (it is not valid JSON).' });
  assert.throws(() => parseNotebookFile('{"a":1}', counter()), { message: 'This file is not a semantic math notebook.' });
  assert.throws(() => parseNotebookFile(file({ formatVersion: 2, cells: [] }), counter()),
    { message: 'This notebook was saved by a newer version of the app. Update the app to open it.' });
});

test('a different engine version is reported', () => {
  const r = parseNotebookFile(file({ engine: '0.1.0', cells: [] }), counter());
  assert.equal(r.engineChanged, true);
  assert.equal(r.savedEngine, '0.1.0');
});

test('duplicate cell ids are replaced so edits cannot overwrite another cell (review #6)', () => {
  const r = parseNotebookFile(file({ cells: [{ id: 'same', source: 'x' }, { id: 'same', source: 'y' }] }), counter());
  assert.deepEqual(r.notebook.cells, [{ id: 'same', source: 'x' }, { id: 'n1', source: 'y' }]);
});

test('section cells round-trip; every cell is written with its type', () => {
  const withSection: Notebook = { cells: [{ id: 'a', source: 'x\\coloneq3' }, { id: 's', source: 'Part 2', type: 'section' }] };
  const json = JSON.parse(serializeNotebook(withSection));
  assert.deepEqual(json.cells.map((c: { type: string }) => c.type), ['math', 'section']);
  assert.deepEqual(parseNotebookFile(serializeNotebook(withSection), counter()).notebook, withSection);
});

test('a cell without type is math; an unknown type is not a notebook', () => {
  assert.deepEqual(parseNotebookFile(file({ cells: [{ id: 'a', source: 'x' }] }), counter()).notebook.cells, [{ id: 'a', source: 'x' }]);
  assertFileError(file({ cells: [{ id: 'a', type: 'spreadsheet', source: 'x' }] }), 'not-a-notebook');
});

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
test('raw and markdown cells round-trip; only referenced attachments are written', () => {
  const nb: Notebook = { cells: [
    { id: 'r', source: 'x  :  3\n\tend', type: 'raw' },
    { id: 'm', source: 'See ![d](attachment:d.png)', type: 'markdown', attachments: { 'd.png': PNG, 'old.png': PNG } },
    { id: 's', source: 'was markdown', type: 'raw', attachments: { 'e.png': PNG } }] };
  const json = JSON.parse(serializeNotebook(nb));
  assert.deepEqual(json.cells.map((c: { type: string }) => c.type), ['raw', 'markdown', 'raw']);
  assert.deepEqual(json.cells[1].attachments, { 'd.png': PNG });
  assert.equal('attachments' in json.cells[2], false);
  const back = parseNotebookFile(serializeNotebook(nb), counter()).notebook;
  assert.deepEqual(back.cells[0], nb.cells[0]);
  assert.deepEqual(back.cells[1], { ...nb.cells[1], attachments: { 'd.png': PNG } });
});

test('attachments must be image data URLs on markdown cells', () => {
  const md = (attachments: unknown, type = 'markdown') => file({ cells: [{ id: 'a', type, source: 'x', attachments }] });
  assertFileError(md({ 'a.png': 'https://example.com/a.png' }), 'not-a-notebook');
  assertFileError(md({ 'a.html': 'data:text/html;base64,PHNjcmlwdD4=' }), 'not-a-notebook');
  assertFileError(md({ 'a.png': PNG }, 'raw'), 'not-a-notebook');
  assertFileError(md('nope'), 'not-a-notebook');
});

test('the unit table changes round-trip; the defaults version is always written (D031)', () => {
  const units = { version: DEFAULT_UNITS_VERSION, edits: { psi: 'psi\\coloneq2\\cdot pascal' }, removed: ['ft'],
    cells: [{ id: 'u1', source: 'Notes', type: 'markdown' as const }, { id: 'u2', source: 'q\\coloneq meter' }] };
  const withUnits: Notebook = { cells: [{ id: 'a', source: 'x' }], units };
  const back = parseNotebookFile(serializeNotebook(withUnits), counter());
  assert.deepEqual(back.notebook.units, units);
  assert.equal(back.unitsChanged, false);
  const plain = JSON.parse(serializeNotebook({ cells: [{ id: 'a', source: 'x' }] }));
  assert.deepEqual(plain.units, { version: DEFAULT_UNITS_VERSION, edits: {}, removed: [], cells: [] });
});

test('a malformed unit table is not a notebook; a missing one means no changes', () => {
  const bad = (units: unknown) => file({ cells: [{ id: 'a', source: 'x' }], units });
  for (const units of ['x', { version: 0, edits: {}, removed: [], cells: [] }, { version: 1, edits: { a: 3 }, removed: [], cells: [] },
    { version: 1, edits: {}, removed: [3], cells: [] }, { version: 1, edits: {}, removed: [], cells: [{ id: 's', type: 'section', source: 'S' }] }])
    assertFileError(bad(units), 'not-a-notebook');
  const none = parseNotebookFile(file({ cells: [{ id: 'a', source: 'x' }] }), counter());
  assert.equal(none.notebook.units, undefined);
  assert.equal(none.unitsChanged, false);
});

test('older table changes are carried forward to new defaults, and the change is reported', () => {
  const old = file({ cells: [{ id: 'a', source: 'x' }],
    units: { version: DEFAULT_UNITS_VERSION + 1, edits: { gone: 'gone\\coloneq3\\cdot meter', psi: 'psi\\coloneq pascal' }, removed: ['vanished', 'ft'], cells: [] } });
  const r = parseNotebookFile(old, counter());
  assert.equal(r.unitsChanged, true);
  assert.deepEqual(r.notebook.units?.edits, { psi: 'psi\\coloneq pascal' });
  assert.deepEqual(r.notebook.units?.removed, ['ft']);
  assert.deepEqual(r.notebook.units?.cells, [{ id: 'n1', source: 'gone\\coloneq3\\cdot meter' }]);
  assert.equal(r.notebook.units?.version, DEFAULT_UNITS_VERSION);
});

test('the index origin is saved only when it is 0 (D038)', () => {
  const zero: Notebook = { ...nb, indexOrigin: 0 };
  assert.equal(JSON.parse(serializeNotebook(zero)).indexOrigin, 0);
  assert.equal('indexOrigin' in JSON.parse(serializeNotebook(nb)), false);
  assert.deepEqual(parseNotebookFile(serializeNotebook(zero), counter()).notebook, zero);
  assert.equal(parseNotebookFile(file({ cells: [], indexOrigin: 1 }), counter()).notebook.indexOrigin, undefined);
  assertFileError(file({ cells: [], indexOrigin: 2 }), 'not-a-notebook');
});
