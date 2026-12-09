import { describe, expect, it } from "vitest";
import { buildExampleLibrary } from "../data/seed";
import { buildLibraryView, searchItems } from "./library";

const now = new Date("2026-12-09T12:00:00Z");
const items = buildExampleLibrary(now).items;

describe("buildLibraryView", () => {
  it("counts the filters like the design", () => {
    const v = buildLibraryView(items, "all", now);
    // 15 examples, 3 in the Inbox.
    expect(v.counts).toEqual({ all: 12, reading: 4, unread: 2, wishlist: 1, finished: 5 });
    expect(v.inbox).toEqual({ count: 3, stale: 1 });
  });

  it("puts the most recently started book in Reading now", () => {
    const v = buildLibraryView(items, "all", now);
    expect(v.readingNow?.item.title).toBe("There Is No Antimemetic Division");
    expect(v.sections.map((s) => s.title)).toEqual(["Also in progress", "Owned, still to read", "Wishlist", "Finished"]);
    const owned = v.sections[1].entries.map((e) => e.item.title);
    expect(owned).toEqual(["Dust", "H. P. Lovecraft collection", "Jules Verne collection", "The Caretaker"]);
  });

  it("filters to one flat list", () => {
    const v = buildLibraryView(items, "unread", now);
    expect(v.sections[0].entries.map((e) => e.item.title)).toEqual(["Dust", "The Caretaker"]);
  });
});

describe("searchItems", () => {
  it("matches title, author and tag words, including stories and the Inbox", () => {
    expect(searchItems(items, "howey").map((i) => i.title)).toEqual(["Dust", "Shift", "Wool"]);
    expect(searchItems(items, "cthulhu").map((i) => i.title)).toEqual(["The Call of Cthulhu"]);
    expect(searchItems(items, "hooked").map((i) => i.ownership)).toEqual(["inbox"]);
    expect(searchItems(items, "  ")).toEqual([]);
  });
});
