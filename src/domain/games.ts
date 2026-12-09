// Games as the second media type (spec 2.5, section 10). Same statuses and ownership as
// books; the words change by type.
import type { GameHero, Item, MediaType, Platform, ReadStatus, Store } from "../data/types";

export const PLATFORM_LABEL: Record<Platform, string> = {
  playstation: "PlayStation",
  pc: "PC",
  steam_deck: "Steam Deck",
  switch: "Switch",
};
/** On compact chips in list rows. */
export const PLATFORM_SHORT: Record<Platform, string> = {
  playstation: "PS",
  pc: "PC",
  steam_deck: "Deck",
  switch: "Switch",
};
export const STORE_LABEL: Record<Store, string> = {
  steam: "Steam",
  playstation: "PlayStation",
  eshop: "eShop",
  other: "Other",
};

const STATUS_WORDS: Record<"book" | "game", Record<ReadStatus, string>> = {
  book: { unread: "Unread", in_progress: "In progress", finished: "Finished", dropped: "Dropped" },
  game: { unread: "Unplayed", in_progress: "Playing", finished: "Finished", dropped: "Dropped" },
};

export function statusLabel(type: MediaType, status: ReadStatus): string {
  return STATUS_WORDS[type === "game" ? "game" : "book"][status];
}

/** Words that change by type, for headings and buttons. */
export function words(type: MediaType) {
  const game = type === "game";
  return {
    one: game ? "game" : "book",
    many: game ? "games" : "books",
    creator: game ? "Developer" : "Author",
    creatorUnknown: game ? "Developer unknown" : "Author unknown",
    doing: game ? "Playing" : "Reading",
    unread: game ? "Unplayed" : "Unread",
    start: game ? "Start playing" : "Start reading",
    started: game ? "Started. Have fun." : "Started. Good reading.",
    stillTo: game ? "Owned, still to play" : "Owned, still to read",
    now: game ? "Playing now" : "Reading now",
  };
}

/** Starting lists for game covers and fallback palettes (phase 3a, decision 5). */
export const GAME_GENRES = ["Action", "Adventure", "RPG", "Strategy", "Platformer", "Shooter", "Puzzle", "Simulation", "Sports and Racing", "Roguelike", "Horror", "Cosy"];
export const GAME_TONES = ["Bright", "Dark", "Calm", "Tense"];

export const DEFAULT_HERO: GameHero = { mode: "converted", colours: 7, simplify: 2 };
export const heroOf = (item: Item): GameHero => ({ ...DEFAULT_HERO, ...item.details.hero });

/** Platforms a game is on, owned or played, without repeats, in the standard order. */
export function platformsOf(item: Item): Platform[] {
  const on = new Set([...(item.details.owned_on ?? []), ...(item.details.plays_on ?? [])]);
  return (["playstation", "pc", "steam_deck", "switch"] as Platform[]).filter((p) => on.has(p));
}

export function formatHours(h: number): string {
  return `${Number.isInteger(h) ? h : h.toFixed(1)} h`;
}

/** Adds played hours; ignores nonsense. Hours are optional and only shown once entered. */
export function addHours(item: Item, hours: number): Item {
  if (!(hours > 0) || !Number.isFinite(hours)) return item;
  const total = Math.round(((item.details.hours_played ?? 0) + hours) * 10) / 10;
  return { ...item, details: { ...item.details, hours_played: total } };
}

/** What goes into a backup: device-only values (your own hero image) are left out. */
export function forExport(item: Item): Item {
  const hero = item.details.hero;
  if (!hero || (hero.own_svg === undefined && hero.mode !== "own")) return item;
  const { own_svg: _own, ...rest } = hero;
  return { ...item, details: { ...item.details, hero: { ...rest, mode: rest.mode === "own" ? "converted" : rest.mode } } };
}

/**
 * After an import, puts back what only this device had: your own hero images for games
 * that are still there. The mode comes back too if it was "own" here.
 */
export function keepDeviceOnly(imported: Item, here: Item | undefined): Item {
  const own = here?.details.hero?.own_svg;
  if (!own) return imported;
  const hero = { ...DEFAULT_HERO, ...imported.details.hero, own_svg: own };
  if (here?.details.hero?.mode === "own") hero.mode = "own";
  return { ...imported, details: { ...imported.details, hero } };
}

/**
 * RAWG or Wikidata genre and tag names to the app's starting game genres. Tags win for the two
 * that RAWG only has as tags; Wikidata has them as genres ("roguelike", "survival horror game").
 */
export function gameGenreFrom(genres: string[], tags: string[] = []): string | undefined {
  const t = tags.map((s) => s.toLowerCase());
  if (t.some((s) => s.includes("roguelike") || s.includes("roguelite"))) return "Roguelike";
  if (t.some((s) => s === "horror" || s === "survival horror")) return "Horror";
  const map: [RegExp, string][] = [
    [/rogue(like|lite)/i, "Roguelike"],
    [/horror/i, "Horror"],
    [/platform(er| game)/i, "Platformer"],
    [/role.?playing|rpg/i, "RPG"],
    [/shooter/i, "Shooter"],
    [/strategy/i, "Strategy"],
    [/puzzle/i, "Puzzle"],
    [/simulation|\bsim\b|sandbox/i, "Simulation"],
    [/racing|sports/i, "Sports and Racing"],
    [/casual|family/i, "Cosy"],
    [/adventure/i, "Adventure"],
    [/action|fighting|arcade/i, "Action"],
  ];
  for (const [re, g] of map) if (genres.some((x) => re.test(x))) return g;
  return undefined;
}
