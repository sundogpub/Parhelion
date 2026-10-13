// Mathcad-style "x = <unit>": show value in the requested unit; leftover units still displayed.
import { ComputeEngine } from '@cortex-js/compute-engine';
import { normalize, UNIT_PRELUDE, unitLatex, valueLatex } from '../normalize.mjs';
const ce = new ComputeEngine();
const unitNames = new Set();
for (const [n, f, si] of UNIT_PRELUDE) { ce.assign(n, ce.box(['Quantity', f, si])); unitNames.add(n); }
const ev = (latex) => ce.parse(normalize(latex)).evaluate();
const def = (name, latex) => ce.assign(name, ev(latex));
def('p', '1177.2\\cdot pascal'); def('v', '10\\cdot\\frac{meter}{second}'); def('L', '3\\cdot meter'); def('F', '1000\\cdot newton');
def('E', '5\\cdot joule'); def('T', '300\\cdot kelvin'); def('d', '12\\cdot inch');
const num = (j) => typeof j === 'number' ? j : j?.num !== undefined ? Number(j.num) : NaN;
// A "unit expression": only products/quotients/integer powers of built-in unit names (no numbers, no +).
const isUnitJson = (j) => typeof j === 'string' ? unitNames.has(j)
  : Array.isArray(j) && (['Multiply','Divide'].includes(j[0]) ? j.slice(1).every(isUnitJson)
    : j[0] === 'Power' ? isUnitJson(j[1]) && Number.isInteger(j[2]) : j[0] === 'Delimiter' && isUnitJson(j[1]));
const isUnitExpr = (latex) => isUnitJson(ce.parse(normalize(latex)).json);
function show(lhs, unitLatexSrc) {
  const Q = ev(lhs), U = ev(unitLatexSrc);
  const R = ce.box(['Divide', Q, U]).evaluate();
  if (R.operator !== 'Quantity') return `${lhs}=${+num(R.json).toPrecision(12)}\\cdot ${unitLatexSrc}`;
  const left = unitLatex(R.ops[1].json);
  return `${lhs}=${+num(R.ops[0].json).toPrecision(12)}\\cdot ${unitLatexSrc}\\cdot ${left}   [leftover]`;
}
const cases = [
  ['p','kilopascal'], ['p','bar'], ['p','atmosphere'], ['p','pascal'], ['p','kilogram/(meter*second^2)'], ['p','newton/meter^2'],
  ['v','kilometer/hour'], ['v','meter/second'], ['v','kilometer'], ['v','hour'],
  ['L','millimeter'], ['L','inch'], ['L','foot'], ['L','second'], ['d','centimeter'],
  ['F','kilogram'], ['F','kilogram*meter/second^2'], ['E','watt*hour'], ['E','newton*meter'], ['E','joule'],
  ['T','kelvin'], ['L','meter'], ['v','kilometer/second'],
];
for (const [l,u] of cases) { let r; try { r = show(l,u); } catch(e) { r = 'ERR '+e.message.split('\n')[0]; } console.log(`${l}=${u}`.padEnd(30), '->', r); }
console.log('\nunit-only detection:');
for (const s of ['kilometer','kilogram\\cdot meter/second^2','meter^2','2\\cdot meter','x','meter+1','kilometer/hour','pascal','3']) console.log(' ', s.padEnd(30), isUnitExpr(s));
