// Phase 0 DISPOSABLE replay harness. Not production architecture.
// Notebook = plain JSON ({cells:[{id,source}]}); replay builds a FRESH engine each time.
//
// Departures from "just call ce.parse(src).evaluate()" (see FINDINGS.md):
//  - Definitions are bound eagerly with ce.assign(name, evaluatedRhs). The engine's own
//    Assign is lazy (forward references resolve later) and does not bind subscripted names.
//  - References/definitions are extracted by walking the MathJSON ourselves.
//  - The engine reports no error for dimensionally invalid Add/Sin/etc.; we detect it.
import { ComputeEngine } from '@cortex-js/compute-engine';
import { normalize, findImplicitProducts, UNIT_PRELUDE, SyntaxError_, valueLatex, numText, unitLatex, ENGINE_RESERVED } from './normalize.mjs';

const DIM_NAMES = ['L', 'M', 'T', 'I', 'Θ', 'N', 'J', 'A'];
export const dimString = (v) =>
  v.map((e, i) => (e ? `${DIM_NAMES[i]}${e === 1 ? '' : '^' + e}` : '')).filter(Boolean).join(' ') || '1';

const CONSTANTS = new Set(['Pi', 'ExponentialE', 'ImaginaryUnit', 'Nothing', 'True', 'False', 'NaN']);

// Symbols appearing in a MathJSON tree, ignoring operator heads and Quantity units.
export function referencedSymbols(json, out = new Set()) {
  if (typeof json === 'string') {
    if (!CONSTANTS.has(json) && /^[A-Za-z][A-Za-z0-9_]*$/.test(json) && !/^'/.test(json)) out.add(json);
  } else if (Array.isArray(json)) {
    const [head, ...args] = json;
    if (head === 'Quantity') referencedSymbols(args[0], out);
    else args.forEach((a) => referencedSymbols(a, out));
  } else if (json && typeof json === 'object' && 'sym' in json) out.add(json.sym);
  return out;
}

// Name of the symbol an Assign defines, or null. Handles v_0 (['Subscript','v',0]).
function assignedName(lhs) {
  const j = lhs.json;
  if (typeof j === 'string') return j;
  if (Array.isArray(j) && j[0] === 'Subscript' && typeof j[1] === 'string') return `${j[1]}_${j[2]}`;
  return null;
}

const hasQuantity = (j) =>
  Array.isArray(j) ? j[0] === 'Quantity' || j.slice(1).some(hasQuantity) : false;

class ReplayError extends Error {}

// Comparison is the bold equals (Ctrl+=): \mathrel{\bm{=}}, \mathbf{=}, \boldsymbol{=}. Plain '=' is evaluate/display.
const BOLD_EQ = /\\mathrel\{\\(?:bm|mathbf|boldsymbol)\{=\}\}|\\(?:bm|mathbf|boldsymbol)\{=\}/g;

export function replay(nb, { mathcad = false } = {}) {
  const ce = new ComputeEngine();
  // D018: plain e and i are ordinary names; the constants are \exponentialE / \imaginaryI (Shift+Option+E / Shift+Option+I)
  ce.declare('e', 'unknown'); ce.declare('i', 'unknown');
  const values = new Map(); // name -> evaluated value defined so far
  const builtins = new Set(); // immutable names (units)
  if (mathcad) // units are data: ordinary symbols bound to Quantity(1, base)
    for (const [name, factor, si] of UNIT_PRELUDE) {
      const q = ce.box(['Quantity', factor, si]);
      ce.assign(name, q); values.set(name, q); builtins.add(name);
    }
  // index subscripts: x_j needs j (any expression) to evaluate to a defined integer
  const evalIndex = (inner) => {
    const free = [...referencedSymbols(ce.parse(normalize(inner, evalIndex)).json)];
    const missing = free.filter((n) => !values.has(n));
    if (missing.length) throw new SyntaxError_(`subscript uses undefined variable ${missing.join(', ')}`);
    const v = ce.parse(normalize(inner, evalIndex)).evaluate().N().re;
    if (!Number.isInteger(v)) throw new SyntaxError_(`subscript "${inner}" is not an integer`);
    return v;
  };
  const unitOf = (res) => {
    if (res.operator !== 'Quantity') return null;
    const unit = res.ops[1].json;
    const d = ce.box(['UnitDimension', unit]).evaluate().json;
    return { unit, dimension: d[0] === 'List' ? d.slice(1) : null };
  };
  const dimOfSymbol = (s) => (values.has(s) ? unitOf(values.get(s))?.dimension : null);

  return nb.cells.map((cell) => {
    const out = { id: cell.id, source: cell.source, diagnostics: [], kind: 'invalid', defines: [], references: [] };
    try {
      const rawSrc = mathcad ? cell.source.replace(BOLD_EQ, '\\equiv ') : cell.source;
      let src = mathcad ? normalize(rawSrc, evalIndex) : rawSrc;
      const target = mathcad && /^\s*\\operatorname\{([A-Za-z0-9]+)\}\s*\\coloneq/.exec(src)?.[1];
      if (target && ENGINE_RESERVED.has(target))
        throw new SyntaxError_(`"${target}" is a built-in function or word of the math engine and cannot be a variable name`);
      const isRel = mathcad && src.includes('\\equiv');
      if (isRel) src = src.replace(/\\equiv\s*/g, '='); // the engine reads '=' as the comparison Equal
      if (mathcad && findImplicitProducts(ce.parse(src, { canonical: false }).json).length)
        throw new SyntaxError_('implied multiplication is not allowed (use * between factors); names cannot start with a digit');
      // Plain '=' is evaluate/display: "x=" shows the value; "x=<quantity>" shows it in units of <quantity>.
      let dm = null, req = null;
      if (mathcad && !isRel && src.includes('=')) {
        const parts = src.split('=');
        if (parts.length > 2) throw new SyntaxError_('more than one "=": use the bold = (Ctrl+=) for comparisons');
        if (src.includes('\\coloneq')) throw new SyntaxError_('":=" and "=" cannot be combined in one cell');
        if (parts[1].trim() === '') dm = [null, parts[0]];
        else req = { lhs: parts[0], rhs: parts[1], raw: rawSrc.split('=') };
      }
      const expr = ce.parse(dm ? dm[1] : req ? req.lhs : src);
      if (mathcad && !expr.isValid)
        throw new SyntaxError_(/^\d/.test(cell.source.trim()) && /coloneq|:=/.test(cell.source)
          ? 'invalid variable name (names cannot start with a digit)' : 'cannot parse this expression');
      out.json = expr.json;
      out.valid = expr.isValid;
      const isAssign = expr.operator === 'Assign';
      const name = isAssign ? assignedName(expr.ops[0]) : null;
      if (name && builtins.has(name)) throw new ReplayError(`cannot redefine built-in name "${name}"`);
      // Assign with a Subscript LHS leaves its RHS non-canonical (units not recognised), so
      // re-parse the RHS source on its own.
      const rhs = !isAssign ? expr : typeof expr.ops[0].json === 'string' ? expr.ops[1]
        : ce.parse(src.split(/:=|\\coloneq/).slice(1).join(':='));
      out.kind = dm || req ? 'display' : isAssign ? 'definition' : expr.operator === 'Equal' ? 'relation' : 'expression';
      out.defines = name ? [name] : [];
      const reqExpr = req ? ce.parse(req.rhs) : null;
      out.references = [...new Set([...referencedSymbols(rhs.json), ...(reqExpr ? referencedSymbols(reqExpr.json) : [])])];
      out.undefinedRefs = out.references.filter((s) => !values.has(s));
      for (const s of out.undefinedRefs) out.diagnostics.push({ code: 'undefined-symbol', symbol: s });

      const res = rhs.evaluate();
      out.result = res.json;
      out.resultLatex = res.latex;
      // D022: a comparison (bold =) shows true/false after the expression; undecided shows nothing + diagnostic
      if (isRel && out.undefinedRefs.length === 0) {
        if (res.json === 'True' || res.json === 'False')
          out.displayLatex = `${cell.source}\\quad\\text{${res.json === 'True' ? 'true' : 'false'}}`;
        else out.diagnostics.push({ code: 'comparison-undecided' });
      }
      // D019: '=' always shows a number (constants, rationals, roots resolved); the stored result stays exact
      if (dm && out.undefinedRefs.length === 0) { out.display = valueLatex(res.N()); out.displayLatex = cell.source + out.display; }
      if (req && out.undefinedRefs.length === 0) {
        // value / requested quantity: a plain number is the magnitude to show with the requested unit;
        // a remaining quantity's unit is the leftover, shown after it (F022)
        const R = ce.box(['Divide', res, reqExpr.evaluate()]).evaluate().N();
        const isQ = R.operator === 'Quantity';
        const mag = numText(isQ ? R.ops[0].json : R.json) ?? R.latex;
        out.display = `${mag}\\cdot ${req.raw[1].trim()}${isQ ? `\\cdot ${unitLatex(R.ops[1].json)}` : ''}`;
        out.displayLatex = `${req.raw[0]}=${out.display}`;
        if (mag === 'NaN') out.diagnostics.push({ code: 'nan-quantity' });
      }
      const q = unitOf(res);
      if (q && String(res.ops[0].json?.num ?? res.ops[0].json) === 'NaN')
        out.diagnostics.push({ code: 'nan-quantity' });
      if (q) {
        out.unit = q.unit;
        out.dimension = q.dimension;
        out.dimensionText = q.dimension && dimString(q.dimension);
      } else if (hasQuantity(rhs.json) || out.references.some((s) => dimOfSymbol(s))) {
        // evaluation left an Add/Sin/... of quantities unevaluated => dimensional problem
        if (res.operator !== 'Quantity' && typeof res.json !== 'number' && res.json !== 'True' && res.json !== 'False')
          out.diagnostics.push({ code: 'quantity-op-unevaluated', operator: res.operator });
      }
      if (name && out.undefinedRefs.length === 0) {
        ce.assign(name, res);
        values.set(name, res);
      } else if (name) out.diagnostics.push({ code: 'not-bound', symbol: name });
    } catch (e) {
      out.error = (e instanceof SyntaxError_ ? 'syntax error: ' : '') + String(e.message).split('\n')[0];
    }
    return out;
  });
}
