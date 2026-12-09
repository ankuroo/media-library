// Game data from RAWG (rawg.io/apidocs). Works from the browser with a free key, kept on the
// device. RAWG asks for a credit and an active link on every page where its data is used.
import type { Fetcher } from "./types";

const BASE = "https://api.rawg.io/api";
export const RAWG_CREDIT_URL = "https://rawg.io";

export interface GameMatch {
  rawg_id: number;
  slug: string;
  title: string;
  developer?: string;
  released?: number;
  /** Where RAWG says it is available, shortened for chips ("PC", "PS4", "Switch"). */
  available_on: string[];
  genres: string[];
  tags: string[];
  image_url?: string;
  screenshots: string[];
  /** Average playtime in hours. */
  playtime?: number;
  description?: string;
}

export type GameLookupFailure = "no-key" | "bad-key" | "offline" | "unreachable";

export class GameLookupError extends Error {
  constructor(readonly reason: GameLookupFailure) {
    super(
      {
        "no-key": "Add a RAWG key in Settings to search for games.",
        "bad-key": "RAWG did not accept the key. Check it in Settings.",
        offline: "No connection.",
        unreachable: "Could not reach RAWG.",
      }[reason],
    );
  }
}

interface Named {
  name?: string;
  slug?: string;
}
interface RawgGame {
  id: number;
  slug?: string;
  name?: string;
  released?: string | null;
  background_image?: string | null;
  background_image_additional?: string | null;
  platforms?: { platform?: Named }[] | null;
  genres?: Named[] | null;
  tags?: (Named & { language?: string })[] | null;
  short_screenshots?: { id?: number; image?: string }[] | null;
  developers?: Named[] | null;
  playtime?: number | null;
  description_raw?: string | null;
}

/** RAWG platform names as short chip labels. */
export function shortPlatform(name: string): string {
  return name
    .replace(/^PlayStation (\d)$/, "PS$1")
    .replace(/^PlayStation$/, "PS1")
    .replace(/^Nintendo Switch( 2)?$/, (_m, two) => (two ? "Switch 2" : "Switch"))
    .replace(/^Xbox Series S\/X$/, "Xbox Series")
    .replace(/^Apple Macintosh$/, "Mac");
}

const KEEP = /^(PC|PS[1-5]|Switch( 2)?|Xbox One|Xbox Series|Xbox 360|macOS|Linux|iOS|Android)$/;

export function fromRawg(g: RawgGame): GameMatch {
  const shots = (g.short_screenshots ?? []).map((s) => s.image).filter((s): s is string => !!s && s !== g.background_image);
  const extra = g.background_image_additional && !shots.includes(g.background_image_additional) ? [g.background_image_additional] : [];
  const year = g.released ? Number(g.released.slice(0, 4)) : undefined;
  return {
    rawg_id: g.id,
    slug: g.slug ?? String(g.id),
    title: (g.name ?? "").trim(),
    developer: g.developers?.map((d) => d.name).filter(Boolean).join(", ") || undefined,
    released: year && year > 1950 ? year : undefined,
    available_on: [...new Set((g.platforms ?? []).map((p) => shortPlatform(p.platform?.name ?? "")).filter((n) => KEEP.test(n)))],
    genres: (g.genres ?? []).map((x) => x.name ?? "").filter(Boolean),
    tags: (g.tags ?? []).filter((t) => !t.language || t.language === "eng").map((t) => t.name ?? "").filter(Boolean).slice(0, 12),
    image_url: g.background_image ?? undefined,
    screenshots: [...extra, ...shots].slice(0, 8),
    playtime: g.playtime ? g.playtime : undefined,
    description: g.description_raw?.trim() || undefined,
  };
}

export class Rawg {
  constructor(
    private readonly fetcher: Fetcher,
    private readonly key: () => string | undefined | Promise<string | undefined>,
    private readonly isOnline: () => boolean = () => (typeof navigator === "undefined" ? true : navigator.onLine),
  ) {}

  async search(query: string, signal?: AbortSignal): Promise<GameMatch[]> {
    const q = query.trim().replace(/\s+/g, " ");
    if (!q) return [];
    const data = await this.get<{ results?: RawgGame[] }>(`/games?search=${encodeURIComponent(q)}&search_precise=true&page_size=10`, signal);
    return (data.results ?? []).filter((g) => g.id && g.name).map(fromRawg);
  }

  /** Fills in what a search result leaves out: developer, description, extra artwork. */
  async details(m: GameMatch, signal?: AbortSignal): Promise<GameMatch> {
    const g = await this.get<RawgGame>(`/games/${m.rawg_id}`, signal);
    const full = fromRawg(g);
    return {
      ...m,
      developer: full.developer ?? m.developer,
      description: full.description ?? m.description,
      image_url: m.image_url ?? full.image_url,
      screenshots: [...new Set([...full.screenshots, ...m.screenshots])].filter((s) => s !== m.image_url).slice(0, 8),
      playtime: m.playtime ?? full.playtime,
      tags: m.tags.length ? m.tags : full.tags,
      genres: m.genres.length ? m.genres : full.genres,
    };
  }

  private async get<T>(path: string, signal?: AbortSignal): Promise<T> {
    const key = (await this.key())?.trim();
    if (!key) throw new GameLookupError("no-key");
    if (!this.isOnline()) throw new GameLookupError("offline");
    let res: Response;
    try {
      res = await this.fetcher(`${BASE}${path}${path.includes("?") ? "&" : "?"}key=${encodeURIComponent(key)}`, { signal });
    } catch (e) {
      if (signal?.aborted) throw e;
      throw new GameLookupError(this.isOnline() ? "unreachable" : "offline");
    }
    if (res.status === 401 || res.status === 403) throw new GameLookupError("bad-key");
    if (!res.ok) throw new GameLookupError("unreachable");
    return (await res.json()) as T;
  }
}
