import { describe, expect, it } from "vitest";
import { loadLibraryLayout, saveLibraryLayout } from "./libraryView";

/** A stand-in for the browser's localStorage that outlives the "page". */
function memoryStorage() {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
  };
}

describe("library layout choice", () => {
  it("defaults to List for both types", () => {
    const s = memoryStorage();
    expect(loadLibraryLayout("book", s)).toBe("list");
    expect(loadLibraryLayout("game", s)).toBe("list");
  });

  it("is remembered separately for Books and Games", () => {
    const s = memoryStorage();
    saveLibraryLayout("game", "grid", s);
    expect(loadLibraryLayout("game", s)).toBe("grid");
    expect(loadLibraryLayout("book", s)).toBe("list");
    saveLibraryLayout("book", "grid", s);
    saveLibraryLayout("game", "list", s);
    expect(loadLibraryLayout("book", s)).toBe("grid");
    expect(loadLibraryLayout("game", s)).toBe("list");
  });

  it("survives a reload (read back from storage alone)", () => {
    const s = memoryStorage();
    saveLibraryLayout("book", "grid", s);
    // A fresh read from the same storage, as after reopening the app.
    const reloaded = { getItem: s.getItem };
    expect(loadLibraryLayout("book", reloaded)).toBe("grid");
  });

  it("falls back to List when storage is missing or damaged", () => {
    expect(loadLibraryLayout("book", undefined)).toBe("list");
    expect(loadLibraryLayout("book", { getItem: () => "{not json" })).toBe("list");
    expect(loadLibraryLayout("game", { getItem: () => JSON.stringify({ game: "mosaic" }) })).toBe("list");
  });
});
