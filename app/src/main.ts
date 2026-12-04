// Entry point: configure MathLive and start the notebook.
import { MathfieldElement } from 'mathlive';
import { NotebookApp } from './ui/app.ts';
import { UnitsDialog } from './ui/units-dialog.ts';
import { ModulesDialog } from './ui/modules-dialog.ts';
import { NO_CHANGES } from './eval/unit-table.ts';
import type { Cell } from './notebook/model.ts';
import { NOTEBOOK_KEYBOARD_LAYOUTS } from './ui/menu.ts';
import { createFileAccess } from './platform/files.ts';
import { localAutosave } from './platform/autosave.ts';
import { ModuleLibrary } from './platform/module-library.ts';
import { APP_VERSION } from './version.ts';
import { resolveLink } from './platform/open-link.ts';
import { HELP_PAGES, helpLink } from './help/pages.ts';

// The build copies MathLive's fonts next to the page (D040), so the app works from any folder on any server.
MathfieldElement.fontsDirectory = new URL('vendor/fonts', document.baseURI).href;
MathfieldElement.soundsDirectory = null;
window.mathVirtualKeyboard.layouts = NOTEBOOK_KEYBOARD_LAYOUTS;

const nextId = (): string => crypto.randomUUID();
const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
for (const id of ['app-version', 'colophon-version']) byId(id).textContent = APP_VERSION; // D040
// Print the notebook as read, not as edited: leaving the cell being edited shows its result view (D021)
// and removes MathLive's focus ring, which no print style can reach.
window.addEventListener('beforeprint', () => (document.activeElement as HTMLElement | null)?.blur());
// ?files=download forces the download fallback (used by the end-to-end tests).
const params = new URLSearchParams(location.search);
const files = createFileAccess(params.get('files') === 'download');
// ?open=<path or URL>: open that notebook (D041).
const openParam = params.get('open');
const link = openParam === null ? null : resolveLink(openParam, new URL(location.href)) ?? 'bad-link';
const cellTypeMenu = byId('cell-type') as HTMLSelectElement;
const browserStorage = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
const library = new ModuleLibrary(browserStorage(), nextId);
const app = new NotebookApp(byId('cells'),
  { fileName: byId('file-name'), status: byId('status'), cellType: cellTypeMenu, insertImage: byId('insert-image') as HTMLButtonElement,
    moduleProblems: byId('module-problems') as HTMLDialogElement, source: byId('source'), linkFailure: byId('link-failure') as HTMLDialogElement,
    restore: byId('restore-original') as HTMLButtonElement },
  { nextId, files, autosave: localAutosave(), library, link });

byId('new').addEventListener('click', () => app.newNotebook());
byId('open').addEventListener('click', () => void app.open());
byId('save').addEventListener('click', () => void app.save());
byId('save-as').addEventListener('click', () => void app.save(true));
byId('save-module').addEventListener('click', () => void app.saveAsModule());
byId('restore-original').addEventListener('click', () => void app.restoreOriginal()); // D042
byId('new-section').addEventListener('click', () => app.insertSection());
byId('insert-image').addEventListener('click', () => app.insertImage());
// Settings › Units… (D031)
const settingsMenu = byId('settings-menu');
const indexOrigin = byId('index-origin');
byId('settings').addEventListener('click', () => {
  indexOrigin.textContent = `Indices start at ${app.indexOrigin}`; // this notebook's setting (D038)
  settingsMenu.hidden = !settingsMenu.hidden;
  helpMenu.hidden = true;
});
indexOrigin.addEventListener('click', () => { settingsMenu.hidden = true; app.toggleIndexOrigin(); });
document.addEventListener('pointerdown', (e) => {
  if (!(e.target as Element).closest('.settings')) settingsMenu.hidden = true;
  if (!(e.target as Element).closest('.help')) helpMenu.hidden = true;
});
// Help (D042): each page opens by its link in a new tab, so the notebook in this tab is never touched.
const helpMenu = byId('help-menu');
HELP_PAGES.forEach((p, i) => {
  if (i > 0 && p.group !== HELP_PAGES[i - 1].group) helpMenu.append(document.createElement('hr'));
  const item = document.createElement('button');
  Object.assign(item, { type: 'button', textContent: p.title });
  item.setAttribute('role', 'menuitem');
  item.dataset.help = p.file;
  item.addEventListener('click', () => { helpMenu.hidden = true; window.open(helpLink(p.file), '_blank'); });
  helpMenu.append(item);
});
byId('help').addEventListener('click', () => { helpMenu.hidden = !helpMenu.hidden; settingsMenu.hidden = true; });
const unitsDialog = new UnitsDialog(byId('units') as HTMLDialogElement,
  { nextId, changes: () => app.unitChanges, apply: (c) => app.setUnits(c), layers: () => app.moduleLayers() });
byId('open-units').addEventListener('click', () => { settingsMenu.hidden = true; unitsDialog.open(); });
// Settings › Modules… (D033)
const modulesDialog = new ModulesDialog(byId('modules') as HTMLDialogElement, {
  nextId, library, files, refs: () => app.moduleRefs, setRefs: (r) => app.setModules(r), environment: () => app.environment(),
});
byId('use-module').addEventListener('click', () => modulesDialog.open());
byId('open-modules').addEventListener('click', () => { settingsMenu.hidden = true; modulesDialog.open(); });
cellTypeMenu.addEventListener('change', () => app.setCurrentType(cellTypeMenu.value as 'math' | 'raw' | 'markdown'));

document.getElementById('add-cell')?.addEventListener('click', () => app.appendCell());

// For end-to-end tests only.
Object.assign(window, {
  __notebook: () => app.notebook,
  __units: () => app.unitChanges ?? NO_CHANGES,
  __modules: () => app.moduleRefs.map((r) => ({ name: r.embedded.name, version: r.embedded.version, url: r.url })),
  __library: () => library.list().map((m) => ({ name: m.name, version: m.version })),
  __reopen: () => app.load(app.notebook, null), // as if the same file were opened again (same cell ids)
  // A string is a math cell's source; { section } is a section break with that title; { raw } and
  // { markdown, attachments? } are text cells.
  __load: (list: (string | { section: string } | { raw: string } | { markdown: string; attachments?: Record<string, string> })[]) =>
    app.load({ cells: list.map((c): Cell => {
      const id = nextId();
      if (typeof c === 'string') return { id, source: c };
      if ('section' in c) return { id, source: c.section, type: 'section' };
      if ('raw' in c) return { id, source: c.raw, type: 'raw' };
      return c.attachments ? { id, source: c.markdown, type: 'markdown', attachments: c.attachments } : { id, source: c.markdown, type: 'markdown' };
    }) }, null),
});
