import { replay } from '../replay.mjs';
import { ComputeEngine } from '@cortex-js/compute-engine';
const run = (name, srcs) => { console.log('\n===', name);
  for (const c of replay({cells: srcs.map((source,i)=>({id:'c'+(i+1),source}))})) console.log(' ', c.id, JSON.stringify(c.json).slice(0,90).padEnd(92), '=>', JSON.stringify(c.result).slice(0,80), c.dimensionText?`[${c.dimensionText}]`:'', c.valid===false?'INVALID':''); };
run('v_0', [String.raw`v_0 := 3`, String.raw`v_0 + 1`]);
run('v_{0}', [String.raw`v_{0} := 3`, String.raw`v_{0}+1`]);
run('v_x', [String.raw`v_x := 3`, String.raw`v_x+1`]);
run('v_{x}', [String.raw`v_{x} := 3`, String.raw`v_{x}+1`]);
run('v_{\\text{in}}', [String.raw`v_{\mathrm{in}} := 3`, String.raw`v_{\mathrm{in}}+1`]);
run('x_1 := ', [String.raw`x_1 := 3`, String.raw`x_1`]);
run('x_{1}, with units', [String.raw`v_{0} := 3\,\mathrm{m/s}`,String.raw`t_{1} := 2\,\mathrm{s}`, String.raw`x_{1} := v_{0}t_{1}`, String.raw`x_{1}`]);
run('mass m vs unit m', [String.raw`m := 2\,\mathrm{kg}`, String.raw`a := 3\,\mathrm{m/s^2}`, String.raw`F := m a`, String.raw`F`]);
run('mass m, length m', [String.raw`m := 2\,\mathrm{kg}`, String.raw`d := 3\,\mathrm{m}`, String.raw`m d`]);
run('Greek: \\mu, \\theta, \\Delta', [String.raw`\mu := 0.5`, String.raw`\theta := 30`, String.raw`\Delta := 2\,\mathrm{m}`, String.raw`\mu\Delta`]);
run('\\sin deg', [String.raw`\theta := 30\,\mathrm{deg}`, String.raw`\sin\theta`]);
run('Eq F=ma', [String.raw`F = ma`]);
run('numeric eval 1/3', [String.raw`\frac{1}{3}`, String.raw`\frac{1}{3}+\frac{1}{4}`, String.raw`\sqrt{2}`, String.raw`2^{10}`]);
// does evaluate() == N()
const ce = new ComputeEngine();
for (const s of [String.raw`\sqrt{2}`, String.raw`\frac{1}{3}`, String.raw`\pi`]) console.log('\nN:', s, JSON.stringify(ce.parse(s).evaluate().json), JSON.stringify(ce.parse(s).N().json));
// symbolic comparison
console.log('\n--- equivalence');
const eq=(a,b)=>{try{return ce.parse(a).isEqual(ce.parse(b));}catch(e){return 'THROW '+e.message}};
console.log('x(x+1) vs x^2+x', eq('x(x+1)','x^2+x'));
console.log('2x vs x+x', eq('2x','x+x'));
console.log('x+1 vs x+2', eq('x+1','x+2'));
console.log('(x+1)^2 vs x^2+2x+1', eq('(x+1)^2','x^2+2x+1'));
console.log('same(expand)', ce.parse('(x+1)^2').expand().json);
console.log('simplify', ce.parse('\\sin^2 x+\\cos^2 x').simplify().json);
