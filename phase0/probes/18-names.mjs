import { ComputeEngine } from '@cortex-js/compute-engine';
const ce = new ComputeEngine();
for (const s of ['\\operatorname{x.abs}','\\operatorname{x_2}','\\operatorname{u.meter}','\\operatorname{rho_1}','x_{\\mathrm{abs}}','x_{j}','u_{\\mathrm{meter}}','\\operatorname{x.abs}\\coloneq3','\\operatorname{x_2}\\coloneq3\\cdot\\operatorname{u.meter}']) {
  const e = ce.parse(s); console.log(s.padEnd(44), JSON.stringify(e.json), e.isValid);
}
ce.assign('x.abs', 7); ce.assign('x_2', 5);
console.log(JSON.stringify(ce.parse('\\operatorname{x.abs}+\\operatorname{x_2}').evaluate().json));
