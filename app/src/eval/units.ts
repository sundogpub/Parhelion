// Engine setup and units (D004, D006, D011, D018, D031): the core units (core-units.ts) are bound to SI quantities,
// and results are displayed upright with the section's table symbols, or full names.
import { ComputeEngine, isFunction, type BoxedExpression } from '@cortex-js/compute-engine';
import { numText } from '../lang/format.ts';
import { mark } from '../lang/names.ts';
import { CORE_UNITS } from './core-units.ts';

// SI unit symbol (as the engine reports it) -> full name, from the factor-1 entries.
const NAME_FOR: ReadonlyMap<string, string> = new Map(
  CORE_UNITS.filter((u) => u.factor === 1 && typeof u.si === 'string').map((u) => [u.si as string, u.name]));

const CORE_BY_NAME: ReadonlyMap<string, (typeof CORE_UNITS)[number]> = new Map(CORE_UNITS.map((u) => [mark(u.name), u]));
const BUILTINS: ReadonlySet<string> = new Set(CORE_BY_NAME.keys());

// A new engine for one section; core units are known by their marked names (D028). There are some
// 700 of them, so each is bound only when a cell first uses it: bind(names) binds any not yet bound.
export function createEngine(): { ce: ComputeEngine; builtins: ReadonlySet<string>; bind(names: Iterable<string>): void } {
  const ce = new ComputeEngine();
  const bound = new Set<string>();
  const bind = (names: Iterable<string>): void => {
    for (const n of names) {
      const u = CORE_BY_NAME.get(n);
      if (!u || bound.has(n)) continue;
      ce.assign(n, u.si === null ? u.factor : ce.box(['Quantity', u.factor, u.si] as never));
      bound.add(n);
    }
  };
  return { ce, builtins: BUILTINS, bind };
}

// LaTeX for an engine unit expression, each unit upright (D031): the section's table symbol for it
// (names: engine symbol -> symbol), else the core full name. Repeated factors are merged into powers,
// negative exponents go in a denominator. An unexpected expression returns fallback, or throws if none is given.
export function unitLatex(unit: unknown, fallback?: string, names?: ReadonlyMap<string, string>): string {
  const exps = new Map<string, number>();
  const walk = (x: unknown, sign: number): void => {
    if (typeof x === 'number') return; // a cancelled factor appears as 1
    if (typeof x === 'string') { exps.set(x, (exps.get(x) ?? 0) + sign); return; }
    if (Array.isArray(x) && x[0] === 'Multiply') { x.slice(1).forEach((y) => walk(y, sign)); return; }
    if (Array.isArray(x) && x[0] === 'Divide') { walk(x[1], sign); walk(x[2], -sign); return; }
    if (Array.isArray(x) && x[0] === 'Power' && typeof x[2] === 'number') { walk(x[1], sign * x[2]); return; }
    throw new Error(`unexpected unit expression ${JSON.stringify(x)}`);
  };
  try { walk(unit, 1); } catch (e) { if (fallback !== undefined) return fallback; throw e; }
  const term = (u: string, e: number): string =>
    `\\mathrm{${names?.get(u) ?? NAME_FOR.get(u) ?? u}}${Math.abs(e) === 1 ? '' : `^{${Math.abs(e)}}`}`;
  const part = (sgn: number): string =>
    [...exps].filter(([, e]) => e * sgn > 0).map(([u, e]) => term(u, e)).join('\\cdot ');
  const num = part(1);
  const den = part(-1);
  return den ? `\\frac{${num || '1'}}{${den}}` : num || '1';
}

// Display LaTeX for a numeric value or a quantity with a numeric magnitude; null if not numeric.
export function valueLatex(value: BoxedExpression, names?: ReadonlyMap<string, string>): string | null {
  if (isFunction(value) && value.operator === 'Quantity') {
    const [mag, unit] = value.ops;
    const magText = mag ? numText(mag.json) : null;
    return magText === null ? null : `${magText}\\cdot ${unitLatex(unit.json, unit.latex, names)}`;
  }
  return numText(value.json);
}
