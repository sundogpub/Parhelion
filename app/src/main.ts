// Entry point: configure MathLive and start the notebook.
import { MathfieldElement } from 'mathlive';
import { NotebookApp } from './ui/app.ts';
import { NOTEBOOK_KEYBOARD_LAYOUTS } from './ui/menu.ts';

MathfieldElement.fontsDirectory = '/node_modules/mathlive/fonts';
MathfieldElement.soundsDirectory = null;
window.mathVirtualKeyboard.layouts = NOTEBOOK_KEYBOARD_LAYOUTS;

const nextId = (): string => crypto.randomUUID();
const app = new NotebookApp(document.getElementById('cells') as HTMLElement, { nextId });

document.getElementById('add-cell')?.addEventListener('click', () => app.appendCell());

// For end-to-end tests only.
Object.assign(window, {
  __notebook: () => app.notebook,
  __load: (sources: string[]) => app.load({ cells: sources.map((source) => ({ id: nextId(), source })) }, null),
});
