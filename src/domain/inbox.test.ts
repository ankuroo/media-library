import { describe, expect, it } from "vitest";
import { buildExampleLibrary } from "../data/seed";
import { inboxItems, isStale, originLine } from "./inbox";

const now = new Date("2026-12-09T12:00:00Z");
const items = buildExampleLibrary(now).items;

describe("inbox", () => {
  it("lists maybes newest first and flags those older than 30 days", () => {
    const inbox = inboxItems(items);
    expect(inbox.map((i) => i.title)).toEqual(["Our Wives Under the Sea", "Hooked", "The Scarlet Papers"]);
    expect(inbox.map((i) => isStale(i, now))).toEqual([false, false, true]);
  });

  it("says where each idea came from", () => {
    const [wives, hooked, scarlet] = inboxItems(items);
    expect(originLine(wives, now)).toBe("Recommended by Priya, 3 days ago");
    expect(originLine(hooked, now)).toBe("Podcast, 9 days ago");
    expect(originLine(scarlet, now)).toBe("Newspaper list, recommended by Sam, 6 weeks ago");
    expect(originLine({ ...wives, source: "manual", recommended_by: undefined }, now)).toBe("Added, 3 days ago");
  });
});
