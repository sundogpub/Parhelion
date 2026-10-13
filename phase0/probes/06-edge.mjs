import { replay } from '../replay.mjs';
const M = (s)=>s;
const cases = {
 'forward ref (q:=rho h before defs)': [String.raw`q := \rho h`, String.raw`\rho := 1000\,\mathrm{kg/m^3}`, String.raw`h := 100\,\mathrm{m}`, String.raw`q`],
 'dimension-inconsistent: rho*g/h (assign)': [String.raw`\rho := 1000\,\mathrm{kg/m^3}`, String.raw`g := 9.81\,\mathrm{m/s^2}`, String.raw`h := 100\,\mathrm{m}`, String.raw`p := \rho g / h`, String.raw`p`],
 'h + g (m + m/s^2)': [String.raw`h := 100\,\mathrm{m}`, String.raw`g := 9.81\,\mathrm{m/s^2}`, String.raw`s := h + g`, String.raw`s`],
 'h + 2 (unit + bare)': [String.raw`h := 100\,\mathrm{m}`, String.raw`t := h + 2`, String.raw`t`],
 'redefine h': [String.raw`h := 100\,\mathrm{m}`, String.raw`h := 5\,\mathrm{m}`, String.raw`h`],
 'sin(h)': [String.raw`h := 100\,\mathrm{m}`, String.raw`\sin(h)`],
 'h in km': [String.raw`h := 100\,\mathrm{m}`, String.raw`h + 1\,\mathrm{km}`],
 'unit fraction w/o mathrm': [String.raw`g := 9.81\,\frac{\mathrm{m}}{\mathrm{s}^2}`, String.raw`m := 2\,\mathrm{kg}`, String.raw`F := m g`, String.raw`F`],
 'subscript names': [String.raw`v_0 := 3\,\mathrm{m/s}`, String.raw`t_1 := 2\,\mathrm{s}`, String.raw`x_1 := v_0 t_1`, String.raw`x_1`],
 'multi-letter name': [String.raw`\mathrm{rho} := 3`, String.raw`\mathrm{rho}`],
 'multi-letter plain': [String.raw`abc := 3`, String.raw`abc`],
 'mathrm vel name': [String.raw`\mathrm{vel} := 3\,\mathrm{m/s}`, String.raw`\mathrm{vel}\cdot 2\,\mathrm{s}`],
 'symbolic result': [String.raw`x`, String.raw`y := 2x+1`, String.raw`x := 3`, String.raw`y`],
 'pure number': [String.raw`a := 2`, String.raw`b := a^2+\sqrt{16}`, String.raw`b`],
 'quantity in conv unit': [String.raw`v := 36\,\mathrm{km/h}`, String.raw`d := v \cdot 10\,\mathrm{s}`, String.raw`d`],
 'quantity ratio': [String.raw`a := 6\,\mathrm{m}`, String.raw`b := 2\,\mathrm{m}`, String.raw`a/b`],
};
for (const [name, srcs] of Object.entries(cases)) {
  console.log('\n===', name);
  const r = replay({cells: srcs.map((source,i)=>({id:'c'+(i+1),source}))});
  for (const c of r) console.log(' ', c.id, c.kind.padEnd(10), 'def', JSON.stringify(c.defines), '=>', JSON.stringify(c.result).slice(0,110), c.dimensionText?`[${c.dimensionText}]`:'', c.valid===false?'INVALID':'', JSON.stringify(c.diagnostics.map(d=>d.code+(d.symbol?':'+d.symbol:''))), c.error?'ERR '+c.error:'');
}
