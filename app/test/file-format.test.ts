import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serializeNotebook, parseNotebookFile, FileFormatError, type FileErrorCode } from '../src/notebook/file-format.ts';
import { ENGINE_VERSION } from '../src/version.ts';
import type { IdFactory, Notebook } from '../src/notebook/model.ts';

const counter = (): IdFactory => { let n = 0; return () => `n${++n}`; };
const nb: Notebook = { cells: [{ id: 'a', source: 'x\\coloneq3' }, { id: 'b', source: '\\frac{' }] };
const file = (o: object): string => JSON.stringify({ format: 'semantic-math-notebook', formatVersion: 1, app: '0.1.0', engine: ENGINE_VERSION, ...o });

function assertFileError(text: string, code: FileErrorCode): void {
  assert.throws(() => parseNotebookFile(text, counter()), (e: unknown) => e instanceof FileFormatError && e.code === code, text);
}

test('serialize writes exactly the D017 header and the cells', () => {
  const json = JSON.parse(serializeNotebook(nb));
  assert.deepEqual(Object.keys(json).sort(), ['app', 'cells', 'engine', 'format', 'formatVersion']);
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
  assertFileError(file({ cells: [{ id: 'a', type: 'markdown', source: 'x' }] }), 'not-a-notebook');
});
