import { ComputeEngine } from '@cortex-js/compute-engine';
const words = ['alpha','beta','gamma','delta','epsilon','zeta','eta','theta','iota','kappa','lambda','mu','nu','xi','pi','rho','sigma','tau','upsilon','phi','chi','psi','omega','Gamma','Delta','Theta','Lambda','Xi','Pi','Sigma','Phi','Psi','Omega','Upsilon','varphi','varepsilon','vartheta','varrho','varsigma','omicron'];
const bad = [];
for (const w of words) {
  const ce = new ComputeEngine();
  let ok = false, got = '';
  try {
    const a = ce.parse(`\\operatorname{${w}}\\coloneq 3`, { canonical: false }).json;
    got = JSON.stringify(a);
    ce.assign(w, 3);
    const r = ce.parse(`\\operatorname{${w}}+1`).evaluate().json;
    ok = Array.isArray(a) && a[0] === 'Assign' && (a[1] === w || (Array.isArray(a[1]) && a[1][1] === w)) && r === 4;
    got += ' ; eval ' + JSON.stringify(r);
  } catch (e) { got = 'THROW ' + e.message.split('\n')[0]; }
  if (!ok) bad.push(`${w}: ${got.slice(0,150)}`);
}
console.log(words.length, 'Greek spellings checked as plain identifiers; problems:', bad.length); console.log(bad.join('\n'));
