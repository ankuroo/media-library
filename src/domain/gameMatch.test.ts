import { describe, expect, it } from "vitest";
import type { Item } from "../data/types";
import type { GameMatch } from "../metadata/games";
import { applyGameMatch, blankGame, findGameDuplicate, gameMatchToItem, gamesToAutoMatch, pickAutoMatch, withGeneratedPalette } from "./gameMatch";

const hk: GameMatch = {
  source: "rawg",
  rawg_id: 9767,
  slug: "hollow-knight",
  title: "Hollow Knight",
  developer: "Team Cherry",
  released: 2017,
  available_on: ["PC", "PS4", "Switch"],
  genres: ["Action", "Indie", "Platformer"],
  tags: [],
  image_url: "https://media.rawg.io/hk.jpg",
  screenshots: ["https://media.rawg.io/s1.jpg"],
  playtime: 7,
};

describe("game matches", () => {
  it("makes a game with your platforms and store, and a generated palette until the art is read", () => {
    const g = gameMatchToItem(hk, "g1", "owned", { owned_on: ["switch", "steam_deck"], store: "steam" }, "2026-12-09T10:00:00.000Z");
    expect(g).toMatchObject({ type: "game", title: "Hollow Knight", creator: "Team Cherry", genre: "Platformer", ownership: "owned", status: "unread", match_status: "matched" });
    expect(g.details).toMatchObject({ rawg_id: 9767, owned_on: ["switch", "steam_deck"], plays_on: ["switch", "steam_deck"], store: "steam", time_to_beat: 7, released: 2017 });
    expect(g.details.palette?.generated).toBe(true);
    expect(g.details.hero).toEqual({ mode: "converted", colours: 7, simplify: 2 });
  });

  it("fills a quick capture without touching what you entered", () => {
    const quick: Item = {
      ...withGeneratedPalette({ ...blankGame("q1"), title: "hollow night", ownership: "inbox", match_status: "unverified", notes: "Priya says", rating: 4 }),
      details: { ...blankGame("q1").details, owned_on: ["pc"], hours_played: 3 },
    };
    const art = { ...quick, details: { ...quick.details, palette: { base: "#000000", accents: ["#111111", "#222222", "#333333"] as [string, string, string] } } };
    const m = applyGameMatch(quick, hk);
    expect(m).toMatchObject({ title: "Hollow Knight", creator: "Team Cherry", match_status: "matched", ownership: "inbox", notes: "Priya says", rating: 4 });
    expect(m.details).toMatchObject({ owned_on: ["pc"], hours_played: 3, rawg_id: 9767, image_url: "https://media.rawg.io/hk.jpg" });
    expect(applyGameMatch(art, hk).details.palette?.base).toBe("#000000"); // read from art: kept
  });

  it("makes a game from a Wikidata match, with its id and no RAWG ids", () => {
    const wd: GameMatch = { ...hk, source: "wikidata", rawg_id: undefined, slug: undefined, wikidata_id: "Q29300592", image_url: undefined, screenshots: [], playtime: undefined };
    const g = gameMatchToItem(wd, "g2", "owned", { owned_on: [] });
    expect(g.details).toMatchObject({ wikidata_id: "Q29300592", released: 2017 });
    expect(g.details.rawg_id).toBeUndefined();
    expect(g.details.rawg_slug).toBeUndefined();
    expect(g.details.palette?.generated).toBe(true);

    // Looked up on RAWG later: RAWG's facts and art come in, both ids stay, your hours too.
    const later = applyGameMatch({ ...g, details: { ...g.details, hours_played: 5, available_on: ["PC"] } }, hk);
    expect(later.details).toMatchObject({ rawg_id: 9767, rawg_slug: "hollow-knight", wikidata_id: "Q29300592", hours_played: 5, available_on: ["PC", "PS4", "Switch"], image_url: "https://media.rawg.io/hk.jpg" });
  });

  it("finds a game already in the library", () => {
    const g = gameMatchToItem(hk, "g1", "owned", { owned_on: [] });
    const book: Item = { ...g, id: "b1", type: "book", details: {} };
    expect(findGameDuplicate([book, g], { rawg_id: 9767, title: "x" })?.id).toBe("g1");
    expect(findGameDuplicate([book, { ...g, details: {} }], { rawg_id: 1, title: "The Hollow Knight" })?.id).toBe("g1");
    expect(findGameDuplicate([book], hk)).toBeUndefined();
    expect(findGameDuplicate([g], hk, "g1")).toBeUndefined();
    // No ids on either side is not a match; a Wikidata id is.
    const typed = { ...g, id: "g3", title: "Celeste", details: {} };
    expect(findGameDuplicate([typed], { title: "Hades" })).toBeUndefined();
    expect(findGameDuplicate([{ ...typed, details: { wikidata_id: "Q1" } }], { title: "Other", wikidata_id: "Q1" })?.id).toBe("g3");
  });

  it("fills a quick add by itself only when one result has its title", () => {
    const m = (title: string, id: number): GameMatch => ({ ...hk, title, rawg_id: id });
    expect(pickAutoMatch("hollow knight", [m("Hollow Knight", 1), m("Hollow Knight: Silksong", 2)])?.rawg_id).toBe(1);
    expect(pickAutoMatch("Witness", [m("The Witness", 3)])?.rawg_id).toBe(3);
    expect(pickAutoMatch("Prey", [m("Prey", 4), m("Prey", 5)])).toBeUndefined(); // 2006 and 2017
    expect(pickAutoMatch("Hollow", [m("Hollow Knight", 1)])).toBeUndefined();
  });

  it("lists quick-added games waiting for details, oldest first, not passed ones", () => {
    const g = (id: string, added_at: string, extra: Partial<Item> = {}): Item => ({ ...blankGame(id), title: id, added_at, match_status: "unverified", ...extra });
    const items = [g("b", "2026-12-02"), g("a", "2026-12-01"), g("p", "2026-11-01", { ownership: "passed" }), g("m", "2026-11-01", { match_status: "matched" }), { ...g("book", "2026-11-01"), type: "book" as const }];
    expect(gamesToAutoMatch(items).map((i) => i.id)).toEqual(["a", "b"]);
  });
});
