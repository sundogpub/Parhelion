// Engine setup and units (D004, D006, D011, D018, D031): the core units (core-units.ts) are bound to SI quantities,
// and results are displayed upright with the section's table symbols, or full names.
import { ComputeEngine, isFunction, type BoxedExpression } from '@cortex-js/compute-engine';
import { numText } from '../lang/format.ts';
import { mark } from '../lang/names.ts';
import { CellError } from '../lang/errors.ts';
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
  ce.declare('linspace', 'function'); // so the raw parse reads linspace(a, b, n) as a call (D039, F040)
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

// The unit a result is shown in (D036). The engine names any result whose dimension has a named SI unit,
// so a speed squared comes out in grays. Instead, the unit is chosen from the dimension: one of these named
// units when it matches exactly, otherwise SI base units (kg/m³, m²/s², 1/s; never Gy, Sv, Bq or Hz).
// Every engine unit here is coherent SI, so the magnitude is unchanged. Engine symbols, as in core-units.ts.
const NAMED = ['N', 'J', 'W', 'Pa', 'C', 'V', 'ohm', 'F', 'Wb', 'T', 'H'];
const BASE = ['kg', 'm', 's', 'A', 'K', 'mol', 'cd']; // display order
const DIMENSION_ORDER = ['m', 'kg', 's', 'A', 'K', 'mol', 'cd']; // the engine's UnitDimension order (F002)

// A dimension: the engine's 8 exponents (L, M, T, I, Θ, N, J, angle), as UnitDimension gives them.
export type Dim = readonly number[];
const NONE: Dim = [0, 0, 0, 0, 0, 0, 0, 0];

// The engine's dimension exponents for a unit expression, or null if it cannot say.
export function dimensionOf(unit: BoxedExpression): Dim | null {
  const d: unknown = unit.engine.box(['UnitDimension', unit.json] as never).evaluate().json;
  if (!Array.isArray(d) || d[0] !== 'List' || d.length !== 9 || !d.slice(1).every((x: unknown) => typeof x === 'number')) return null;
  return d.slice(1) as number[];
}

let namedDimensions: Map<string, string> | null = null; // dimension key -> named unit

// The unit a value of this dimension is shown in (D036), as an engine unit expression, or 1 if none.
export function unitForDimension(d: Dim): unknown {
  if (!namedDimensions) {
    const ce = new ComputeEngine();
    namedDimensions = new Map(NAMED.map((n) => [String(dimensionOf(ce.box(n))), n]));
  }
  const named = namedDimensions.get(String(d));
  if (named) return named;
  const factors = BASE.map((b) => [b, d[DIMENSION_ORDER.indexOf(b)]] as const).filter(([, e]) => e !== 0)
    .map(([b, e]) => (e === 1 ? b : ['Power', b, e]));
  return factors.length === 0 ? 1 : factors.length === 1 ? factors[0] : ['Multiply', ...factors];
}

function displayUnit(unit: BoxedExpression): unknown {
  const d = dimensionOf(unit);
  if (d === null || d[7] !== 0) return unit.json; // unexpected: show what the engine gave
  return unitForDimension(d);
}

// LaTeX for the unit of a dimension (D036); '1' when dimensionless.
export function dimLatex(d: Dim, names?: ReadonlyMap<string, string>): string {
  const u = unitForDimension(d);
  return u === 1 ? '1' : unitLatex(u, undefined, names);
}

// Plain text for the unit of a dimension, for messages: kg/m^3, N, 1/s, m^2/(s^2·K); "no unit" if none.
// names: engine symbol -> the section's table symbol.
export function dimText(d: Dim, names?: ReadonlyMap<string, string>): string {
  const u = unitForDimension(d);
  if (u === 1) return 'no unit';
  const exps: [string, number][] = [];
  const walk = (x: unknown): void => {
    if (typeof x === 'string') exps.push([x, 1]);
    else if (Array.isArray(x) && x[0] === 'Multiply') x.slice(1).forEach(walk);
    else if (Array.isArray(x) && x[0] === 'Power') exps.push([x[1] as string, x[2] as number]);
  };
  walk(u);
  const term = ([s, e]: [string, number]): string => `${names?.get(s) ?? s}${Math.abs(e) === 1 ? '' : `^${Math.abs(e)}`}`;
  const num = exps.filter(([, e]) => e > 0).map(term).join('·') || '1';
  const den = exps.filter(([, e]) => e < 0).map(term);
  return den.length === 0 ? num : `${num}/${den.length > 1 ? `(${den.join('·')})` : den[0]}`;
}

// A number, or a quantity with a real numeric magnitude, as magnitude (SI) and dimension; null otherwise.
export function scalarOf(value: BoxedExpression): { mag: number; dim: Dim } | null {
  const v = value.N();
  const real = (x: BoxedExpression): number | null => (typeof x.re === 'number' && !Number.isNaN(x.re) && (x.im ?? 0) === 0 ? x.re : null);
  if (isFunction(v) && v.operator === 'Quantity') {
    const [mag, unit] = v.ops;
    const m = mag ? real(mag) : null;
    const d = unit ? dimensionOf(unit) : null;
    return m === null || d === null ? null : { mag: m, dim: d };
  }
  const m = real(v); // a symbol or an unevaluated expression has no numeric re
  return m === null ? null : { mag: m, dim: NONE };
}

// Functions whose argument must be dimensionless, by engine head; trigonometric ones also take an angle.
const DIMENSIONLESS_ARGUMENT: ReadonlyMap<string, { name: string; angle: boolean }> = new Map<string, { name: string; angle: boolean }>([
  ...['Exp', 'Ln', 'Log', 'Sinh', 'Cosh', 'Tanh', 'Arcsin', 'Arccos', 'Arctan'].map((h) => [h, { name: h.toLowerCase(), angle: false }] as const),
  ...['Sin', 'Cos', 'Tan', 'Sec', 'Csc', 'Cot'].map((h) => [h, { name: h.toLowerCase(), angle: true }] as const),
]);

// The message for the innermost function argument or exponent in a scalar expression that has units,
// such as exp(2 kg); null if there is none. Arguments that do not evaluate to a quantity are skipped.
export function dimensionedArgument(json: unknown, evaluate: (j: unknown) => BoxedExpression, names?: ReadonlyMap<string, string>): string | null {
  if (!Array.isArray(json)) return null;
  for (const op of json.slice(1)) {
    const inner = dimensionedArgument(op, evaluate, names);
    if (inner !== null) return inner;
  }
  // The engine's canonical form writes exp(x) as e^x, so a power of e is reported as exp.
  const head = json[0] === 'Power' && json[1] === 'ExponentialE' ? 'Exp' : json[0];
  const fn = typeof head === 'string' ? DIMENSIONLESS_ARGUMENT.get(head) : undefined;
  const arg = fn ? json[head === json[0] ? 1 : 2] : json[0] === 'Power' ? json[2] : undefined;
  if (arg === undefined) return null;
  const s = scalarOf(evaluate(arg));
  if (s === null || s.dim.every((x, i) => x === 0 || (i === 7 && fn?.angle))) return null;
  const unit = dimText(s.dim.map((x, i) => (i === 7 && fn?.angle ? 0 : x)), names);
  return `${fn ? `the argument of ${fn.name}` : 'an exponent'} must be dimensionless; here it is in ${unit}`;
}

// The expression with each min or max of quantities replaced by the chosen quantity, innermost first;
// the engine leaves them unevaluated. Plain numbers and arguments that are not yet numbers are left to
// the engine. Arguments of different dimensions are an error.
export function resolveMinMax(json: unknown, evaluate: (j: unknown) => BoxedExpression, names?: ReadonlyMap<string, string>): unknown {
  if (!Array.isArray(json)) return json;
  const node = [json[0], ...json.slice(1).map((op) => resolveMinMax(op, evaluate, names))];
  if (node[0] !== 'Max' && node[0] !== 'Min') return node;
  const args = node.slice(1).map((op) => scalarOf(evaluate(op)));
  if (args.length === 0 || args.some((a) => a === null)) return node;
  const vals = args as { mag: number; dim: Dim }[];
  if (vals.every((a) => a.dim.every((x) => x === 0))) return node;
  const other = vals.find((a) => a.dim.some((x, i) => x !== vals[0].dim[i]));
  if (other) {
    const name = (node[0] as string).toLowerCase();
    throw new CellError('argument-units', `the arguments of ${name} must have the same units; here they are in ${dimText(vals[0].dim, names)} and ${dimText(other.dim, names)}`);
  }
  const pick = vals.reduce((a, b) => ((node[0] === 'Max' ? b.mag > a.mag : b.mag < a.mag) ? b : a));
  return quantityJson(pick.mag, pick.dim);
}

// True if a product or quotient in json multiplies a non-real number by a unit: the engine evaluates
// √(−1)·m to 0 m instead of a complex quantity (F041).
export function imaginaryTimesUnit(json: unknown, evaluate: (j: unknown) => BoxedExpression): boolean {
  if (!Array.isArray(json)) return false;
  if (json.slice(1).some((op) => imaginaryTimesUnit(op, evaluate))) return true;
  if (json[0] !== 'Multiply' && json[0] !== 'Divide') return false;
  const vals = json.slice(1).map((op) => evaluate(op).N());
  const quantity = (v: BoxedExpression): boolean => isFunction(v) && v.operator === 'Quantity';
  const imaginary = vals.some((v) => !quantity(v) && typeof v.im === 'number' && Number.isFinite(v.im) && v.im !== 0); // a quantity's im is NaN
  const unit = vals.some(quantity);
  return imaginary && unit;
}

// MathJSON for a scalar: a number, or a quantity in the unit chosen for its dimension.
export function quantityJson(mag: number, dim: Dim): unknown {
  const u = unitForDimension(dim);
  return u === 1 ? mag : ['Quantity', mag, u];
}

// LaTeX for a result's unit, chosen by displayUnit; '1' when nothing is left.
export function resultUnitLatex(unit: BoxedExpression, names?: ReadonlyMap<string, string>): string {
  const shown = displayUnit(unit);
  return shown === 1 ? '1' : unitLatex(shown, unit.latex, names);
}

// Display LaTeX for a numeric value or a quantity with a numeric magnitude; null if not numeric.
export function valueLatex(value: BoxedExpression, names?: ReadonlyMap<string, string>): string | null {
  if (isFunction(value) && value.operator === 'Quantity') {
    const [mag, unit] = value.ops;
    const magText = mag ? numText(mag.json) : null;
    if (magText === null) return null;
    const shownUnit = resultUnitLatex(unit, names);
    return shownUnit === '1' ? magText : `${magText}\\cdot ${shownUnit}`;
  }
  return numText(value.json);
}
