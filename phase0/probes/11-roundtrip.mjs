import { replay } from '../replay.mjs';
const srcs = [
 String.raw`h := 3\operatorname{\mathrm{kg}}`,
 String.raw`h := 3\operatorname{\mathrm{m}}`,
 String.raw`h := 3\,\mathrm{m}`,
 String.raw`h := 3\mathrm{m}`,
 String.raw`a := 1.2\,\mathrm{kg/m}^3`,
 String.raw`a := 1.2\,\mathrm{kg/m^3}`,
 String.raw`a := 1.2\,\mathrm{kg}/\mathrm{m}^3`,
 String.raw`a := 9.81\,\mathrm{m/s}^2`,
 String.raw`a := 9.81\,\mathrm{m}/\mathrm{s}^2`,
 String.raw`a := 9.81\,\mathrm{m}\cdot\mathrm{s}^{-2}`,
 String.raw`a := 9.81\,\mathrm{m\,s^{-2}}`,
 String.raw`a := 9.81\,\text{m/s}^2`,
 String.raw`a := 3\,\mathrm{N}\cdot\mathrm{m}`,
 String.raw`a := 3\,\mathrm{N\cdot m}`,
 String.raw`a := 2\,\mathrm{kPa}`,
 String.raw`a := 2\,\mathrm{psi}`,
 String.raw`a := 2\,\mathrm{lbf}`,
 String.raw`a := 20\,\mathrm{^\circ C}`,
 String.raw`a := 5\,\mathrm{in}`,
 String.raw`a := 5\,\mathrm{mm}`,
];
for (const s of srcs) { const [c] = replay({cells:[{id:'x',source:s}]}); console.log(s.padEnd(46), JSON.stringify(c.result).slice(0,70).padEnd(72), c.dimensionText ?? '', c.diagnostics.map(d=>d.code).join()); }
