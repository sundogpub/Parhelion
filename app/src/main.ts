// Entry point: configure MathLive and start the notebook.
import { MathfieldElement } from 'mathlive';
import { NotebookApp } from './ui/app.ts';
import type { Cell } from './notebook/model.ts';
import { NOTEBOOK_KEYBOARD_LAYOUTS } from './ui/menu.ts';
import { createFileAccess } from './platform/files.ts';
import { localAutosave } from './platform/autosave.ts';

MathfieldElement.fontsDirectory = '/node_modules/mathlive/fonts';
MathfieldElement.soundsDirectory = null;
window.mathVirtualKeyboard.layouts = NOTEBOOK_KEYBOARD_LAYOUTS;

const nextId = (): string => crypto.randomUUID();
const byId = (id: string): HTMLElement => document.getElementById(id) as HTMLElement;
// ?files=download forces the download fallback (used by the end-to-end tests).
const files = createFileAccess(new URLSearchParams(location.search).get('files') === 'download');
const cellTypeMenu = byId('cell-type') as HTMLSelectElement;
const app = new NotebookApp(byId('cells'),
  { fileName: byId('file-name'), status: byId('status'), cellType: cellTypeMenu, insertImage: byId('insert-image') as HTMLButtonElement },
  { nextId, files, autosave: localAutosave() });

byId('new').addEventListener('click', () => app.newNotebook());
byId('open').addEventListener('click', () => void app.open());
byId('save').addEventListener('click', () => void app.save());
byId('save-as').addEventListener('click', () => void app.save(true));
byId('new-section').addEventListener('click', () => app.insertSection());
byId('insert-image').addEventListener('click', () => app.insertImage());
cellTypeMenu.addEventListener('change', () => app.setCurrentType(cellTypeMenu.value as 'math' | 'raw' | 'markdown'));

document.getElementById('add-cell')?.addEventListener('click', () => app.appendCell());

// For end-to-end tests only.
Object.assign(window, {
  __notebook: () => app.notebook,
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
