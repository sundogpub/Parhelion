// F028 / D020: 4 significant figures; plain iff they fit within 0..4 decimal places, else scientific.
import { formatNumber } from '../normalize.mjs';
const cases = [
  [0.1234, '0.1234'], [0.01234, '1.234\\times10^{-2}'], [0.1, '0.1'], [0.09, '9\\times10^{-2}'],
  [0.099996, '0.1'], [0.0999949, '9.999\\times10^{-2}'], [1.23456, '1.235'], [7, '7'], [3.5, '3.5'],
  [9999, '9999'], [9999.4, '9999'], [9999.5, '1\\times10^{4}'], [10000, '1\\times10^{4}'], [12345, '1.235\\times10^{4}'],
  [101325, '1.013\\times10^{5}'], [6.674e-11, '6.674\\times10^{-11}'], [-0.5, '-0.5'], [-12345, '-1.235\\times10^{4}'],
  [0, '0'], [1177.2, '1177'], [125663.70614359171, '1.257\\times10^{5}'], [Math.PI, '3.142'],
];
let bad = 0;
for (const [x, want] of cases) { const got = formatNumber(x); if (got !== want) bad++; console.log((got === want ? 'ok  ' : 'FAIL'), String(x).padEnd(20), got, got === want ? '' : `(want ${want})`); }
console.log(bad ? `${bad} FAILED` : 'all ok');
