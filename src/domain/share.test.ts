import { describe, expect, it } from "vitest";
import { parseShare } from "./share";

const p = (o: Record<string, string>) => parseShare(new URLSearchParams(o));

describe("parseShare", () => {
  it("takes the title and link from a shared page", () => {
    expect(p({ title: "Piranesi by Susanna Clarke | Goodreads", url: "https://example.com/b/1" })).toEqual({
      title: "Piranesi",
      creator: "Susanna Clarke",
      url: "https://example.com/b/1",
      note: undefined,
    });
  });
  it("finds a link inside the text, as Chrome on Android sends it", () => {
    expect(p({ text: "The best books of the year https://example.com/list" })).toEqual({
      title: "The best books of the year",
      creator: undefined,
      url: "https://example.com/list",
      note: undefined,
    });
  });
  it("keeps extra text as a note", () => {
    expect(p({ title: "Hooked", text: "Recommended on a podcast" })).toEqual({ title: "Hooked", creator: undefined, url: undefined, note: "Recommended on a podcast" });
  });
});
