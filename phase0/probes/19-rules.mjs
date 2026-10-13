import { replay } from '../replay.mjs';
const run = (name, srcs) => { console.log('\n===', name);
  for (const c of replay({cells: srcs.map((source,i)=>({id:'c'+(i+1),source}))}, {mathcad:true}))
    console.log(' ', c.source.padEnd(40), '=>', (c.error?'ERR '+c.error:JSON.stringify(c.result)).slice(0,84).padEnd(84), c.dimensionText??'', JSON.stringify(c.diagnostics.map(d=>d.code+(d.symbol?':'+d.symbol:'')))); };
run('PROJECT.md example, prefixed full-name SI units', [
 String.raw`\rho\coloneq1.2\cdot\frac{kilogram}{meter^3}`,
 String.raw`g\coloneq9.81\cdot meter/second^2`,
 String.raw`h\coloneq100\cdot meter`,
 String.raw`p\coloneq\rho\cdot g\cdot h`, 'p']);
run('abbreviation at own risk; custom units; SI display', [
 String.raw`m\coloneq meter`, String.raw`cm\coloneq0.01\cdot m`, String.raw`d\coloneq12\cdot inch`, 'd', String.raw`d+5\cdot cm`,
 String.raw`v\coloneq36\cdot kilometer/hour`, 'v', String.raw`P\coloneq2\cdot atmosphere`, 'P', String.raw`V\coloneq2\cdot liter`, 'V']);
run('removed short unit names', [String.raw`x\coloneq10\cdot kg`, String.raw`y\coloneq10\cdot m`, String.raw`z\coloneq3\cdot metre`]);
run('implied products are syntax errors', [String.raw`a\coloneq2`, String.raw`b\coloneq5`, 'ab', String.raw`a\cdot b`, 'a b', '2a', String.raw`2\pi`, String.raw`2\cdot\pi`, '(a+b)(a-b)', String.raw`2(a+b)`, String.raw`\frac{1}{2}a`, String.raw`a\left(b\right)`, String.raw`\sin a`, String.raw`3a\coloneq4`]);
run('named subscripts x.abs', [String.raw`x.abs\coloneq7`, String.raw`x_{\mathrm{abs}}`, String.raw`x.abs+1`, String.raw`v.max\coloneq3\cdot meter/second`, String.raw`v.max\cdot2\cdot second`, String.raw`\rho.air\coloneq1.2\cdot kilogram/meter^3`, String.raw`\rho_{\mathrm{air}}`, String.raw`1.5+2.5`]);
run('index subscripts x_j', [String.raw`x_1\coloneq10`, String.raw`x_2\coloneq20`, String.raw`x_j`, String.raw`j\coloneq2`, String.raw`x_j`, String.raw`x_{j}+x_{j-1}`, String.raw`x_{j+1}`, String.raw`j\coloneq1.5`, String.raw`x_j`, String.raw`x_{k}`, String.raw`y_j\coloneq99`, String.raw`x_2`, String.raw`n\coloneq2\cdot meter`, String.raw`x_n`, String.raw`x_{ab}`]);
run('index subscript redefinition + units', [String.raw`j\coloneq1`, String.raw`d_j\coloneq3\cdot meter`, String.raw`j\coloneq2`, String.raw`d_j\coloneq4\cdot meter`, String.raw`d_1+d_2`, String.raw`d_{j-1}`]);
run('Kelvin default', [String.raw`T\coloneq300\cdot kelvin`, String.raw`T+10\cdot kelvin`, String.raw`T\coloneq25\cdot celsius`]);
run('Greek letters need a backslash; plain spellings are ordinary names', [
 String.raw`psi\coloneq1`, String.raw`\psi\coloneq2`, 'psi=', String.raw`\psi=`, String.raw`psi\mathrel{\bm{=}}\psi`,
 String.raw`rho\coloneq5`, String.raw`\rho\coloneq6`, 'rho=', String.raw`\rho=`, String.raw`\pi=`, String.raw`pi\coloneq3`, 'pi=', String.raw`2\cdot\pi=`, String.raw`2\cdot pi=`,
 String.raw`\rho.air\coloneq1.2`, String.raw`rho.air\coloneq7`, String.raw`\rho_{\mathrm{air}}=`, String.raw`rho.air=`,
 String.raw`j\coloneq1`, String.raw`\theta_j\coloneq9`, String.raw`\theta_1=`, String.raw`theta_1=`,
 String.raw`Pi\coloneq1`, String.raw`\Delta\coloneq4`, String.raw`Delta\coloneq8`, String.raw`\Delta=`, 'Delta=', String.raw`\alpha\coloneq2\cdot\theta`]);
