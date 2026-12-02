// The notebook's unit table (D031): the default units with the notebook's changes applied, evaluated
// once as a chain of cells with the ordinary cell rules, so every section can bind the results.
import type { Cell, IdFactory, UnitChanges } from '../notebook/model.ts';
import { lex } from '../lang/lexer.ts';
import { internalName, type IndexEvaluator } from '../lang/names.ts';
import { CellError } from '../lang/errors.ts';
import { DEFAULT_UNITS, DEFAULT_UNITS_VERSION } from './default-units.ts';
import { evaluateNotebook, type CellResult, type CellSource } from './evaluate.ts';

export type { UnitChanges };

export const NO_CHANGES: UnitChanges = { version: DEFAULT_UNITS_VERSION, edits: {}, removed: [], cells: [] };

// Changes saved against other defaults, carried forward to the current ones (D031): an edit to a symbol
// the defaults no longer have becomes one of the notebook's own cells; a deletion of a symbol they no
// longer have is dropped. (An own cell defining a symbol the defaults now have already wins, tableCells.)
export function migrateChanges(changes: UnitChanges, nextId: IdFactory): UnitChanges {
  if (changes.version === DEFAULT_UNITS_VERSION) return changes;
  const known = new Set(DEFAULT_UNITS.map(([symbol]) => symbol));
  const edits = Object.fromEntries(Object.entries(changes.edits).filter(([symbol]) => known.has(symbol)));
  const orphans: Cell[] = Object.entries(changes.edits).filter(([symbol]) => !known.has(symbol))
    .map(([, source]) => ({ id: nextId(), source }));
  return { version: DEFAULT_UNITS_VERSION, edits, removed: changes.removed.filter((s) => known.has(s)), cells: [...changes.cells, ...orphans] };
}

// bindings: internal name -> exact value; symbols: table names in order; results: one per table cell;
// displayFor: engine unit symbol -> the first table name whose value is exactly one of that unit.
export interface UnitTable {
  bindings: ReadonlyMap<string, unknown>;
  symbols: readonly string[];
  results: readonly CellResult[];
  displayFor: ReadonlyMap<string, string>;
}

const noIndex: IndexEvaluator = () => { throw new CellError('unparseable'); };

// The cell source of a default: symbol := right-hand side.
export const defaultSource = (symbol: string, rhs: string): string =>
  `${symbol}\\coloneq${/^[A-Za-z]/.test(rhs) ? ' ' : ''}${rhs}`;

// The internal name a math cell defines, or null if it is not a definition of one name.
export function definedName(source: string): string | null {
  try {
    const tokens = lex(source);
    const at = tokens.findIndex((t) => t.t === 'define');
    return at > 0 ? internalName(tokens.slice(0, at), noIndex) : null;
  } catch { return null; }
}

// The table as cells: the defaults in order (edited, deleted ones left out, and any whose symbol one of
// the notebook's own cells defines left out too), then the notebook's own cells.
export function tableCells(changes: UnitChanges): { cells: CellSource[]; origin: ('default' | 'own')[] } {
  const ownNames = new Set(changes.cells.filter((c) => !c.type).map((c) => definedName(c.source)));
  const removed = new Set(changes.removed);
  const cells: CellSource[] = [];
  const origin: ('default' | 'own')[] = [];
  for (const [symbol, rhs] of DEFAULT_UNITS) {
    if (removed.has(symbol)) continue;
    const source = changes.edits[symbol] ?? defaultSource(symbol, rhs);
    if (ownNames.has(definedName(source))) continue;
    cells.push({ id: `default:${symbol}`, source });
    origin.push('default');
  }
  for (const c of changes.cells) {
    cells.push(c.type === 'raw' || c.type === 'markdown' ? { id: c.id, source: c.source, type: c.type } : { id: c.id, source: c.source });
    origin.push('own');
  }
  return { cells, origin };
}

const fail = (r: CellResult, err: CellError): CellResult =>
  ({ ...r, kind: 'invalid', defines: [], diagnostics: [], error: { code: err.code, message: err.message } });

// The table itself is evaluated with the core only.
export const EMPTY_TABLE: UnitTable = { bindings: new Map(), symbols: [], results: [], displayFor: new Map() };

export function evaluateUnitTable(changes: UnitChanges): UnitTable {
  const { cells } = tableCells(changes);
  const evaluated = evaluateNotebook(cells, EMPTY_TABLE);
  const bindings = new Map<string, unknown>();
  const displayFor = new Map<string, string>();
  const results = evaluated.map((r, i) => {
    if (r.kind === 'text' || r.kind === 'empty' || r.kind === 'invalid') return r;
    if (r.kind !== 'definition') return fail(r, new CellError('unit-not-definition'));
    const name = definedName(cells[i].source) as string;
    if (bindings.has(name)) return fail(r, new CellError('unit-defined-twice', r.defines[0]));
    if (r.value === undefined) return r; // not bound: it uses undefined names (shown as diagnostics)
    bindings.set(name, r.value);
    const v = r.value;
    if (Array.isArray(v) && v[0] === 'Quantity' && v[1] === 1 && typeof v[2] === 'string' && !displayFor.has(v[2]))
      displayFor.set(v[2], name);
    return r;
  });
  return { bindings, symbols: [...bindings.keys()], results, displayFor };
}

let cachedDefault: UnitTable | null = null;

// The table of a notebook with no changes, evaluated once.
export function defaultUnitTable(): UnitTable {
  cachedDefault ??= evaluateUnitTable(NO_CHANGES);
  return cachedDefault;
}
