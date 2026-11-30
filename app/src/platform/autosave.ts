// Crash protection (D017): the notebook is kept in browser storage between sessions. Storage can be
// unavailable (private windows, blocked site data), so every access is guarded and failure is silent.

export interface AutosaveStore {
  load(): { text: string; name: string | null } | null;
  write(text: string, name: string | null): void;
  clear(): void;
}

export function localAutosave(key = 'smnb.autosave'): AutosaveStore {
  return {
    load() {
      try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const v = JSON.parse(raw) as { text?: unknown; name?: unknown };
        return typeof v.text === 'string' ? { text: v.text, name: typeof v.name === 'string' ? v.name : null } : null;
      } catch { return null; }
    },
    write(text, name) {
      try { localStorage.setItem(key, JSON.stringify({ text, name })); } catch { /* storage unavailable */ }
    },
    clear() {
      try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
    },
  };
}
