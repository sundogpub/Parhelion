// F036: student names marked with "u_" (D028) parse back as single symbols in every position, and
// never collide with engine names (functions, constants, F024 keywords).
import { ComputeEngine } from '@cortex-js/compute-engine';
const ce = new ComputeEngine();
const t = (l, f) => { try { const r = f(); console.log(l.padEnd(56), typeof r === 'string' ? r : JSON.stringify(r)); } catch (e) { console.log(l.padEnd(56), 'THROW', e.message.split('\n')[0]); } };
const op = (n) => `\\operatorname{${n}}`;
console.log('-- unmarked: collisions (F024, F035, Phase 1c review)');
for (const n of ['lb', 'mod', 'Pi', 'e']) t(`raw ${op(n)}`, () => ce.parse(op(n), { form: 'raw' }).json);
console.log('-- marked: one symbol each');
for (const n of ['u_x', 'u_e', 'u_i', 'u_lb', 'u_mod', 'u_and', 'u_Pi', 'u_N', 'u_Power', 'u_x_abs', 'u_x_1', 'u_meter', 'u_u_x'])
  t(`raw ${op(n)}`, () => ce.parse(op(n), { form: 'raw' }).json);
console.log('-- marked names in expressions');
t('2·u_x^2 / u_y', () => ce.parse(`\\frac{2\\cdot ${op('u_x')}^2}{${op('u_y')}}`, { form: 'raw' }).json);
t('implied product 2u_x still visible', () => ce.parse(`2${op('u_x')}`, { form: 'raw' }).json);
t('assign u_Power := Function, then 2^3', () => { ce.assign('u_Power', ce.box(['Function', ['Multiply', 'a', 'b'], 'a', 'b'])); return [ce.parse('2^3').evaluate().json, ce.parse(`${op('u_Power')}\\left(2,3\\right)`).evaluate().json]; });
t('assign u_e := 3; e constant unchanged', () => { ce.assign('u_e', 3); return [ce.parse(op('u_e')).evaluate().json, ce.parse('\\exponentialE').N().re]; });
