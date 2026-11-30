// Phase 0 DISPOSABLE sandbox: several MathLive fields -> LaTeX source -> replay().
import { MathfieldElement } from 'mathlive';
import { ComputeEngine } from '@cortex-js/compute-engine';
MathfieldElement.fontsDirectory = '/node_modules/mathlive/fonts';
MathfieldElement.soundsDirectory = null;
MathfieldElement.computeEngine = new ComputeEngine();
import { replay, dimString } from '../replay.mjs';
import { withGreek } from '../greek-keys.mjs';

const DEMO = [
  String.raw`\rho\coloneq1.2\cdot\frac{kilogram}{meter^3}`,
  String.raw`g\coloneq9.81\cdot\frac{meter}{second^2}`,
  String.raw`h\coloneq100\cdot meter`,
  String.raw`p\coloneq\rho\cdot g\cdot h`,
  String.raw`p=`,
];
// Mathcad-style entry (FINDINGS F010-F017): ':' is assignment, '*' is explicit multiply,
// and NO word shortcuts (they fire mid-identifier: second -> \sec ond).
const SHORTCUTS = { ':': '\\coloneq', '*': '\\cdot', sqrt: '\\sqrt{#?}' };
let nextId = 1;
const host = document.getElementById('cells');
const cells = () => [...host.querySelectorAll('.cell')];
// The cell's TRUE source lives in el.dataset.src and is the ONLY content of the editable field.
// D021: an unfocused "x=" cell shows "x=<value>" in a separate read-only view that stands in for
// the field, so MathLive's undo history and input events never see the result (F030).
const model = () => ({ version: 0, cells: cells().map((el) => ({ id: el.dataset.id, source: el.dataset.src })) });

function addCell(source = '', after = null) {
  const el = document.createElement('div');
  el.className = 'cell';
  el.dataset.id = 'c' + nextId++;
  el.dataset.src = source;
  el.innerHTML = `<span>[${nextId - 1}]</span><div class="slot"><math-field class="edit"></math-field><math-field class="view" read-only tabindex="-1"></math-field></div><div class="out"></div>`;
  const mf = el.querySelector('math-field.edit');
  const view = el.querySelector('math-field.view');
  mf.value = source;
  mf.addEventListener('input', () => { el.dataset.src = mf.value; rerun(); });
  // focus (click on the view, Tab, or Enter from the cell above) shows the editable source
  mf.addEventListener('focusin', () => el.querySelector('.slot').classList.remove('showing-view'));
  view.addEventListener('pointerdown', (e) => { e.preventDefault(); mf.focus(); mf.position = mf.lastOffset; });
  // x.abs is typed raw (MathLive drops \mathrm on typed subscripts); on blur rewrite the source to x_{\mathrm{abs}}
  mf.addEventListener('focusout', () => {
    const rewritten = mf.value.replace(/(\\?[A-Za-z][A-Za-z0-9]*)\.([A-Za-z][A-Za-z0-9]*)/g, (_, b, n) => `${b}_{\\mathrm{${n}}}`);
    if (rewritten !== mf.value) mf.value = rewritten; // a real source edit, so it may stay in undo history
    el.dataset.src = rewritten;
    rerun();
  });
  if (after) after.after(el); else host.append(el);
  // Enter ends the cell: add a new cell below and move into it (capture phase, before MathLive's own handling)
  mf.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    e.preventDefault(); e.stopPropagation();
    const next = addCell('', el);
    rerun();
    next.querySelector('math-field').focus();
  }, true);
  mf.inlineShortcuts = SHORTCUTS; // only settable once mounted
  const g = withGreek(mf.keybindings);
  g.bindings.push({ key: 'ctrl+[Equal]', command: ['insert', '\\mathrel{\\mathbf{=}}'] }); // comparison (bold) =
  mf.keybindings = g.bindings; mf.__dropped = g.dropped.map((b) => b.key);
  return el;
}
function rerun() {
  const res = replay(model(), { mathcad: true });
  cells().forEach((el, i) => {
    const r = res[i];
    const mf = el.querySelector('math-field.edit');
    const view = el.querySelector('math-field.view');
    const focused = mf.matches(':focus-within') || document.activeElement === mf;
    // the editable field is never written here; only the read-only view gets the result
    if (r.displayLatex && view.value !== r.displayLatex) view.value = r.displayLatex;
    el.querySelector('.slot').classList.toggle('showing-view', !focused && !!r.displayLatex);
    const o = el.querySelector('.out');
    o.className = 'out' + (r.error || r.diagnostics.length ? ' err' : '');
    o.textContent = r.error ? 'ERR ' + r.error :
      `${r.kind} ${r.defines.join(',')}\n${JSON.stringify(r.result)}\n${r.resultLatex ?? ''}${r.dimensionText ? '\ndim: ' + r.dimensionText : ''}${r.diagnostics.length ? '\n' + JSON.stringify(r.diagnostics) : ''}`;
  });
  window.__last = res;
}
function load(nb) { host.innerHTML = ''; nb.cells.forEach((c) => addCell(c.source)); rerun(); }

document.getElementById('add').onclick = () => { addCell(); rerun(); };
document.getElementById('save').onclick = () => { document.getElementById('ser').textContent = JSON.stringify(model(), null, 1); };
document.getElementById('load').onclick = () => load(JSON.parse(document.getElementById('ser').textContent));
document.getElementById('reset').onclick = () => load({ cells: DEMO.map((source) => ({ source })) });
window.__sandbox = { model, load, rerun, replay, dimString };
load({ cells: DEMO.map((source) => ({ source })) });
