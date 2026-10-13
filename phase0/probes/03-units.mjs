import { ComputeEngine } from '@cortex-js/compute-engine';
const ce = new ComputeEngine();
const t = (l,f)=>{ try{const r=f(); console.log(l.padEnd(44), typeof r==='string'?r:JSON.stringify(r));}catch(e){console.log(l.padEnd(44),'THROW',e.message.split('\n')[0]);} };
const ev = (j)=>ce.box(j).evaluate().json;
t('UnitDimension(Pa)', ()=>ev(['UnitDimension',['Quantity',1,'Pa']]));
t('UnitDimension(rho)', ()=>ev(['UnitDimension',['Quantity',1.2,['Divide','kg',['Power','m',3]]]]));
t('UnitDimension(m/s^2)', ()=>ev(['UnitDimension',['Quantity',9.81,['Divide','m',['Power','s',2]]]]));
t('UnitDimension(J)', ()=>ev(['UnitDimension',['Quantity',1,'J']]));
t('UnitDimension(bare unit Pa)', ()=>ev(['UnitDimension','Pa']));
t('UnitConvert 1 km->m', ()=>ev(['UnitConvert',['Quantity',1,'km'],'m']));
t('UnitConvert 1177.2 Pa->kPa', ()=>ev(['UnitConvert',['Quantity',1177.2,'Pa'],'kPa']));
t('UnitConvert 1 atm->Pa', ()=>ev(['UnitConvert',['Quantity',1,'atm'],'Pa']));
t('UnitConvert 1 ft->m', ()=>ev(['UnitConvert',['Quantity',1,'ft'],'m']));
t('UnitConvert m -> s (bad)', ()=>ev(['UnitConvert',['Quantity',1,'m'],'s']));
t('IsCompatibleUnit m, ft', ()=>ev(['IsCompatibleUnit','m','ft']));
t('IsCompatibleUnit m, s', ()=>ev(['IsCompatibleUnit','m','s']));
t('3m + 2ft', ()=>ev(['Add',['Quantity',3,'m'],['Quantity',2,'ft']]));
t('3m + 2s (bad)', ()=>ev(['Add',['Quantity',3,'m'],['Quantity',2,'s']]));
t('3m + 2 (bare)', ()=>ev(['Add',['Quantity',3,'m'],2]));
t('3m * 2s', ()=>ev(['Multiply',['Quantity',3,'m'],['Quantity',2,'s']]));
t('6m / 2s', ()=>ev(['Divide',['Quantity',6,'m'],['Quantity',2,'s']]));
t('(3m)^2', ()=>ev(['Power',['Quantity',3,'m'],2]));
t('sqrt(9 m^2)', ()=>ev(['Sqrt',['Quantity',9,['Power','m',2]]]));
t('sin(3 m) (bad)', ()=>ev(['Sin',['Quantity',3,'m']]));
t('m/m dimensionless', ()=>ev(['Divide',['Quantity',6,'m'],['Quantity',2,'m']]));
t('F=ma: 2kg*3m/s^2', ()=>ev(['Multiply',['Quantity',2,'kg'],['Quantity',3,['Divide','m',['Power','s',2]]]]));
// the PROJECT.md bad example
const rho=['Quantity',1000,['Divide','kg',['Power','m',3]]], g=['Quantity',9.81,['Divide','m',['Power','s',2]]], h=['Quantity',100,'m'];
t('rho*g/h', ()=>ev(['Divide',['Multiply',rho,g],h]));
t('UnitDimension(rho*g/h)', ()=>ev(['UnitDimension',['Divide',['Multiply',rho,g],h]]));
t('rho*g*h', ()=>ev(['Multiply',rho,g,h]));
t('UnitDimension(rho*g*h)', ()=>ev(['UnitDimension',['Multiply',rho,g,h]]));
// parse paths
for (const s of [String.raw`3\,\mathrm{m}+2\,\mathrm{ft}`, String.raw`3\,\mathrm{m}+2\,\mathrm{s}`, String.raw`3\,\mathrm{m}+2`, String.raw`3\,\mathrm{kg}\cdot 2\,\frac{\mathrm{m}}{\mathrm{s}^2}`, String.raw`3\,\mathrm{m}\cdot 2\,\mathrm{m}`, String.raw`5\,\mathrm{m}/(2\,\mathrm{s})`, String.raw`\mathrm{m}`, String.raw`1\,\mathrm{N}`, String.raw`1\,\mu\mathrm{m}`, String.raw`1\,\mathrm{\mu m}`, String.raw`25\,^\circ\mathrm{C}`, String.raw`10\,\mathrm{km/h}`]) {
  console.log('\n#', s);
  t(' parsed', ()=>ce.parse(s).json);
  t(' evaluated', ()=>ce.parse(s).evaluate().json);
}
