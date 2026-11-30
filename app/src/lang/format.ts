// Number display format (D020): 4 significant figures. Plain notation iff those 4 figures fit
// within 0..4 decimal places, i.e. the rounded value's exponent is -1..3 (0.1 ≤ |x| ≤ 9999);
// otherwise scientific, a.bcd × 10^n. Trailing zeros after the decimal point are trimmed.

const SIG = 4;

const trimZeros = (s: string): string => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s);

export function formatNumber(x: number): string {
  if (Number.isNaN(x)) return '\\mathrm{NaN}';
  if (!Number.isFinite(x)) return x < 0 ? '-\\infty' : '\\infty';
  if (x === 0) return '0';
  const sign = x < 0 ? '-' : '';
  const [mant, e] = Math.abs(x).toExponential(SIG - 1).split('e'); // rounding happens here
  const exp = Number(e);
  const digits = mant.replace('.', ''); // exactly SIG digits
  if (exp >= -1 && exp <= SIG - 1) {
    const plain = exp >= 0 ? `${digits.slice(0, exp + 1)}.${digits.slice(exp + 1)}` : `0.${digits}`;
    return sign + trimZeros(plain);
  }
  return `${sign}${trimZeros(mant)}\\times10^{${exp}}`;
}

// A JS number for a numeric MathJSON value, or null if it is not a real number.
function toNumber(j: unknown): number | null {
  if (typeof j === 'number') return j;
  if (j !== null && typeof j === 'object' && 'num' in j) return Number(String((j as { num: unknown }).num).replace(/^\+/, ''));
  if (Array.isArray(j) && j[0] === 'Rational' && typeof j[1] === 'number' && typeof j[2] === 'number') return j[1] / j[2];
  if (j === 'PositiveInfinity') return Infinity;
  if (j === 'NegativeInfinity') return -Infinity;
  if (j === 'NaN') return NaN;
  return null;
}

// Display LaTeX for a finite numeric MathJSON value (real or complex); null otherwise, so that
// NaN and infinities are reported as 'not a number' rather than shown as results.
export function numText(j: unknown): string | null {
  if (Array.isArray(j) && j[0] === 'Complex') {
    const re = toNumber(j[1]);
    const im = toNumber(j[2]);
    if (re === null || im === null || !Number.isFinite(re) || !Number.isFinite(im)) return null;
    const imPart = Math.abs(im) === 1 ? '\\imaginaryI' : `${formatNumber(Math.abs(im))}\\,\\imaginaryI`;
    if (re === 0) return (im < 0 ? '-' : '') + imPart;
    return `${formatNumber(re)}${im < 0 ? '-' : '+'}${imPart}`;
  }
  const x = toNumber(j);
  return x === null || !Number.isFinite(x) ? null : formatNumber(x);
}
