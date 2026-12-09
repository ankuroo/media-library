import { describe, expect, it } from "vitest";
import { buildExampleLibrary } from "../data/seed";
import { contentsByParent } from "./collections";
import { isQueueable, moveEntry, removeEntry, setReason } from "./queue";

const q = ["a", "b", "c", "d"].map((item_id, position) => ({ item_id, position }));

describe("queue", () => {
  it("moves entries and renumbers", () => {
    expect(moveEntry(q, 3, 0).map((e) => `${e.item_id}${e.position}`)).toEqual(["d0", "a1", "b2", "c3"]);
    expect(moveEntry(q, 0, 2).map((e) => e.item_id)).toEqual(["b", "c", "a", "d"]);
    expect(moveEntry(q, 0, 9)).toBe(q);
  });

  it("removes and sets reasons", () => {
    expect(removeEntry(q, "b").map((e) => `${e.item_id}${e.position}`)).toEqual(["a0", "c1", "d2"]);
    expect(setReason(q, "c", "  Short  ")[2].reason).toBe("Short");
    expect(setReason(q, "c", " ")[2].reason).toBeUndefined();
  });

  it("keeps Inbox, finished and whole collections out", () => {
    const items = buildExampleLibrary(new Date("2026-12-09")).items;
    const kids = contentsByParent(items);
    const ok = items.filter((i) => isQueueable(i, kids.get(i.id))).map((i) => i.title);
    expect(ok).toContain("Dust");
    expect(ok).toContain("Journey to the Centre of the Earth");
    expect(ok).not.toContain("Hooked");
    expect(ok).not.toContain("Wool");
    expect(ok).not.toContain("Jules Verne collection");
  });
});
