import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_UNITS, DEFAULT_UNITS_VERSION } from '../src/eval/default-units.ts';
import { evaluateUnitTable, tableCells, NO_CHANGES, type UnitChanges } from '../src/eval/unit-table.ts';
import type { Cell } from '../src/notebook/model.ts';

const own = (...sources: (string | Cell)[]): Cell[] =>
  sources.map((s, i) => (typeof s === 'string' ? { id: `own${i}`, source: s } : s));
const changes = (c: Partial<UnitChanges>): UnitChanges => ({ ...NO_CHANGES, ...c });
const errorOf = (t: ReturnType<typeof evaluateUnitTable>, id: string) => t.results.find((r) => r.id === id)?.error?.message;
const messagesOf = (t: ReturnType<typeof evaluateUnitTable>, id: string) => t.results.find((r) => r.id === id)?.diagnostics.map((d) => d.message);

test('the default table evaluates without errors and defines every symbol', () => {
  const t = evaluateUnitTable(NO_CHANGES);
  assert.deepEqual(t.results.filter((r) => r.error || r.diagnostics.length).map((r) => `${r.id}: ${r.error?.message ?? r.diagnostics[0].message}`), []);
  assert.equal(t.symbols.length, DEFAULT_UNITS.length);
  assert.equal(t.displayFor.get('Pa'), 'u_Pa');
  assert.equal(t.displayFor.get('m'), 'u_m');
  assert.equal(t.displayFor.get('kg'), 'u_kg');
  assert.equal(NO_CHANGES.version, DEFAULT_UNITS_VERSION);
});

test('edits, removals and own cells (with comments) are applied in order', () => {
  const t = evaluateUnitTable(changes({
    edits: { psi: 'psi\\coloneq2\\cdot pascal' }, removed: ['ft'],
    cells: own({ id: 'c', source: 'Pressure units', type: 'markdown' }, 'inH2O\\coloneq249.0889\\cdot pascal'),
  }));
  assert.ok(t.bindings.has('u_inH2O'));
  assert.ok(!t.bindings.has('u_ft'));
  assert.deepEqual(t.bindings.get('u_psi'), ['Quantity', 2, 'Pa']);
  const { cells } = tableCells(changes({ edits: { psi: 'psi\\coloneq2\\cdot pascal' }, removed: ['ft'], cells: own('q\\coloneq meter') }));
  assert.equal(cells.find((c) => c.id === 'default:psi')?.source, 'psi\\coloneq2\\cdot pascal');
  assert.equal(cells.some((c) => c.id === 'default:ft'), false);
  assert.equal(cells[cells.length - 1].id, 'own0');
});

test('a table entry must be a definition, is defined once, and may use only core units and entries above it', () => {
  const t = evaluateUnitTable(changes({ cells: own('x=', 'q\\coloneq meter', 'q\\coloneq second', 'a\\coloneq b', 'b\\coloneq meter', 'meter\\coloneq3', '') }));
  assert.equal(errorOf(t, 'own0'), 'each entry in the unit table must define a unit, like psi:poundforce/inch^2');
  assert.equal(errorOf(t, 'own1'), undefined);
  assert.equal(errorOf(t, 'own2'), 'q is already defined in the unit table');
  assert.deepEqual(t.bindings.get('u_q'), ['Quantity', 1, 'm']); // the first definition stands
  assert.deepEqual(messagesOf(t, 'own3'), ['b is not defined', 'a was not defined because this cell uses undefined names']);
  assert.equal(errorOf(t, 'own5'), 'cannot redefine built-in name "meter"');
  assert.equal(errorOf(t, 'own6'), undefined); // an empty cell is allowed
});

test('an own cell defining a default symbol replaces that default', () => {
  const t = evaluateUnitTable(changes({ cells: own('m\\coloneq2\\cdot meter') }));
  assert.deepEqual(t.bindings.get('u_m'), ['Quantity', 2, 'm']);
  assert.equal(t.results.some((r) => r.id === 'default:m'), false);
  assert.equal(t.displayFor.get('m'), undefined); // 2 meter is not exactly one meter
});

test('editing a default to use a later entry warns nowhere in the table (review #2)', () => {
  const t = evaluateUnitTable(changes({ edits: { m: 'm\\coloneq\\frac{km}{1000}' } }));
  assert.deepEqual(messagesOf(t, 'default:km'), []);
});

test('layers apply in order: edits and removals act on the symbols so far; origin names the layer', () => {
  const physics = { label: 'physics101', changes: changes({ removed: ['g'], cells: own('inH2O\\coloneq249.0889\\cdot pascal') }) };
  const notebook = changes({ edits: { inH2O: 'inH2O\\coloneq2\\cdot pascal' }, cells: own({ id: 'n1', source: 'q\\coloneq meter' }) });
  const t = evaluateUnitTable([physics, notebook]);
  assert.deepEqual(t.bindings.get('u_inH2O'), ['Quantity', 2, 'Pa']);
  assert.ok(t.bindings.has('u_q'));
  assert.ok(!t.bindings.has('u_g'));
  const inH2O = t.results.find((r) => r.defines[0] === 'inH2O');
  assert.equal(t.origin.get(inH2O!.id), 'own'); // edited by the notebook: its precedence from now on (review #2)
  const unedited = evaluateUnitTable([physics]);
  assert.equal(unedited.origin.get(inH2O!.id), 'physics101');
  assert.equal(t.origin.get('default:m'), 'default');
  assert.equal(t.origin.get('n1'), 'own');
});

test("a later layer can remove a module layer's own unit", () => {
  const t = evaluateUnitTable([{ label: 'a', changes: changes({ removed: ['g'], cells: own('g\\coloneq gram') }) }, changes({ removed: ['g'] })]);
  assert.ok(!t.bindings.has('u_g'));
});

test('a single UnitChanges argument is the one-layer table', () => {
  const t = evaluateUnitTable(changes({ cells: own('q\\coloneq meter') }));
  assert.equal(t.origin.get('own0'), 'own');
});
