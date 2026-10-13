import { replay } from '../replay.mjs';
const run = (name, srcs) => { console.log('\n===', name);
  for (const c of replay({cells: srcs.map((source,i)=>({id:'c'+(i+1),source}))}, {mathcad:true}))
    console.log(' ', c.source.padEnd(46), '|', (c.error?'ERR '+c.error:c.displayLatex!==undefined?'SHOW '+c.displayLatex:JSON.stringify(c.result)).slice(0,130), JSON.stringify(c.diagnostics.map(d=>d.code+(d.symbol?':'+d.symbol:'')))); };
const head = [String.raw`\rho\coloneq1.2\cdot\frac{kilogram}{meter^3}`, String.raw`g\coloneq9.81\cdot\frac{meter}{second^2}`, String.raw`h\coloneq100\cdot meter`, String.raw`p\coloneq\rho\cdot g\cdot h`];
run('the failures now say why', [String.raw`lb\coloneq\frac{kilogram}{2.2}`, String.raw`psi\coloneq1`, String.raw`deg\coloneq3`, String.raw`var\coloneq3`]);
run('working chain: pound (mass), pound-force, psi = pound-force per square INCH (spelled PSI)', [...head,
 String.raw`pound\coloneq0.45359237\cdot kilogram`,
 String.raw`poundf\coloneq pound\cdot9.80665\cdot\frac{meter}{second^2}`, String.raw`PSI\coloneq\frac{poundf}{inch^2}`,
 'PSI=', 'p=PSI', 'p=pascal', String.raw`14.7\cdot PSI=`, String.raw`14.7\cdot PSI=atmosphere`, String.raw`p=\frac{poundf}{inch^2}`]);
run('the mass-only pound used as a pressure unit (what the screenshot did, names aside)', [...head,
 String.raw`pound\coloneq\frac{kilogram}{2.2}`, String.raw`ft\coloneq\frac{meter}{3.28}`, String.raw`PSI\coloneq14.7\cdot\frac{pound}{ft^2}`, 'PSI=', 'p=PSI']);
