import { replay } from '../replay.mjs';
const B = String.raw`\mathrel{\bm{=}}`;
const run = (name, srcs) => { console.log('\n===', name);
  for (const c of replay({cells: srcs.map((source,i)=>({id:'c'+(i+1),source}))}, {mathcad:true}))
    console.log(' ', c.source.padEnd(40), '|', c.kind.padEnd(9), '|', (c.error?'ERR '+c.error:c.displayLatex!==undefined?'SHOW '+c.displayLatex:JSON.stringify(c.result)).slice(0,110), JSON.stringify(c.diagnostics.map(d=>d.code+(d.symbol?':'+d.symbol:'')))); };
run('display and unit request', [
 String.raw`p\coloneq1177.2\cdot pascal`, 'p=', 'p=kilopascal', 'p=bar', 'p=pascal',
 String.raw`v\coloneq10\cdot\frac{meter}{second}`, String.raw`v=\frac{kilometer}{hour}`, 'v=kilometer', 'v=hour',
 String.raw`cm\coloneq0.01\cdot meter`, String.raw`L\coloneq3\cdot meter`, 'L=cm', String.raw`h\coloneq100\cdot meter`, 'L=h', String.raw`L=2\cdot meter`, 'L=second',
 'L=nothing']);
run('bold = is the comparison', [
 String.raw`L\coloneq3\cdot meter`, `L${B}3\\cdot meter`, `L${B}4\\cdot meter`, String.raw`L\mathbf{=}3\cdot meter`, String.raw`L\boldsymbol{=}3\cdot meter`, `L${B}3\\cdot second`, `a${B}b`,
 String.raw`F\coloneq2\cdot newton`, String.raw`m\coloneq1\cdot kilogram`, String.raw`a\coloneq2\cdot\frac{meter}{second^2}`, `F${B}m\\cdot a`, 'F=m\\cdot a']);
run('errors', [String.raw`x=1=2`, String.raw`x\coloneq3=`, String.raw`x\coloneq`, `x${B}1${B}2`]);
