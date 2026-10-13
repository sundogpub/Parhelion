import { replay } from '../replay.mjs';
import { ComputeEngine } from '@cortex-js/compute-engine';
const ce = new ComputeEngine();
const t=(l,f)=>{try{const r=f();console.log(l.padEnd(34),typeof r==='string'?r:JSON.stringify(r));}catch(e){console.log(l.padEnd(34),'THROW',e.message.split('\n')[0]);}};
for (const s of ['\\pi','e','i','e^2','\\exponentialE','\\mathrm{e}','2\\cdot\\pi','\\sin(\\pi)','\\pi\\cdot meter']) {
  t('parse '+s, ()=>ce.parse(s).json);
  t('  evaluate', ()=>ce.parse(s).evaluate().json);
  t('  N().json', ()=>ce.parse(s).N().json);
  t('  N().re / valueOf', ()=>[ce.parse(s).N().re, Number(ce.parse(s).N().valueOf?.())]);
}
const run = (name, srcs) => { console.log('\n===', name);
  for (const c of replay({cells: srcs.map((source,i)=>({id:'c'+(i+1),source}))}, {mathcad:true}))
    console.log(' ', c.source.padEnd(28), '|', c.kind.padEnd(10), '|', (c.error?'ERR '+c.error:c.display!==undefined?'DISPLAY '+c.source+c.display:JSON.stringify(c.result)).slice(0,100), JSON.stringify(c.diagnostics.map(d=>d.code+(d.symbol?':'+d.symbol:'')))); };
run('constants in notebook', [String.raw`x\coloneq\pi`, 'x=', String.raw`\pi=`, String.raw`2\cdot\pi=`, String.raw`\sin(\pi)=`, String.raw`e=`, String.raw`e\coloneq3`, 'e=', String.raw`e^2=`, String.raw`i\coloneq2`, 'i=', String.raw`x\cdot meter=`, String.raw`r\coloneq2\cdot meter`, String.raw`\pi\cdot r^2=`, String.raw`\sqrt{2}=`]);
