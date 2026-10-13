import { ComputeEngine } from '@cortex-js/compute-engine';
const t = (l,f)=>{ try{const r=f(); console.log(l.padEnd(40), typeof r==='string'?r:JSON.stringify(r));}catch(e){console.log(l.padEnd(40),'THROW',e.message.split('\n')[0]);} };
let ce = new ComputeEngine();
const P = (s)=>ce.parse(s);
const protos = Object.getOwnPropertyNames(Object.getPrototypeOf(P('x+1'))).concat(Object.getOwnPropertyNames(Object.getPrototypeOf(Object.getPrototypeOf(P('x+1')))));
console.log('methods:', protos.filter(n=>!n.startsWith('_')&&!n.startsWith('get ')).join(' '));
for (const [a,b] of [['x(x+1)','x^2+x'],['2x','x+x'],['x+1','x+2'],['(x+1)^2','x^2+2x+1']]) {
  t(`is ${a} == ${b}`, ()=>P(a).is(P(b)));
  t(`isSame`, ()=>P(a).isSame?.(P(b)));
  t(`isEqual`, ()=>P(a).isEqual?.(P(b)));
  t(`simplify diff`, ()=>P(`(${a})-(${b})`).simplify().json);
}
t('expand (x+1)^2', ()=>ce.box(['Expand',P('(x+1)^2')]).evaluate().json);
t('simplify sin2+cos2', ()=>P('\\sin^2 x+\\cos^2 x').simplify().json);
// subscript assignment workaround
ce = new ComputeEngine();
t('ce.assign("v_0",3)', ()=>{ ce.assign('v_0', 3); return P('v_0+1').evaluate().json; });
t('ce.assign v_0 quantity', ()=>{ ce.assign('v_1', ce.parse('3\\,\\mathrm{m/s}')); return P('v_1\\cdot 2\\,\\mathrm{s}').evaluate().json; });
ce = new ComputeEngine();
t('assign via box Assign "v_0"', ()=>{ ce.box(['Assign','v_0',3]).evaluate(); return P('v_0+1').evaluate().json; });
t('parse subscript json', ()=>P('v_0+1').json);
t('freeVariables v_0+1', ()=>P('v_0+1').freeVariables);
// engine isolation: two engines independent?
const a = new ComputeEngine(), b = new ComputeEngine();
a.parse('z:=5').evaluate(); t('engine b sees z from a?', ()=>b.parse('z').evaluate().json);
// perf of replay
const t0 = performance.now(); for (let i=0;i<20;i++){ const e=new ComputeEngine(); e.parse('\\rho:=1.2\\,\\mathrm{kg/m^3}').evaluate(); e.parse('p:=\\rho').evaluate(); }
console.log('20 fresh engines + 2 cells ms:', (performance.now()-t0).toFixed(0));
const c = new ComputeEngine(); const t1=performance.now(); for (let i=0;i<200;i++){ c.parse('\\rho_'+i+':=1.2\\,\\mathrm{kg/m^3}'); } console.log('200 parses ms', (performance.now()-t1).toFixed(0));
