import { ComputeEngine } from '@cortex-js/compute-engine';
import { normalize } from '../normalize.mjs';
const ce = new ComputeEngine();
for (const s of [String.raw`\rho.air\coloneq1.2`, String.raw`rho.air\coloneq7`, String.raw`\rho_{\mathrm{air}}=`, String.raw`\theta_1\coloneq9`, String.raw`theta_1=`, String.raw`\psi\coloneq2`]) {
  const n = normalize(s, () => 1);
  console.log(s.padEnd(26), n.padEnd(40), JSON.stringify(ce.parse(n).json).slice(0, 90), '|', JSON.stringify(ce.parse(n,{canonical:false}).json).slice(0,90));
}
