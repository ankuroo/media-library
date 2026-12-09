// Turning RAWG results into games in the library, and recognising games already there.
import type { GameDetails, Item, Platform, Store } from "../data/types";
import type { GameMatch } from "../metadata/rawg";
import { DEFAULT_HERO, gameGenreFrom } from "./games";
import { blankItem, type Destination } from "./newItem";
import { generatedPalette } from "./palette";

/** A blank game with every required field set and a generated palette. */
export function blankGame(id: string, now?: string): Item {
  return { ...blankItem(id, now), type: "game", details: { hero: { ...DEFAULT_HERO } } };
}

/** Gives a game the generated palette its title, genre and tone call for, unless it has one from art. */
export function withGeneratedPalette(item: Item): Item {
  if (item.type !== "game" || (item.details.palette && !item.details.palette.generated)) return item;
  return { ...item, details: { ...item.details, palette: generatedPalette(item) } };
}

export function gameDetails(m: GameMatch): GameDetails & { description?: string } {
  const d: GameDetails & { description?: string } = {
    rawg_id: m.rawg_id,
    rawg_slug: m.slug,
    released: m.released,
    available_on: m.available_on.length ? m.available_on : undefined,
    image_url: m.image_url,
    screenshots: m.screenshots.length ? m.screenshots : undefined,
    time_to_beat: m.playtime,
    description: m.description,
  };
  return Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined));
}

export interface OwnedChoice {
  owned_on: Platform[];
  store?: Store;
}

export function gameMatchToItem(m: GameMatch, id: string, destination: Destination, choice: OwnedChoice, now?: string): Item {
  const g = blankGame(id, now);
  return withGeneratedPalette({
    ...g,
    title: m.title,
    creator: m.developer ?? "",
    genre: gameGenreFrom(m.genres, m.tags),
    ownership: destination,
    match_status: "matched",
    source: "search",
    details: {
      ...g.details,
      ...gameDetails(m),
      ...(choice.owned_on.length ? { owned_on: choice.owned_on, plays_on: choice.owned_on } : {}),
      ...(choice.store ? { store: choice.store } : {}),
    },
  });
}

/**
 * Fills a game saved by title alone from a RAWG match. Your notes, platforms, store, hours,
 * rating, status, dates and ownership are never touched; a palette read from art is kept.
 */
export function applyGameMatch(item: Item, m: GameMatch): Item {
  const keep = Object.fromEntries(Object.entries(item.details).filter(([, v]) => v !== undefined && v !== ""));
  return withGeneratedPalette({
    ...item,
    title: m.title || item.title,
    creator: m.developer || item.creator,
    genre: item.genre ?? gameGenreFrom(m.genres, m.tags),
    match_status: "matched",
    details: { ...gameDetails(m), ...keep, rawg_id: m.rawg_id, rawg_slug: m.slug, image_url: m.image_url ?? item.details.image_url },
  });
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/^(the|a|an)\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** A game already in the library: same RAWG id, or the same title. Includes passed games. */
export function findGameDuplicate(items: Item[], m: Pick<GameMatch, "rawg_id" | "title">, except?: string): Item | undefined {
  const games = items.filter((i) => i.type === "game" && i.id !== except);
  return games.find((i) => i.details.rawg_id === m.rawg_id) ?? games.find((i) => norm(i.title) === norm(m.title));
}
