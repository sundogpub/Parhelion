import { ComputeEngine } from '@cortex-js/compute-engine';
const ce = new ComputeEngine();
const t=(l,f)=>{try{const r=f();console.log(l.padEnd(52),typeof r==='string'?r:JSON.stringify(r));}catch(e){console.log(l.padEnd(52),'THROW',e.message.split('\n')[0]);}};
for (const n of ['psi__','psi___air','Delta__','rho__']) {
  t(`parse \\operatorname{${n}}`, ()=>ce.parse(`\\operatorname{${n}}`).json);
  t(`  ... \\coloneq 3`, ()=>ce.parse(`\\operatorname{${n}}\\coloneq 3`,{canonical:false}).json);
}
t('assign psi__ and psi, evaluate both', ()=>{ ce.assign('psi__', 7); ce.assign('psi', 100); return [ce.parse('\\operatorname{psi__}+1').evaluate().json, ce.parse('\\operatorname{psi}+1').evaluate().json]; });
