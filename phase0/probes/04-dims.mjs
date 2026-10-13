import { ComputeEngine } from '@cortex-js/compute-engine';
const ce = new ComputeEngine();
const t = (l,f)=>{ try{const r=f(); console.log(l.padEnd(34), typeof r==='string'?r:JSON.stringify(r));}catch(e){console.log(l.padEnd(34),'THROW',e.message.split('\n')[0]);} };
const dim = (u)=>ce.box(['UnitDimension',u]).evaluate().json;
for (const u of ['m','kg','s','A','K','mol','cd','rad','N','Pa','J','W','Hz','V', ['Divide','m',['Power','s',2]], ['Divide','kg',['Power','m',3]], ['Divide',['Multiply',['Divide','kg',['Power','m',3]],['Divide','m',['Power','s',2]]],'m'], ['Multiply','m','m'], 'km','ft','h','L','degC'])
  t('dim '+JSON.stringify(u), ()=>dim(u));
// Quantity expr structure
const q = ce.box(['Multiply',['Quantity',1000,['Divide','kg',['Power','m',3]]],['Quantity',9.81,['Divide','m',['Power','s',2]]],['Quantity',100,'m']]).evaluate();
t('p structure', ()=>[q.operator, q.ops?.map(o=>o.json)]);
const q2 = ce.box(['Divide',['Multiply',['Quantity',1000,['Divide','kg',['Power','m',3]]],['Quantity',9.81,['Divide','m',['Power','s',2]]]],['Quantity',100,'m']]).evaluate();
t('rho g/h ops', ()=>q2.ops.map(o=>o.json));
t('rho g/h unit simplify', ()=>ce.box(['UnitSimplify',q2.json]).evaluate().json);
t('rho g/h unit dim via ops[1]', ()=>dim(q2.ops[1].json));
// symbolic (undefined) symbols
t('parse a+b', ()=>ce.parse('a+b').evaluate().json);
t('parse undefined x*2', ()=>ce.parse('x*2').evaluate().json);
t('x.isConstant/free vars', ()=>ce.parse('\\rho g h').unknowns);
t('freeVariables', ()=>ce.parse('\\rho g h').freeVariables);
t('symbols', ()=>ce.parse('\\rho g h').symbols);
