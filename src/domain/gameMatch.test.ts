import { describe, expect, it } from "vitest";
import type { Item } from "../data/types";
import type { GameMatch } from "../metadata/rawg";
import { applyGameMatch, blankGame, findGameDuplicate, gameMatchToItem, withGeneratedPalette } from "./gameMatch";

const hk: GameMatch = {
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

  it("finds a game already in the library", () => {
    const g = gameMatchToItem(hk, "g1", "owned", { owned_on: [] });
    const book: Item = { ...g, id: "b1", type: "book", details: {} };
    expect(findGameDuplicate([book, g], { rawg_id: 9767, title: "x" })?.id).toBe("g1");
    expect(findGameDuplicate([book, { ...g, details: {} }], { rawg_id: 1, title: "The Hollow Knight" })?.id).toBe("g1");
    expect(findGameDuplicate([book], hk)).toBeUndefined();
    expect(findGameDuplicate([g], hk, "g1")).toBeUndefined();
  });
});
