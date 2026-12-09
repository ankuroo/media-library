import { describe, expect, it } from "vitest";
import hades from "./fixtures/wikidata-search-hades.json";
import hollow from "./fixtures/wikidata-search-hollow.json";
import { GameLookupError } from "./games";
import type { Fetcher } from "./types";
import { fromWikidata, rankMatches, searchQuery, searchText, steamAppId, steamArt, Wikidata, type WikidataRow } from "./wikidata";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const rows = (d: { results: { bindings: unknown[] } }) => d.results.bindings as WikidataRow[];

function fake(answer: (url: string) => Response | Promise<Response>) {
  const calls: { url: string; headers?: Record<string, string> }[] = [];
  const f: Fetcher = async (url, init) => {
    calls.push({ url, headers: init?.headers });
    return answer(url);
  };
  return Object.assign(f, { calls });
}

describe("Wikidata, the backup game lookup", () => {
  it("turns a search row into a game match, with English or default (mul) labels", () => {
    const [hk] = rows(hollow).map(fromWikidata);
    expect(hk).toMatchObject({
      source: "wikidata",
      wikidata_id: "Q29300592",
      title: "Hollow Knight",
      developer: "Team Cherry",
      released: 2017,
      available_on: ["PC", "PS5", "PS4", "Switch 2", "Switch", "Xbox Series", "Xbox One", "macOS", "Linux"],
      tags: [],
      image_url: "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/367520/library_hero.jpg",
    });
    expect(hk?.screenshots).toEqual([
      "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/367520/header.jpg",
      "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/367520/library_600x900_2x.jpg",
    ]);
    expect(hk?.rawg_id).toBeUndefined();
    expect(hk?.description).toBeUndefined(); // "2017 video game" adds nothing
    expect(fromWikidata({ item: { value: "http://www.wikidata.org/entity/Q1" }, label_mul: { value: "Tetris" } })?.title).toBe("Tetris");
    expect(fromWikidata({ item: { value: "http://www.wikidata.org/entity/Q1" } })).toBeNull();
  });

  it("keeps the Commons file name until details turn it into an image address", () => {
    const m = fromWikidata({
      item: { value: "http://www.wikidata.org/entity/Q49740" },
      label_en: { value: "Minecraft" },
      image: { value: "http://commons.wikimedia.org/wiki/Special:FilePath/Minecraft%20-%20Block%20breaking.png" },
    });
    expect(m?.image_url).toBe("commons:Minecraft - Block breaking.png");
    // Steam art wins over a Commons image; a malformed Steam id is ignored.
    const both = (steam: string) => fromWikidata({ item: { value: "http://www.wikidata.org/entity/Q49740" }, label_en: { value: "Minecraft" }, image: { value: "http://commons.wikimedia.org/wiki/Special:FilePath/M.png" }, steam: { value: steam } });
    expect(both("1145360")?.image_url).toBe(steamArt("1145360").image_url);
    expect(both("../x")?.image_url).toBe("commons:M.png");
  });

  it("reads the Steam app id back from a Steam image address, for the credit", () => {
    expect(steamAppId(steamArt("367520").screenshots[1])).toBe("367520");
    expect(steamAppId("https://cdn.akamai.steamstatic.com/steam/apps/220/header.jpg")).toBe("220");
    expect(steamAppId("https://media.rawg.io/media/games/x.jpg")).toBeUndefined();
    expect(steamAppId(undefined)).toBeUndefined();
  });

  it("puts the game whose title is what you typed first", () => {
    expect(rankMatches("hades", rows(hades)).map((m) => m.title).slice(0, 2)).toEqual(["Hades", "Hades II"]);
  });

  it("keeps typed text from breaking the query or adding search operators", () => {
    expect(searchText('Zelda: "Breath" \\ haswbstatement:P31=Q5')).toBe("Zelda: Breath haswbstatement P31=Q5");
    expect(searchQuery("x")).toContain('mwapi:srsearch "x haswbstatement:P31=Q7889"');
    expect(searchQuery("x")).toContain("wdt:P1733"); // Steam app id
  });

  it("searches the query service without a key, naming the app in the header Wikimedia asks for", async () => {
    const f = fake(() => json(hollow));
    const [hk] = await new Wikidata(f, () => true).search("  hollow knight ");
    expect(hk.title).toBe("Hollow Knight");
    expect(f.calls[0].url).toMatch(/^https:\/\/query\.wikidata\.org\/sparql\?format=json&query=/);
    expect(f.calls[0].headers?.["Api-User-Agent"]).toMatch(/MediaLibraryCurator/);
    expect(await new Wikidata(f, () => true).search("  ")).toEqual([]);
  });

  it("says offline or unreachable plainly", async () => {
    await expect(new Wikidata(fake(() => json({})), () => false).search("x")).rejects.toMatchObject({ reason: "offline" });
    await expect(new Wikidata(fake(() => json({}, 500)), () => true).search("x")).rejects.toBeInstanceOf(GameLookupError);
    const down: Fetcher = async () => {
      throw new TypeError("network");
    };
    await expect(new Wikidata(down, () => true).search("x")).rejects.toMatchObject({ reason: "unreachable" });
  });

  it("asks Commons for a readable image, and goes without one if that fails", async () => {
    const thumb = "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/49/M.png/960px-M.png";
    const ok = fake(() => json({ query: { pages: { "1": { imageinfo: [{ thumburl: `${thumb}?utm_source=x` }] } } } }));
    const base = { source: "wikidata" as const, wikidata_id: "Q49740", title: "Minecraft", available_on: [], genres: [], tags: [], screenshots: [] };
    const m = await new Wikidata(ok, () => true).details({ ...base, image_url: "commons:M.png" });
    expect(ok.calls[0].url).toContain("origin=*");
    expect(m.image_url).toBe(thumb);
    const bad = fake(() => json({ query: { pages: { "1": { imageinfo: [{ thumburl: "https://evil.example/x.png" }] } } } }));
    expect((await new Wikidata(bad, () => true).details({ ...base, image_url: "commons:M.png" })).image_url).toBeUndefined();
    const fail = fake(() => json({}, 500));
    expect((await new Wikidata(fail, () => true).details({ ...base, image_url: "commons:M.png" })).image_url).toBeUndefined();
    expect(await new Wikidata(fail, () => true).details(base)).toBe(base);
  });
});
