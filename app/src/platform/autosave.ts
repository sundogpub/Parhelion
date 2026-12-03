// Crash protection (D017): each browser tab keeps its notebook in browser storage under its own key.
// A tab's key survives reloads (the tab id is in sessionStorage). A tab holds a Web Lock for its whole
// life, so on start a tab can tell the entries of closed or crashed tabs (no lock held) from those of
// live tabs, and only adopts the former. Storage can be unavailable (private windows, blocked site
// data), so every access is guarded and failure is silent, except that a write refused because the
// notebook is too large is reported, so the app can say so (D030).

export interface AutosaveEntry {
  text: string;          // serialized notebook
  name: string | null;   // file name, if any
  saved: boolean;        // true if this text was last saved (download mode cannot confirm the file was written)
  from?: string | null;  // the other site a notebook opened from a link came from, shown as "Opened from …" (D041)
  link?: string | null;  // the ?open= link this tab was started with, if any (D041)
}

export interface AutosaveStore {
  // adopt (default true): when this tab has no entry, take over the latest one left by a closed tab. A tab
  // opened from a link passes false, so a link never takes over someone's unsaved work (D041).
  // link: a tab started from a link restores its own entry only if it was made under the same link (a
  // reload). Otherwise the entry is moved aside, unowned, for the next plain start to adopt, and null is returned.
  load(opts?: { adopt?: boolean; link?: string }): Promise<AutosaveEntry | null>;
  write(entry: AutosaveEntry): WriteResult;
  clear(): void;
}

// 'too-large': storage is full (the store's own older entry is removed, so stale work is never restored);
// 'unavailable': storage cannot be used at all.
export type WriteResult = 'ok' | 'too-large' | 'unavailable';

interface Stored extends AutosaveEntry { at: number }

function tabId(): string {
  try {
    let id = sessionStorage.getItem('smnb.tab');
    if (!id) { id = crypto.randomUUID(); sessionStorage.setItem('smnb.tab', id); }
    return id;
  } catch { return crypto.randomUUID(); }
}

function read(key: string): Stored | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<Stored>;
    if (typeof v.text !== 'string') return null;
    return { text: v.text, name: typeof v.name === 'string' ? v.name : null, saved: v.saved === true,
      from: typeof v.from === 'string' ? v.from : null, link: typeof v.link === 'string' ? v.link : null, at: typeof v.at === 'number' ? v.at : 0 };
  } catch { return null; }
}

export function localAutosave(prefix = 'smnb.autosave'): AutosaveStore {
  const id = tabId();
  const own = `${prefix}.${id}`;
  const locks = (navigator as Navigator & { locks?: LockManager }).locks;
  // Held until the page goes away; the callback's promise never resolves.
  void locks?.request(`${prefix}.tab.${id}`, () => new Promise<void>(() => {}));

  const write = (entry: AutosaveEntry): WriteResult => {
    try {
      localStorage.setItem(own, JSON.stringify({ ...entry, at: Date.now() }));
      return 'ok';
    } catch (e) {
      if (!(e instanceof DOMException && e.name === 'QuotaExceededError')) return 'unavailable';
      try { localStorage.removeItem(own); } catch { /* storage unavailable */ }
      return 'too-large';
    }
  };

  return {
    async load({ adopt = true, link }: { adopt?: boolean; link?: string } = {}) {
      const mine = read(own);
      if (mine && (link === undefined || mine.link === link)) return mine;
      if (mine) {
        try {
          localStorage.setItem(`${prefix}.${crypto.randomUUID()}`, JSON.stringify(mine)); // no tab holds its lock
          localStorage.removeItem(own);
        } catch { /* storage unavailable or full: the entry stays, and this tab's next write replaces it */ }
        return null;
      }
      if (!adopt || !locks) return null;
      // Adopt the most recent entry whose tab is gone (closed or crashed).
      try {
        const held = new Set(((await locks.query()).held ?? []).map((l) => l.name));
        const orphans = Object.keys(localStorage)
          .filter((k) => k.startsWith(`${prefix}.`) && !k.startsWith(`${prefix}.tab.`) && k !== own)
          .filter((k) => !held.has(`${prefix}.tab.${k.slice(prefix.length + 1)}`))
          .map((k) => ({ k, e: read(k) }))
          .filter((o): o is { k: string; e: Stored } => o.e !== null)
          .sort((a, b) => b.e.at - a.e.at);
        const latest = orphans[0];
        if (!latest) return null;
        write(latest.e);
        localStorage.removeItem(latest.k);
        return latest.e;
      } catch { return null; }
    },
    write,
    clear() {
      try { localStorage.removeItem(own); } catch { /* storage unavailable */ }
    },
  };
}
