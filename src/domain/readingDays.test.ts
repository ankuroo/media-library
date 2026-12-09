import { describe, expect, it } from "vitest";
import type { Item } from "../data/types";
import { blankItem } from "./newItem";
import { backfillEvents, mergeDays, readingEvents } from "./readingDays";
import { drop, finish, markUnread, setPagesRead, startReading } from "./transitions";

const book = (over: Partial<Item> = {}): Item => ({ ...blankItem("b", "2026-11-01T00:00:00.000Z"), ownership: "owned", ...over });
const ON = "2026-12-09";

describe("readingEvents", () => {
  it("counts starting and finishing on their own dates", () => {
    const b = book();
    const started = startReading(b, "2026-12-01");
    expect(readingEvents(b, started, ON)).toEqual([{ date: "2026-12-01", item_id: "b" }]);
    expect(readingEvents(started, finish(started, "2026-12-07"), ON)).toEqual([{ date: "2026-12-07", item_id: "b" }]);
  });
  it("counts new pages today, but not pages filled in by finishing", () => {
    const b = startReading(book({ details: { pages: 300, pages_read: 40 } }), "2026-12-01");
    expect(readingEvents(b, setPagesRead(b, 80), ON)).toEqual([{ date: ON, item_id: "b" }]);
    expect(readingEvents(b, setPagesRead(b, 20), ON)).toEqual([]);
    expect(readingEvents(b, finish(b, "2026-12-05"), ON)).toEqual([{ date: "2026-12-05", item_id: "b" }]);
  });
  it("counts logged hours on a game as a day played", () => {
    const g = startReading(book({ type: "game", details: { hours_played: 2 } }), "2026-12-01");
    expect(readingEvents(g, { ...g, details: { hours_played: 3.5 } }, ON)).toEqual([{ date: ON, item_id: "b" }]);
    expect(readingEvents(g, { ...g, details: { hours_played: 1 } }, ON)).toEqual([]);
  });
  it("counts a drop today and records nothing for undoing or other edits", () => {
    const b = startReading(book(), "2026-12-01");
    expect(readingEvents(b, drop(b), ON)).toEqual([{ date: ON, item_id: "b" }]);
    expect(readingEvents(b, markUnread(b), ON)).toEqual([]);
    expect(readingEvents(b, { ...b, rating: 4, notes: "x" }, ON)).toEqual([]);
  });
  it("counts a story logged as finished today", () => {
    const story = finish(book({ id: "s" }), ON);
    expect(readingEvents(undefined, story, ON)).toEqual([{ date: ON, item_id: "s" }]);
  });
});

describe("backfillEvents and mergeDays", () => {
  it("collects start and finish dates once", () => {
    const items = [
      book({ id: "a", started_at: "2026-12-01", finished_at: "2026-12-03" }),
      book({ id: "b", started_at: "2026-12-01" }),
      book({ id: "c", started_at: "2026-12-02", finished_at: "2026-12-02" }),
    ];
    expect(backfillEvents(items)).toEqual([
      { date: "2026-12-01", item_id: "a" },
      { date: "2026-12-03", item_id: "a" },
      { date: "2026-12-01", item_id: "b" },
      { date: "2026-12-02", item_id: "c" },
    ]);
  });
  it("returns only changed days", () => {
    const existing = [{ date: "2026-12-01", item_ids: ["a"] }];
    expect(mergeDays(existing, [{ date: "2026-12-01", item_id: "a" }])).toEqual([]);
    expect(
      mergeDays(existing, [
        { date: "2026-12-01", item_id: "b" },
        { date: "2026-12-02", item_id: "a" },
        { date: "2026-12-02", item_id: "a" },
      ]),
    ).toEqual([
      { date: "2026-12-01", item_ids: ["a", "b"] },
      { date: "2026-12-02", item_ids: ["a"] },
    ]);
  });
});
