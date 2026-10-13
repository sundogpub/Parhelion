import { ComputeEngine } from '@cortex-js/compute-engine';
const ce = new ComputeEngine();
const t = (l,f)=>{ try{const r=f(); console.log(l.padEnd(28), typeof r==='string'?r:JSON.stringify(r));}catch(e){console.log(l.padEnd(28),'THROW',e.message.split('\n')[0]);} };
const cells = [
 String.raw`\rho := 1.2\,\mathrm{kg/m^3}`,
 String.raw`g := 9.81\,\mathrm{m/s^2}`,
 String.raw`h := 100\,\mathrm{m}`,
 String.raw`p := \rho g h`,
 String.raw`p`,
];
for (const s of cells) { console.log('\n#', s);
  const e = ce.parse(s);
  t('json', ()=>e.json);
  t('evaluate().json', ()=>e.evaluate().json);
  t('N().json', ()=>e.N().json);
}
console.log('\n--- after run: symbol state');
for (const n of ['rho','g','h','p']) { t(n+' value', ()=>ce.box(n).evaluate().json); t(n+' latex', ()=>ce.box(n).evaluate().latex); }
const p = ce.parse('p');
console.log('\nQuantity API surface on p.evaluate():');
const r = p.evaluate();
t('operator', ()=>r.operator);
t('keys', ()=>{const o=[];for(const k in r)o.push(k);return o.slice(0,80)});
for (const k of ['unit','dimension','dimensions','quantity','toUnit','convert','isQuantity','valueOf']) t(k, ()=>typeof r[k]==='function'?'fn':r[k]);
