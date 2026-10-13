import { replay } from '../replay.mjs';
const nb = { version: 0, cells: [
 { id:'c1', source:String.raw`\rho := 1.2\,\mathrm{kg/m^3}` },
 { id:'c2', source:String.raw`g := 9.81\,\mathrm{m/s^2}` },
 { id:'c3', source:String.raw`h := 100\,\mathrm{m}` },
 { id:'c4', source:String.raw`p := \rho g h` },
 { id:'c5', source:String.raw`p` },
]};
const brief = (r)=>r.map(c=>({id:c.id,kind:c.kind,defines:c.defines,refs:c.references,undef:c.undefinedRefs,result:JSON.stringify(c.result),latex:c.resultLatex,dim:c.dimensionText,err:c.error}));
console.log('--- first run'); console.table(brief(replay(nb)));
// edit upstream
const nb2 = structuredClone(nb); nb2.cells[0].source = String.raw`\rho := 1000\,\mathrm{kg/m^3}`;
console.log('--- after editing rho'); console.table(brief(replay(nb2)));
// serialization round trip
const restored = JSON.parse(JSON.stringify(nb2));
const a = JSON.stringify(replay(nb2)), b = JSON.stringify(replay(restored));
console.log('round-trip identical:', a===b);
// forward ref / undefined / dimension error
const nb3 = { cells: [
 { id:'a', source:String.raw`q := \rho h` },
 { id:'b', source:String.raw`\rho := 1000\,\mathrm{kg/m^3}` },
 { id:'c', source:String.raw`h := 100\,\mathrm{m}` },
 { id:'d', source:String.raw`bad := \rho g / h` },
 { id:'e', source:String.raw`g := 9.81\,\mathrm{m/s^2}` },
 { id:'f', source:String.raw`bad2 := \rho g / h` },
 { id:'g', source:String.raw`s := h + g` },
 { id:'h', source:String.raw`t := h + 2` },
 { id:'i', source:String.raw`h := 5\,\mathrm{m}` },
 { id:'j', source:String.raw`h` },
 { id:'k', source:String.raw`\sin(h)` },
]};
console.log('--- edge cases'); console.table(brief(replay(nb3)));
