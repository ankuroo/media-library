import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { DexieRepository } from "./dexieRepository";
import { buildExampleLibrary, seedIfEmpty } from "./seed";
import type { Item } from "./types";
import { ImportError } from "./validate";

let repo: DexieRepository;
let dbn = 0;

const book = (over: Partial<Item> = {}): Item => ({
  id: crypto.randomUUID(),
  type: "book",
  title: "Wool",
  creator: "Hugh Howey",
  ownership: "owned",
  status: "unread",
  match_status: "matched",
  added_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-01T10:00:00.000Z",
  tags: [],
  details: {},
  ...over,
});

beforeEach(() => {
  repo = new DexieRepository(`test-${++dbn}`);
});

describe("items", () => {
  it("saves, reads and lists with filters", async () => {
    const a = book({ ownership: "wishlist" });
    const b = book({ status: "in_progress" });
    await repo.saveItem(a);
    await repo.saveItem(b);
    expect((await repo.getItem(a.id))?.title).toBe("Wool");
    expect(await repo.listItems()).toHaveLength(2);
    expect((await repo.listItems({ ownership: "wishlist" })).map((i) => i.id)).toEqual([a.id]);
    expect((await repo.listItems({ status: "in_progress", ownership: "owned" })).map((i) => i.id)).toEqual([b.id]);
    expect(await repo.listItems({ status: "in_progress", ownership: "wishlist" })).toEqual([]);
  });

  it("sets updated_at on save", async () => {
    const a = book();
    await repo.saveItem(a);
    const saved = await repo.getItem(a.id);
    expect(saved!.updated_at > a.updated_at).toBe(true);
  });

  it("passes container ownership down to its contents", async () => {
    const box = book({ title: "Verne", ownership: "wishlist", form: "collection", track_mode: "each_story" });
    await repo.saveItem(box);
    const story = book({ title: "Around the World", parent_id: box.id, ownership: "owned" });
    await repo.saveItem(story);
    expect((await repo.getItem(story.id))!.ownership).toBe("wishlist");

    await repo.saveItem({ ...box, ownership: "owned" });
    expect((await repo.getItem(story.id))!.ownership).toBe("owned");
    expect(await repo.listItems({ parent_id: box.id })).toHaveLength(1);
  });

  it("deleting a container removes contents and their queue entries, reflections and highlights", async () => {
    const box = book({ form: "collection", track_mode: "each_story" });
    const story = book({ parent_id: box.id });
    const other = book();
    for (const i of [box, story, other]) await repo.saveItem(i);
    await repo.saveQueue([{ item_id: story.id, position: 0 }, { item_id: other.id, position: 1 }]);
    await repo.saveReflection({ id: "r1", item_id: story.id, worked: [], didnt: [], created_at: "x" });
    await repo.saveHighlight({ id: "h1", item_id: box.id, title: "Fav" });

    await repo.deleteItem(box.id);
    expect((await repo.listItems()).map((i) => i.id)).toEqual([other.id]);
    expect((await repo.getQueue()).map((q) => q.item_id)).toEqual([other.id]);
    expect(await repo.listReflections(story.id)).toEqual([]);
    expect(await repo.listHighlights(box.id)).toEqual([]);
  });
});

describe("queue", () => {
  it("keeps the given order and renumbers positions", async () => {
    await repo.saveQueue([
      { item_id: "b", position: 7, reason: "second" },
      { item_id: "a", position: 2 },
    ]);
    expect(await repo.getQueue()).toEqual([
      { item_id: "b", position: 0, reason: "second" },
      { item_id: "a", position: 1 },
    ]);
  });
});

describe("settings", () => {
  it("returns defaults and merges patches", async () => {
    expect(await repo.getSettings()).toEqual({ theme: "system", dark_style: "slate" });
    await repo.saveSettings({ last_exported_at: "2026-12-09T00:00:00Z" });
    await repo.saveSettings({ theme: "dark" });
    expect(await repo.getSettings()).toEqual({ theme: "dark", dark_style: "slate", last_exported_at: "2026-12-09T00:00:00Z" });
  });
});

describe("export and import", () => {
  it("round-trips the whole library with no data loss", async () => {
    await repo.importAll(JSON.stringify(buildExampleLibrary(new Date("2026-12-09T12:00:00Z"))));
    await repo.saveSettings({ last_exported_at: "2026-12-01T00:00:00.000Z" });
    const first = await repo.exportAll();

    const other = new DexieRepository(`test-${++dbn}`);
    await other.importAll(first);
    const second = await other.exportAll();

    const strip = (s: string) => ({ ...JSON.parse(s), exported_at: null });
    expect(strip(second)).toEqual(strip(first));
    expect(JSON.parse(first).items.length).toBeGreaterThan(15);
  });

  it("keeps unknown detail fields through a round-trip", async () => {
    await repo.saveItem(book({ id: "x", details: { isbn: "9780000000000", custom: { a: 1 } } }));
    const other = new DexieRepository(`test-${++dbn}`);
    await other.importAll(await repo.exportAll());
    expect((await other.getItem("x"))!.details).toEqual({ isbn: "9780000000000", custom: { a: 1 } });
  });

  it("rejects a bad file and leaves the library untouched", async () => {
    const a = book();
    await repo.saveItem(a);
    await expect(repo.importAll("{nope")).rejects.toBeInstanceOf(ImportError);
    await expect(repo.importAll(JSON.stringify({ app: "other" }))).rejects.toThrow(/not a Library backup/);
    const bad = JSON.parse(await repo.exportAll());
    bad.items[0].status = "reading";
    await expect(repo.importAll(JSON.stringify(bad))).rejects.toThrow(/unknown status/);
    const orphan = JSON.parse(await repo.exportAll());
    orphan.queue = [{ item_id: "missing", position: 0 }];
    await expect(repo.importAll(JSON.stringify(orphan))).rejects.toThrow(/missing book/);
    expect((await repo.listItems()).map((i) => i.id)).toEqual([a.id]);
  });
});

describe("reading days", () => {
  it("adds books to days, keeps days when a book is deleted, and round-trips", async () => {
    await repo.saveItem(book({ id: "a" }));
    await repo.saveItem(book({ id: "b" }));
    await repo.addReading([
      { date: "2026-12-02", item_id: "a" },
      { date: "2026-12-01", item_id: "a" },
      { date: "2026-12-01", item_id: "b" },
    ]);
    await repo.addReading([{ date: "2026-12-01", item_id: "a" }]);
    expect(await repo.listReadingDays()).toEqual([
      { date: "2026-12-01", item_ids: ["a", "b"] },
      { date: "2026-12-02", item_ids: ["a"] },
    ]);
    await repo.deleteItem("a");
    expect(await repo.listReadingDays()).toEqual([
      { date: "2026-12-01", item_ids: ["b"] },
      { date: "2026-12-02", item_ids: [] },
    ]);
    const other = new DexieRepository(`test-${++dbn}`);
    await other.importAll(await repo.exportAll());
    expect(await other.listReadingDays()).toEqual(await repo.listReadingDays());
  });

  it("imports an older backup with no reading days", async () => {
    const old = JSON.parse(await repo.exportAll());
    delete old.reading_days;
    await repo.importAll(JSON.stringify(old));
    expect(await repo.listReadingDays()).toEqual([]);
  });

  it("rejects malformed reading days", async () => {
    const bad = JSON.parse(await repo.exportAll());
    bad.reading_days = [{ date: "1 Dec", item_ids: [] }];
    await expect(repo.importAll(JSON.stringify(bad))).rejects.toThrow(/reading_days/);
  });
});

describe("example seed", () => {
  it("has 15 top-level example books, all marked", async () => {
    expect(await seedIfEmpty(repo)).toBe(true);
    const all = await repo.listItems();
    expect(all.filter((i) => !i.parent_id)).toHaveLength(15);
    expect(all.every((i) => i.details.example === true && i.tags.includes("example"))).toBe(true);
    expect(await seedIfEmpty(repo)).toBe(false);
  });
});

describe("games", () => {
  const game = (over: Partial<Item> = {}): Item =>
    book({
      type: "game",
      title: "Hollow Knight",
      creator: "Team Cherry",
      details: {
        rawg_id: 9767,
        owned_on: ["switch", "pc"],
        plays_on: ["steam_deck"],
        store: "steam",
        hours_played: 14,
        palette: { base: "#04080b", accents: ["#4a8479", "#1d4940", "#91ada9"], source_image_id: "https://media.rawg.io/x.jpg" },
        hero: { mode: "own", svg: "<svg/>", own_svg: "<svg>mine</svg>", colours: 7, simplify: 2 },
      },
      ...over,
    });

  it("round-trips a game, leaving your own hero image and the RAWG key on the device", async () => {
    const g = game();
    await repo.saveItem(g);
    await repo.saveSettings({ rawg_key: "secret" });
    const json = await repo.exportAll();
    expect(json).not.toContain("mine");
    expect(json).not.toContain("secret");
    const file = JSON.parse(json);
    expect(file.format).toBe(2);
    expect(file.items[0].details.hero).toEqual({ mode: "converted", svg: "<svg/>", colours: 7, simplify: 2 });
    expect(file.items[0].details.palette.accents).toHaveLength(3);

    // On the same device, the import puts the device-only values back.
    await repo.importAll(json);
    const back = await repo.getItem(g.id);
    expect(back?.details.hero?.own_svg).toBe("<svg>mine</svg>");
    expect(back?.details.hero?.mode).toBe("own");
    expect((await repo.getSettings()).rawg_key).toBe("secret");

    // On a new device there is nothing to put back: the hero falls back to Converted.
    const fresh = new DexieRepository(`test-${++dbn}`);
    await fresh.importAll(json);
    expect((await fresh.getItem(g.id))?.details.hero?.mode).toBe("converted");
    expect((await fresh.getSettings()).rawg_key).toBeUndefined();
  });

  it("still imports format 1 backups", async () => {
    const file = JSON.parse(await repo.exportAll());
    file.format = 1;
    file.items = [book()];
    await repo.importAll(JSON.stringify(file));
    expect(await repo.listItems()).toHaveLength(1);
  });

  it("rejects malformed game details", async () => {
    const base = JSON.parse(await repo.exportAll());
    const bad = (details: object) => JSON.stringify({ ...base, items: [game({ details: details as Item["details"] })] });
    await expect(repo.importAll(bad({ owned_on: ["xbox"] }))).rejects.toThrow(/unknown platform/);
    await expect(repo.importAll(bad({ store: "gog" }))).rejects.toThrow(/unknown store/);
    await expect(repo.importAll(bad({ hours_played: -1 }))).rejects.toThrow(/hours/);
    await expect(repo.importAll(bad({ palette: { base: "#000000", accents: ["#111111"] } }))).rejects.toThrow(/palette/);
    await expect(repo.importAll(bad({ hero: { mode: "poster", colours: 7, simplify: 2 } }))).rejects.toThrow(/hero/);
    await expect(repo.importAll(bad({ wikidata_id: "hollow-knight" }))).rejects.toThrow(/wikidata_id/);
    await expect(repo.importAll(bad({ hero: { mode: "own", colours: 7, simplify: 2, own_palette: { base: "red" } } }))).rejects.toThrow(/hero/);
    const own_palette = { base: "#101010", accents: ["#aabbcc", "#ccbbaa", "#bbccaa"], source_image_id: "own" };
    await expect(repo.importAll(bad({ wikidata_id: "Q29300592", hero: { mode: "converted", colours: 7, simplify: 2, own_palette } }))).resolves.toBeUndefined();
    await expect(repo.importAll(bad({ hero: { mode: "converted", colours: 7, simplify: 2 } }))).resolves.toBeUndefined();
  });
});
