import { describe, expect, it } from "vitest";
import { buildExampleLibrary } from "../data/seed";
import { buildLibraryView, EMPTY_QUERY, paramsFromQuery, queryFromParams, searchItems, type LibraryFilter, type LibraryQuery } from "./library";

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

describe("refined library", () => {
  const lib = buildExampleLibrary(new Date("2026-12-09T12:00:00Z"));
  const items = [...lib.items, { ...lib.items.find((i) => !i.parent_id && i.ownership === "wishlist")!, id: "passed-1", title: "A Passed Book", ownership: "passed" as const }];
  const titles = (q: Partial<LibraryQuery>, filter: LibraryFilter = "all") =>
    buildLibraryView(items, filter, new Date("2026-12-09T12:00:00Z"), { ...EMPTY_QUERY, ...q }, lib.reflections)
      .sections.flatMap((s) => s.entries.map((e) => e.item.title));

  it("filters by ownership, including passed books only when asked", () => {
    const borrowed = items.filter((i) => !i.parent_id && i.ownership === "borrowed").map((i) => i.title).sort();
    expect(titles({ own: ["borrowed"] })).toEqual(borrowed);
    expect(titles({})).not.toContain("A Passed Book");
    expect(titles({ own: ["passed"] })).toEqual(["A Passed Book"]);
  });

  it("filters by minimum rating, counting a collection's stories", () => {
    const got = titles({ minRating: 5 });
    expect(got.length).toBeGreaterThan(0);
    for (const t of got) {
      const it = items.find((i) => i.title === t && !i.parent_id)!;
      const kids = items.filter((i) => i.parent_id === it.id);
      expect([it, ...kids].some((i) => (i.rating ?? 0) >= 5)).toBe(true);
    }
  });

  it("filters by a reflection answer and combines with status chips", () => {
    const withAtmosphere = new Set(lib.reflections.filter((r) => r.worked.includes("Atmosphere")).map((r) => r.item_id));
    const got = titles({ worked: "Atmosphere" });
    expect(got.length).toBe([...withAtmosphere].length);
    expect(titles({ worked: "Atmosphere" }, "wishlist")).toEqual([]);
    expect(titles({ worked: "Nothing like this" })).toEqual([]);
  });

  it("round-trips through the address bar", () => {
    const q: LibraryQuery = { own: ["owned", "passed"], tags: ["a b", "c"], minRating: 4, worked: "Prose", didnt: undefined };
    expect(queryFromParams(paramsFromQuery(q))).toEqual(q);
    expect(queryFromParams(new URLSearchParams("own=bogus&rating=9"))).toEqual({ own: [], tags: [], minRating: undefined, worked: undefined, didnt: undefined });
  });
});
