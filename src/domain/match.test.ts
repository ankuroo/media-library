import { describe, expect, it } from "vitest";
import type { Item } from "../data/types";
import type { BookMatch } from "../metadata/types";
import { applyMatch, asCollection, findMatchDuplicate, isPendingScan, looksLikeCollection, matchToItem, mergeInto, pendingScan } from "./match";
import { blankItem, fromQuickCapture } from "./newItem";

const wool: BookMatch = {
  source: "openlibrary",
  title: "Wool",
  creator: "Hugh Howey",
  first_published: 2011,
  pages: 508,
  publisher: "Simon & Schuster",
  isbn: "9781476733951",
  description: "They live beneath the earth.",
  subjects: ["Dystopia", "Science fiction"],
  contents: [],
  ids: { openlibrary_work: "OL16800608W", openlibrary_edition: "OL1M" },
};

describe("matchToItem", () => {
  it("creates a matched item with catalogue details", () => {
    const i = matchToItem(wool, "a", "owned", "search");
    expect(i).toMatchObject({ title: "Wool", creator: "Hugh Howey", ownership: "owned", match_status: "matched", source: "search" });
    expect(i.details).toEqual({
      isbn: "9781476733951",
      pages: 508,
      publisher: "Simon & Schuster",
      description: "They live beneath the earth.",
      subjects: ["Dystopia", "Science fiction"],
      first_published: 2011,
      openlibrary_work: "OL16800608W",
      openlibrary_edition: "OL1M",
    });
  });
});

describe("applyMatch", () => {
  it("fills a quick capture without touching what the owner typed", () => {
    const q: Item = {
      ...fromQuickCapture({ title: "wool", source: "Recommended", recommended_by: "Priya", note: "Silo series", destination: "inbox" }, "q"),
      rating: 4,
      tags: ["mine"],
      details: { pages: 999, pages_read: 10 },
    };
    const m = applyMatch(q, wool);
    expect(m).toMatchObject({
      title: "Wool",
      creator: "Hugh Howey",
      match_status: "matched",
      source: "Recommended",
      recommended_by: "Priya",
      notes: "Silo series",
      rating: 4,
      tags: ["mine"],
      ownership: "inbox",
    });
    expect(m.details).toMatchObject({ pages: 999, pages_read: 10, isbn: "9781476733951", description: "They live beneath the earth." });
  });

  it("keeps the scanned ISBN of a pending scan", () => {
    const p: Item = { ...blankItem("p"), title: "ISBN 9781476733950", match_status: "pending", details: { isbn: "9781476733950" } };
    expect(applyMatch(p, wool).details.isbn).toBe("9781476733950");
  });
});

describe("findMatchDuplicate", () => {
  const lib = (over: Partial<Item>): Item => ({ ...blankItem(Math.random().toString()), title: "Something", ...over });

  it("finds by ISBN, catalogue id, or title and author, including passed items", () => {
    expect(findMatchDuplicate([lib({ details: { isbn: "9781476733951" } })], wool)).toBeDefined();
    expect(findMatchDuplicate([lib({ details: { openlibrary_work: "OL16800608W" } })], wool)).toBeDefined();
    expect(findMatchDuplicate([lib({ title: "Wool ", creator: "hugh howey", ownership: "passed" })], wool)?.ownership).toBe("passed");
    expect(findMatchDuplicate([lib({ title: "Wool", creator: "" })], wool)).toBeDefined();
    expect(findMatchDuplicate([lib({ title: "Wool", creator: "Someone Else" })], wool)).toBeUndefined();
    expect(findMatchDuplicate([lib({ title: "Wool", creator: "Hugh Howey", parent_id: "box" })], wool)).toBeUndefined();
  });

  it("ignores the item being matched", () => {
    const self = lib({ id: "me", title: "Wool", creator: "Hugh Howey" });
    expect(findMatchDuplicate([self], wool, "me")).toBeUndefined();
  });
});


describe("mergeInto", () => {
  it("keeps the existing book and fills gaps from the newer entry", () => {
    const old: Item = { ...blankItem("old"), title: "Wool", creator: "Hugh Howey", ownership: "passed", notes: "Too bleak", tags: ["a"], details: { isbn: "1" } };
    const neu: Item = { ...blankItem("new"), title: "wool", recommended_by: "Priya", notes: "Try again", tags: ["b"], details: { pages: 500 } };
    expect(mergeInto(old, neu)).toMatchObject({
      id: "old",
      ownership: "passed",
      recommended_by: "Priya",
      notes: "Too bleak\n\nTry again",
      tags: ["a", "b"],
      details: { isbn: "1", pages: 500 },
    });
  });
});

describe("pending scans", () => {
  it("keeps the scanned ISBN and the chosen destination, and is promoted by a match", () => {
    const p = pendingScan("9780000000002", "p", "owned", "2026-12-01T00:00:00.000Z");
    expect(p).toMatchObject({ title: "ISBN 9780000000002", ownership: "owned", match_status: "pending", source: "scan" });
    expect(isPendingScan(p)).toBe(true);
    const done = applyMatch({ ...p, details: { ...p.details, no_match: true } }, wool);
    expect(done.title).toBe(wool.title);
    expect(done.match_status).toBe("matched");
    expect(done.ownership).toBe("owned");
    expect(done.details.isbn).toBe("9780000000002");
    expect(done.details.no_match).toBeUndefined();
    expect(isPendingScan(done)).toBe(false);
  });
});

describe("collections from the catalogue", () => {
  const base = { title: "Piranesi", subjects: ["Fiction"], contents: [] as string[] };
  it("spots a collection by contents, title words or subjects", () => {
    expect(looksLikeCollection(base)).toBe(false);
    expect(looksLikeCollection({ ...base, contents: ["One", "Two"] })).toBe(true);
    expect(looksLikeCollection({ ...base, title: "Stories of Your Life and Others" })).toBe(true);
    expect(looksLikeCollection({ ...base, title: "The Complete Sherlock Holmes" })).toBe(true);
    expect(looksLikeCollection({ ...base, subjects: ["Short stories, American"] })).toBe(true);
    expect(looksLikeCollection({ ...base, title: "Storybook" })).toBe(false);
  });
  it("builds a container and its stories, skipping blanks and repeats", () => {
    let n = 0;
    const item = matchToItem({ ...wool, title: "Stories" }, "c", "owned", "scan", "2026-12-01T00:00:00.000Z");
    const [c, ...stories] = asCollection(item, "each_story", ["Tower of Babylon", " ", "Hell Is the Absence of God", "tower of babylon"], () => `s${++n}`);
    expect(c).toMatchObject({ form: "collection", track_mode: "each_story", contents_count: 2 });
    expect(stories.map((s) => [s.title, s.parent_id, s.ownership, s.form])).toEqual([
      ["Tower of Babylon", "c", "owned", "short_story"],
      ["Hell Is the Absence of God", "c", "owned", "short_story"],
    ]);
  });
});
