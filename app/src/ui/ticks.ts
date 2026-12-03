// Axis ticks for plots (D039): round steps of 1, 2 or 5 × 10ⁿ, about six per axis.

const round = (x: number): number => Number(x.toPrecision(12)); // 0.1 + 0.2 -> 0.3

export function niceTicks(a: number, b: number, target = 6): { lo: number; hi: number; step: number; ticks: number[] } {
  let min = Math.min(a, b);
  let max = Math.max(a, b);
  if (min === max) { // one value: a range around it
    const half = min === 0 ? 1 : Math.abs(min) * 0.2;
    min -= half;
    max += half;
  }
  const raw = (max - min) / target;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = round((norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag);
  const lo = round(Math.floor(min / step + 1e-9) * step);
  const hi = round(Math.ceil(max / step - 1e-9) * step);
  const ticks: number[] = [];
  for (let i = 0; lo + i * step <= hi + step * 1e-9; i++) ticks.push(round(lo + i * step));
  return { lo, hi, step, ticks };
}

const SUPERSCRIPT: Readonly<Record<string, string>> = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };

// A tick label as plain text, in the spirit of D020: 4 significant figures, a true minus sign, and
// scientific notation (2×10⁶) outside 0.0001 to 99999.
export function tickText(v: number): string {
  if (v === 0) return '0';
  const abs = Math.abs(v);
  let text: string;
  if (abs >= 1e-4 && abs < 1e5) text = String(Number(v.toPrecision(4)));
  else {
    const [m, e] = v.toExponential(3).split('e');
    text = `${Number(m)}×10${String(Number(e)).split('').map((c) => SUPERSCRIPT[c]).join('')}`;
  }
  return text.replace('-', '−');
}
