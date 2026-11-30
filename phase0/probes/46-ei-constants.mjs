// F026 / D018: e and i freed as names; constants entered as \exponentialE / \imaginaryI.
import { ComputeEngine } from '@cortex-js/compute-engine';
import { replay } from '../replay.mjs';
const t=(l,f)=>{try{console.log(l.padEnd(44),JSON.stringify(f()));}catch(e){console.log(l.padEnd(44),'THROW',e.message.split('\n')[0]);}};
const ce=new ComputeEngine();
t('parse \\exponentialE', ()=>ce.parse('\\exponentialE').json);
t('parse \\imaginaryI', ()=>ce.parse('\\imaginaryI').json);
t('parse \\mathrm{e} (also the constant!)', ()=>ce.parse('\\mathrm{e}').json);
t('parse \\mathrm{i} (also the constant!)', ()=>ce.parse('\\mathrm{i}').json);
t('ExponentialE.latex', ()=>ce.box('ExponentialE').latex);
console.log('-- replay (mathcad), letters freed');
const src=['e\\coloneq3','i\\coloneq2','x_i\\coloneq5','x_2=','e+i=','2\\cdot\\exponentialE=','\\exponentialE^{\\imaginaryI\\cdot\\pi}=','y\\coloneq\\exponentialE\\cdot e','y='];
for (const c of replay({cells:src.map((source,i)=>({id:'c'+i,source}))},{mathcad:true}))
  console.log('  ', JSON.stringify([c.source, c.kind, c.result, c.err ?? '']));
