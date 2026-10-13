import { replay } from '../replay.mjs';
const run = (name, srcs) => { console.log('\n===', name);
  for (const c of replay({cells: srcs.map((source,i)=>({id:'c'+(i+1),source}))}, {mathcad:true}))
    console.log(' ', c.source.padEnd(44), '|', (c.error?'ERR '+c.error:c.displayLatex!==undefined?'SHOW '+c.displayLatex:JSON.stringify(c.result)).slice(0,120), JSON.stringify(c.diagnostics.map(d=>d.code+(d.symbol?':'+d.symbol:'')))); };
const head = [String.raw`\rho\coloneq1.2\cdot\frac{kilogram}{meter^3}`, String.raw`g\coloneq9.81\cdot\frac{meter}{second^2}`, String.raw`h\coloneq100\cdot meter`, String.raw`p\coloneq\rho\cdot g\cdot h`];
run('as in the screenshot', [...head, String.raw`lb\coloneq\frac{kilogram}{2.2}`, String.raw`ft\coloneq\frac{meter}{3.28}`, String.raw`psi\coloneq14.7\cdot\frac{lb}{ft^2}`, 'p=psi']);
run('same, but a name that is not a Greek spelling (psi -> PSI), lb still a mass', [...head, String.raw`lb\coloneq\frac{kilogram}{2.2}`, String.raw`ft\coloneq\frac{meter}{3.28}`, String.raw`PSI\coloneq14.7\cdot\frac{lb}{ft^2}`, 'p=PSI']);
run('pound-force: lbf = lb * g0, then PSI = lbf/ft^2 (dimensionally a pressure)', [...head, String.raw`lb\coloneq\frac{kilogram}{2.2}`, String.raw`ft\coloneq\frac{meter}{3.28}`, String.raw`lbf\coloneq lb\cdot9.80665\cdot\frac{meter}{second^2}`, String.raw`PSI\coloneq\frac{lbf}{ft^2}`, 'p=PSI', 'PSI=', String.raw`14.7\cdot PSI=`, 'p=lbf/ft^2'.replace('/', '/')]);
run('a pressure unit defined directly from pascal', [...head, String.raw`PSI\coloneq6894.757\cdot pascal`, 'p=PSI']);
