// Which short identifiers does the engine NOT accept as plain variable names via \operatorname{name}?
import { ComputeEngine } from '@cortex-js/compute-engine';
import { normalize } from '../normalize.mjs';
const ce = new ComputeEngine();
const letters = 'abcdefghijklmnopqrstuvwxyz';
const names = [];
for (const a of letters) for (const b of letters) { names.push(a+b); for (const c of letters) names.push(a+b+c); }
const extra = ['psi','lbf','kip','ksi','btu','rpm','cfm','gpm','hp','mph','amp','ohm','volt','watt','gram','tonne','pound','slug','mile','yard','foot','inch','knot','torr','dyne','erg','gauss','tesla','henry','farad','siemens','weber','lumen','lux','becquerel','gray','sievert','katal','arg','det','dim','ker','gcd','lcm','max','min','sup','inf','lim','exp','log','lg','ld','sec','csc','cot','sinh','cosh','tanh','mod','div','abs','sgn','tr','rank','erf','Re','Im','Pi','Gamma','Delta','Zeta','Beta','Si','Ci','Ei','Li','Chi','Shi'];
const bad = [];
for (const n of [...names, ...extra]) {
  let ok = false, got = '';
  try { const j = ce.parse(normalize(`${n}\\coloneq 3`), { canonical: false }).json; got = JSON.stringify(j); ok = Array.isArray(j) && j[0] === 'Assign' && j[1] === n && j[2] === 3; } catch (e) { got = 'THROW'; }
  if (!ok) bad.push([n, got.slice(0, 70)]);
}
console.log('checked', names.length + extra.length, 'names; not usable as plain variable names:', bad.length);
// Group by what they parsed to, skipping Greek spellings (already reserved)
const greek = new Set(['alpha','beta','gamma','delta','epsilon','zeta','eta','theta','iota','kappa','lambda','mu','nu','xi','pi','rho','sigma','tau','phi','chi','psi','omega']);
console.log(bad.filter(([n]) => !greek.has(n)).map(([n, g]) => `${n} -> ${g}`).join('\n'));
