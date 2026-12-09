import { describe, expect, it } from "vitest";
import type { Item } from "../data/types";
import { drop, finish, markUnread, setPagesRead, startReading } from "./transitions";

const base: Item = {
  id: "1",
  type: "book",
  title: "Dust",
  creator: "Hugh Howey",
  ownership: "owned",
  status: "unread",
  match_status: "matched",
  added_at: "",
  updated_at: "",
  tags: [],
  details: { pages: 400 },
};

describe("transitions", () => {
  it("start reading records started_at once", () => {
    const a = startReading(base, "2026-12-09");
    expect(a).toMatchObject({ status: "in_progress", started_at: "2026-12-09" });
    expect(startReading({ ...a, status: "unread" }, "2026-12-20").started_at).toBe("2026-12-09");
  });

  it("finishing records finished_at, keeps started_at and fills the pages", () => {
    const f = finish(startReading(base, "2026-12-01"), "2026-12-09", 4);
    expect(f).toMatchObject({ status: "finished", started_at: "2026-12-01", finished_at: "2026-12-09", rating: 4 });
    expect(f.details.pages_read).toBe(400);
  });

  it("finishing without a start date still records the finish", () => {
    expect(finish(base, "2026-12-09")).toMatchObject({ status: "finished", finished_at: "2026-12-09" });
    expect(finish(base, "2026-12-09").started_at).toBeUndefined();
  });

  it("drop keeps the start and has no finish date", () => {
    const d = drop({ ...startReading(base, "2026-12-01"), finished_at: "x" }, 2);
    expect(d).toMatchObject({ status: "dropped", started_at: "2026-12-01", rating: 2 });
    expect("finished_at" in d).toBe(false);
  });

  it("mark unread clears dates", () => {
    const u = markUnread(finish(startReading(base, "2026-12-01"), "2026-12-09"));
    expect(u.status).toBe("unread");
    expect(u.started_at).toBeUndefined();
    expect(u.finished_at).toBeUndefined();
  });

  it("pages read is clamped", () => {
    expect(setPagesRead(base, 500).details.pages_read).toBe(400);
    expect(setPagesRead(base, -3).details.pages_read).toBe(0);
    expect(setPagesRead({ ...base, details: {} }, 900).details.pages_read).toBe(900);
    expect(setPagesRead(base, Number.NaN).details.pages_read).toBeUndefined();
  });
});
