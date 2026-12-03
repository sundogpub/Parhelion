import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, type CellResult } from '../src/eval/evaluate.ts';
import { evaluateEnvironment, type ModuleFile, type Environment } from '../src/eval/modules.ts';
import { NO_CHANGES, type UnitChanges } from '../src/eval/unit-table.ts';

type C = string | { section: string };
const mod = (name: string, ...sources: string[]): ModuleFile => ({
  name, id: name.padEnd(32, '0').slice(0, 32), version: 1, date: '2026-12-02', requires: [], units: NO_CHANGES,
  cells: sources.map((source, i) => ({ id: `${name}${i}`, source })),
});
const run = (env: Environment, ...cells: C[]): CellResult[] => evaluateNotebook(cells.map((c, i) =>
  typeof c === 'string' ? { id: `c${i}`, source: c } : { id: `c${i}`, source: c.section, type: 'section' as const }), env);
const msgs = (r: CellResult): string[] => [...r.diagnostics.map((d) => d.message), ...(r.error ? [r.error.message] : [])];
const shown = (r: CellResult): string => r.displayLatex ?? `(nothing: ${msgs(r).join('; ')})`;
const BREAK = { section: 'Part' };

const PHYSICS = mod('physics101', 'g\\coloneq9.81\\cdot\\frac{m}{s^2}', 'weight\\left(m\\right)\\coloneq m\\cdot g');

test('module constants and functions appear in every section', () => {
  const env = evaluateEnvironment([PHYSICS]);
  const r = run(env, 'weight\\left(2\\cdot kg\\right)=newton', BREAK, 'g=');
  assert.match(shown(r[0]), /19\.62\\cdot \\mathrm\{newton\}/);
  assert.match(shown(r[2]), /^g=9\.81/);
  assert.deepEqual(r.flatMap(msgs), []);
});

test("a module function keeps the module's values after a section overrides them", () => {
  const env = evaluateEnvironment([PHYSICS]);
  const r = run(env, 'g\\coloneq1.62\\cdot\\frac{m}{s^2}', 'weight\\left(2\\cdot kg\\right)=newton', 'g=',
    BREAK, 's\\coloneq5', 'kg\\coloneq7', 'weight\\left(2\\cdot kilogram\\right)=newton');
  assert.match(shown(r[1]), /19\.62/);
  assert.match(shown(r[2]), /^g=1\.62/);
  assert.match(shown(r[6]), /19\.62/);
});

test('module functions call each other; chains use private names', () => {
  const env = evaluateEnvironment([mod('m', 'a\\coloneq2', 'f\\left(x\\right)\\coloneq a\\cdot x', 'h\\left(x\\right)\\coloneq f\\left(x\\right)+1')]);
  const r = run(env, 'a\\coloneq100', 'f\\left(x\\right)\\coloneq0', 'h\\left(3\\right)=');
  assert.equal(shown(r[2]), 'h\\left(3\\right)=7');
});

test('overrides of every kind', () => {
  const env = evaluateEnvironment([PHYSICS]);
  let r = run(env, 'weight\\coloneq3', 'weight=');
  assert.deepEqual(r.flatMap(msgs), []);
  assert.equal(shown(r[1]), 'weight=3');
  r = run(env, 'g\\left(x\\right)\\coloneq x', 'g\\left(2\\right)=');
  assert.deepEqual(r.flatMap(msgs), []);
  assert.equal(shown(r[1]), 'g\\left(2\\right)=2');
  r = run(env, 'weight\\left(a,b\\right)\\coloneq a+b', 'weight\\left(1,2\\right)=');
  assert.deepEqual(r.flatMap(msgs), []);
  assert.equal(shown(r[1]), 'weight\\left(1,2\\right)=3');
  r = run(env, 'y\\coloneq2\\cdot g', 'g\\coloneq1');
  assert.deepEqual(msgs(r[1]), ['g was used above in this section; cells above keep its earlier value']);
  r = run(env, 'f\\left(x\\right)\\coloneq x\\cdot g', 'g\\coloneq1');
  assert.match(msgs(r[1])[0], /^g is used by the function f above and cannot be redefined/);
  r = run(env, 'weight\\left(x\\right)\\coloneq x', 'weight\\left(x\\right)\\coloneq2\\cdot x');
  assert.deepEqual(msgs(r[0]), []);
  assert.match(msgs(r[1])[0], /weight/); // D026 counts the notebook's own definitions
});

test('later modules win; clashes and missing requirements are noted', () => {
  const env = evaluateEnvironment([mod('si-extras', 'g\\coloneq1'), mod('physics101', 'g\\coloneq2')]);
  assert.equal(shown(run(env, 'g=')[0]), 'g=2');
  assert.deepEqual(env.reports.map((r) => r.notes), [[], ["g is also defined by si-extras; physics101's g is used"]]);
  const b = { ...mod('b', 'y\\coloneq x'), requires: ['a'] };
  const env2 = evaluateEnvironment([b, mod('a', 'x\\coloneq1')]);
  assert.deepEqual(env2.reports[0].notes, ['b requires a, which is not listed above it']);
  assert.deepEqual(msgs(env2.reports[0].results[0]), ['x is not defined', 'y was not defined because this cell uses undefined names']);
});

test("module units join the table, below the notebook's own changes", () => {
  const units: UnitChanges = { ...NO_CHANGES, cells: [{ id: 'u1', source: 'inH2O\\coloneq249.09\\cdot pascal' }] };
  const water = { ...mod('water', 'depth\\left(p\\right)\\coloneq\\frac{p}{inH2O}'), units };
  let r = run(evaluateEnvironment([water]), 'p\\coloneq2\\cdot inH2O', 'p=pascal', 'depth\\left(p\\right)=');
  assert.match(shown(r[1]), /^p=498\.2\\cdot/);
  assert.equal(shown(r[2]), 'depth\\left(p\\right)=2');
  const mine: UnitChanges = { ...NO_CHANGES, edits: { inH2O: 'inH2O\\coloneq2\\cdot pascal' } };
  r = run(evaluateEnvironment([water], mine), 'p\\coloneq2\\cdot inH2O', 'p=pascal', 'depth\\left(p\\right)=');
  assert.match(shown(r[1]), /^p=4\\cdot/);
  assert.match(shown(r[2]), /=1\.606\\times10\^\{-2\}$/); // the module's function keeps the module's inH2O
  const noM: UnitChanges = { ...NO_CHANGES, removed: ['m'] };
  const env = evaluateEnvironment([PHYSICS], noM);
  assert.deepEqual(env.reports[0].results.flatMap(msgs), []);
});

test("a module constant wins over a default unit; the notebook's own unit wins over a module", () => {
  let r = run(evaluateEnvironment([PHYSICS]), 'g=', 'x\\coloneq3\\cdot gram', 'x=');
  assert.match(shown(r[0]), /^g=9\.81/);
  assert.doesNotMatch(shown(r[0]), /\\mathrm\{g\}=/);
  const mine: UnitChanges = { ...NO_CHANGES, cells: [{ id: 'u', source: 'g\\coloneq gram' }] };
  r = run(evaluateEnvironment([PHYSICS], mine), 'x\\coloneq3\\cdot g', 'x=gram', 'weight\\left(1\\cdot kg\\right)=newton');
  assert.match(shown(r[1]), /^x=3\\cdot/);
  assert.match(shown(r[2]), /9\.81/);
});

test('review #1: a module function using a core unit by its full name works in a fresh section', () => {
  const env = evaluateEnvironment([mod('m', 'f\\left(x\\right)\\coloneq x\\cdot newton')]);
  const r = run(env, 'f\\left(2\\right)=', BREAK, 'f\\left(3\\right)=');
  assert.match(shown(r[0]), /=2\\cdot \\mathrm\{N\}/);
  assert.match(shown(r[2]), /=3\\cdot \\mathrm\{N\}/);
});

test("review #2: an edit of a default unit counts as the editing layer's (the notebook's edit beats a module constant)", () => {
  const mine: UnitChanges = { ...NO_CHANGES, edits: { g: 'g\\coloneq1000\\cdot gram' } };
  assert.match(shown(run(evaluateEnvironment([PHYSICS], mine), 'g=kilogram')[0]), /^\\mathrm\{g\}=1\\cdot/); // the notebook's unit
  const b = { ...mod('b'), units: { ...NO_CHANGES, edits: { lb: 'lb\\coloneq2\\cdot kg' } } };
  assert.match(shown(run(evaluateEnvironment([mod('a', 'lb\\coloneq5'), b]), 'lb=kilogram')[0]), /^\\mathrm\{lb\}=2\\cdot/);
});

test("review #3: D027 covers module functions and calls: a name a notebook function uses cannot be redefined below it", () => {
  const env = evaluateEnvironment([PHYSICS]);
  let r = run(env, 'h\\left(x\\right)\\coloneq weight\\left(x\\right)', 'weight\\left(x\\right)\\coloneq x');
  assert.match(msgs(r[1])[0], /^weight is used by the function h above and cannot be redefined/);
  r = run(env, 'h\\left(x\\right)\\coloneq weight\\left(x\\right)', 'weight\\coloneq3');
  assert.match(msgs(r[1])[0], /^weight is used by the function h above and cannot be redefined/);
  r = run(env, 'f\\left(x\\right)\\coloneq x\\cdot g', 'g\\left(x\\right)\\coloneq x');
  assert.match(msgs(r[1])[0], /^g is used by the function f above and cannot be redefined/);
});

test("review #4: a module's unit errors are reported under the module", () => {
  const units: UnitChanges = { ...NO_CHANGES, cells: [{ id: 'v', source: 'q\\coloneq w' }] };
  const env = evaluateEnvironment([{ ...mod('z'), units }]);
  assert.deepEqual(env.reports[0].notes, ['Unit cell 1: w is not defined']);
});
