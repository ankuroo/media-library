// The backup game lookup, for when RAWG cannot be used (no key yet, key refused, RAWG down).
// Wikidata needs no key, answers browser calls (CORS), and its data is CC0. It has titles,
// developers, years, platforms and genres for most games. Artwork comes from Steam when
// Wikidata knows the game's Steam id (Steam's image addresses are fixed and readable from the
// browser), else from Wikimedia Commons, which rarely has any.
import { byPlatformOrder, GameLookupError, keepPlatform, shortPlatform, type GameMatch } from "./games";
import type { Fetcher } from "./types";

const SPARQL = "https://query.wikidata.org/sparql";
const COMMONS_API = "https://commons.wikimedia.org/w/api.php";
export const WIKIDATA_CREDIT_URL = "https://www.wikidata.org";

const STEAM_ART = "https://shared.akamai.steamstatic.com/store_item_assets/steam/apps";
/** Steam's art for a game: the wide key art without the logo (hero and palette), then the store header and the portrait cover. */
export function steamArt(appId: string): { image_url: string; screenshots: string[] } {
  return { image_url: `${STEAM_ART}/${appId}/library_hero.jpg`, screenshots: [`${STEAM_ART}/${appId}/header.jpg`, `${STEAM_ART}/${appId}/library_600x900_2x.jpg`] };
}

/** The Steam app id in a Steam image address, if it is one. */
export function steamAppId(url?: string): string | undefined {
  return url?.match(/^https:\/\/[a-z.]+\.steamstatic\.com\/(?:store_item_assets\/)?steam\/apps\/(\d+)\//)?.[1];
}

/** Wikimedia asks browser clients to name themselves in this header, since User-Agent cannot be set. */
const HEADERS = { Accept: "application/sparql-results+json", "Api-User-Agent": "MediaLibraryCurator/1.0 (personal library app)" };

/** Text the user typed, made safe inside a SPARQL string and free of search operators. */
export function searchText(q: string): string {
  return q
    .replace(/["\\]/g, " ")
    .replace(/:(?=\S)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * One query: a full-text search limited to video games (P31 = Q7889), with what the app needs
 * from each. Labels come in English, or in "mul" (the default label many games now have).
 */
export function searchQuery(q: string, limit = 10): string {
  const lang = (v: string) => `FILTER(LANG(${v}) IN ("en", "mul"))`;
  return `SELECT ?item (SAMPLE(?en) AS ?label_en) (SAMPLE(?mul) AS ?label_mul) (MIN(?ord) AS ?rank) (MIN(?date) AS ?released)
 (GROUP_CONCAT(DISTINCT ?platLabel; separator="|") AS ?platforms) (GROUP_CONCAT(DISTINCT ?genreLabel; separator="|") AS ?genres)
 (GROUP_CONCAT(DISTINCT ?devLabel; separator="|") AS ?developers) (SAMPLE(?img) AS ?image) (SAMPLE(?steamId) AS ?steam) (SAMPLE(?desc) AS ?description) WHERE {
  SERVICE wikibase:mwapi { bd:serviceParam wikibase:endpoint "www.wikidata.org"; wikibase:api "Search";
    mwapi:srsearch "${searchText(q)} haswbstatement:P31=Q7889"; mwapi:srlimit "${limit}".
    ?title wikibase:apiOutput mwapi:title. ?ord wikibase:apiOrdinal true. }
  BIND(IRI(CONCAT(STR(wd:), ?title)) AS ?item)
  OPTIONAL { ?item rdfs:label ?en. FILTER(LANG(?en) = "en") }
  OPTIONAL { ?item rdfs:label ?mul. FILTER(LANG(?mul) = "mul") }
  OPTIONAL { ?item schema:description ?desc. FILTER(LANG(?desc) = "en") }
  OPTIONAL { ?item wdt:P577 ?date. }
  OPTIONAL { ?item wdt:P400 ?plat. ?plat rdfs:label ?platLabel. ${lang("?platLabel")} }
  OPTIONAL { ?item wdt:P136 ?genre. ?genre rdfs:label ?genreLabel. ${lang("?genreLabel")} }
  OPTIONAL { ?item wdt:P178 ?dev. ?dev rdfs:label ?devLabel. ${lang("?devLabel")} }
  OPTIONAL { ?item wdt:P18 ?img. }
  OPTIONAL { ?item wdt:P1733 ?steamId. }
} GROUP BY ?item ORDER BY ?rank`;
}

type Cell = { value: string } | undefined;
export interface WikidataRow {
  item: Cell;
  rank?: Cell;
  label_en?: Cell;
  label_mul?: Cell;
  released?: Cell;
  platforms?: Cell;
  genres?: Cell;
  developers?: Cell;
  image?: Cell;
  steam?: Cell;
  description?: Cell;
}

const list = (c: Cell) => (c?.value ? [...new Set(c.value.split("|").map((s) => s.trim()).filter(Boolean))] : []);

/** "2017 video game" says nothing the page does not already show. */
const usefulDescription = (d?: string) => (d && !/^(\d{4} )?(indie |mobile )?video game$/i.test(d.trim()) ? d.trim() : undefined);

export function fromWikidata(row: WikidataRow): GameMatch | null {
  const id = row.item?.value.split("/").pop();
  const title = (row.label_en?.value ?? row.label_mul?.value ?? "").trim();
  if (!id || !/^Q\d+$/.test(id) || !title) return null;
  const year = row.released?.value ? Number(row.released.value.slice(0, 4)) : undefined;
  const file = row.image?.value ? decodeURIComponent(row.image.value.split("/Special:FilePath/").pop() ?? "") : "";
  const steam = row.steam?.value && /^\d{1,9}$/.test(row.steam.value) ? steamArt(row.steam.value) : undefined;
  return {
    source: "wikidata",
    wikidata_id: id,
    title,
    developer: list(row.developers).slice(0, 2).join(", ") || undefined,
    released: year && year > 1950 ? year : undefined,
    available_on: [...new Set(list(row.platforms).map(shortPlatform).filter(keepPlatform))].sort(byPlatformOrder),
    genres: list(row.genres),
    tags: [],
    // Steam's art when the game is on Steam; else the Commons file name, which details() turns into an image address.
    image_url: steam?.image_url ?? (file ? `commons:${file}` : undefined),
    screenshots: steam?.screenshots ?? [],
    description: usefulDescription(row.description?.value),
  };
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/^(the|a|an)\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Search order, but the game whose title is what you typed comes first, then titles that start with it. */
export function rankMatches(query: string, rows: WikidataRow[]): GameMatch[] {
  const q = norm(query);
  const scored = rows
    .map((row, i) => ({ m: fromWikidata(row), rank: Number(row.rank?.value ?? i) }))
    .filter((x): x is { m: GameMatch; rank: number } => !!x.m)
    .map((x) => ({ ...x, fit: norm(x.m.title) === q ? 0 : norm(x.m.title).startsWith(q) ? 1 : 2 }));
  return scored.sort((a, b) => a.fit - b.fit || a.rank - b.rank).map((x) => x.m);
}

export class Wikidata {
  constructor(
    private readonly fetcher: Fetcher,
    private readonly isOnline: () => boolean = () => (typeof navigator === "undefined" ? true : navigator.onLine),
  ) {}

  async search(query: string, signal?: AbortSignal): Promise<GameMatch[]> {
    const q = searchText(query);
    if (!q) return [];
    const data = await this.get<{ results?: { bindings?: WikidataRow[] } }>(`${SPARQL}?format=json&query=${encodeURIComponent(searchQuery(q))}`, signal, HEADERS);
    return rankMatches(q, data.results?.bindings ?? []).slice(0, 10);
  }

  /** Turns a Commons file name into an image address the browser can read (CORS). Without one, no artwork. */
  async details(m: GameMatch, signal?: AbortSignal): Promise<GameMatch> {
    if (!m.image_url?.startsWith("commons:")) return m;
    const file = m.image_url.slice("commons:".length);
    try {
      const data = await this.get<{ query?: { pages?: Record<string, { imageinfo?: { thumburl?: string; url?: string }[] }> } }>(
        `${COMMONS_API}?action=query&format=json&origin=*&prop=imageinfo&iiprop=url&iiurlwidth=960&titles=${encodeURIComponent(`File:${file}`)}`,
        signal,
      );
      const info = Object.values(data.query?.pages ?? {})[0]?.imageinfo?.[0];
      const url = info?.thumburl ?? info?.url;
      return { ...m, image_url: url && /^https:\/\/(upload|thumb)\.wikimedia\.org\//.test(url) ? url.split("?")[0] : undefined };
    } catch (e) {
      if (signal?.aborted) throw e;
      return { ...m, image_url: undefined };
    }
  }

  private async get<T>(url: string, signal?: AbortSignal, headers?: Record<string, string>): Promise<T> {
    if (!this.isOnline()) throw new GameLookupError("offline");
    let res: Response;
    try {
      res = await this.fetcher(url, { signal, headers });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new GameLookupError(this.isOnline() ? "unreachable" : "offline");
    }
    if (!res.ok) throw new GameLookupError("unreachable");
    try {
      return (await res.json()) as T;
    } catch {
      throw new GameLookupError("unreachable");
    }
  }
}
