import { replay } from '../replay.mjs';
const run = (name, srcs) => { console.log('\n===', name);
  for (const c of replay({cells: srcs.map((source,i)=>({id:'c'+(i+1),source}))}, {mathcad:true}))
    console.log(' ', c.source.padEnd(34), '|', c.kind.padEnd(10), '|', (c.error?'ERR '+c.error:c.display!==undefined?'DISPLAY '+c.source+c.display:JSON.stringify(c.result)).slice(0,90), JSON.stringify(c.diagnostics.map(d=>d.code+(d.symbol?':'+d.symbol:'')))); };
run('x= display', [String.raw`x\coloneq2\cdot meter`, 'x=', String.raw`x\cdot x=`, String.raw`x=2\cdot meter`, String.raw`y\coloneq`, 'z=', String.raw`2+3=`, String.raw`\frac{1}{3}=`]);
run('PROJECT example', [
 String.raw`\rho\coloneq1.2\cdot\frac{kilogram}{meter^3}`, String.raw`g\coloneq9.81\cdot\frac{meter}{second^2}`, String.raw`h\coloneq100\cdot meter`, String.raw`p\coloneq\rho\cdot g\cdot h`,
 String.raw`\rho=`, String.raw`g=`, String.raw`h=`, 'p=', String.raw`\frac{p}{pascal}=`, String.raw`kilometer=`, String.raw`liter=`, String.raw`36\cdot\frac{kilometer}{hour}=`, String.raw`newton=`, String.raw`joule=`, String.raw`meter\cdot second=`, String.raw`\sqrt{\frac{h}{g}}=`, String.raw`h\cdot h=`,String.raw`\frac{h}{h}=`]);
run('immutable built-ins', [String.raw`meter\coloneq3`, String.raw`meter`, String.raw`kilogram\coloneq2\cdot meter`, String.raw`m\coloneq meter`, String.raw`m=`, String.raw`second\coloneq=5`, String.raw`meter_1\coloneq4`, 'meter_1=', String.raw`pascal\coloneq1`]);
run('index/named display', [String.raw`j\coloneq1`, String.raw`x_j\coloneq5\cdot kilogram`, 'x_1=', String.raw`x.max\coloneq3`, 'x.max=', String.raw`x_{\mathrm{max}}=`]);
