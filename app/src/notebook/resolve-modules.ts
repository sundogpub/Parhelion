// Which copy of each module a notebook uses (D033): the newest of its URL's copy (once fetched), the copy
// installed in this browser's library and the copy embedded in the notebook. Only copies of the same module
// (the same hidden id) count; another author's module with the same name is never used.
import { sameContents } from './module-file.ts';
import type { ModuleFile, ModuleRef } from './model.ts';

// fetched: URL -> its module, or 'failed' (unreachable, refused, not a module). A URL not in the map has
// not been fetched yet and is not considered.
export function resolveModules(refs: readonly ModuleRef[], library: (name: string) => ModuleFile | null,
                               fetched: ReadonlyMap<string, ModuleFile | 'failed'>): { refs: ModuleRef[]; notices: string[]; changed: boolean } {
  const notices: string[] = [];
  let changed = false;
  const out = refs.map((ref) => {
    const embedded = ref.embedded;
    const { name, id } = embedded;
    const installed = library(name);
    const fromLibrary = installed?.id === id ? installed : null;
    const got = ref.url === undefined ? undefined : fetched.get(ref.url);
    const fromUrl = got && got !== 'failed' && got.id === id ? got : null;
    // Newest wins; at equal versions the installed copy, then the URL's, then the embedded one.
    const candidates = [fromLibrary, fromUrl, embedded].filter((m): m is ModuleFile => m !== null);
    const newest = Math.max(...candidates.map((m) => m.version));
    const chosen = candidates.find((m) => m.version === newest) as ModuleFile;
    if (candidates.some((m) => m.version === newest && !sameContents(m, chosen)))
      notices.push(`Two different copies of ${name} v${newest} exist; the installed one is used.`);
    if (got !== undefined && !fromUrl && chosen === embedded)
      notices.push(`${name} could not be loaded from its URL; the copy saved in this notebook (v${embedded.version}) is used.`);
    if (chosen.version !== embedded.version)
      notices.push(`This notebook used ${name} v${embedded.version}; v${chosen.version} is now used. Results may differ.`);
    if (chosen === embedded || sameContents(chosen, embedded)) return ref;
    changed = true;
    return ref.url === undefined ? { embedded: chosen } : { url: ref.url, embedded: chosen };
  });
  return { refs: out, notices, changed };
}
