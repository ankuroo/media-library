import { describe, expect, it } from "vitest";
import { buildExampleLibrary } from "../data/seed";
import type { Item, Platform } from "../data/types";
import { blankGame } from "./gameMatch";
import {
  buildLibraryView,
  coverProgress,
  gridEntries,
  gridLabel,
  typeTotals,
  EMPTY_QUERY,
  libraryFilters,
  paramsFromQuery,
  queryFromParams,
  searchItems,
  tagsInUse,
  typeFromParams,
  type LibraryFilter,
  type LibraryQuery,
} from "./library";

const now = new Date("2026-12-09T12:00:00Z");
const items = buildExampleLibrary(now).items;

describe("buildLibraryView", () => {
  it("counts the filters like the design", () => {
    const v = buildLibraryView(items, "all", now);
    // 15 examples, 3 in the Inbox.
    expect(v.counts).toEqual({ all: 12, reading: 4, unread: 2, wishlist: 1, finished: 5 });
    expect(v.inbox).toEqual({ count: 3, stale: 1, games: 0 });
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
    const q: LibraryQuery = { own: ["owned", "passed"], tags: ["a b", "c"], platforms: ["pc", "switch"], minRating: 4, worked: "Prose", didnt: undefined };
    expect(queryFromParams(paramsFromQuery(q))).toEqual(q);
    expect(queryFromParams(new URLSearchParams("own=bogus&rating=9"))).toEqual({ own: [], tags: [], platforms: [], minRating: undefined, worked: undefined, didnt: undefined });
    expect(queryFromParams(new URLSearchParams("platform=pc,xbox")).platforms).toEqual(["pc"]);
    expect(typeFromParams(paramsFromQuery(EMPTY_QUERY, "game"))).toBe("game");
    expect(typeFromParams(new URLSearchParams())).toBe("book");
  });
});

describe("games in the library", () => {
  const game = (title: string, over: Partial<Item> = {}, owned_on: Platform[] = [], plays_on: Platform[] = []): Item => ({
    ...blankGame(title, "2026-12-01T10:00:00.000Z"),
    title,
    ownership: "owned",
    tags: ["mine"],
    ...over,
    details: { owned_on, plays_on },
  });
  const games = [
    game("Hades", { status: "in_progress", started_at: "2026-12-03" }, ["switch"], ["steam_deck"]),
    game("Hollow Knight", { status: "in_progress", started_at: "2026-12-01" }, ["pc"]),
    game("Outer Wilds", {}, ["playstation"]),
    game("Celeste", { ownership: "wishlist" }),
    game("Tunic", { ownership: "inbox" }),
  ];
  const all = [...items, ...games];

  it("shows one type at a time, and the Inbox counts both", () => {
    const books = buildLibraryView(all, "all", now);
    expect(books.counts.all).toBe(12);
    const g = buildLibraryView(all, "all", now, EMPTY_QUERY, [], "game");
    expect(g.counts).toEqual({ all: 4, reading: 2, unread: 1, wishlist: 1, finished: 0 });
    expect(g.readingNow?.item.title).toBe("Hades");
    expect(g.sections.map((s) => s.title)).toEqual(["Also in progress", "Owned, still to play", "Wishlist"]);
    expect(g.inbox).toEqual({ count: 4, stale: 1, games: 1 });
  });

  it("filters games by platform, owned on or played on", () => {
    const q = (platforms: Platform[]) =>
      buildLibraryView(all, "all", now, { ...EMPTY_QUERY, platforms }, [], "game").sections.flatMap((s) => s.entries.map((e) => e.item.title));
    expect(q(["steam_deck"])).toEqual(["Hades"]);
    expect(q(["pc", "playstation"]).sort()).toEqual(["Hollow Knight", "Outer Wilds"]);
    expect(q(["switch"])).toEqual(["Hades"]);
  });

  it("uses game words on the status chips and keeps tags per type", () => {
    expect(libraryFilters("game").map((f) => f.label)).toEqual(["All", "Playing", "Unplayed", "Wishlist", "Finished"]);
    expect(libraryFilters("book")[1].label).toBe("Reading");
    expect(tagsInUse(all, "game")).toEqual(["mine"]);
    expect(tagsInUse(all, "book")).not.toContain("mine");
  });

  it("searches across both types", () => {
    expect(searchItems(all, "hades").map((i) => i.type)).toEqual(["game"]);
  });
});

describe("Library grid and switch helpers", () => {
  const titleOf = (e: { item: Item }) => e.item.title;

  it("counts each type for the switch, leaving out the Inbox", () => {
    const game = { ...blankGame("hades", now.toISOString()), ownership: "owned" as const };
    const inboxGame = { ...blankGame("celeste", now.toISOString()), ownership: "inbox" as const };
    expect(typeTotals(items)).toEqual({ book: 12, game: 0 });
    expect(typeTotals([...items, game, inboxGame])).toEqual({ book: 12, game: 1 });
  });

  it("puts the grid in list order, reading now first, without headings", () => {
    const v = buildLibraryView(items, "all", now);
    const grid = gridEntries(v);
    expect(grid.length).toBe(12);
    expect(titleOf(grid[0])).toBe("There Is No Antimemetic Division");
    expect(grid.map(titleOf)).toEqual([v.readingNow!, ...v.sections.flatMap((s) => s.entries)].map(titleOf));
  });

  it("labels every grid cover in words", () => {
    const v = buildLibraryView(items, "all", now);
    const label = (t: string) => gridLabel(gridEntries(v).find((e) => e.item.title === t)!);
    expect(label("Dust")).toEqual({ text: "Unread", tone: "unread" });
    expect(label("Jules Verne collection").text).toMatch(/^\d+ of (about )?\d+$/);
    const wish = gridEntries(v).find((e) => e.item.ownership === "wishlist" && e.status === "unread")!;
    expect(gridLabel(wish)).toEqual({ text: "Wishlist", tone: "wishlist" });
    const playing = { ...blankGame("hades", now.toISOString()), ownership: "owned" as const, status: "in_progress" as const };
    expect(gridLabel({ item: playing, status: "in_progress", contents: [] }).text).toBe("Playing");
  });

  it("shows a progress bar for a book in progress only", () => {
    const v = buildLibraryView(items, "all", now);
    const reading = v.readingNow!;
    expect(coverProgress(reading)).toBe(Math.round((reading.item.details.pages_read! / reading.item.details.pages!) * 100));
    const dust = gridEntries(v).find((e) => e.item.title === "Dust")!;
    expect(coverProgress(dust)).toBeUndefined();
    const game = { ...blankGame("hades", now.toISOString()), status: "in_progress" as const };
    expect(coverProgress({ item: game, status: "in_progress", contents: [] })).toBeUndefined();
  });
});
