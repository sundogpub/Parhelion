// Vectors and matrices (D038). The engine cannot compute arrays with units (F039), so the app evaluates
// array expressions itself, over the engine's raw parse (whose products keep their order). Magnitudes are
// SI, so any dimensionally consistent expression needs no conversion; the dimension is tracked alongside.
// Sub-expressions without arrays are still evaluated by the engine.
import type { BoxedExpression } from '@cortex-js/compute-engine';
import { CellError } from '../lang/errors.ts';
import { scalarOf, dimText, quantityJson, type Dim } from './units.ts';
import { displayName } from '../lang/names.ts';

// rows × cols, row-major, SI magnitudes; one dimension for every element. A vector is a column (n×1).
export interface ArrayValue { rows: number; cols: number; data: number[]; dim: Dim }
export type Scalar = { kind: 'scalar'; mag: number; dim: Dim };
export type Val = Scalar | ({ kind: 'array' } & ArrayValue);

export interface ArrayContext {
  arrays: ReadonlyMap<string, ArrayValue>;
  functions: ReadonlySet<string>;              // user-defined function names
  scalar(json: unknown): BoxedExpression;      // the engine's value of an array-free raw expression
  names?: ReadonlyMap<string, string>;         // engine unit symbol -> table symbol, for messages
  origin?: 0 | 1;                              // the notebook's index origin, for messages (D038)
  note?(message: string): void;                // a diagnostic: elements that are not real numbers (D039)
}

// Functions applied element by element to a vector or matrix argument (D039), with user functions.
const ELEMENTWISE: ReadonlySet<string> = new Set(['Sin', 'Cos', 'Tan', 'Sec', 'Csc', 'Cot', 'Arcsin', 'Arccos', 'Arctan',
  'Sinh', 'Cosh', 'Tanh', 'Exp', 'Ln', 'Log', 'Sqrt']);

const NONE: Dim = [0, 0, 0, 0, 0, 0, 0, 0];
const sameDim = (a: Dim, b: Dim): boolean => a.every((x, i) => x === b[i]);
const addDim = (a: Dim, b: Dim): Dim => a.map((x, i) => x + b[i]);
const scaleDim = (a: Dim, k: number): Dim => a.map((x) => x * k + 0); // + 0: never -0

const scalar = (mag: number, dim: Dim): Scalar => ({ kind: 'scalar', mag, dim });
const array = (rows: number, cols: number, data: number[], dim: Dim): Val => ({ kind: 'array', rows, cols, data, dim });
const isVector = (a: ArrayValue): boolean => a.cols === 1 || a.rows === 1;
const size = (a: ArrayValue): string => `${a.rows}×${a.cols}`;

// True if json has a matrix literal or a name that is an array.
export function usesArrays(json: unknown, arrays: ReadonlyMap<string, ArrayValue>): boolean {
  if (typeof json === 'string') return arrays.has(json);
  if (!Array.isArray(json)) return false;
  return json[0] === 'Matrix' || json[0] === 'linspace' || json.slice(1).some((j) => usesArrays(j, arrays));
}

// The raw parse with \star (our cross product) back to a product, for the engine.
const starToMultiply = (json: unknown): unknown =>
  Array.isArray(json) ? [json[0] === 'Star' ? 'Multiply' : json[0], ...json.slice(1).map(starToMultiply)] : json;

export function evalArray(json: unknown, ctx: ArrayContext): Val {
  const units = (a: Dim, b: Dim): CellError => new CellError('array-units', `units do not match: ${dimText(a, ctx.names)} and ${dimText(b, ctx.names)}`);
  const ev = (j: unknown): Val => evalArray(j, ctx);

  if (!usesArrays(json, ctx.arrays)) {
    const s = scalarOf(ctx.scalar(starToMultiply(json)));
    if (s === null) throw new CellError('array-unsupported');
    return scalar(s.mag, s.dim);
  }
  if (typeof json === 'string') return { kind: 'array', ...(ctx.arrays.get(json) as ArrayValue) };
  const [head, ...args] = json as unknown[];

  const addTwo = (a: Val, b: Val, sign: 1 | -1): Val => {
    if (a.kind !== b.kind) throw new CellError('array-scalar-add');
    if (!sameDim(a.dim, b.dim)) throw units(a.dim, b.dim);
    if (a.kind === 'scalar' || b.kind === 'scalar') return scalar((a as Scalar).mag + sign * (b as Scalar).mag, a.dim);
    if (a.rows !== b.rows || a.cols !== b.cols)
      throw new CellError('array-shape', `${sign === 1 ? '+' : '−'} needs vectors or matrices of the same size (${size(a)} and ${size(b)})`);
    return array(a.rows, a.cols, a.data.map((x, i) => x + sign * b.data[i]), a.dim);
  };

  if (typeof head === 'string' && (ELEMENTWISE.has(head) || ctx.functions.has(head))) return call(head, args, args.map(ev), ctx);

  switch (head) {
    case 'Matrix': return literal(args[0], ctx, units);
    case 'Delimiter': {
      if (Array.isArray(args[0]) && args[0][0] === 'Sequence') throw new CellError('array-unsupported');
      return ev(args[0]);
    }
    case 'Add': return args.map(ev).reduce((a, b) => addTwo(a, b, 1));
    case 'Subtract': return addTwo(ev(args[0]), ev(args[1]), -1);
    case 'Negate': return multiply(scalar(-1, NONE), ev(args[0]));
    case 'Multiply': return args.map(ev).reduce(multiply);
    case 'Star': return cross(ev(args[0]), ev(args[1]));
    case 'Divide': {
      const b = ev(args[1]);
      if (b.kind !== 'scalar') throw new CellError('array-unsupported');
      return multiply(ev(args[0]), scalar(1 / b.mag, scaleDim(b.dim, -1)));
    }
    case 'Power': {
      const base = ev(args[0]);
      const e = ev(args[1]);
      if (e.kind !== 'scalar' || !sameDim(e.dim, NONE)) throw new CellError('array-unsupported');
      if (base.kind === 'scalar') return scalar(base.mag ** e.mag, scaleDim(base.dim, e.mag));
      if (e.mag !== -1) throw new CellError('array-unsupported');
      return invert(base);
    }
    case 'Transpose': {
      const a = ev(args[0]);
      if (a.kind === 'scalar') return a;
      const data: number[] = [];
      for (let c = 0; c < a.cols; c++) for (let r = 0; r < a.rows; r++) data.push(a.data[r * a.cols + c]);
      return array(a.cols, a.rows, data, a.dim);
    }
    case 'Abs': case 'Norm': {
      const a = ev(args[0]);
      if (a.kind === 'scalar') return scalar(Math.abs(a.mag), a.dim);
      if (isVector(a)) return scalar(Math.hypot(...a.data), a.dim);
      if (head === 'Abs') return determinant(a);
      throw new CellError('array-unsupported');
    }
    case 'Determinant': {
      const a = ev(args[0]);
      if (a.kind === 'scalar') throw new CellError('array-unsupported');
      return determinant(a);
    }
    case 'linspace': return linspace(args.map(ev), ctx);
    default:
      throw new CellError('array-unsupported');
  }
}

// linspace(a, b, n): n values from a to b, both included, as a column (D039).
function linspace(args: Val[], ctx: ArrayContext): Val {
  const count = (): CellError => new CellError('linspace-count', 'the number of points in linspace must be a whole number from 2 to 10000');
  if (args.length < 2 || args.length > 3) throw count();
  const [a, b, nv] = args;
  if (a.kind !== 'scalar' || b.kind !== 'scalar') throw new CellError('array-unsupported');
  if (!sameDim(a.dim, b.dim))
    throw new CellError('linspace-units', `the ends of linspace must have the same units; here they are in ${dimText(a.dim, ctx.names)} and ${dimText(b.dim, ctx.names)}`);
  const n = nv === undefined ? 50 : nv.kind === 'scalar' && sameDim(nv.dim, NONE) ? nv.mag : NaN;
  if (!Number.isInteger(n) || n < 2 || n > 10000) throw count();
  const data = Array.from({ length: n }, (_, k) => (k === n - 1 ? b.mag : a.mag + (k * (b.mag - a.mag)) / (n - 1)));
  return array(n, 1, data, a.dim);
}

// A call of a function on values (D039): with an array argument, once per element, with scalar arguments
// the same each time; otherwise once. An element whose call is not a real number is NaN, with a note; an
// input element that is already NaN gives NaN without one.
function call(head: string, argJson: unknown[], vals: Val[], ctx: ArrayContext): Val {
  const name = ctx.functions.has(head) ? displayName(head) : head.toLowerCase();
  const text = `${name}(${argJson.map((j) => (typeof j === 'string' ? displayName(j) : typeof j === 'number' ? String(j) : '…')).join(', ')})`;
  const once = (args: Scalar[]): Scalar | null => {
    const s = scalarOf(ctx.scalar([head, ...args.map((a) => quantityJson(a.mag, a.dim))]));
    return s && Number.isFinite(s.mag) ? scalar(s.mag, s.dim) : null; // ln(0) is −∞: not a real number either
  };
  const arrays = vals.filter((v): v is Extract<Val, { kind: 'array' }> => v.kind === 'array');
  if (arrays.length === 0) {
    const s = once(vals as Scalar[]);
    if (s === null) throw new CellError('array-unsupported');
    return s;
  }
  const shape = arrays[0];
  const other = arrays.find((a) => a.rows !== shape.rows || a.cols !== shape.cols);
  if (other) throw new CellError('elementwise-shape', `the vectors given to ${name} must have the same length (${shape.data.length} and ${other.data.length})`);
  const data: number[] = [];
  let dim: Dim | null = null;
  let failed = -1;
  let nans = 0;
  for (let k = 0; k < shape.data.length; k++) {
    const args = vals.map((v) => (v.kind === 'array' ? scalar(v.data[k], v.dim) : v));
    if (args.some((a) => !Number.isFinite(a.mag))) { data.push(NaN); continue; } // NaN or ±∞ carried from the input
    const s = once(args);
    if (s === null) { data.push(NaN); nans++; if (failed < 0) failed = k; continue; }
    if (dim === null) dim = s.dim;
    else if (!sameDim(dim, s.dim))
      throw new CellError('elementwise-units', `${text} gives elements with different units (${dimText(dim, ctx.names)} and ${dimText(s.dim, ctx.names)})`);
    data.push(s.mag);
  }
  const named = arrays.length === 1 ? argJson[vals.indexOf(arrays[0])] : undefined;
  if (dim === null) {
    if (nans === 0) return array(shape.rows, shape.cols, data, NONE); // every input element was NaN
    throw new CellError('not-real-any', `${text} is not a real number for any element${typeof named === 'string' ? ` of ${displayName(named)}` : ''}`);
  }
  if (nans > 0) {
    const where = typeof named === 'string'
      ? `${displayName(named)}_${failed + (ctx.origin ?? 1)} = ${plain(arrays[0].data[failed], arrays[0].dim, ctx)}`
      : `element ${failed + (ctx.origin ?? 1)}`;
    ctx.note?.(`${text} is not a real number for ${where} (${nans === 1 ? '1 element is' : `${nans} elements are`} NaN)`);
  }
  return array(shape.rows, shape.cols, data, dim);
}

// A value for a message: 4 significant figures and the unit, "0", "3 m".
function plain(mag: number, dim: Dim, ctx: ArrayContext): string {
  const unit = dimText(dim, ctx.names);
  return `${Number(mag.toPrecision(4))}${unit === 'no unit' ? '' : ` ${unit}`}`;
}

function literal(rowsJson: unknown, ctx: ArrayContext, units: (a: Dim, b: Dim) => CellError): Val {
  if (!Array.isArray(rowsJson) || rowsJson[0] !== 'List') throw new CellError('array-unsupported');
  const rows = rowsJson.slice(1).map((r) => {
    if (!Array.isArray(r) || r[0] !== 'List') throw new CellError('array-unsupported');
    return r.slice(1).map((el) => {
      if (usesArrays(el, ctx.arrays)) throw new CellError('array-unsupported'); // no matrices of matrices
      const v = evalArray(el, ctx) as Scalar;
      return v;
    });
  });
  const cols = rows[0]?.length ?? 0;
  if (cols === 0 || rows.some((r) => r.length !== cols))
    throw new CellError('array-shape', 'every row of a matrix needs the same number of entries');
  const all = rows.flat();
  const plainZero = (v: Scalar): boolean => v.mag === 0 && sameDim(v.dim, NONE);
  const dim = all.find((v) => !plainZero(v))?.dim ?? NONE;
  for (const v of all) if (!plainZero(v) && !sameDim(v.dim, dim)) throw units(dim, v.dim);
  return array(rows.length, cols, all.map((v) => v.mag), dim);
}

function multiply(a: Val, b: Val): Val {
  const dim = addDim(a.dim, b.dim);
  if (a.kind === 'scalar' && b.kind === 'scalar') return scalar(a.mag * b.mag, dim);
  if (a.kind === 'scalar') { const B = b as ArrayValue; return array(B.rows, B.cols, B.data.map((x) => a.mag * x), dim); }
  if (b.kind === 'scalar') return array(a.rows, a.cols, a.data.map((x) => x * b.mag), dim);
  if (a.cols === 1 && b.cols === 1) { // two column vectors: the dot product
    if (a.rows !== b.rows) throw new CellError('array-shape', `the dot product needs vectors of the same length (${a.rows} and ${b.rows})`);
    return scalar(a.data.reduce((s, x, i) => s + x * b.data[i], 0), dim);
  }
  if (a.cols !== b.rows)
    throw new CellError('array-shape', `· needs as many columns on the left as rows on the right (${a.cols} and ${b.rows})`);
  const p = matmul(a, b);
  return p.rows === 1 && p.cols === 1 ? scalar(p.data[0], dim) : array(p.rows, p.cols, p.data, dim);
}

function cross(a: Val, b: Val): Val {
  const three = (v: Val): v is { kind: 'array' } & ArrayValue => v.kind === 'array' && isVector(v) && v.data.length === 3;
  if (!three(a) || !three(b)) throw new CellError('array-shape', '× needs two vectors of 3 elements');
  const [a1, a2, a3] = a.data;
  const [b1, b2, b3] = b.data;
  return array(a.rows, a.cols, [a2 * b3 - a3 * b2, a3 * b1 - a1 * b3, a1 * b2 - a2 * b1], addDim(a.dim, b.dim));
}

function determinant(a: ArrayValue): Val {
  if (a.rows !== a.cols) throw new CellError('array-shape', 'only a square matrix has a determinant');
  return scalar(det(a.rows, a.data), scaleDim(a.dim, a.rows));
}

function invert(a: ArrayValue): Val {
  if (a.rows !== a.cols) throw new CellError('array-shape', 'only a square matrix has an inverse');
  const inv = inverse(a.rows, a.data);
  if (inv === null) throw new CellError('array-singular', 'the matrix');
  return array(a.rows, a.cols, inv, scaleDim(a.dim, -1));
}

export function matmul(a: ArrayValue, b: ArrayValue): ArrayValue {
  const data: number[] = [];
  for (let r = 0; r < a.rows; r++)
    for (let c = 0; c < b.cols; c++) {
      let s = 0;
      for (let k = 0; k < a.cols; k++) s += a.data[r * a.cols + k] * b.data[k * b.cols + c];
      data.push(s);
    }
  return { rows: a.rows, cols: b.cols, data, dim: addDim(a.dim, b.dim) };
}

// Gaussian elimination with partial pivoting; n×n, row-major.
export function det(n: number, data: readonly number[]): number {
  const m = [...data];
  let d = 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r * n + c]) > Math.abs(m[p * n + c])) p = r;
    if (m[p * n + c] === 0) return 0;
    if (p !== c) { for (let k = 0; k < n; k++) [m[c * n + k], m[p * n + k]] = [m[p * n + k], m[c * n + k]]; d = -d; }
    d *= m[c * n + c];
    for (let r = c + 1; r < n; r++) {
      const f = m[r * n + c] / m[c * n + c];
      for (let k = c; k < n; k++) m[r * n + k] -= f * m[c * n + k];
    }
  }
  return d;
}

// Gauss–Jordan with partial pivoting; null if the matrix is singular (a pivot vanishes relative to its size).
export function inverse(n: number, data: readonly number[]): number[] | null {
  const w = 2 * n;
  const m: number[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < w; c++) m.push(c < n ? data[r * n + c] : c - n === r ? 1 : 0);
  const scale = Math.max(...data.map(Math.abs)) || 1;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r * w + c]) > Math.abs(m[p * w + c])) p = r;
    if (Math.abs(m[p * w + c]) <= 1e-12 * scale) return null;
    if (p !== c) for (let k = 0; k < w; k++) [m[c * w + k], m[p * w + k]] = [m[p * w + k], m[c * w + k]];
    const pivot = m[c * w + c];
    for (let k = 0; k < w; k++) m[c * w + k] /= pivot;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r * w + c];
      if (f !== 0) for (let k = 0; k < w; k++) m[r * w + k] -= f * m[c * w + k];
    }
  }
  const out: number[] = [];
  for (let r = 0; r < n; r++) for (let c = n; c < w; c++) out.push(m[r * w + c]);
  return out;
}
