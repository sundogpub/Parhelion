import { test } from 'node:test';
import assert from 'node:assert/strict';
import { serializeModule, parseModuleFile, buildModule, notebookFromModule, sameContents, newModuleId, MODULE_NAME }
  from '../src/notebook/module-file.ts';
import { serializeNotebook, parseNotebookFile, FileFormatError } from '../src/notebook/file-format.ts';
import { evaluateNotebook } from '../src/eval/evaluate.ts';
import { evaluateEnvironment } from '../src/eval/modules.ts';
import { NO_CHANGES } from '../src/eval/unit-table.ts';
import type { IdFactory, ModuleFile, Notebook } from '../src/notebook/model.ts';

const counter = (): IdFactory => { let n = 0; return () => `n${++n}`; };
const ID = '0123456789abcdef0123456789abcdef';
const MOD: ModuleFile = {
  name: 'physics101', id: ID, version: 3, date: '2026-12-02', requires: ['si-extras'],
  units: { ...NO_CHANGES, removed: ['g'], cells: [{ id: 'u1', source: 'inH2O\\coloneq249.09\\cdot pascal' }] },
  cells: [{ id: 'a', source: 'g\\coloneq9.81\\cdot\\frac{m}{s^2}' }, { id: 'b', source: 'Gravity', type: 'markdown' },
    { id: 'c', source: 'weight\\left(m\\right)\\coloneq m\\cdot g' }],
};
const moduleText = (o: object): string => JSON.stringify({ ...JSON.parse(serializeModule(MOD)), ...o });
const notAModule = (text: string): void => assert.throws(() => parseModuleFile(text, counter()),
  (e: unknown) => e instanceof FileFormatError && e.code === 'not-a-module' && e.message === 'This file is not a module.', text);

test('a module file round-trips', () => {
  const json = JSON.parse(serializeModule(MOD));
  assert.equal(json.format, 'semantic-math-module');
  assert.equal(json.formatVersion, 1);
  assert.deepEqual(parseModuleFile(serializeModule(MOD), counter()), MOD);
});

test('module files are validated strictly', () => {
  notAModule('not json');
  notAModule(serializeNotebook({ cells: [{ id: 'a', source: 'x\\coloneq1' }] }));
  notAModule(moduleText({ name: 'physics 101' }));
  notAModule(moduleText({ name: '1physics' }));
  notAModule(moduleText({ id: 'xyz' }));
  notAModule(moduleText({ id: undefined }));
  notAModule(moduleText({ version: 0 }));
  notAModule(moduleText({ version: 1.5 }));
  notAModule(moduleText({ requires: ['a b'] }));
  notAModule(moduleText({ cells: [{ id: 's', type: 'section', source: 'Part' }] }));
  notAModule(moduleText({ cells: [{ id: 'x', type: 'math', source: 'x=' }] }));
  assert.throws(() => parseModuleFile(moduleText({ formatVersion: 2 }), counter()),
    (e: unknown) => e instanceof FileFormatError && e.code === 'newer-module');
});

test("a notebook's modules and its module identity are saved and validated", () => {
  const nb: Notebook = { cells: [{ id: 'a', source: 'g=' }], modules: [{ url: 'https://example.org/p.smmod', embedded: MOD }, { embedded: { ...MOD, name: 'other', id: newModuleId() } }],
    moduleInfo: { name: 'course', id: ID, version: 2 } };
  assert.deepEqual(parseNotebookFile(serializeNotebook(nb), counter()).notebook, nb);
  const bad = JSON.parse(serializeNotebook(nb));
  bad.modules[0].embedded.version = 0;
  assert.throws(() => parseNotebookFile(JSON.stringify(bad), counter()), FileFormatError);
  const twice = JSON.parse(serializeNotebook({ ...nb, modules: [{ embedded: MOD }, { embedded: { ...MOD, id: newModuleId() } }] }));
  assert.throws(() => parseNotebookFile(JSON.stringify(twice), counter()), FileFormatError); // one module per name
  const info = JSON.parse(serializeNotebook(nb));
  info.module.id = 'nope';
  assert.throws(() => parseNotebookFile(JSON.stringify(info), counter()), FileFormatError);
});

test('module ids are random 32-digit hex; names are letters, digits and -', () => {
  assert.match(newModuleId(), /^[0-9a-f]{32}$/);
  assert.notEqual(newModuleId(), newModuleId());
  assert.ok(MODULE_NAME.test('si-extras') && !MODULE_NAME.test('-x') && !MODULE_NAME.test('a_b'));
});

const build = (nb: Notebook) => buildModule(nb, { name: 'mine', id: ID, version: 4 }, '2026-12-03',
  evaluateNotebook(nb.cells, evaluateEnvironment((nb.modules ?? []).map((r) => r.embedded), nb.units)));

test('Save as module keeps definitions, functions and comments; drops checks; keeps units and requirements', () => {
  const units = { ...NO_CHANGES, cells: [{ id: 'u', source: 'q\\coloneq meter' }] };
  const nb: Notebook = {
    cells: [{ id: 'a', source: 'h\\coloneq2\\cdot g' }, { id: 'b', source: 'h=' }, { id: 'c', source: 'Note', type: 'raw' },
      { id: 'd', source: 'f\\left(x\\right)\\coloneq x\\cdot h' }, { id: 'e', source: 'f\\left(1\\right)\\mathbf{=}2\\cdot g' },
      { id: 'f', source: '' }, { id: 'g', source: 'h+1' }],
    units, modules: [{ embedded: MOD }],
  };
  const r = build(nb);
  assert.ok('module' in r, JSON.stringify(r));
  const m = r.module;
  assert.deepEqual(m.cells.map((c) => c.id), ['a', 'c', 'd']);
  assert.deepEqual([m.name, m.id, m.version, m.date], ['mine', ID, 4, '2026-12-03']);
  assert.deepEqual(m.requires, ['physics101']);
  assert.deepEqual(m.units.cells, units.cells);
});

test('Save as module refuses section breaks, errors and undefined names', () => {
  const r = build({ cells: [{ id: 'a', source: 'x\\coloneq y' }, { id: 'b', source: 'Part', type: 'section' }, { id: 'c', source: '\\frac{' }] });
  assert.ok('problems' in r);
  assert.deepEqual(r.problems, ['Remove the section breaks: a module is one set of names.', 'Cell 1: y is not defined', `Cell 3: ${evaluateNotebook([{ id: 'c', source: '\\frac{' }])[0].error?.message}`]);
});

test('a module opens as a notebook keeping its identity', () => {
  const nb = notebookFromModule(MOD, [], counter());
  assert.deepEqual(nb.cells, MOD.cells);
  assert.deepEqual(nb.units, MOD.units);
  assert.deepEqual(nb.moduleInfo, { name: 'physics101', id: ID, version: 3 });
  assert.deepEqual(nb.modules, []);
});

test('copies are compared by contents, not ids or dates', () => {
  const copy = parseModuleFile(serializeModule({ ...MOD, date: '2030-01-01', cells: MOD.cells.map((c, i) => ({ ...c, id: `z${i}` })) }), counter());
  assert.ok(sameContents(MOD, copy));
  assert.ok(!sameContents(MOD, { ...MOD, cells: [...MOD.cells, { id: 'd', source: 'k\\coloneq1' }] }));
  assert.ok(!sameContents(MOD, { ...MOD, units: { ...MOD.units, edits: { psi: 'psi\\coloneq1' } } }));
});

test("review #4: Save as module refuses a notebook whose own units have errors", () => {
  const nb: Notebook = { cells: [{ id: 'a', source: 'x\\coloneq1' }], units: { ...NO_CHANGES, cells: [{ id: 'v', source: 'q\\coloneq w' }] } };
  const env = evaluateEnvironment([], nb.units);
  const r = buildModule(nb, { name: 'mine', id: ID, version: 1 }, '2026-12-03', evaluateNotebook(nb.cells, env), env.table.results);
  assert.ok('problems' in r);
  assert.deepEqual(r.problems, ['Unit cell 1: w is not defined']);
});

test('a notebook that defines a vector or matrix cannot be saved as a module yet (D038)', () => {
  const r = build({ cells: [{ id: 'a', source: 'x\\coloneq\\begin{pmatrix}1\\\\ 2\\end{pmatrix}' }, { id: 'b', source: 'x_1\\coloneq3' }] });
  assert.deepEqual('problems' in r && r.problems, ['Cell 1: vectors and matrices cannot be in a module yet', 'Cell 2: vectors and matrices cannot be in a module yet']);
});

test('a plot cell contributes nothing to a module; linspace definitions are refused like vectors (D039)', () => {
  const ok = build({ cells: [{ id: 'a', source: 'g\\coloneq9.81' }, { id: 'b', source: 'plot\\left(linspace\\left(0,1,3\\right),linspace\\left(0,2,3\\right)\\right)' }] });
  assert.ok(!('problems' in ok), JSON.stringify(ok));
  const bad = build({ cells: [{ id: 'a', source: 'x\\coloneq linspace\\left(0,1\\right)' }] });
  assert.deepEqual('problems' in bad && bad.problems, ['Cell 1: vectors and matrices cannot be in a module yet']);
});
