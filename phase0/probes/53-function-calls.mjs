// F035: the raw parse of a call depends on whether the engine knows the name as a function;
// ce.declare locks a name's type, ce.assign does not.
import { ComputeEngine } from '@cortex-js/compute-engine';
const t = (l, f) => { try { const r = f(); console.log(l.padEnd(52), typeof r === 'string' ? r : JSON.stringify(r)); } catch (e) { console.log(l.padEnd(52), 'THROW', e.message.split('\n')[0]); } };
const CASES = ['f(2)', 'f(3)^2', '2\\cdot f(3)', 'f\\left(3\\right)^2', '2\\cdot f\\left(3\\right)', 'f\\left(3\\right)\\left(2\\right)'];
let ce = new ComputeEngine();
console.log('-- raw parse, f unknown');
for (const s of CASES) t(s, () => ce.parse(s, { form: 'raw' }).json);
ce.assign('f', ce.box(['Function', ['Power', 'x', 2], 'x']));
console.log('-- raw parse, after ce.assign(f, Function)');
for (const s of CASES) t(s, () => ce.parse(s, { form: 'raw' }).json);
console.log('-- rebinding');
t('assign f := 3, then f*2', () => { ce.assign('f', 3); return ce.parse('f\\cdot 2').evaluate().json; });
t('assign y := 2, then y := Function, y(4)', () => { ce.assign('y', 2); ce.assign('y', ce.box(['Function', ['Multiply', 2, 't'], 't'])); return ce.parse('y(4)').evaluate().json; });
ce = new ComputeEngine();
t('declare g function, then assign g := 3, g*2', () => { ce.declare('g', 'function'); ce.assign('g', 3); return ce.parse('g\\cdot 2').evaluate().json; });
console.log('-- parameters hide globals');
t('x := 100; h(x) := x+1; h(2)', () => { ce.assign('x', 100); ce.assign('h', ce.box(['Function', ['Add', 'x', 1], 'x'])); return ce.parse('h(2)').evaluate().json; });
