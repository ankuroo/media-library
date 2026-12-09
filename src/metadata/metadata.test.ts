import { describe, expect, it } from "vitest";
import gbWool from "./fixtures/gb-isbn-wool.json";
import olEdCthulhu from "./fixtures/ol-edition-cthulhu.json";
import olEdWool from "./fixtures/ol-edition-wool.json";
import olIsbnCthulhu from "./fixtures/ol-isbn-search-cthulhu.json";
import olIsbnWool from "./fixtures/ol-isbn-search-wool.json";
import olSearchWool from "./fixtures/ol-search-wool.json";
import olWorkWool from "./fixtures/ol-work-wool.json";
import { GoogleBooks } from "./googleBooks";
import { cleanIsbn, toIsbn13 } from "./isbn";
import { Lookup } from "./lookup";
import { OpenLibrary, plainDescription } from "./openLibrary";
import { cleanSubjects } from "./subjects";
import { LookupError, type Fetcher } from "./types";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

/** A fake network: first matching rule answers. Records the URLs asked for. */
function fakeFetch(rules: [RegExp, () => Response | Promise<Response>][]): Fetcher & { calls: string[] } {
  const calls: string[] = [];
  const f = (async (url: string) => {
    calls.push(url);
    const r = rules.find(([re]) => re.test(url));
    return r ? r[1]() : json({}, 404);
  }) as Fetcher & { calls: string[] };
  f.calls = calls;
  return f;
}

const olRules: [RegExp, () => Response][] = [
  [/search\.json\?q=isbn:9781476733951/, () => json(olIsbnWool)],
  [/isbn\/9781476733951\.json/, () => json(olEdWool)],
  [/search\.json\?q=isbn:9780141182346/, () => json(olIsbnCthulhu)],
  [/isbn\/9780141182346\.json/, () => json(olEdCthulhu)],
  [/works\/OL16800608W\.json/, () => json(olWorkWool)],
  [/works\/.*\.json/, () => json({ key: "/works/x" })],
  [/search\.json\?q=wool/, () => json(olSearchWool)],
  [/search\.json/, () => json({ docs: [] })],
];

describe("isbn", () => {
  it("cleans, validates and converts", () => {
    expect(cleanIsbn("978-1-4767-3395-1")).toBe("9781476733951");
    expect(toIsbn13("978-1-4767-3395-1")).toBe("9781476733951");
    expect(toIsbn13("1476733953")).toBe("9781476733951");
    expect(toIsbn13("0-14-118234-X")).toBeUndefined(); // bad check digit
    expect(toIsbn13("9781476733952")).toBeUndefined();
    expect(toIsbn13("5012345678900")).toBeUndefined(); // an EAN that is not a book
  });
});

describe("cleanSubjects", () => {
  it("drops noise, merges plurals and keeps at most 8", () => {
    expect(cleanSubjects(olWorkWool.subjects)).toEqual([
      "Scifi",
      "Dystopia",
      "Post Apocalyptic",
      "Apocalyptic",
      "Science Fiction",
      "Subterranean Civilization",
      "Science fiction, general",
      "Dystopian",
    ]);
    expect(cleanSubjects(["Fiction / Science Fiction / Apocalyptic & Post-Apocalyptic"])).toEqual(["Science Fiction", "Apocalyptic & Post-Apocalyptic"]);
    expect(cleanSubjects(["nyt:x=1", "Large type books", "Cthulhu (Fictitious character)"])).toEqual([]);
  });
});

describe("OpenLibrary", () => {
  it("searches by text", async () => {
    const r = await new OpenLibrary(fakeFetch(olRules)).search("wool howey");
    expect(r[0]).toMatchObject({ title: "Wool", creator: "Hugh Howey", first_published: 2011, pages: 552, ids: { openlibrary_work: "OL16800608W" } });
    expect(r.map((m) => m.title)).toContain("Wool omnibus");
  });

  it("looks up an ISBN with edition details and the work's description", async () => {
    const f = fakeFetch(olRules);
    const m = await new OpenLibrary(f).byIsbn("9781476733951");
    expect(m).toMatchObject({
      title: "Wool",
      creator: "Hugh Howey",
      isbn: "9781476733951",
      pages: 508, // the edition's own count beats the work median
      publisher: "Simon & Schuster",
      ids: { openlibrary_work: "OL16800608W", openlibrary_edition: expect.any(String) },
    });
    expect(m!.description).toMatch(/^They live beneath the earth/);
    expect(f.calls.some((u) => u.includes("/works/OL16800608W.json"))).toBe(true);
  });

  it("returns null for an unknown ISBN and throws when the service is down", async () => {
    expect(await new OpenLibrary(fakeFetch(olRules)).byIsbn("9780000000002")).toBeNull();
    const down = fakeFetch([[/./, () => json({}, 503)]]);
    await expect(new OpenLibrary(down).search("x")).rejects.toBeInstanceOf(LookupError);
  });
});

describe("GoogleBooks", () => {
  it("maps a volume", async () => {
    const m = await new GoogleBooks(fakeFetch([[/isbn:9781476733951/, () => json(gbWool)]])).byIsbn("9781476733951");
    expect(m).toMatchObject({
      source: "googlebooks",
      title: "Wool",
      creator: "Hugh Howey",
      pages: 528,
      first_published: 2013,
      isbn: "9781476733951",
      description: "Thousands of them have lived underground.",
      ids: { google_books_id: "sample-wool-id" },
    });
  });
});

describe("Lookup", () => {
  const opts = { minGapMs: 0, timeoutMs: 200, isOnline: () => true };

  it("uses Open Library first", async () => {
    const ol = fakeFetch(olRules);
    const gb = fakeFetch([[/./, () => json(gbWool)]]);
    const m = await new Lookup([new OpenLibrary(ol), new GoogleBooks(gb)], opts).byIsbn("9781476733951");
    expect(m?.source).toBe("openlibrary");
    expect(gb.calls).toEqual([]);
  });

  it("falls back to Google Books when Open Library fails, times out or finds nothing", async () => {
    const gb = () => new GoogleBooks(fakeFetch([[/./, () => json(gbWool)]]));
    const down = new OpenLibrary(fakeFetch([[/./, () => json({}, 500)]]));
    const slow = new OpenLibrary(fakeFetch([[/./, () => new Promise<Response>(() => {})]]));
    const empty = new OpenLibrary(fakeFetch([[/./, () => json({ docs: [] })]]));
    for (const ol of [down, slow, empty]) {
      expect((await new Lookup([ol, gb()], opts).byIsbn("9781476733951"))?.source).toBe("googlebooks");
    }
  });

  it("tells offline, unreachable and not found apart", async () => {
    const off = new Lookup([new OpenLibrary(fakeFetch(olRules))], { ...opts, isOnline: () => false });
    await expect(off.search("wool")).rejects.toMatchObject({ reason: "offline" });
    const broken = new Lookup([new OpenLibrary(fakeFetch([[/./, () => json({}, 500)]])), new GoogleBooks(fakeFetch([[/./, () => json({}, 500)]]))], opts);
    await expect(broken.search("wool")).rejects.toMatchObject({ reason: "unreachable" });
    const none = new Lookup([new OpenLibrary(fakeFetch(olRules)), new GoogleBooks(fakeFetch([[/./, () => json({})]]))], opts);
    expect(await none.search("zzzz")).toEqual([]);
  });

  it("caches answers for the session", async () => {
    const ol = fakeFetch(olRules);
    const l = new Lookup([new OpenLibrary(ol)], opts);
    await l.search("Wool  howey");
    await l.search("wool howey");
    expect(ol.calls).toHaveLength(1);
  });
});

describe("plainDescription", () => {
  it("strips Open Library's Markdown and footnotes", () => {
    const raw =
      "**From the *New York Times* bestselling author of _Jonathan Strange_**, a novel.\r\n\r\nSee [the site](https://x.y) ([source][1])\r\n\r\n----------\r\nContains: Book 1\r\n\r\n[1]: https://example.com";
    expect(plainDescription(raw)).toBe("From the New York Times bestselling author of Jonathan Strange, a novel.\n\nSee the site");
    expect(plainDescription("  ")).toBeUndefined();
  });
});
