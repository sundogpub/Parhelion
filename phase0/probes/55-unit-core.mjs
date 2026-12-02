// F037: which SI unit symbols the engine accepts inside Quantity, how derived units simplify, a
// customary conversion (psi), and how a micro sign reaches the app's lexer.
import { ComputeEngine } from '@cortex-js/compute-engine';
const ce = new ComputeEngine();
const t = (l, f) => { try { const r = f(); console.log(l.padEnd(44), typeof r === 'string' ? r : JSON.stringify(r)); } catch (e) { console.log(l.padEnd(44), 'THROW', e.message.split('\n')[0]); } };
const q = (sym) => ce.box(['Quantity', 1, sym]).evaluate();
console.log('-- SI symbols inside Quantity (evaluated json; an unknown unit stays as typed or errors)');
for (const s of ['m', 'kg', 's', 'A', 'K', 'mol', 'cd', 'N', 'Pa', 'J', 'W', 'C', 'V', 'Hz', 'Ω', 'Ohm', 'ohm', 'F', 'H', 'T', 'Wb', 'S', 'Bq', 'Gy', 'Sv', 'lm', 'lx', 'rad', 'sr', 'L', 'g', 'eV', 'min', 'h', 'd', 'xyz'])
  t(`Quantity 1 ${s}`, () => q(s).json);
console.log('-- products and quotients');
t('N*m', () => ce.box(['Multiply', ['Quantity', 2, 'N'], ['Quantity', 3, 'm']]).evaluate().json);
t('J/s', () => ce.box(['Divide', ['Quantity', 6, 'J'], ['Quantity', 2, 's']]).evaluate().json);
t('V*A', () => ce.box(['Multiply', ['Quantity', 2, 'V'], ['Quantity', 3, 'A']]).evaluate().json);
t('kg*m/s^2', () => ce.box(['Divide', ['Multiply', ['Quantity', 1, 'kg'], ['Quantity', 1, 'm']], ['Power', ['Quantity', 1, 's'], 2]]).evaluate().json);
t('V/A (ohm?)', () => ce.box(['Divide', ['Quantity', 6, 'V'], ['Quantity', 2, 'A']]).evaluate().json);
t('psi = lbf / in^2 (expect Pa ~6894.757)', () => ce.box(['Divide', ['Quantity', 4.4482216152605, 'N'], ['Quantity', 0.00064516, ['Power', 'm', 2]]]).evaluate().N().json);
t('mixed: m + 1 kg (error expected)', () => ce.box(['Add', ['Quantity', 1, 'm'], ['Quantity', 1, 'kg']]).evaluate().json);
console.log('-- derived units really combine (not just accepted)');
const qq = (a, b, op) => ce.box([op, ['Quantity', 2, a], ['Quantity', 1, b]]).evaluate().json;
t('Wb / m^2 -> T', () => ce.box(['Divide', ['Quantity', 2, 'Wb'], ['Quantity', 1, ['Power', 'm', 2]]]).evaluate().json);
t('C * V -> J', () => qq('C', 'V', 'Multiply'));
t('F * V -> C', () => qq('F', 'V', 'Multiply'));
t('H * A -> Wb', () => qq('H', 'A', 'Multiply'));
t('S * V -> A', () => qq('S', 'V', 'Multiply'));
t('lm / m^2 -> lx', () => ce.box(['Divide', ['Quantity', 2, 'lm'], ['Quantity', 1, ['Power', 'm', 2]]]).evaluate().json);
t('Gy * kg -> J', () => qq('Gy', 'kg', 'Multiply'));
t('Bq * s', () => qq('Bq', 's', 'Multiply'));
t('Hz * s', () => qq('Hz', 's', 'Multiply'));
t('xyz * m (unknown unit)', () => qq('xyz', 'm', 'Multiply'));
t('2 rad + 1', () => ce.box(['Add', ['Quantity', 2, 'rad'], 1]).evaluate().json);
t('ohm * A -> V', () => qq('ohm', 'A', 'Multiply'));
console.log('-- micro sign through the app lexer');
const { lex } = await import('../../app/src/lang/lexer.ts');
t('lex \\mu m', () => lex('\\mu m'));
t('lex µm (U+00B5)', () => lex('µm'));
t('lex μm (U+03BC)', () => lex('μm'));
t('lex um', () => lex('um'));
