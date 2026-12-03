// A plot cell's chart as plain data for the view (D039): SI magnitudes, labels and legend entries.
import { CellError } from '../lang/errors.ts';
import type { Val } from './arrays.ts';
import { dimText } from './units.ts';
import type { PlotKeyword } from '../lang/cell.ts';

export type Label = { text: string } | { latex: string; unit?: string }; // a keyword's text, or typed LaTeX and its unit

export interface PlotData {
  x: number[];               // SI magnitudes
  ys: number[][];            // one array per curve, as long as x
  xLabel: Label;
  yLabel: Label;
  title?: string;
  curves: string[];          // LaTeX of each y argument as typed, for the legend
}

// The LaTeX of an argument as a student would write it in a message: linspace(0,1,4), ln(x), v0.
export function plainLatex(latex: string): string {
  return latex.replace(/\\left|\\right/g, '').replace(/\\cdot\s*/g, '·').replace(/\\operatorname\{([^}]*)\}/g, '$1')
    .replace(/\\([A-Za-z]+)\s*/g, '$1').replace(/\s+/g, '');
}

// values: each positional argument's value (x first); typed: their LaTeX as typed; shown: as the view draws it.
export function plotData(values: Val[], typed: string[], shown: string[], keywords: Partial<Record<PlotKeyword, string>>,
                         names?: ReadonlyMap<string, string>): PlotData {
  const fail = (message: string): CellError => new CellError('plot-curve', message);
  const vectors = values.map((v, i) => {
    if (v.kind === 'scalar') throw fail(`the arguments of plot must be vectors; ${plainLatex(typed[i])} is a number`);
    if (v.rows > 1 && v.cols > 1) throw fail(`the arguments of plot must be vectors; ${plainLatex(typed[i])} is a matrix`);
    return v;
  });
  const [x, ...ys] = vectors;
  const n = x.data.length;
  ys.forEach((y, i) => {
    if (y.data.length !== n) throw fail(`${plainLatex(typed[0])} has ${n} values but ${plainLatex(typed[i + 1])} has ${y.data.length}`);
  });
  if (n < 2) throw fail('a plot needs at least 2 points');
  const unitOf = (v: Val): string | undefined => { const u = dimText(v.dim, names); return u === 'no unit' ? undefined : u; };
  const other = ys.find((y) => !y.dim.every((e, i) => e === ys[0].dim[i]));
  if (other) throw fail(`the curves of a plot must have the same units; here they are in ${dimText(ys[0].dim, names)} and ${dimText(other.dim, names)}`);
  ys.forEach((y, i) => {
    if (!y.data.some((v, k) => Number.isFinite(v) && Number.isFinite(x.data[k])))
      throw fail(`${plainLatex(typed[i + 1])} has no values that can be plotted`);
  });
  const label = (latex: string, unit: string | undefined): Label => (unit === undefined ? { latex } : { latex, unit });
  return {
    x: x.data,
    ys: ys.map((y) => y.data),
    xLabel: keywords.xlabel !== undefined ? { text: keywords.xlabel } : label(shown[0], unitOf(x)),
    yLabel: keywords.ylabel !== undefined ? { text: keywords.ylabel } : label(ys.length === 1 ? shown[1] : '', unitOf(ys[0])),
    ...(keywords.title !== undefined ? { title: keywords.title } : {}),
    curves: shown.slice(1),
  };
}
