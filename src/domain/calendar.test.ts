import { describe, expect, it } from "vitest";
import { addMonths, monthCount, monthGrid, monthLabel, streak } from "./calendar";
import { tasteChips } from "./taste";

describe("monthGrid", () => {
  it("starts weeks on Monday", () => {
    const dec = monthGrid({ year: 2026, month: 12 }); // 1 Dec 2026 is a Tuesday
    expect(dec[0]).toEqual([null, 1, 2, 3, 4, 5, 6]);
    expect(dec.at(-1)).toEqual([28, 29, 30, 31, null, null, null]);
    expect(monthGrid({ year: 2024, month: 2 }).flat().filter(Boolean)).toHaveLength(29);
    expect(monthGrid({ year: 2026, month: 2 }).flat().filter(Boolean)).toHaveLength(28);
    expect(monthGrid({ year: 2027, month: 3 })[0][0]).toBe(1); // 1 Mar 2027 is a Monday
  });
  it("moves across years", () => {
    expect(addMonths({ year: 2026, month: 12 }, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths({ year: 2026, month: 1 }, -1)).toEqual({ year: 2025, month: 12 });
    expect(monthLabel({ year: 2026, month: 12 })).toBe("December 2026");
  });
});

describe("monthCount and streak", () => {
  const read = new Set(["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-07", "2026-12-08"]);
  it("counts days so far this month, or the whole of a past month", () => {
    expect(monthCount(read, { year: 2026, month: 12 }, "2026-12-09")).toEqual({ read: 4, of: 9 });
    expect(monthCount(read, { year: 2026, month: 11 }, "2026-12-09")).toEqual({ read: 1, of: 30 });
    expect(monthCount(read, { year: 2027, month: 1 }, "2026-12-09")).toEqual({ read: 0, of: 0 });
  });
  it("runs to today, or to yesterday before today's reading", () => {
    expect(streak(read, "2026-12-09")).toBe(2);
    expect(streak(read, "2026-12-08")).toBe(2);
    expect(streak(read, "2026-12-10")).toBe(0);
    expect(streak(read, "2026-12-02")).toBe(3); // crosses the month
  });
});

describe("tasteChips", () => {
  const r = (item_id: string, worked: string[], didnt: string[] = []) => ({ id: item_id + worked.join(), item_id, worked, didnt, created_at: "2026-12-01" });
  it("keeps answers given for two or more books", () => {
    const chips = tasteChips([r("a", ["Prose", "Ideas"]), r("b", ["Prose"], ["Ending"]), r("b", ["Ideas"]), r("c", ["Prose"], ["Ending"])]);
    expect(chips.worked).toEqual([
      { label: "Prose", books: 3 },
      { label: "Ideas", books: 2 },
    ]);
    expect(chips.didnt).toEqual([{ label: "Ending", books: 2 }]);
  });
});
