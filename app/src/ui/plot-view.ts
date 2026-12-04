// Draws a plot cell's chart (D039): an SVG of the axes and curves, with HTML around it for the title,
// the axis labels and the legend, so typed expressions can be drawn as math by MathLive.
import { convertLatexToMarkup } from 'mathlive';
import { SAFE_MACROS } from '../notebook/safe-latex.ts';
import type { PlotData, Label } from '../eval/plot.ts';
import { niceTicks, tickText } from './ticks.ts';

const SVG = 'http://www.w3.org/2000/svg';
// Curve k: colour token --curve-k and a dash pattern, so curves differ without colour too (print, CVD).
const DASHES = ['', '7 4', '2 3', '9 3 2 3', '1 4', '12 4'];
const PAD = { left: 54, right: 10, top: 9, bottom: 26 }; // room for tick labels (12.5px) inside the SVG

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

function div(className: string): HTMLDivElement {
  const el = document.createElement('div');
  el.className = className;
  return el;
}

// A label: a keyword's text as typed, or the typed expression drawn as math with its unit in parentheses.
// The content sits in an inner span laid out horizontally; the y-label rotates that span as a whole, because
// MathLive's markup does not lay out in a vertical writing mode and its unit text then overlapped it (F044).
function labelElement(label: Label, className: string): HTMLElement | null {
  const el = div(className);
  const inner = document.createElement('span');
  el.append(inner);
  if ('text' in label) { inner.textContent = label.text; return el; }
  if (label.latex === '' && label.unit === undefined) return null;
  if (label.latex !== '') inner.innerHTML = convertLatexToMarkup(label.latex, { macros: SAFE_MACROS });
  if (label.unit !== undefined) inner.append(`${label.latex === '' ? '' : ' '}(${label.unit})`);
  return el;
}

// Consecutive points where both coordinates are finite; a NaN point ends a run (D039).
function runs(x: number[], y: number[]): [number, number][][] {
  const out: [number, number][][] = [];
  let current: [number, number][] = [];
  for (let k = 0; k < x.length; k++) {
    if (Number.isFinite(x[k]) && Number.isFinite(y[k])) current.push([x[k], y[k]]);
    else if (current.length) { out.push(current); current = []; }
  }
  if (current.length) out.push(current);
  return out;
}

export function renderPlot(plot: PlotData, width: number): HTMLElement {
  const chart = div('chart');
  if (plot.title !== undefined) { const t = div('title'); t.textContent = plot.title; chart.append(t); }
  const body = div('body');
  const yLabel = labelElement(plot.yLabel, 'y-label');
  if (yLabel) body.append(yLabel);
  // Three quarters of the cell's width, scaled with the text (D043); the height in proportion.
  const w = Math.max(180, Math.round(width * 0.75) - (yLabel ? 30 : 0));
  const h = Math.round(Math.min(315, Math.max(165, width * 0.45)));

  const finite = (v: number): boolean => Number.isFinite(v);
  const xs = plot.x.filter(finite);
  const ys = plot.ys.flatMap((y) => y.filter((v, k) => finite(v) && finite(plot.x[k])));
  const tx = niceTicks(Math.min(...xs), Math.max(...xs));
  const ty = niceTicks(Math.min(...ys), Math.max(...ys));
  const left = PAD.left, right = w - PAD.right, top = PAD.top, bottom = h - PAD.bottom;
  const sx = (v: number): number => left + ((v - tx.lo) / (tx.hi - tx.lo)) * (right - left);
  const sy = (v: number): number => bottom - ((v - ty.lo) / (ty.hi - ty.lo)) * (bottom - top);

  const root = svg('svg', { width: w, height: h, viewBox: `0 0 ${w} ${h}`, role: 'img' });
  for (const v of ty.ticks) {
    root.append(svg('line', { class: 'grid', x1: left, x2: right, y1: sy(v), y2: sy(v) }));
    const t = svg('text', { class: 'tick', x: left - 6, y: sy(v), 'text-anchor': 'end', 'dominant-baseline': 'middle' });
    t.textContent = tickText(v);
    root.append(t);
  }
  for (const v of tx.ticks) {
    const t = svg('text', { class: 'tick', x: sx(v), y: bottom + 17, 'text-anchor': 'middle' });
    t.textContent = tickText(v);
    root.append(t);
  }
  root.append(svg('line', { class: 'axis', x1: left, x2: right, y1: bottom, y2: bottom }),
              svg('line', { class: 'axis', x1: left, x2: left, y1: top, y2: bottom }));
  plot.ys.forEach((y, i) => {
    for (const run of runs(plot.x, y)) {
      root.append(svg('polyline', { class: `curve curve-${(i % 6) + 1}`, 'stroke-dasharray': DASHES[i % 6],
        points: run.map(([a, b]) => `${sx(a).toFixed(1)},${sy(b).toFixed(1)}`).join(' ') }));
    }
  });
  body.append(root);
  chart.append(body);
  const xLabel = labelElement(plot.xLabel, 'x-label');
  if (xLabel) chart.append(xLabel);

  if (plot.ys.length > 1) { // a legend for two or more curves; one curve is named by the y label
    const legend = div('legend');
    plot.curves.forEach((latex, i) => {
      const entry = div('entry');
      const sample = svg('svg', { width: 28, height: 10 });
      sample.append(svg('line', { class: `curve curve-${(i % 6) + 1}`, x1: 1, x2: 27, y1: 5, y2: 5, 'stroke-dasharray': DASHES[i % 6] }));
      const name = document.createElement('span');
      name.innerHTML = convertLatexToMarkup(latex, { macros: SAFE_MACROS });
      entry.append(sample, name);
      legend.append(entry);
    });
    chart.append(legend);
  }
  return chart;
}
