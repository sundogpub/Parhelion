import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateNotebook, type CellResult } from '../src/eval/evaluate.ts';
import { uprightUnits } from '../src/lang/upright.ts';

const run = (...sources: string[]): CellResult[] => evaluateNotebook(sources.map((source, i) => ({ id: `c${i}`, source })));
const last = (r: CellResult[]): CellResult => r[r.length - 1];
const DEMO = ['\\rho\\coloneq1.2\\cdot\\frac{kilogram}{meter^3}', 'g\\coloneq9.81\\cdot\\frac{meter}{second^2}', 'h\\coloneq100\\cdot meter', 'p\\coloneq\\rho\\cdot g\\cdot h'];

test('results show table symbols upright; the PROJECT.md example (D031)', () => {
  assert.equal(last(run(...DEMO, 'p=')).displayLatex, 'p=1177\\cdot \\mathrm{Pa}');
  assert.equal(last(run('a\\coloneq9.81\\cdot\\frac{m}{s^2}', 'a=')).displayLatex, 'a=9.81\\cdot \\frac{\\mathrm{m}}{\\mathrm{s}^{2}}');
});

test('typed unit names are upright in the result view; other names are not', () => {
  assert.equal(last(run('x\\coloneq3\\cdot km', 'x=m')).displayLatex, 'x=3000\\cdot \\mathrm{m}');
  assert.equal(last(run('x\\coloneq3\\cdot meter', 'x\\cdot meter=')).displayLatex, 'x\\cdot \\mathrm{meter}=3\\cdot \\mathrm{m}^{2}');
  const isUnit = (n: string) => n === 'u_m' || n === 'u_km';
  assert.equal(uprightUnits('m\\cdot g_{m}+\\operatorname{km}+\\rho+\\text{m}+x_m', isUnit), '\\mathrm{m}\\cdot g_{m}+\\operatorname{km}+\\rho+\\text{m}+x_m');
  assert.equal(uprightUnits('\\frac{km}{m^2}', isUnit), '\\frac{\\mathrm{km}}{\\mathrm{m}^2}');
});

test('an overridden symbol falls back to the full name below the override', () => {
  assert.equal(last(run('m\\coloneq3', 'L\\coloneq2\\cdot meter', 'L=')).displayLatex, 'L=2\\cdot \\mathrm{meter}');
  assert.equal(last(run('m\\coloneq3', 'm+1=')).displayLatex, 'm+1=4');
});

test('names built on a unit letter are not units: subscripts, labels, Δ names (review #1)', () => {
  const isUnit = (n: string) => ['u_m', 'u_t', 'u_km'].includes(n);
  assert.equal(uprightUnits('m_{\\mathrm{air}}', isUnit), 'm_{\\mathrm{air}}');
  assert.equal(uprightUnits('\\Delta t+\\delta t', isUnit), '\\Delta t+\\delta t');
  assert.equal(uprightUnits('m.air+x.m', isUnit), 'm_{\\mathrm{air}}+x_{\\mathrm{m}}');
  assert.equal(uprightUnits('3\\cdot m+t', isUnit), '3\\cdot \\mathrm{m}+\\mathrm{t}');
});

test('named subscripts are shown as upright labels; decimals are untouched (D009)', () => {
  const none = () => false;
  assert.equal(uprightUnits('v.max\\coloneq1.5\\cdot\\rho.air', none), 'v_{\\mathrm{max}}\\coloneq1.5\\cdot\\rho_{\\mathrm{air}}');
});

test('definitions and expressions get a result view with upright units and labels (D021, D031)', () => {
  const r = run('m.air\\coloneq10\\cdot kg', 'R\\coloneq287\\cdot\\frac{joule}{kilogram\\cdot kelvin}', 'f\\left(x\\right)\\coloneq x\\cdot m', 'm.air+1');
  assert.equal(r[0].displayLatex, 'm_{\\mathrm{air}}\\coloneq10\\cdot \\mathrm{kg}');
  assert.equal(r[1].displayLatex, 'R\\coloneq287\\cdot\\frac{\\mathrm{joule}}{\\mathrm{kilogram}\\cdot \\mathrm{kelvin}}');
  assert.equal(r[2].displayLatex, 'f\\left(x\\right)\\coloneq x\\cdot \\mathrm{m}');
  assert.equal(r[3].displayLatex, 'm_{\\mathrm{air}}+1');
  assert.equal(run('x\\coloneq2y')[0].displayLatex, undefined); // a cell with an error shows its source as typed
});

test('the name a cell defines is drawn as a variable, even where it was a unit until then', () => {
  const r = run('g\\coloneq9.81\\cdot\\frac{m}{s^2}', 'mg\\left(x\\right)\\coloneq x', 'x\\coloneq2\\cdot g');
  assert.equal(r[0].displayLatex, 'g\\coloneq9.81\\cdot\\frac{\\mathrm{m}}{\\mathrm{s}^2}');
  assert.equal(r[1].displayLatex, 'mg\\left(x\\right)\\coloneq x');
  assert.equal(r[2].displayLatex, 'x\\coloneq2\\cdot g');
});

test('a built-in function typed as letters is shown upright, as its command (D005)', () => {
  assert.equal(last(run('exp\\left(3\\right)=')).displayLatex, '\\exp\\left(3\\right)=20.09');
  assert.equal(last(run('sin\\left(3\\right)=')).displayLatex, '\\sin\\left(3\\right)=0.1411');
  assert.equal(last(run('M\\coloneq\\begin{pmatrix}2 & 0\\\\ 0 & 4\\end{pmatrix}', 'det\\left(M\\right)=')).displayLatex, '\\det\\left(M\\right)=8');
  const never = (): boolean => false;
  assert.equal(uprightUnits('2\\cdot ln x', never), '2\\cdot \\ln x');
  assert.equal(uprightUnits('sinx+cost+sin.a', never), 'sinx+cost+sin_{\\mathrm{a}}'); // longer names and labels are not functions
});

test('log is shown as log₁₀ in the result view, so it is not taken for ln', () => {
  assert.equal(last(run('log\\left(10\\right)=')).displayLatex, '\\log_{10}\\left(10\\right)=1');
  assert.equal(last(run('\\log\\left(100\\right)=')).displayLatex, '\\log_{10}\\left(100\\right)=2');
  assert.equal(last(run('\\ln\\left(10\\right)=')).displayLatex, '\\ln\\left(10\\right)=2.303');
  const never = (): boolean => false;
  assert.equal(uprightUnits('\\log x+log y', never), '\\log_{10} x+\\log_{10} y');
  assert.equal(uprightUnits('\\log_{2}x', never), '\\log_{2}x'); // a base already written is kept
});

test('linspace and plot are drawn as operator names (D039)', () => {
  const never = (): boolean => false;
  assert.equal(uprightUnits('2\\cdot linspace\\left(0,1\\right)', never), '2\\cdot \\operatorname{linspace}\\left(0,1\\right)');
  assert.equal(uprightUnits('plot\\left(x,y\\right)', never), '\\operatorname{plot}\\left(x,y\\right)');
});

test('plot keywords are drawn upright, as words, not variables (D039)', () => {
  const never = (): boolean => false;
  assert.equal(uprightUnits('plot\\left(t,y,xlabel=\\text{T},title=\\text{A}\\right)', never),
    '\\operatorname{plot}\\left(t,y,\\mathrm{xlabel}=\\text{T},\\mathrm{title}=\\text{A}\\right)');
  assert.equal(uprightUnits('title+xlabel', never), 'title+xlabel'); // only before "="
});
