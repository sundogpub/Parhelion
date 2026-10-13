import { ComputeEngine } from '@cortex-js/compute-engine';
const ce = new ComputeEngine();
for (const s of ['ab','2x','a\\cdot b','\\rho g','\\mathrm{rho}\\mathrm{g}','\\mathrm{rho}\\cdot\\mathrm{g}','f(x)','2(3+4)','(a+b)(c+d)','x^2y','\\sin x','\\sin(x)','\\frac{1}{2}x','3\\,\\mathrm{m}','\\mathrm{abc}','\\sqrt{2}x','a b','2\\pi','x_1x_2'])
  console.log(s.padEnd(26), JSON.stringify(ce.parse(s,{canonical:false}).json));
