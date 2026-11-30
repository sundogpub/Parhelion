// Phase 0 DISPOSABLE: Mathcad-style lexing of MathLive LaTeX.
//  - a run of letters/digits starting with a letter is ONE identifier (\operatorname{run}), never a product
//  - known function names are resolved here (sin -> \sin), not by MathLive shortcuts
//  - Greek letters need a backslash (\rho, entered with Alt+r): `\rho` and the word `rho` are different names.
//    \rho becomes the internal symbol `rho__` (students cannot type underscores in a name); \pi stays the constant π.
//  - ':' / '\coloneq' (+ optional '=') is the definition operator
//  - juxtaposition (implied multiplication) is a SYNTAX ERROR (findImplicitProducts)
//  - two kinds of subscript:
//      named  x.abs  or  x_{\mathrm{abs}}  -> symbol "x_abs"   (label; renders upright)
//      index  x_j    or  x_{j+1}           -> symbol "x_<n>"   (inner must evaluate to an integer)
const FUNCS = new Set(['sin','cos','tan','sec','csc','cot','ln','log','exp','arcsin','arccos','arctan','sinh','cosh','tanh','min','max']);
// Greek letters written with a backslash. The engine would map \rho and the plain name `rho` to one symbol
// (F018), so each Greek command gets its own internal name (name + "__"). \pi is left alone: it is the constant.
const GREEK_CMDS = new Set(['alpha','beta','gamma','delta','epsilon','zeta','eta','theta','iota','kappa','lambda','mu','nu','xi','rho','sigma','tau','upsilon','phi','chi','psi','omega','Gamma','Delta','Theta','Lambda','Xi','Pi','Sigma','Upsilon','Phi','Psi','Omega','varepsilon','vartheta','varphi','varrho','varsigma']);
const greekName = (cmd) => (GREEK_CMDS.has(cmd) ? `${cmd}__` : cmd);
const TOKEN = /\\operatorname\{[^}]*\}|\\[A-Za-z]+|\\.|[A-Za-z][A-Za-z0-9]+/g;
const BASE_AT_END = /(\\?[A-Za-z][A-Za-z0-9]*)$/;
const NAMED = /^\\mathrm\{([A-Za-z][A-Za-z0-9]*)\}$/;

// Names the engine reads as its own functions/words when written as \operatorname{name} (found by
// probes/38-name-scan.mjs: 75 of ~18,000 short names; Greek spellings are handled separately).
// As an assignment target they silently parse as something else (e.g. `lb` is log base 2).
export const ENGINE_RESERVED = new Set(['abs','and','arg','cdf','cov','cth','deg','det','dim','erf','gcd','hom','hsl','hsv','ker','lb','lcm','lg','li','mod','not','or','pdf','rank','rgb','sgn','tr','var','Pi']);

export class SyntaxError_ extends Error {}

function readGroup(s, i) { // s[i] is the char after '_'; returns [content, nextIndex]
  if (s[i] === '{') {
    let depth = 0;
    for (let j = i; j < s.length; j++) {
      if (s[j] === '{') depth++;
      else if (s[j] === '}' && --depth === 0) return [s.slice(i + 1, j), j + 1];
    }
    throw new SyntaxError_('unbalanced braces in subscript');
  }
  const m = /^(\\[A-Za-z]+|[A-Za-z0-9])/.exec(s.slice(i));
  if (!m) throw new SyntaxError_('missing subscript');
  return [m[1], i + m[1].length];
}

// evalIndex(latex) -> JS integer, or throws. Only called for index subscripts.
function rewriteSubscripts(s, evalIndex) {
  s = s.replace(/(\\?[A-Za-z][A-Za-z0-9]*)\.([A-Za-z][A-Za-z0-9]*)/g, (_, b, n) => `${b}_{\\mathrm{${n}}}`);
  let out = '';
  for (let i = 0; i < s.length; ) {
    if (s[i] !== '_') { out += s[i++]; continue; }
    const base = BASE_AT_END.exec(out)?.[1];
    if (!base) throw new SyntaxError_('subscript without a variable name');
    const [inner, next] = readGroup(s, i + 1);
    const named = NAMED.exec(inner);
    const suffix = named ? named[1] : String(evalIndex(inner));
    out = out.slice(0, out.length - base.length) + `\\operatorname{${base[0] === '\\' ? greekName(base.slice(1)) : base}_${suffix}}`;
    i = next;
  }
  return out;
}

export function normalize(latex, evalIndex = () => { throw new SyntaxError_('index subscripts need an environment'); }) {
  const s = rewriteSubscripts(latex, evalIndex)
    .replace(/\\operatorname\{\\mathrm\{([A-Za-z]+)\}\}/g, '$1')
    .replace(/\\operatorname\{([A-Za-z][A-Za-z0-9]*)\}/g, '$1')
    .replace(/\\mathrm\{([A-Za-z]+)\}/g, '$1')
    .replace(/\\coloneq\s*=?|:=/g, '\\coloneq ');
  return s.replace(TOKEN, (m) => {
    if (m.startsWith('\\operatorname{')) return m;
    if (m[0] === '\\') return GREEK_CMDS.has(m.slice(1)) ? `\\operatorname{${m.slice(1)}__}` : m;
    if (FUNCS.has(m)) return '\\' + m;
    return `\\operatorname{${m}}`;
  });
}

export function findImplicitProducts(json, out = []) {
  if (Array.isArray(json)) {
    if (json[0] === 'InvisibleOperator') out.push(json);
    json.slice(1).forEach((a) => findImplicitProducts(a, out));
  }
  return out;
}

// Unit prelude: units are ordinary symbols bound to Quantity values, always in SI
// (so every result displays in SI; a display-unit override is a later feature).
// Full SI names, no prefix (D011). Built-in names are immutable: redefining one is an error.
// [name, factor, SI unit expression]
const M3 = ['Power', 'm', 3];
export const UNIT_PRELUDE = [
  ['meter', 1, 'm'], ['kilogram', 1, 'kg'], ['second', 1, 's'], ['ampere', 1, 'A'],
  ['kelvin', 1, 'K'], ['mole', 1, 'mol'], ['candela', 1, 'cd'],
  ['newton', 1, 'N'], ['pascal', 1, 'Pa'], ['joule', 1, 'J'], ['watt', 1, 'W'], ['hertz', 1, 'Hz'], ['volt', 1, 'V'],
  ['kilometer', 1000, 'm'], ['centimeter', 0.01, 'm'], ['millimeter', 0.001, 'm'],
  ['gram', 0.001, 'kg'], ['minute', 60, 's'], ['hour', 3600, 's'],
  ['inch', 0.0254, 'm'], ['foot', 0.3048, 'm'], ['liter', 0.001, M3],
  ['kilopascal', 1000, 'Pa'], ['bar', 1e5, 'Pa'], ['atmosphere', 101325, 'Pa'],
];

// Reverse map for rendering results: SI unit symbol (as the engine reports it) -> full name.
export const UNIT_NAME_FOR = Object.fromEntries(UNIT_PRELUDE.filter(([, f]) => f === 1).map(([n, , si]) => [si, n]));

// Render a unit expression (MathJSON from the engine) with full names, merging repeated factors
// (meter*meter -> meter^2) and putting negative exponents in a denominator.
export function unitLatex(j) {
  const exps = new Map();
  const walk = (x, sign) => {
    if (typeof x === 'number') return; // a cancelled factor appears as 1
    if (typeof x === 'string') exps.set(x, (exps.get(x) ?? 0) + sign);
    else if (x[0] === 'Multiply') x.slice(1).forEach((y) => walk(y, sign));
    else if (x[0] === 'Divide') { walk(x[1], sign); walk(x[2], -sign); }
    else if (x[0] === 'Power') walk(x[1], sign * x[2]);
    else throw new Error('unexpected unit expression ' + JSON.stringify(x));
  };
  walk(j, 1);
  const term = (u, e) => `${UNIT_NAME_FOR[u] ?? u}${Math.abs(e) === 1 ? '' : `^{${Math.abs(e)}}`}`;
  const part = (sgn) => [...exps].filter(([, e]) => e * sgn > 0).map(([u, e]) => term(u, e)).join('\\cdot ');
  const num = part(1), den = part(-1);
  return den ? `\\frac{${num || '1'}}{${den}}` : num || '1';
}

// D020 display format: 4 significant figures. Plain notation iff those 4 figures fit within
// 0..4 decimal places, i.e. the rounded value's exponent is -1..3 (0.1 ≤ |x| ≤ 9999);
// otherwise scientific, a.bcd × 10^n. Trailing zeros after the decimal point are trimmed.
const SIG = 4;
const trimZeros = (s) => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s);
export function formatNumber(x) {
  if (Number.isNaN(x)) return '\\mathrm{NaN}';
  if (!Number.isFinite(x)) return x < 0 ? '-\\infty' : '\\infty';
  if (x === 0) return '0';
  const sign = x < 0 ? '-' : '';
  const [mant, e] = Math.abs(x).toExponential(SIG - 1).split('e'); // rounding happens here
  const exp = Number(e);
  const digits = mant.replace('.', ''); // exactly SIG digits
  if (exp >= -1 && exp <= SIG - 1) {
    const plain = exp >= 0
      ? `${digits.slice(0, exp + 1)}.${digits.slice(exp + 1)}`
      : `0.${digits}`; // exp = -1
    return sign + trimZeros(plain);
  }
  return `${sign}${trimZeros(mant)}\\times10^{${exp}}`;
}

const toNumber = (j) => {
  if (typeof j === 'number') return j;
  if (j && typeof j === 'object' && 'num' in j) return Number(String(j.num).replace(/^\+/, ''));
  if (Array.isArray(j) && j[0] === 'Rational') return j[1] / j[2];
  if (j === 'PositiveInfinity') return Infinity;
  if (j === 'NegativeInfinity') return -Infinity;
  if (j === 'NaN') return NaN;
  return null;
};

// Display text for a numeric MathJSON value (real or complex); null if not numeric.
export const numText = (j) => {
  if (Array.isArray(j) && j[0] === 'Complex') {
    const re = toNumber(j[1]), im = toNumber(j[2]);
    if (re === null || im === null) return null;
    const imPart = Math.abs(im) === 1 ? '\\imaginaryI' : `${formatNumber(Math.abs(im))}\\,\\imaginaryI`;
    if (re === 0) return (im < 0 ? '-' : '') + imPart;
    return `${formatNumber(re)}${im < 0 ? '-' : '+'}${imPart}`;
  }
  const x = toNumber(j);
  return x === null ? null : formatNumber(x);
};

// LaTeX for an evaluated value: magnitude, then \cdot and the unit with full names.
export function valueLatex(res) {
  if (res.operator === 'Quantity') {
    const mag = numText(res.ops[0].json) ?? res.ops[0].latex;
    return `${mag}\\cdot ${unitLatex(res.ops[1].json)}`;
  }
  return numText(res.json) ?? res.latex;
}
