// Game use-cases: RAWG search with the key from Settings, reading a game's artwork into its
// palette and Converted hero, your own hero image, and the cached Original images.
import { useEffect } from "react";
import { repo } from "../data";
import type { Item } from "../data/types";
import { heroOf } from "../domain/games";
import { applyGameMatch, withGeneratedPalette } from "../domain/gameMatch";
import { paletteFromClusters } from "../domain/palette";
import { convertImage } from "../hero";
import { Rawg, type GameMatch } from "../metadata/rawg";

const fetcher = (url: string, init?: { signal?: AbortSignal }) => fetch(url, { signal: init?.signal, headers: { Accept: "application/json" } });

/** The key lives on the device (Settings). VITE_RAWG_KEY is read in local development only, so it never ships in the bundle. */
const devKey = (): string | undefined => (import.meta.env.DEV ? (import.meta.env.VITE_RAWG_KEY as string | undefined) : undefined);

export const rawg = new Rawg(fetcher, async () => (await repo.getSettings()).rawg_key || devKey());

export async function hasRawgKey(): Promise<boolean> {
  return !!((await repo.getSettings()).rawg_key || devKey());
}

/**
 * Reads a game's artwork once: the palette and the Converted hero come from the same pass.
 * `source` picks another image (Palette, Change); colours and simplify retune the hero.
 * Returns false if the image could not be read; the generated palette then stays.
 */
export async function readGameArt(id: string, opts: { source?: string; colours?: number; simplify?: number } = {}): Promise<boolean> {
  const item = await repo.getItem(id);
  if (!item || item.type !== "game") return false;
  const hero = heroOf(item);
  const fromArt = item.details.palette && !item.details.palette.generated ? item.details.palette.source_image_id : undefined;
  const source = opts.source ?? fromArt ?? item.details.image_url;
  if (!source) return false;
  const colours = opts.colours ?? hero.colours;
  const simplify = opts.simplify ?? hero.simplify;
  try {
    const c = await convertImage(source, { colours, simplify });
    const latest = (await repo.getItem(id)) ?? item;
    // Retuning the look keeps the palette; a new source image brings its own.
    const keepPalette = !opts.source && !!fromArt && fromArt === source && !!latest.details.palette && !latest.details.palette.generated;
    await repo.saveItem({
      ...latest,
      details: {
        ...latest.details,
        palette: keepPalette ? latest.details.palette : paletteFromClusters(c.clusters, source),
        hero: { ...heroOf(latest), svg: c.svg, colours, simplify },
      },
    });
    return true;
  } catch {
    return false;
  }
}

/** Your own image, converted the same way. It stays on this device; the palette does not change. */
export async function setOwnImage(id: string, file: Blob): Promise<boolean> {
  const item = await repo.getItem(id);
  if (!item) return false;
  const hero = heroOf(item);
  try {
    const c = await convertImage(file, { colours: hero.colours, simplify: hero.simplify });
    const latest = (await repo.getItem(id)) ?? item;
    await repo.saveItem({ ...latest, details: { ...latest.details, hero: { ...heroOf(latest), own_svg: c.svg, mode: "own" } } });
    return true;
  } catch {
    return false;
  }
}

/** Matches a game saved by title alone, then reads its art. */
export async function matchGame(item: Item, m: GameMatch): Promise<Item> {
  const full = await rawg.details(m).catch(() => m);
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
    !!item && item.type === "game" && !!item.details.image_url && (!item.details.hero?.svg || !item.details.palette || !!item.details.palette.generated);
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
