import { describe, expect, it } from "vitest";
import { cleanSharedTitle, fromBookUrl, parseShare } from "./share";

const p = (o: Record<string, string>) => parseShare(new URLSearchParams(o));

describe("parseShare", () => {
  it("takes the title and link from a shared page", () => {
    expect(p({ title: "Piranesi by Susanna Clarke | Goodreads", url: "https://example.com/b/1" })).toEqual({
      title: "Piranesi",
      creator: "Susanna Clarke",
      url: "https://example.com/b/1",
      note: undefined,
      isbn: undefined,
    });
  });
  it("finds a link inside the text, as Chrome on Android sends it", () => {
    expect(p({ text: "The best books of the year https://example.com/list" })).toMatchObject({
      title: "The best books of the year",
      creator: undefined,
      url: "https://example.com/list",
    });
  });
  it("keeps extra text as a note", () => {
    expect(p({ title: "Hooked", text: "Recommended on a podcast" })).toMatchObject({ title: "Hooked", note: "Recommended on a podcast" });
  });
  it("reads a Goodreads app style share", () => {
    expect(p({ text: "Check out Annihilation (Southern Reach, #1) by Jeff VanderMeer on Goodreads! https://www.goodreads.com/book/show/17934530-annihilation" })).toMatchObject({
      title: "Annihilation",
      creator: "Jeff VanderMeer",
      url: "https://www.goodreads.com/book/show/17934530-annihilation",
      note: undefined,
    });
    expect(p({ title: "Goodreads", text: "Check out this book on Goodreads: Piranesi by Susanna Clarke https://www.goodreads.com/book/show/50202953" })).toMatchObject({
      title: "Piranesi",
      creator: "Susanna Clarke",
    });
  });
  it("gets the ISBN, title and author from a Waterstones link", () => {
    const r = p({ text: "https://www.waterstones.com/book/piranesi/susanna-clarke/9781526622433" });
    expect(r).toMatchObject({ title: "Piranesi", creator: "Susanna Clarke", isbn: "9781526622433" });
    expect(p({ title: "Piranesi by Susanna Clarke | Waterstones", url: "https://www.waterstones.com/book/piranesi/susanna-clarke/9781526622433" })).toMatchObject({
      title: "Piranesi",
      creator: "Susanna Clarke",
      isbn: "9781526622433",
    });
  });
});

describe("cleanSharedTitle", () => {
  it("drops site names and formats", () => {
    expect(cleanSharedTitle("Piranesi by Susanna Clarke | Waterstones")).toBe("Piranesi by Susanna Clarke");
    expect(cleanSharedTitle("Piranesi by Susanna Clarke (Paperback)")).toBe("Piranesi by Susanna Clarke");
    expect(cleanSharedTitle("Piranesi by Susanna Clarke - Hardback - Waterstones")).toBe("Piranesi by Susanna Clarke");
    expect(cleanSharedTitle("I'm reading Piranesi by Susanna Clarke on Goodreads.")).toBe("Piranesi by Susanna Clarke");
    expect(cleanSharedTitle("Station Eleven")).toBe("Station Eleven");
  });
});

describe("fromBookUrl", () => {
  it("only trusts a valid ISBN", () => {
    expect(fromBookUrl("https://example.com/item/9781526622430").isbn).toBeUndefined();
    expect(fromBookUrl("https://example.com/item/9781526622433?ref=x").isbn).toBe("9781526622433");
    expect(fromBookUrl("not a url")).toEqual({});
  });
  it("reads a Goodreads slug", () => {
    expect(fromBookUrl("https://www.goodreads.com/book/show/17934530-annihilation")).toEqual({ isbn: undefined, title: "Annihilation" });
  });
});
