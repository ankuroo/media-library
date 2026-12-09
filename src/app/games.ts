// Game use-cases: search (RAWG with the key from Settings, Wikidata when RAWG cannot be used),
// reading a game's artwork into its palette and Converted hero, your own hero image, choosing
// where the palette comes from, and the cached Original images.
import { useEffect } from "react";
import { repo } from "../data";
import type { Item } from "../data/types";
import { heroOf } from "../domain/games";
import { applyGameMatch, withGeneratedPalette } from "../domain/gameMatch";
import { CHOSEN, generatedPalette, paletteFromClusters } from "../domain/palette";
import { convertImage, drawShapeHero } from "../hero";
import type { ShapeStyle } from "../hero/shapes";
import { GameLookupError, type GameLookupFailure, type GameMatch } from "../metadata/games";
import { Rawg } from "../metadata/rawg";
import { Wikidata } from "../metadata/wikidata";

const fetcher = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) =>
  fetch(url, { signal: init?.signal, headers: { Accept: "application/json", ...init?.headers } });

/** The key lives on the device (Settings). VITE_RAWG_KEY is read in local development only, so it never ships in the bundle. */
const devKey = (): string | undefined => (import.meta.env.DEV ? (import.meta.env.VITE_RAWG_KEY as string | undefined) : undefined);

export const rawg = new Rawg(fetcher, async () => (await repo.getSettings()).rawg_key || devKey());

export const wikidata = new Wikidata(fetcher);

export interface GameSearchResult {
  results: GameMatch[];
  /** Set when RAWG could not be used and the results came from Wikidata instead. */
  backup?: Exclude<GameLookupFailure, "offline">;
}

/**
 * Searches RAWG; when RAWG cannot be used (no key, key refused, unreachable), searches Wikidata.
 * Offline, neither is tried. If Wikidata fails too, the RAWG reason is what you see.
 */
export async function searchGames(query: string, signal?: AbortSignal): Promise<GameSearchResult> {
  try {
    return { results: await rawg.search(query, signal) };
  } catch (e) {
    if (signal?.aborted || !(e instanceof GameLookupError) || e.reason === "offline") throw e;
    try {
      return { results: await wikidata.search(query, signal), backup: e.reason };
    } catch (e2) {
      if (signal?.aborted) throw e2;
      throw e;
    }
  }
}

/** Fills in what a search result leaves out, from the service it came from. Never fails: the result stands. */
export function gameMatchDetails(m: GameMatch): Promise<GameMatch> {
  return (m.source === "rawg" ? rawg.details(m) : wikidata.details(m)).catch(() => m);
}

export async function hasRawgKey(): Promise<boolean> {
  return !!((await repo.getSettings()).rawg_key || devKey());
}

/**
 * Reads a game's artwork once: the palette and the Converted hero come from the same pass.
 * `source` picks another image (Palette); colours and simplify retune the hero; `fresh` reads
 * the palette again from the image it came from. A palette from your own image is kept when
 * the hero is retuned. Returns false if the image could not be read; the colours then stay.
 */
export async function readGameArt(id: string, opts: { source?: string; colours?: number; simplify?: number; fresh?: boolean } = {}): Promise<boolean> {
  const item = await repo.getItem(id);
  if (!item || item.type !== "game") return false;
  const hero = heroOf(item);
  const p = item.details.palette;
  const fromArt = p && !p.generated && isWebImage(p.source_image_id) ? p.source_image_id : undefined;
  // Your own image, a chosen file, or generated colours you picked: retuning the hero keeps them.
  const fromYours = !!p && ((!p.generated && !fromArt) || p.source_image_id === CHOSEN);
  const source = opts.source ?? fromArt ?? item.details.image_url;
  if (!source) return false;
  const colours = opts.colours ?? hero.colours;
  const simplify = opts.simplify ?? hero.simplify;
  try {
    const c = await convertImage(source, { colours, simplify });
    const latest = (await repo.getItem(id)) ?? item;
    // Retuning the look keeps the palette; a new source image brings its own.
    const keepPalette = !opts.source && !opts.fresh && (fromYours || (!!fromArt && fromArt === source));
    const was = heroOf(latest);
    // Shapes and Poster belong to the image they were drawn from: a new image redraws them.
    const sameArt = was.art_source === source;
    const { shapes_svg, poster_svg, ...rest } = was;
    const kept = sameArt ? { ...(shapes_svg ? { shapes_svg } : {}), ...(poster_svg ? { poster_svg } : {}) } : {};
    await repo.saveItem({
      ...latest,
      details: {
        ...latest.details,
        palette: keepPalette ? latest.details.palette : paletteFromClusters(c.clusters, source),
        hero: { ...rest, ...kept, svg: c.svg, art_source: source, colours, simplify },
      },
    });
    if (!sameArt && (was.mode === "shapes" || was.mode === "poster")) void drawHeroStyle(id, was.mode);
    return true;
  } catch {
    return false;
  }
}

/**
 * Draws the Shapes or Poster hero from the game's art, once: the result is stored. Takes a few
 * seconds in the worker. Returns false if there is no art or it cannot be read.
 */
export async function drawHeroStyle(id: string, style: ShapeStyle): Promise<boolean> {
  const item = await repo.getItem(id);
  if (!item || item.type !== "game") return false;
  const source = heroOf(item).art_source ?? item.details.image_url;
  if (!source) return false;
  try {
    const svg = await drawShapeHero(source, style);
    const latest = (await repo.getItem(id)) ?? item;
    const hero = heroOf(latest);
    if ((hero.art_source ?? latest.details.image_url) !== source) return false; // the art changed meanwhile
    await repo.saveItem({ ...latest, details: { ...latest.details, hero: { ...hero, [`${style}_svg`]: svg } } });
    return true;
  } catch {
    return false;
  }
}

/** An image address the palette can be read from again, unlike "own" or "file". */
const isWebImage = (s?: string): s is string => !!s && /^https:\/\//.test(s);

/** Your own hero image, converted the same way. It stays on this device. Its colours are kept to offer in Palette; the palette itself does not change. */
export async function setOwnImage(id: string, file: Blob): Promise<boolean> {
  const item = await repo.getItem(id);
  if (!item) return false;
  const hero = heroOf(item);
  try {
    const c = await convertImage(file, { colours: hero.colours, simplify: hero.simplify });
    const latest = (await repo.getItem(id)) ?? item;
    const own_palette = paletteFromClusters(c.clusters, "own");
    await repo.saveItem({ ...latest, details: { ...latest.details, hero: { ...heroOf(latest), own_svg: c.svg, own_palette, mode: "own" } } });
    return true;
  } catch {
    return false;
  }
}

/** Uses the colours of your own hero image for the page. */
export async function chooseOwnPalette(id: string): Promise<boolean> {
  const item = await repo.getItem(id);
  const own = item?.details.hero?.own_palette;
  if (!item || !own) return false;
  await repo.saveItem({ ...item, details: { ...item.details, palette: own } });
  return true;
}

/** Takes the page colours from an image you choose (a photo of the box, a screenshot). Only the colours are kept, not the image. */
export async function paletteFromFile(id: string, file: Blob): Promise<boolean> {
  const item = await repo.getItem(id);
  if (!item) return false;
  try {
    const c = await convertImage(file, { colours: heroOf(item).colours, simplify: 3 });
    const latest = (await repo.getItem(id)) ?? item;
    await repo.saveItem({ ...latest, details: { ...latest.details, palette: paletteFromClusters(c.clusters, "file") } });
    return true;
  } catch {
    return false;
  }
}

/** Back to the colours made from genre, tone and title, by choice: the art is not read over them. */
export async function chooseGeneratedPalette(id: string): Promise<void> {
  const item = await repo.getItem(id);
  if (!item) return;
  await repo.saveItem({ ...item, details: { ...item.details, palette: { ...generatedPalette(item), source_image_id: CHOSEN } } });
}

/** Matches a game to a RAWG or Wikidata result, then reads its art. */
export async function matchGame(item: Item, m: GameMatch): Promise<Item> {
  const full = await gameMatchDetails(m);
  const done = applyGameMatch(item, full);
  await repo.saveItem(done);
  void readGameArt(done.id);
  return done;
}

/** Saves a game, with a generated palette if it has no colours yet. */
export async function saveGame(item: Item): Promise<void> {
  await repo.saveItem(withGeneratedPalette(item));
}

export const RAWG_CACHE = "rawg-images";
export async function clearRawgImages(): Promise<boolean> {
  return typeof caches !== "undefined" ? caches.delete(RAWG_CACHE) : false;
}

const tried = new Set<string>();
/**
 * Upgrades a matched game whose art has not been read yet (added offline, or the read
 * failed): tried once per visit while online, and again when the connection comes back.
 */
export function useArtUpgrade(item: Item | null | undefined) {
  const id = item?.id;
  const needs =
    !!item &&
    item.type === "game" &&
    !!item.details.image_url &&
    (!item.details.hero?.svg || !item.details.palette || (!!item.details.palette.generated && item.details.palette.source_image_id !== CHOSEN));
  useEffect(() => {
    if (!id || !needs) return;
    const run = () => {
      if (!navigator.onLine || tried.has(id)) return;
      tried.add(id);
      void readGameArt(id).then((ok) => {
        if (!ok) tried.delete(id); // try again on reconnect
      });
    };
    run();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, [id, needs]);
}
