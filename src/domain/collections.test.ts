import { describe, expect, it } from "vitest";
import type { Item, ReadStatus } from "../data/types";
import {
  collectionTally,
  contentsByParent,
  effectiveStatus,
  isCollection,
  newStory,
  newTitlesFrom,
  percentRead,
  switchMode,
  tallyLabel,
} from "./collections";

const item = (over: Partial<Item> = {}): Item => ({
  id: Math.random().toString(36),
  type: "book",
  title: "t",
  creator: "c",
  ownership: "owned",
  status: "unread",
  match_status: "matched",
  added_at: "",
  updated_at: "",
  tags: [],
  details: {},
  ...over,
});
const stories = (...s: ReadStatus[]) => s.map((status) => item({ status, parent_id: "box" }));

describe("collectionTally", () => {
  it("counts finished stories against the entered list", () => {
    const t = collectionTally(stories("finished", "finished", "unread"));
    expect(t).toEqual({ read: 2, known: 3, total: 3, approx: false });
    expect(tallyLabel(t)).toBe("2 of 3 read");
  });

  it("uses an approximate count when it is larger than the list", () => {
    const t = collectionTally(stories("finished", "finished", "finished", "unread", "unread", "unread"), 20);
    expect(tallyLabel(t)).toBe("3 of about 20 read");
    expect(collectionTally(stories("finished"), 1).approx).toBe(false);
    expect(tallyLabel(collectionTally([], 12))).toBe("0 of about 12 read");
  });
});

describe("effectiveStatus", () => {
  const box = item({ id: "box", form: "collection", track_mode: "each_story" });

  it("derives each-story status from contents", () => {
    expect(effectiveStatus(box, stories("unread", "unread"))).toBe("unread");
    expect(effectiveStatus(box, stories("in_progress", "unread"))).toBe("in_progress");
    expect(effectiveStatus(box, stories("finished", "unread"))).toBe("in_progress");
    expect(effectiveStatus(box, stories("finished", "finished"))).toBe("finished");
    expect(effectiveStatus(box, stories("finished", "dropped"))).toBe("finished");
    expect(effectiveStatus(box, stories("dropped", "dropped"))).toBe("in_progress");
  });

  it("is not finished while the approximate count says more stories remain", () => {
    expect(effectiveStatus({ ...box, contents_count: 20 }, stories("finished", "finished"))).toBe("in_progress");
  });

  it("uses the stored status for one-book collections, single books and empty collections", () => {
    expect(effectiveStatus({ ...box, track_mode: "one_book", status: "finished" }, stories("unread"))).toBe("finished");
    expect(effectiveStatus(item({ status: "dropped" }))).toBe("dropped");
    expect(effectiveStatus({ ...box, status: "unread" }, [])).toBe("unread");
  });

  it("switching mode keeps story ratings: status is only re-derived", () => {
    const contents = [item({ status: "finished", rating: 5, parent_id: "box" })];
    const one = { ...box, track_mode: "one_book" as const, status: "in_progress" as const };
    expect(effectiveStatus(one, contents)).toBe("in_progress");
    expect(effectiveStatus(box, contents)).toBe("finished");
    expect(contents[0].rating).toBe(5);
  });
});

describe("percentRead", () => {
  it("works out the percent from pages", () => {
    expect(percentRead(item({ status: "in_progress", details: { pages: 505, pages_read: 313 } }))).toBe(62);
    expect(percentRead(item({ status: "in_progress", details: { pages: 100, pages_read: 150 } }))).toBe(100);
    expect(percentRead(item({ status: "in_progress", details: { pages_read: 20 } }))).toBeUndefined();
    expect(percentRead(item({ status: "finished" }))).toBe(100);
  });
});

describe("helpers", () => {
  it("recognises collections and groups contents", () => {
    expect(isCollection(item({ form: "collection" }))).toBe(true);
    expect(isCollection(item({ track_mode: "one_book" }))).toBe(true);
    expect(isCollection(item())).toBe(false);
    const m = contentsByParent([item({ parent_id: "a" }), item({ parent_id: "a" }), item()]);
    expect(m.get("a")).toHaveLength(2);
  });
});


describe("lazy contents", () => {
  it("takes pasted titles one per line, skipping blanks, bullets and duplicates", () => {
    const text = "  The Dunwich Horror\n\n- Dagon\n2. The Call of Cthulhu\nDagon\n• Herbert West";
    expect(newTitlesFrom(text, [{ title: "the call of cthulhu" }])).toEqual(["The Dunwich Horror", "Dagon", "Herbert West"]);
  });

  it("new stories inherit author, look and ownership", () => {
    const box = item({ id: "box", creator: "H. P. Lovecraft", genre: "Horror", tone: "gothic", ownership: "borrowed" });
    expect(newStory(box, "Dagon", "s1")).toMatchObject({ parent_id: "box", creator: "H. P. Lovecraft", genre: "Horror", ownership: "borrowed", status: "unread" });
  });
});

describe("switchMode", () => {
  const box = item({ id: "box", form: "collection", track_mode: "each_story" });
  it("keeps the derived status when moving to one book, and never touches contents", () => {
    const contents = stories("finished", "finished");
    const one = switchMode(box, contents, "one_book");
    expect(one).toMatchObject({ track_mode: "one_book", status: "finished" });
    expect(switchMode(one, contents, "each_story").track_mode).toBe("each_story");
    expect(contents.every((c) => c.status === "finished")).toBe(true);
  });
});
