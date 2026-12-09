import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { repo } from "../data";
import type { Item } from "../data/types";
import { blankGame } from "../domain/gameMatch";
import { CHOSEN } from "../domain/palette";
import hollow from "../metadata/fixtures/wikidata-search-hollow.json";

// The hero worker cannot run here: each image "reads" as one strong colour, named by the source.
vi.mock("../hero", async () => {
  const { hexToRgb, rgbToLab } = await import("../domain/colour");
  const hexToLab = (h: string) => rgbToLab(hexToRgb(h));
  return {
    drawShapeHero: async (source: string, style: string) => `<svg>${style} of ${source}</svg>`,
    convertImage: async (source: string | Blob) => {
      const hex = typeof source === "string" ? (source.includes("shot") ? "#2050c0" : "#c03020") : "#20a050";
      return { svg: `<svg>${hex}</svg>`, clusters: [{ lab: hexToLab(hex), share: 0.7 }, { lab: hexToLab("#101010"), share: 0.3 }] };
    },
  };
});

const { chooseGeneratedPalette, chooseOwnPalette, drawHeroStyle, paletteFromFile, readGameArt, searchGames, setOwnImage } = await import("./games");

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("game search with the Wikidata backup", () => {
  beforeEach(() => vi.stubGlobal("navigator", { onLine: true }));
  afterEach(() => vi.unstubAllGlobals());

  it("searches Wikidata when there is no RAWG key, and says why", async () => {
    const fetch = vi.fn(async (_url: string) => json(hollow));
    vi.stubGlobal("fetch", fetch);
    await repo.saveSettings({ rawg_key: undefined });
    const r = await searchGames("hollow knight");
    expect(r.backup).toBe("no-key");
    expect(r.results[0]).toMatchObject({ source: "wikidata", title: "Hollow Knight" });
    expect(fetch.mock.calls.every(([u]) => u.startsWith("https://query.wikidata.org/"))).toBe(true);
  });

  it("uses RAWG when it works, and Wikidata when RAWG refuses the key or is down", async () => {
    await repo.saveSettings({ rawg_key: "k" });
    vi.stubGlobal("fetch", async (url: string) => (url.includes("rawg.io") ? json({ results: [{ id: 9767, name: "Hollow Knight" }] }) : json(hollow)));
    expect(await searchGames("hollow")).toEqual({ results: [expect.objectContaining({ source: "rawg", rawg_id: 9767 })] });
    vi.stubGlobal("fetch", async (url: string) => (url.includes("rawg.io") ? json({}, 401) : json(hollow)));
    expect((await searchGames("hollow")).backup).toBe("bad-key");
    vi.stubGlobal("fetch", async (url: string) => (url.includes("rawg.io") ? json({}, 502) : json(hollow)));
    expect((await searchGames("hollow")).backup).toBe("unreachable");
  });

  it("shows RAWG's reason when Wikidata fails too", async () => {
    await repo.saveSettings({ rawg_key: "k" });
    vi.stubGlobal("fetch", async (url: string) => (url.includes("rawg.io") ? json({}, 401) : json({}, 503)));
    await expect(searchGames("hollow")).rejects.toMatchObject({ reason: "bad-key" });
  });
});

describe("where the palette comes from", () => {
  let id = 0;
  const game = async (details: Item["details"] = {}) => {
    const g = blankGame(`p${++id}`);
    await repo.saveItem({ ...g, title: "Hollow Knight", details: { ...g.details, image_url: "https://media.rawg.io/main.jpg", screenshots: ["https://media.rawg.io/shot.jpg"], ...details } });
    return g.id;
  };
  const palette = async (gid: string) => (await repo.getItem(gid))!.details.palette!;
  beforeEach(() => vi.stubGlobal("navigator", { onLine: true }));
  afterEach(() => vi.unstubAllGlobals());

  it("reads the cover art, another image, or the same image again", async () => {
    const gid = await game();
    expect(await readGameArt(gid)).toBe(true);
    const main = await palette(gid);
    expect(main).toMatchObject({ source_image_id: "https://media.rawg.io/main.jpg" });
    expect(main.generated).toBeUndefined();

    await readGameArt(gid, { source: "https://media.rawg.io/shot.jpg" });
    expect((await palette(gid)).source_image_id).toBe("https://media.rawg.io/shot.jpg");
    expect((await palette(gid)).base).not.toBe(main.base);

    // Retuning the hero keeps the palette; recalculating reads it again.
    await repo.saveItem({ ...(await repo.getItem(gid))!, details: { ...(await repo.getItem(gid))!.details, palette: { ...(await palette(gid)), base: "#000000" } } });
    await readGameArt(gid, { colours: 5 });
    expect((await palette(gid)).base).toBe("#000000");
    await readGameArt(gid, { source: "https://media.rawg.io/shot.jpg", fresh: true });
    expect((await palette(gid)).base).not.toBe("#000000");
  });

  it("takes colours from a chosen image, and keeps them when the hero is retuned", async () => {
    const gid = await game();
    await readGameArt(gid);
    expect(await paletteFromFile(gid, new Blob(["x"]))).toBe(true);
    const fromFile = await palette(gid);
    expect(fromFile.source_image_id).toBe("file");
    await readGameArt(gid, { simplify: 3 });
    expect(await palette(gid)).toEqual(fromFile);
    expect((await repo.getItem(gid))!.details.hero?.simplify).toBe(3);
  });

  it("offers your own hero image's colours without switching to them", async () => {
    const gid = await game();
    await readGameArt(gid);
    const before = await palette(gid);
    await setOwnImage(gid, new Blob(["mine"]));
    const item = (await repo.getItem(gid))!;
    expect(item.details.hero?.own_palette?.source_image_id).toBe("own");
    expect(await palette(gid)).toEqual(before);
    expect(await chooseOwnPalette(gid)).toBe(true);
    expect(await palette(gid)).toEqual(item.details.hero?.own_palette);
    await readGameArt(gid, { colours: 9 });
    expect((await palette(gid)).source_image_id).toBe("own");
  });

  it("goes back to generated colours by choice, and the art is not read over them", async () => {
    const gid = await game();
    await readGameArt(gid);
    await chooseGeneratedPalette(gid);
    expect(await palette(gid)).toMatchObject({ generated: true, source_image_id: CHOSEN });
    await readGameArt(gid, { colours: 5 });
    expect(await palette(gid)).toMatchObject({ generated: true, source_image_id: CHOSEN });
    await readGameArt(gid, { source: "https://media.rawg.io/main.jpg" });
    expect((await palette(gid)).generated).toBeUndefined();
  });
});

describe("Shapes and Poster heroes", () => {
  beforeEach(() => vi.stubGlobal("navigator", { onLine: true }));
  afterEach(() => vi.unstubAllGlobals());

  it("draws from the art once, keeps it while the hero is retuned, and redraws for new art", async () => {
    const g = blankGame("s1");
    await repo.saveItem({ ...g, details: { ...g.details, image_url: "https://media.rawg.io/main.jpg", screenshots: ["https://media.rawg.io/shot.jpg"] } });
    await readGameArt("s1");
    expect(await drawHeroStyle("s1", "poster")).toBe(true);
    let hero = (await repo.getItem("s1"))!.details.hero!;
    expect(hero.poster_svg).toBe("<svg>poster of https://media.rawg.io/main.jpg</svg>");
    expect(hero.art_source).toBe("https://media.rawg.io/main.jpg");

    await readGameArt("s1", { colours: 5 });
    expect((await repo.getItem("s1"))!.details.hero?.poster_svg).toBe(hero.poster_svg);

    await repo.saveItem({ ...(await repo.getItem("s1"))!, details: { ...(await repo.getItem("s1"))!.details, hero: { ...hero, mode: "poster" } } });
    await readGameArt("s1", { source: "https://media.rawg.io/shot.jpg" });
    await vi.waitFor(async () => expect((await repo.getItem("s1"))!.details.hero?.poster_svg).toBe("<svg>poster of https://media.rawg.io/shot.jpg</svg>"));
    hero = (await repo.getItem("s1"))!.details.hero!;
    expect(hero.shapes_svg).toBeUndefined();
  });

  it("needs art", async () => {
    await repo.saveItem(blankGame("s2"));
    expect(await drawHeroStyle("s2", "shapes")).toBe(false);
  });
});

describe("auto-matching quick-added games", () => {
  beforeEach(() => vi.stubGlobal("navigator", { onLine: true }));
  afterEach(() => vi.unstubAllGlobals());

  it("fills in a game whose title has one clear match, and leaves the rest", async () => {
    const { autoMatchGames } = await import("./useGameAutoMatch");
    await repo.saveSettings({ rawg_key: undefined });
    vi.stubGlobal("fetch", async () => json(hollow)); // Wikidata: Hollow Knight, Hollow Knight: Silksong
    // Games from the tests above share the database; a game already called Hollow Knight would (rightly) block the match.
    for (const i of await repo.listItems()) await repo.deleteItem(i.id);
    const quick = (id: string, title: string): Item => ({ ...blankGame(id), title, match_status: "unverified", ownership: "inbox" });
    await repo.saveItem({ ...quick("q1", "hollow knight"), notes: "from Sam" });
    await repo.saveItem(quick("q2", "Hollow")); // no exact title
    const ids = await autoMatchGames();
    expect(ids).toEqual(["q1"]);
    const q1 = (await repo.getItem("q1"))!;
    expect(q1).toMatchObject({ title: "Hollow Knight", match_status: "matched", notes: "from Sam", ownership: "inbox" });
    expect(q1.details.wikidata_id).toBe("Q29300592");
    expect((await repo.getItem("q2"))!.match_status).toBe("unverified");

    // A second copy of a game already in the library is left for you.
    await repo.saveItem(quick("q4", "Hollow Knight"));
    expect(await autoMatchGames()).toEqual([]);
    expect((await repo.getItem("q4"))!.match_status).toBe("unverified");

    // Offline: nothing is tried.
    await repo.saveItem(quick("q3", "hollow knight silksong"));
    vi.stubGlobal("navigator", { onLine: false });
    expect(await autoMatchGames()).toEqual([]);
  });
});
