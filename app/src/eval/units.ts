// Engine setup and units (D004, D006, D011, D018): units are ordinary names bound to SI quantities,
// and results are displayed with full unit names.
import { ComputeEngine, isFunction, type BoxedExpression } from '@cortex-js/compute-engine';
import { numText } from '../lang/format.ts';

const M3 = ['Power', 'm', 3];

// [name, factor, SI unit as engine MathJSON]. A placeholder set; a comprehensive one is planned (TODO.md).
export const UNITS: ReadonlyArray<readonly [name: string, factor: number, si: unknown]> = [
  ['meter', 1, 'm'], ['kilogram', 1, 'kg'], ['second', 1, 's'], ['ampere', 1, 'A'],
  ['kelvin', 1, 'K'], ['mole', 1, 'mol'], ['candela', 1, 'cd'],
  ['newton', 1, 'N'], ['pascal', 1, 'Pa'], ['joule', 1, 'J'], ['watt', 1, 'W'], ['hertz', 1, 'Hz'], ['volt', 1, 'V'],
  ['kilometer', 1000, 'm'], ['centimeter', 0.01, 'm'], ['millimeter', 0.001, 'm'],
  ['gram', 0.001, 'kg'], ['minute', 60, 's'], ['hour', 3600, 's'],
  ['inch', 0.0254, 'm'], ['foot', 0.3048, 'm'], ['liter', 0.001, M3],
  ['kilopascal', 1000, 'Pa'], ['bar', 1e5, 'Pa'], ['atmosphere', 101325, 'Pa'],
];

// SI unit symbol (as the engine reports it) -> full name, from the factor-1 entries.
const NAME_FOR: ReadonlyMap<string, string> = new Map(
  UNITS.filter(([, f, si]) => f === 1 && typeof si === 'string').map(([n, , si]) => [si as string, n]));

// Names of the engine's own functions (Power, Add, N, D, ...), from a plain engine. Binding a student
// function to one of them would replace it for the whole notebook (2^3 evaluated by a student's Power).
let plain: ComputeEngine | null = null;
export function isEngineFunction(name: string): boolean {
  plain ??= new ComputeEngine();
  const def = plain.lookupDefinition(name);
  return def !== undefined && 'operator' in def;
}

// A new engine with e and i freed as names and every unit bound. One per notebook evaluation.
export function createEngine(): { ce: ComputeEngine; builtins: ReadonlySet<string> } {
  const ce = new ComputeEngine();
  ce.declare('e', 'unknown');
  ce.declare('i', 'unknown');
  for (const [name, factor, si] of UNITS) ce.assign(name, ce.box(['Quantity', factor, si] as never));
  return { ce, builtins: new Set(UNITS.map(([n]) => n)) };
}

// Full-name LaTeX for an engine unit expression: repeated factors merged into powers, negative
// exponents in a denominator. An unexpected expression returns fallback, or throws if none is given.
export function unitLatex(unit: unknown, fallback?: string): string {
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
  const term = (u: string, e: number): string => `${NAME_FOR.get(u) ?? u}${Math.abs(e) === 1 ? '' : `^{${Math.abs(e)}}`}`;
  const part = (sgn: number): string =>
    [...exps].filter(([, e]) => e * sgn > 0).map(([u, e]) => term(u, e)).join('\\cdot ');
  const num = part(1);
  const den = part(-1);
  return den ? `\\frac{${num || '1'}}{${den}}` : num || '1';
}

// Display LaTeX for a numeric value or a quantity with a numeric magnitude; null if not numeric.
export function valueLatex(value: BoxedExpression): string | null {
  if (isFunction(value) && value.operator === 'Quantity') {
    const [mag, unit] = value.ops;
    const magText = mag ? numText(mag.json) : null;
    return magText === null ? null : `${magText}\\cdot ${unitLatex(unit.json, unit.latex)}`;
  }
  return numText(value.json);
}
