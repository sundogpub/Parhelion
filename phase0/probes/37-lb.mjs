import { ComputeEngine } from '@cortex-js/compute-engine';
import { normalize } from '../normalize.mjs';
const ce = new ComputeEngine();
for (const s of ['lb\\coloneq\\frac{kilogram}{2.2}', 'lb\\coloneq3', 'lbf\\coloneq3', 'ft\\coloneq3', 'lbs\\coloneq3', 'lb', '\\frac{lb}{ft^2}', 'qq\\coloneq3', 'oz\\coloneq3', 'in\\coloneq3','mi\\coloneq3','yd\\coloneq3','kg\\coloneq3','cd\\coloneq3','mol\\coloneq3', 'Pa\\coloneq3','lb2\\coloneq3']) {
  const n = normalize(s); const e = ce.parse(n, {canonical:false});
  console.log(s.padEnd(34), n.padEnd(46), JSON.stringify(e.json).slice(0,100));
}
