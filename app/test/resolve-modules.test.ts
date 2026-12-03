import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveModules } from '../src/notebook/resolve-modules.ts';
import { ModuleLibrary } from '../src/platform/module-library.ts';
import { NO_CHANGES } from '../src/eval/unit-table.ts';
import type { ModuleFile, ModuleRef } from '../src/notebook/model.ts';

const ID = 'a'.repeat(32);
const OTHER = 'b'.repeat(32);
const mod = (version: number, extra = '', id = ID): ModuleFile => ({
  name: 'physics101', id, version, date: '2026-12-02', requires: [], units: NO_CHANGES,
  cells: [{ id: 'c', source: `g\\coloneq9.81${extra}` }],
});
const URL = 'https://example.org/physics101.smmod';
const lib = (m: ModuleFile | null) => (name: string) => (m && m.name === name ? m : null);
const none = new Map<string, ModuleFile | 'failed'>();
const versionNotice = (a: number, b: number) => `This notebook used physics101 v${a}; v${b} is now used. Results may differ.`;

test('the newest of URL, library and embedded copy is used', () => {
  const refs: ModuleRef[] = [{ url: URL, embedded: mod(1) }];
  let r = resolveModules(refs, lib(mod(2)), new Map([[URL, mod(3)]]));
  assert.equal(r.refs[0].embedded.version, 3);
  assert.equal(r.refs[0].url, URL);
  assert.deepEqual(r.notices, [versionNotice(1, 3)]);
  assert.equal(r.changed, true);
  r = resolveModules(refs, lib(mod(4)), new Map([[URL, mod(3)]]));
  assert.equal(r.refs[0].embedded.version, 4);
  r = resolveModules([{ embedded: mod(5) }], lib(mod(4)), none);
  assert.equal(r.refs[0].embedded.version, 5);
  assert.deepEqual(r.notices, []);
  assert.equal(r.changed, false);
  r = resolveModules([{ embedded: mod(1) }], lib(null), none);
  assert.deepEqual([r.refs[0].embedded.version, r.notices, r.changed], [1, [], false]);
});

test('a URL not fetched yet is not considered; a failed one says the embedded copy is used', () => {
  const refs: ModuleRef[] = [{ url: URL, embedded: mod(4) }];
  assert.deepEqual(resolveModules(refs, lib(null), none).notices, []);
  const r = resolveModules(refs, lib(null), new Map([[URL, 'failed']]));
  assert.deepEqual(r.notices, ['physics101 could not be loaded from its URL; the copy saved in this notebook (v4) is used.']);
  assert.equal(r.changed, false);
});

test('copies of another module with the same name are never used', () => {
  const refs: ModuleRef[] = [{ url: URL, embedded: mod(1) }];
  let r = resolveModules(refs, lib(mod(9, '', OTHER)), none);
  assert.deepEqual([r.refs[0].embedded.version, r.notices, r.changed], [1, [], false]);
  r = resolveModules(refs, lib(null), new Map([[URL, mod(9, '', OTHER)]]));
  assert.equal(r.refs[0].embedded.version, 1);
  assert.deepEqual(r.notices, ['physics101 could not be loaded from its URL; the copy saved in this notebook (v1) is used.']);
});

test('two different copies of one version: the installed one is used, and the notebook is told', () => {
  const r = resolveModules([{ embedded: mod(5, '1') }], lib(mod(5)), none);
  assert.equal(r.refs[0].embedded.cells[0].source, 'g\\coloneq9.81');
  assert.deepEqual(r.notices, ['Two different copies of physics101 v5 exist; the installed one is used.']);
  assert.equal(r.changed, true);
  const same = resolveModules([{ embedded: mod(5) }], lib({ ...mod(5), date: '2030-01-01' }), none);
  assert.deepEqual([same.notices, same.changed], [[], false]);
});

const memoryStorage = (): Storage => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); },
    clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } };
};

test('the library keeps one module per name: newer or equal replaces, older and other modules are refused', () => {
  const store = memoryStorage();
  const library = new ModuleLibrary(store, () => 'x');
  assert.equal(library.install(mod(2)), 'installed');
  assert.equal(library.install(mod(1)), 'older');
  assert.equal(library.install(mod(1, '', OTHER)), 'different');
  assert.equal(library.install(mod(3)), 'installed');
  assert.deepEqual(library.list().map((m) => m.version), [3]);
  assert.equal(new ModuleLibrary(store, () => 'x').get('physics101')?.version, 3); // stored
  library.remove('physics101');
  assert.equal(library.get('physics101'), null);
  const broken = { ...memoryStorage(), setItem: () => { throw new Error('quota'); } };
  assert.equal(new ModuleLibrary(broken, () => 'x').install(mod(1)), 'unavailable');
  const garbage = memoryStorage();
  garbage.setItem('smnb.modules', '{nope');
  assert.deepEqual(new ModuleLibrary(garbage, () => 'x').list(), []);
});
