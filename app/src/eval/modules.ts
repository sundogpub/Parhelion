// Modules (D033): sets of definitions and units written once and used by many notebooks. Each module is
// evaluated once, in list order, with the core, the default units, the units of the modules up to it and
// the definitions of the modules above it, never with the notebook's own unit changes. Every module
// definition is bound under a private name as well as its public name, and module function bodies refer
// only to private names, so a section's override of g, s or kg never changes a module function.
import type { ModuleFile, UnitChanges } from '../notebook/model.ts';
import { displayName } from '../lang/names.ts';
import { evaluateNotebook, type CellResult, type Def, type Environment } from './evaluate.ts';
import { evaluateUnitTable, NO_CHANGES, type UnitLayer, type UnitTable } from './unit-table.ts';

export { defaultEnvironment, type Environment } from './evaluate.ts';
export type { ModuleFile };

// notes: clashes and missing requirements; results: the module's cells as evaluated here.
export interface ModuleReport { name: string; notes: string[]; results: CellResult[] }

// Students cannot type _ inside a name, so p_<module>__<internal> never meets a marked name (u_…, D028),
// a Greek name (rho__) or an engine name; - in a module name becomes _.
export const privateName = (module: string, internal: string): string => `p_${module.replace(/-/g, '_')}__${internal}`;

interface Collected { name: string; defs: Map<string, Def>; privates: Map<string, Def> }

// Every symbol of body (operators too) that rename maps, except the function's own parameters.
function rewrite(body: unknown, rename: (s: string) => string | undefined, params: ReadonlySet<string>): unknown {
  if (typeof body === 'string') return params.has(body) ? body : rename(body) ?? body;
  if (Array.isArray(body)) return body.map((x) => rewrite(x, rename, params));
  return body;
}

// The environment of a table and the modules collected so far. Precedence (D033): default units, then
// each module's units and definitions in order (its definitions over its own units), then the notebook's
// own units. labels: the module names in table-layer order.
function assemble(table: UnitTable, collected: readonly Collected[], labels: readonly string[], reports: ModuleReport[]): Environment {
  const winners = new Map<string, { rank: number; def: Def }>();
  collected.forEach((c, i) => { for (const [n, def] of c.defs) winners.set(n, { rank: i + 1, def }); });
  const rankOf = (origin: string | undefined): number =>
    origin === 'default' ? 0 : origin === 'own' || origin === undefined ? Infinity : labels.indexOf(origin) + 1;
  const values = new Map<string, unknown>();
  const units = new Set<string>();
  for (const [n, v] of table.bindings) {
    const w = winners.get(n);
    if (w && w.rank >= rankOf(table.nameOrigin.get(n))) continue;
    winners.delete(n);
    values.set(n, v);
    units.add(n);
  }
  const functions = new Map<string, Def>();
  for (const [n, { def }] of winners) {
    if (def.params) functions.set(n, def);
    else values.set(n, def.value);
  }
  const privates = new Map(collected.flatMap((c) => [...c.privates]));
  return { table, values, units, functions, privates, publicNames: new Set(winners.keys()), reports };
}

// The errors and undefined names of a set of unit changes' own cells, as evaluated in a table:
// "Unit cell <n>: <message>" (n counts the own cells from 1).
export function unitProblems(units: UnitChanges, results: readonly CellResult[]): string[] {
  const byId = new Map(results.map((r) => [r.id.replace(/^module:[^:]*:/, ''), r]));
  return units.cells.flatMap((c, i) => {
    const r = c.type ? undefined : byId.get(c.id);
    if (!r) return [];
    const messages = r.error ? [r.error.message] : r.diagnostics.filter((d) => d.code === 'undefined-symbol').map((d) => d.message);
    return messages.map((t) => `Unit cell ${i + 1}: ${t}`);
  });
}

export function evaluateEnvironment(modules: readonly ModuleFile[], notebookUnits: UnitChanges = NO_CHANGES): Environment {
  const layers: UnitLayer[] = [];
  const collected: Collected[] = [];
  const reports: ModuleReport[] = [];
  for (const m of modules) {
    layers.push({ changes: m.units, label: m.name });
    const labels = layers.map((l) => l.label as string);
    const table = evaluateUnitTable(layers);
    const env = assemble(table, collected, labels, []);
    const results = evaluateNotebook(m.cells, env);
    const notes: string[] = unitProblems(m.units, table.results);
    const above = new Set(collected.map((c) => c.name));
    for (const r of m.requires) if (!above.has(r)) notes.push(`${m.name} requires ${r}, which is not listed above it`);
    const rename = new Map<string, string>();
    for (const c of collected) for (const n of c.defs.keys()) rename.set(n, privateName(c.name, n));
    const own: Collected = { name: m.name, defs: new Map(), privates: new Map() };
    for (const r of results) {
      const b = r.binding;
      if (!b) continue;
      let def: Def = { value: b.value };
      if (b.params) {
        // A table unit in a function body is bound privately with the value the module was evaluated with.
        const body = rewrite(b.body, (s) => {
          const known = rename.get(s);
          if (known !== undefined) return known;
          if (!env.units.has(s)) return undefined;
          const p = privateName(m.name, s);
          own.privates.set(p, { value: env.values.get(s) });
          return p;
        }, new Set(b.params));
        def = { params: b.params, body };
      }
      const earlier = collected.findLast((c) => c.defs.has(b.name));
      if (earlier && !own.defs.has(b.name)) {
        const d = displayName(b.name);
        notes.push(`${d} is also defined by ${earlier.name}; ${m.name}'s ${d} is used`);
      }
      own.defs.set(b.name, def);
      own.privates.set(privateName(m.name, b.name), def);
      rename.set(b.name, privateName(m.name, b.name));
    }
    collected.push(own);
    reports.push({ name: m.name, notes, results });
  }
  const table = evaluateUnitTable([...layers, { changes: notebookUnits }]);
  return assemble(table, collected, layers.map((l) => l.label as string), reports);
}
