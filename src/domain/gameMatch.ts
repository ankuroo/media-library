// Turning RAWG or Wikidata results into games in the library, and recognising games already there.
import type { GameDetails, Item, Platform, Store } from "../data/types";
import type { GameMatch } from "../metadata/games";
import { DEFAULT_HERO, gameGenreFrom } from "./games";
import { blankItem, type Destination } from "./newItem";
import { CHOSEN, generatedPalette } from "./palette";

/** A blank game with every required field set and a generated palette. */
export function blankGame(id: string, now?: string): Item {
  return { ...blankItem(id, now), type: "game", details: { hero: { ...DEFAULT_HERO } } };
}

/** Gives a game the generated palette its title, genre and tone call for, unless it has one from art. */
export function withGeneratedPalette(item: Item): Item {
  if (item.type !== "game" || (item.details.palette && !item.details.palette.generated)) return item;
  const chosen = item.details.palette?.source_image_id === CHOSEN ? { source_image_id: CHOSEN } : {};
  return { ...item, details: { ...item.details, palette: { ...generatedPalette(item), ...chosen } } };
}

export function gameDetails(m: GameMatch): GameDetails & { description?: string } {
  const d: GameDetails & { description?: string } = {
    rawg_id: m.rawg_id,
    rawg_slug: m.rawg_id !== undefined ? m.slug : undefined,
    wikidata_id: m.wikidata_id,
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
 * Fills a game from a RAWG or Wikidata match, for one saved by title alone or matched before.
 * Your notes, platforms, store, hours, rating, status, dates and ownership are never touched;
 * a palette read from art is kept.
 */
export function applyGameMatch(item: Item, m: GameMatch): Item {
  const keep = Object.fromEntries(Object.entries(item.details).filter(([, v]) => v !== undefined && v !== ""));
  // Facts about the game come from the newer match (a RAWG match after a Wikidata one brings
  // its artwork and description); what you entered, the palette and the hero stay.
  return withGeneratedPalette({
    ...item,
    title: m.title || item.title,
    creator: m.developer || item.creator,
    genre: item.genre ?? gameGenreFrom(m.genres, m.tags),
    match_status: "matched",
    details: { ...keep, ...gameDetails(m), ...matchIds(m) },
  });
}

/** The ids a match brings. A RAWG match replaces the RAWG ids; a Wikidata match only adds its own. */
function matchIds(m: GameMatch): Partial<GameDetails> {
  const ids: Partial<GameDetails> = {};
  if (m.rawg_id !== undefined) Object.assign(ids, { rawg_id: m.rawg_id, rawg_slug: m.slug });
  if (m.wikidata_id) ids.wikidata_id = m.wikidata_id;
  return ids;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/^(the|a|an)\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** A game already in the library: same RAWG or Wikidata id, or the same title. Includes passed games. */
export function findGameDuplicate(items: Item[], m: Pick<GameMatch, "title"> & Partial<Pick<GameMatch, "rawg_id" | "wikidata_id">>, except?: string): Item | undefined {
  const games = items.filter((i) => i.type === "game" && i.id !== except);
  return (
    (m.rawg_id !== undefined ? games.find((i) => i.details.rawg_id === m.rawg_id) : undefined) ??
    (m.wikidata_id ? games.find((i) => i.details.wikidata_id === m.wikidata_id) : undefined) ??
    games.find((i) => norm(i.title) === norm(m.title))
  );
}

/**
 * The match to fill in a quick-added game by itself, without asking: only when exactly one
 * result has the title as typed (ignoring case, punctuation and a leading "The"). Two games
 * with that title (a remake, say) or none: it waits for you to pick.
 */
export function pickAutoMatch(title: string, results: GameMatch[]): GameMatch | undefined {
  const exact = results.filter((m) => norm(m.title) === norm(title));
  return exact.length === 1 ? exact[0] : undefined;
}

/** Quick-added games still waiting for details, oldest first. Passed games are left alone. */
export function gamesToAutoMatch(items: Item[]): Item[] {
  return items
    .filter((i) => i.type === "game" && i.match_status === "unverified" && i.ownership !== "passed" && i.title.trim())
    .sort((a, b) => a.added_at.localeCompare(b.added_at));
}
