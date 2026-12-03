// The modules installed in this browser (D033), kept in local storage: one module per name. Failures to
// read or write are reported, never thrown; notebooks keep working from their embedded copies.
import { moduleObject, readModule } from '../notebook/module-file.ts';
import type { IdFactory, ModuleFile } from '../notebook/model.ts';

const KEY = 'smnb.modules';

export type InstallResult = 'installed' | 'older' | 'different' | 'unavailable';

export class ModuleLibrary {
  private readonly store: Storage | null;
  private readonly nextId: IdFactory;

  constructor(store: Storage | null, nextId: IdFactory) {
    this.store = store;
    this.nextId = nextId;
  }

  // Entries that are not valid modules are skipped.
  list(): ModuleFile[] {
    let data: unknown;
    try { data = JSON.parse(this.store?.getItem(KEY) ?? '[]'); } catch { return []; }
    if (!Array.isArray(data)) return [];
    return data.flatMap((d) => { try { return [readModule(d, this.nextId)]; } catch { return []; } });
  }

  get(name: string): ModuleFile | null {
    return this.list().find((m) => m.name === name) ?? null;
  }

  // A module with an installed name replaces it when it is the same module (same id) at the same or a
  // newer version; an older version, or another module with that name, is refused.
  install(m: ModuleFile): InstallResult {
    const list = this.list();
    const old = list.find((x) => x.name === m.name);
    if (old && old.id !== m.id) return 'different';
    if (old && old.version > m.version) return 'older';
    return this.write([...list.filter((x) => x.name !== m.name), m]) ? 'installed' : 'unavailable';
  }

  remove(name: string): boolean {
    return this.write(this.list().filter((m) => m.name !== name));
  }

  private write(list: ModuleFile[]): boolean {
    try {
      if (!this.store) return false;
      this.store.setItem(KEY, JSON.stringify(list.map(moduleObject)));
      return true;
    } catch { return false; }
  }
}
