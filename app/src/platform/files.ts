// Notebook files on the user's own disk (D017). Where the File System Access API exists (Chromium),
// Open and Save use real file handles, so Save overwrites in place. Elsewhere Open uses a file input
// and Save downloads a file. This module is the only code that touches pickers and downloads.

export interface OpenedFile { name: string; text: string; handle: unknown | null }
export type FileKind = 'notebook' | 'module';

export interface FileAccess {
  readonly mode: 'fs-access' | 'download';
  open(): Promise<OpenedFile | null>; // null if cancelled
  // kind: what the picker offers to save as (a notebook, or a module, D033).
  save(text: string, handle: unknown | null, suggestedName: string, kind?: FileKind): Promise<{ name: string; handle: unknown | null } | null>;
}

interface WritableHandle { name: string; getFile(): Promise<File>; createWritable(): Promise<{ write(t: string): Promise<void>; close(): Promise<void> }> }
interface PickerWindow {
  showOpenFilePicker?(o: object): Promise<WritableHandle[]>;
  showSaveFilePicker?(o: object): Promise<WritableHandle>;
}

const PICKER_TYPES: Record<FileKind, object[]> = {
  notebook: [{ description: 'Notebook', accept: { 'application/json': ['.smnb'] } }],
  module: [{ description: 'Module', accept: { 'application/json': ['.smmod'] } }],
};
const isAbort = (e: unknown): boolean => e instanceof DOMException && e.name === 'AbortError';

function fsAccess(w: Required<PickerWindow>): FileAccess {
  return {
    mode: 'fs-access',
    async open() {
      try {
        // No type filter: macOS Chrome can grey out .smnb files (an unregistered type) in a filtered
        // dialog. Anything that is not a notebook is rejected with a message when opened.
        const [handle] = await w.showOpenFilePicker({});
        const file = await handle.getFile();
        return { name: file.name, text: await file.text(), handle };
      } catch (e) { if (isAbort(e)) return null; throw e; }
    },
    async save(text, handle, suggestedName, kind = 'notebook') {
      let h = handle as WritableHandle | null;
      if (!h) {
        try { h = await w.showSaveFilePicker({ suggestedName, types: PICKER_TYPES[kind] }); } catch (e) { if (isAbort(e)) return null; throw e; }
      }
      const writable = await h.createWritable();
      await writable.write(text);
      await writable.close();
      return { name: h.name, handle: h };
    },
  };
}

function downloadAccess(): FileAccess {
  return {
    mode: 'download',
    open() {
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.smnb,.smmod,.json';
        input.addEventListener('change', async () => {
          const file = input.files?.[0];
          resolve(file ? { name: file.name, text: await file.text(), handle: null } : null);
        });
        input.addEventListener('cancel', () => resolve(null));
        input.click();
      });
    },
    async save(text, _handle, suggestedName) {
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = suggestedName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return { name: suggestedName, handle: null };
    },
  };
}

export function createFileAccess(forceDownload: boolean): FileAccess {
  const w = window as unknown as PickerWindow;
  if (!forceDownload && w.showOpenFilePicker && w.showSaveFilePicker) return fsAccess(w as Required<PickerWindow>);
  return downloadAccess();
}
