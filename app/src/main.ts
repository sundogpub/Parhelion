// Entry point: configure MathLive and start the notebook.
import { MathfieldElement } from 'mathlive';
import { NotebookApp } from './ui/app.ts';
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
const app = new NotebookApp(byId('cells'), { fileName: byId('file-name'), status: byId('status') },
  { nextId, files, autosave: localAutosave() });

byId('new').addEventListener('click', () => app.newNotebook());
byId('open').addEventListener('click', () => void app.open());
byId('save').addEventListener('click', () => void app.save());
byId('save-as').addEventListener('click', () => void app.save(true));

document.getElementById('add-cell')?.addEventListener('click', () => app.appendCell());

// For end-to-end tests only.
Object.assign(window, {
  __notebook: () => app.notebook,
  __load: (sources: string[]) => app.load({ cells: sources.map((source) => ({ id: nextId(), source })) }, null),
});
