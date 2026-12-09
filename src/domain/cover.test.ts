import { describe, expect, it } from "vitest";
import { COVER_PALETTE, coverSpec, crc32 } from "./cover";

describe("coverSpec", () => {
  const kafka = { title: "Kafka on the Shore", creator: "Haruki Murakami", genre: "Literary", tone: "dreamlike" };

  it("is deterministic", () => {
    expect(coverSpec(kafka)).toEqual(coverSpec({ ...kafka }));
    expect(crc32("abc")).toBe(0x352441c2);
  });

  it("ignores case and spacing", () => {
    expect(coverSpec({ ...kafka, title: "  kafka on  the shore", creator: "HARUKI MURAKAMI", genre: "literary" })).toEqual(coverSpec(kafka));
  });

  it("genre picks the motif and tone picks the detail", () => {
    expect(coverSpec(kafka).motif).toBe("ring");
    expect(coverSpec({ ...kafka, genre: "Horror" }).motif).toBe("arch");
    expect(coverSpec(kafka).detail).toBe("soft-wash");
    expect(coverSpec({ ...kafka, tone: "gothic" }).detail).toBe("dark-edge");
    expect(coverSpec({ ...kafka, tone: undefined }).detail).toBe("none");
  });

  it("falls back to a title-based motif before a genre is set", () => {
    const a = coverSpec({ ...kafka, genre: undefined });
    expect(["arch", "sun", "bars", "split", "dots", "ring"]).toContain(a.motif);
    expect(coverSpec({ ...kafka, genre: "Unlisted genre" }).motif).toBe(a.motif);
  });

  it("an author's books share a colour family; the accent always differs", () => {
    const wool = coverSpec({ title: "Wool", creator: "Hugh Howey" });
    const dust = coverSpec({ title: "Dust", creator: "Hugh Howey" });
    expect(wool.base).toBe(dust.base);
    for (const t of ["Wool", "Dust", "Shift", "A", "B", "C", "D"]) {
      const s = coverSpec({ title: t, creator: "Hugh Howey" });
      expect(s.accent).not.toBe(s.base);
      expect(COVER_PALETTE).toContain(s.accent);
    }
  });
});
