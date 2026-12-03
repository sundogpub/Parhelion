// The Modules dialog (D033), opened from Use module… on the toolbar or Settings › Modules…. Two parts: the modules this notebook uses, in
// order (later ones win), each with its version, where it comes from and any problems; and the modules
// installed in this browser's library. Every change is applied to the notebook at once.
import type { IdFactory, ModuleFile, ModuleRef } from '../notebook/model.ts';
import type { Environment } from '../eval/evaluate.ts';
import { parseModuleFile, sameContents } from '../notebook/module-file.ts';
import type { ModuleLibrary } from '../platform/module-library.ts';
import type { FileAccess } from '../platform/files.ts';

export interface ModulesDialogOptions {
  nextId: IdFactory;
  library: ModuleLibrary;
  files: FileAccess;
  refs(): readonly ModuleRef[];
  setRefs(refs: readonly ModuleRef[]): void;
  environment(): Environment;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const button = (text: string, cls: string, title: string | undefined, onClick: () => void): HTMLButtonElement => {
  const b = el('button', cls, text);
  b.type = 'button';
  if (title) b.title = title;
  b.addEventListener('click', onClick);
  return b;
};

export function dialogHeader(dialog: HTMLDialogElement, title: string): HTMLElement {
  const h = el('header');
  h.append(el('h2', undefined, title), button('✕', 'close', 'Close', () => dialog.close()));
  return h;
}

// A short dialog listing problems under a heading (Save as module… refused).
export function showProblems(dialog: HTMLDialogElement, heading: string, problems: readonly string[]): void {
  const list = el('ul');
  for (const p of problems) list.append(el('li', undefined, p));
  dialog.replaceChildren(dialogHeader(dialog, heading), list);
  dialog.showModal();
}

// Ask for a module's name (Save as module…). This is a box in the page, not window.prompt: Chrome lets a
// page open its save picker only shortly after a click, so the picker must follow the Save click here, not
// the toolbar click that came before the student typed the name. check returns why a name is refused.
export function askModuleName(dialog: HTMLDialogElement, suggested: string, check: (name: string) => string | null,
                              save: (name: string) => void): void {
  const form = el('form');
  const input = el('input', 'module-name');
  input.value = suggested;
  input.setAttribute('aria-label', 'Module name');
  const problem = el('p', 'name-problem');
  const ok = el('button', undefined, 'Save');
  ok.type = 'submit';
  form.append(el('label', undefined, 'Module name (letters, digits and -):'), input, problem, ok);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = input.value.trim();
    const why = check(name);
    if (why) { problem.textContent = why; input.focus(); return; }
    dialog.close();
    save(name); // still inside the click or Enter, so the save picker may open
  });
  dialog.replaceChildren(dialogHeader(dialog, 'Save as module'), form);
  dialog.showModal();
  input.select();
}

export class ModulesDialog {
  private readonly dialog: HTMLDialogElement;
  private readonly opts: ModulesDialogOptions;
  private message = '';
  private choosing = false; // the list of installed modules to add is showing

  constructor(dialog: HTMLDialogElement, opts: ModulesDialogOptions) {
    this.dialog = dialog;
    this.opts = opts;
    dialog.addEventListener('close', () => { this.dialog.replaceChildren(); this.message = ''; this.choosing = false; });
  }

  open(): void {
    this.render();
    this.dialog.showModal();
  }

  private say(text: string): void {
    this.message = text;
    this.render();
  }

  // Where the copy in use comes from: its URL, the installed copy (the same one), or only the notebook.
  private source(ref: ModuleRef): string {
    if (ref.url !== undefined) return 'from URL';
    const installed = this.opts.library.get(ref.embedded.name);
    return installed && sameContents(installed, ref.embedded) ? 'installed' : 'embedded';
  }

  private render(): void {
    const refs = this.opts.refs();
    const reports = this.opts.environment().reports;
    const uses = el('section', 'part');
    uses.append(el('h3', undefined, 'This notebook uses'));
    if (!refs.length) uses.append(el('p', 'empty', 'No modules.'));
    refs.forEach((ref, i) => {
      const m = ref.embedded;
      const row = el('div', 'module-row');
      row.dataset.name = m.name;
      const line = el('div', 'module-line');
      line.append(el('span', 'module-name', m.name), el('span', 'module-version', `v${m.version} · ${this.source(ref)}`));
      const move = (to: number): void => {
        const next = [...refs];
        [next[i], next[to]] = [next[to], next[i]];
        this.opts.setRefs(next);
        this.render();
      };
      const up = button('↑', 'up', `Move ${m.name} up`, () => move(i - 1));
      up.disabled = i === 0;
      const down = button('↓', 'down', `Move ${m.name} down`, () => move(i + 1));
      down.disabled = i === refs.length - 1;
      line.append(up, down, button('✕', 'remove', `Stop using ${m.name}`, () => {
        this.opts.setRefs(refs.filter((_, j) => j !== i));
        this.render();
      }));
      // Problems are shown here, once, not on every cell: clashes, missing requirements, failing cells.
      const report = reports[i];
      const notes = [...(report?.notes ?? []), ...(report?.results ?? []).flatMap((r) => {
        const n = m.cells.findIndex((c) => c.id === r.id) + 1;
        const messages = r.error ? [r.error.message] : r.diagnostics.filter((d) => d.code === 'undefined-symbol').map((d) => d.message);
        return messages.map((t) => `Cell ${n}: ${t}`);
      })];
      const noteBox = el('div', 'module-notes');
      notes.forEach((t, j) => { if (j) noteBox.append(el('br')); noteBox.append(t); });
      row.append(line, noteBox);
      uses.append(row);
    });
    const adds = el('div', 'adds');
    adds.append(
      button('Add from library', 'add-library', undefined, () => { this.choosing = !this.choosing; this.render(); }),
      button('Add from file…', 'add-file', undefined, () => void this.addFromFile()),
      button('Add from URL…', 'add-url', undefined, () => void this.addFromUrl()),
    );
    uses.append(adds);
    if (this.choosing) {
      const used = new Set(refs.map((r) => r.embedded.name));
      const choices = el('div', 'library-choices');
      const available = this.opts.library.list().filter((m) => !used.has(m.name));
      if (!available.length) choices.append(el('p', 'empty', 'Every installed module is already used.'));
      for (const m of available) {
        const b = button(`${m.name} v${m.version}`, 'library-choice', undefined, () => { this.choosing = false; this.add(m); });
        b.dataset.name = m.name;
        choices.append(b);
      }
      uses.append(choices);
    }

    const lib = el('section', 'part');
    lib.append(el('h3', undefined, 'Library on this browser'));
    const installed = this.opts.library.list();
    if (!installed.length) lib.append(el('p', 'empty', 'No modules installed.'));
    for (const m of installed) {
      const row = el('div', 'library-row');
      row.dataset.name = m.name;
      row.append(el('span', 'module-name', m.name), el('span', 'module-version', `v${m.version} · ${m.date}`),
        button('Remove from library', 'uninstall', undefined, () => {
          if (!this.opts.library.remove(m.name)) this.say('This browser cannot store modules.');
          else this.say('');
        }));
      lib.append(row);
    }
    lib.append(button('Install from file…', 'install-file', undefined, () => void this.installFromFile()));

    const help = el('p', 'help', 'Make a module from any notebook with Save as module…. Keep that notebook: it holds your checks, and the module is saved again from it. Removing a module from the library never breaks a notebook: each notebook keeps a copy of the modules it uses.');
    const message = el('p', 'modules-message', this.message);
    message.hidden = this.message === '';
    this.dialog.replaceChildren(dialogHeader(this.dialog, 'Modules'), message, uses, lib, help);
  }

  // Use a module in this notebook: the newest of the given copy and the installed copy of the same module.
  private add(m: ModuleFile, url?: string): void {
    const refs = this.opts.refs();
    if (refs.some((r) => r.embedded.name === m.name)) { this.say(`This notebook already uses a module named ${m.name}.`); return; }
    const installed = this.opts.library.get(m.name);
    const embedded = installed && installed.id === m.id && installed.version > m.version ? installed : m;
    this.opts.setRefs([...refs, url === undefined ? { embedded } : { url, embedded }]);
    this.say('');
  }

  private async pickModule(): Promise<ModuleFile | null> {
    try {
      const file = await this.opts.files.open();
      return file ? parseModuleFile(file.text, this.opts.nextId) : null;
    } catch (e) {
      this.say(e instanceof Error ? e.message : String(e));
      return null;
    }
  }

  private install(m: ModuleFile): boolean {
    const result = this.opts.library.install(m);
    if (result === 'older') this.say(`A newer ${m.name} (v${this.opts.library.get(m.name)?.version}) is already installed.`);
    else if (result === 'different') this.say(`A different module named ${m.name} is already installed.`);
    else if (result === 'unavailable') this.say('This browser cannot store modules.');
    else return true;
    return false;
  }

  private async installFromFile(): Promise<void> {
    const m = await this.pickModule();
    if (m && this.install(m)) this.say(`Installed ${m.name} v${m.version}.`);
  }

  // A module from a file is installed too.
  private async addFromFile(): Promise<void> {
    const m = await this.pickModule();
    if (!m) return;
    this.install(m);
    const message = this.message;
    this.add(m);
    if (message && !this.message) this.say(message); // keep an install refusal visible
  }

  // A module from a URL is fetched now; the URL is kept with the notebook, so later versions arrive there.
  private async addFromUrl(): Promise<void> {
    const url = window.prompt('Module URL:')?.trim();
    if (!url) return;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(String(response.status));
      this.add(parseModuleFile(await response.text(), this.opts.nextId), url);
    } catch {
      this.say(`No module could be loaded from ${url}.`);
    }
  }
}
