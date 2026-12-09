import { describe, expect, it } from "vitest";
import type { Item } from "../data/types";
import { addHours, forExport, gameGenreFrom, keepDeviceOnly, platformsOf, statusLabel, words } from "./games";

const g = (details: Item["details"] = {}): Item => ({
  id: "g1",
  type: "game",
  title: "Hades",
  creator: "Supergiant Games",
  ownership: "owned",
  status: "unread",
  match_status: "matched",
  added_at: "2026-12-01T10:00:00.000Z",
  updated_at: "2026-12-01T10:00:00.000Z",
  tags: [],
  details,
});

describe("games", () => {
  it("uses game words for the same stored statuses", () => {
    expect(statusLabel("game", "unread")).toBe("Unplayed");
    expect(statusLabel("game", "in_progress")).toBe("Playing");
    expect(statusLabel("book", "in_progress")).toBe("In progress");
    expect(words("game").stillTo).toBe("Owned, still to play");
  });

  it("lists owned and played platforms once, in order", () => {
    expect(platformsOf(g({ owned_on: ["switch", "pc"], plays_on: ["steam_deck", "pc"] }))).toEqual(["pc", "steam_deck", "switch"]);
    expect(platformsOf(g())).toEqual([]);
  });

  it("adds hours and ignores nonsense", () => {
    expect(addHours(g(), 1.5).details.hours_played).toBe(1.5);
    expect(addHours(g({ hours_played: 14 }), 0.25).details.hours_played).toBe(14.3);
    expect(addHours(g({ hours_played: 2 }), -3).details.hours_played).toBe(2);
    expect(addHours(g(), NaN).details.hours_played).toBeUndefined();
  });

  it("keeps your own hero out of exports and puts it back on the same device", () => {
    const here = g({ hero: { mode: "own", svg: "<svg/>", own_svg: "<svg>mine</svg>", colours: 7, simplify: 2 } });
    const out = forExport(here);
    expect(out.details.hero).toEqual({ mode: "converted", svg: "<svg/>", colours: 7, simplify: 2 });
    expect(forExport(g({ hero: { mode: "original", colours: 5, simplify: 1 } })).details.hero?.mode).toBe("original");
    expect(keepDeviceOnly(out, here).details.hero).toEqual(here.details.hero);
    expect(keepDeviceOnly(out, undefined)).toBe(out);
  });

  it("maps RAWG genres and tags to the starting list", () => {
    expect(gameGenreFrom(["Action", "Indie", "Platformer"])).toBe("Platformer");
    expect(gameGenreFrom(["Action", "Indie", "RPG"], ["Roguelike", "Singleplayer"])).toBe("Roguelike");
    expect(gameGenreFrom(["Action", "Adventure"])).toBe("Adventure");
    expect(gameGenreFrom(["Role Playing Games"])).toBe("RPG");
    expect(gameGenreFrom(["Racing"])).toBe("Sports and Racing");
    expect(gameGenreFrom(["Board Games"])).toBeUndefined();
  });

  it("maps Wikidata genre names too", () => {
    expect(gameGenreFrom(["2D platform game", "soulsvania", "Metroidvania"])).toBe("Platformer");
    expect(gameGenreFrom(["roguelike"])).toBe("Roguelike");
    expect(gameGenreFrom(["survival horror game"])).toBe("Horror");
    expect(gameGenreFrom(["farm life sim"])).toBe("Simulation");
    expect(gameGenreFrom(["soulslike", "action role-playing game"])).toBe("RPG");
    expect(gameGenreFrom(["action-adventure game"])).toBe("Adventure");
  });
});
