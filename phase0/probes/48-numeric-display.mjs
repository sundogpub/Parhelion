// F027 / D019: '=' display cells always show a number.
import { replay } from '../replay.mjs';
const src = [
  'x\\coloneq\\pi', 'x=',
  '2\\cdot\\exponentialE=',
  '\\frac{1}{3}=', '\\sqrt{2}=', '\\sin\\left(\\frac{\\pi}{6}\\right)=',
  'r\\coloneq2\\cdot meter', '\\pi\\cdot r^2=', 'A\\coloneq\\pi\\cdot r^2', 'A=', 'A=centimeter^2',
  '\\exponentialE\\cdot meter=', '\\imaginaryI^2=', '\\sqrt{-4}=', '\\exponentialE^{\\imaginaryI\\cdot\\pi}=',
  'n\\coloneq7', 'n=', 'n/2=',
];
for (const c of replay({ cells: src.map((source, i) => ({ id: 'c' + i, source })) }, { mathcad: true }))
  console.log(c.source.padEnd(42), c.kind.padEnd(10), (c.display ?? '').padEnd(40), c.err ?? '', JSON.stringify(c.result));
