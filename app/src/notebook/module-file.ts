// Module files (D033): <name>.smmod, JSON with its own header. A module holds definitions, function
// definitions and comments, and its unit-table changes; it is made from a notebook by Save as module.
import { APP_VERSION, ENGINE_VERSION } from '../version.ts';
import { lex } from '../lang/lexer.ts';
import { migrateChanges, NO_CHANGES } from '../eval/unit-table.ts';
import type { CellResult } from '../eval/evaluate.ts';
import { unitProblems } from '../eval/modules.ts';
import { FileFormatError, readCells, readUnits, writeCell, writeUnits } from './file-format.ts';
import type { Cell, IdFactory, ModuleFile, ModuleInfo, ModuleRef, Notebook, UnitChanges } from './model.ts';

export const MODULE_FORMAT = 'semantic-math-module';
export const MODULE_FORMAT_VERSION = 1;
export const MODULE_NAME = /^[A-Za-z][A-Za-z0-9-]*$/;
export const MODULE_ID = /^[0-9a-f]{32}$/;

// 128 random bits as 32 hex digits.
export function newModuleId(): string {
  return [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const isDefinition = (source: string): boolean => {
  try { return lex(source).some((t) => t.t === 'define'); } catch { return false; }
};

export function moduleObject(m: ModuleFile): object {
  return {
    format: MODULE_FORMAT, formatVersion: MODULE_FORMAT_VERSION, app: APP_VERSION, engine: ENGINE_VERSION,
    name: m.name, id: m.id, version: m.version, date: m.date, requires: m.requires, units: writeUnits(m.units),
    cells: m.cells.map(writeCell),
  };
}

export const serializeModule = (m: ModuleFile): string => JSON.stringify(moduleObject(m), null, 2);

const MODULE_CELL_TYPES = new Set(['math', 'raw', 'markdown']);

// A module object, validated as strictly as a notebook: anything else is not a module.
export function readModule(data: unknown, nextId: IdFactory): ModuleFile {
  const d = data as Record<string, unknown> | null;
  if (typeof d !== 'object' || d === null || Array.isArray(d) || d.format !== MODULE_FORMAT || typeof d.formatVersion !== 'number')
    throw new FileFormatError('not-a-module');
  if (d.formatVersion > MODULE_FORMAT_VERSION) throw new FileFormatError('newer-module');
  if (typeof d.name !== 'string' || !MODULE_NAME.test(d.name) || typeof d.id !== 'string' || !MODULE_ID.test(d.id)
      || !Number.isInteger(d.version) || (d.version as number) < 1 || typeof d.date !== 'string'
      || !Array.isArray(d.requires) || !d.requires.every((r) => typeof r === 'string' && MODULE_NAME.test(r))
      || !Array.isArray(d.cells)) throw new FileFormatError('not-a-module');
  let cells: Cell[];
  let units: UnitChanges;
  try {
    cells = readCells(d.cells, nextId, MODULE_CELL_TYPES);
    units = migrateChanges(readUnits(d.units, nextId), nextId);
  } catch { throw new FileFormatError('not-a-module'); }
  if (cells.some((c) => !c.type && !isDefinition(c.source))) throw new FileFormatError('not-a-module');
  return { name: d.name, id: d.id, version: d.version as number, date: d.date, requires: d.requires as string[], units, cells };
}

export function parseModuleFile(text: string, nextId: IdFactory): ModuleFile {
  let data: unknown;
  try { data = JSON.parse(text); } catch { throw new FileFormatError('not-a-module'); }
  return readModule(data, nextId);
}

// Two copies hold the same module when everything but the date, the app and engine versions and the cell
// ids is equal (D033).
export function sameContents(a: ModuleFile, b: ModuleFile): boolean {
  const cell = (c: Cell) => [c.type ?? 'math', c.source, Object.entries(c.attachments ?? {}).sort()];
  const canon = (m: ModuleFile) => JSON.stringify([m.name, m.id, m.version, m.requires,
    Object.entries(m.units.edits).sort(), [...m.units.removed].sort(), m.units.cells.map(cell), m.cells.map(cell)]);
  return canon(a) === canon(b);
}

const KEPT = new Set(['definition', 'function-definition']);

// Save as module (D033): refused, with the reasons, if the notebook has a section break, or any cell or
// unit-table cell of its own with an error or an undefined name (tableResults: its unit table's results); otherwise its definitions, function definitions and comments in order,
// its unit changes, and the names of the modules it uses as requirements. Display, comparison and
// expression cells are checks while writing, and are left out.
export function buildModule(nb: Notebook, info: ModuleInfo, date: string, results: readonly CellResult[], tableResults: readonly CellResult[] = []):
    { module: ModuleFile } | { problems: string[] } {
  const byId = new Map(results.map((r) => [r.id, r]));
  const problems: string[] = [];
  if (nb.cells.some((c) => c.type === 'section')) problems.push('Remove the section breaks: a module is one set of names.');
  nb.cells.forEach((c, i) => {
    const r = byId.get(c.id);
    if (c.type || !r) return;
    if (r.error) problems.push(`Cell ${i + 1}: ${r.error.message}`);
    if (r.array) problems.push(`Cell ${i + 1}: vectors and matrices cannot be in a module yet`); // D038
    for (const d of r.diagnostics) if (d.code === 'undefined-symbol') problems.push(`Cell ${i + 1}: ${d.message}`);
  });
  problems.push(...unitProblems(nb.units ?? NO_CHANGES, tableResults));
  if (problems.length) return { problems };
  const cells = nb.cells.filter((c) => c.type === 'raw' || c.type === 'markdown' || KEPT.has(byId.get(c.id)?.kind ?? ''));
  return { module: {
    name: info.name, id: info.id, version: info.version, date, requires: (nb.modules ?? []).map((r) => r.embedded.name),
    units: nb.units ?? NO_CHANGES, cells: cells.map((c) => ({ ...c })),
  } };
}

// A module opened as a notebook, to edit and save as a module again: its cells and units, its identity,
// and the modules it requires (resolved by the caller).
export function notebookFromModule(m: ModuleFile, refs: ModuleRef[], nextId: IdFactory): Notebook {
  const nb: Notebook = {
    cells: m.cells.length ? m.cells.map((c) => ({ ...c })) : [{ id: nextId(), source: '' }],
    moduleInfo: { name: m.name, id: m.id, version: m.version }, modules: refs,
  };
  const u = m.units;
  if (Object.keys(u.edits).length || u.removed.length || u.cells.length) nb.units = u;
  return nb;
}
