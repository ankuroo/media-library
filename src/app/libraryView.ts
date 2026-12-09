import { useCallback, useSyncExternalStore } from "react";
import type { LibraryType } from "../domain/library";

/** How the Library shows a type: a list of rows or a grid of covers. A way of looking only. */
export type LibraryLayout = "list" | "grid";

const KEY = "mlc.libraryView";

type Stored = Partial<Record<LibraryType, LibraryLayout>>;

function read(storage: Pick<Storage, "getItem"> | undefined): Stored {
  try {
    const raw = storage?.getItem(KEY);
    const v = raw ? JSON.parse(raw) : {};
    return v && typeof v === "object" ? v : {};
  } catch {
    return {};
  }
}

function deviceStorage(): Storage | undefined {
  try {
    return typeof localStorage === "undefined" ? undefined : localStorage;
  } catch {
    return undefined;
  }
}

/** The layout chosen for a type on this device. List until a choice is made. */
export function loadLibraryLayout(type: LibraryType, storage: Pick<Storage, "getItem"> | undefined = deviceStorage()): LibraryLayout {
  return read(storage)[type] === "grid" ? "grid" : "list";
}

/** Remembers the layout for one type only; the other type keeps its own. */
export function saveLibraryLayout(type: LibraryType, layout: LibraryLayout, storage: Pick<Storage, "getItem" | "setItem"> | undefined = deviceStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(KEY, JSON.stringify({ ...read(storage), [type]: layout }));
  } catch {
    // Storage full or blocked: the choice lasts for this visit only.
  }
  listeners.forEach((l) => l());
}

const listeners = new Set<() => void>();

export function useLibraryLayout(type: LibraryType): [LibraryLayout, (l: LibraryLayout) => void] {
  const layout = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => loadLibraryLayout(type),
  );
  const set = useCallback((l: LibraryLayout) => saveLibraryLayout(type, l), [type]);
  return [layout, set];
}
