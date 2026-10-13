import { ComputeEngine } from '@cortex-js/compute-engine';
const ce = new ComputeEngine();
const show = (l, f) => { try { const r = f(); console.log(l.padEnd(34), typeof r==='string'?r:JSON.stringify(r)); } catch(e){ console.log(l.padEnd(34),'THROW',e.message);} };
const inputs = [
 String.raw`\rho := 1.2\,\mathrm{kg}/\mathrm{m}^3`,
 String.raw`\rho := 1.2 \mathrm{kg/m^3}`,
 String.raw`g := 9.81\ \frac{\mathrm{m}}{\mathrm{s}^2}`,
 String.raw`h := 100\,\mathrm{m}`,
 String.raw`p := \rho g h`,
 String.raw`p = \rho g h`,
 String.raw`F = ma`,
 String.raw`x \coloneq 3`,
 String.raw`x \gets 3`,
 String.raw`x \leftarrow 3`,
 String.raw`1.2\,\text{kg}`,
 String.raw`5\,\mathrm{m}`,
 String.raw`\frac{1}{2}\rho v^2`,
];
for (const s of inputs) { console.log('\n#', s);
  show('json', ()=> ce.parse(s).json);
  show('isValid', ()=> ce.parse(s).isValid);
}
