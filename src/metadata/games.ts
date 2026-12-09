// What a game lookup returns, whichever service it came from (RAWG first, Wikidata as the backup).

export type GameSource = "rawg" | "wikidata";

export interface GameMatch {
  source: GameSource;
  /** RAWG's id and slug, when the match came from RAWG. */
  rawg_id?: number;
  slug?: string;
  /** The Wikidata item ("Q29300592"), when the match came from Wikidata. */
  wikidata_id?: string;
  title: string;
  developer?: string;
  released?: number;
  /** Where it is available, shortened for chips ("PC", "PS4", "Switch"). */
  available_on: string[];
  genres: string[];
  tags: string[];
  image_url?: string;
  screenshots: string[];
  /** Average playtime in hours. */
  playtime?: number;
  description?: string;
}

/** A stable key for a match in a list. */
export const matchKey = (m: GameMatch): string => (m.rawg_id !== undefined ? `rawg:${m.rawg_id}` : `wd:${m.wikidata_id ?? m.title}`);

export type GameLookupFailure = "no-key" | "bad-key" | "offline" | "unreachable";

export class GameLookupError extends Error {
  constructor(readonly reason: GameLookupFailure) {
    super(
      {
        "no-key": "Add a RAWG key in Settings to search for games.",
        "bad-key": "RAWG did not accept the key. Check it in Settings.",
        offline: "No connection.",
        unreachable: "Could not reach the game lookup.",
      }[reason],
    );
  }
}

/** Platform names, from RAWG or Wikidata, as short chip labels. */
export function shortPlatform(name: string): string {
  return name
    .replace(/^PlayStation (\d)$/, "PS$1")
    .replace(/^PlayStation$/, "PS1")
    .replace(/^Nintendo Switch( 2)?$/, (_m, two) => (two ? "Switch 2" : "Switch"))
    .replace(/^Xbox Series (S\/X|X and Series S|X and S|X\/S)$/, "Xbox Series")
    .replace(/^(Microsoft )?Windows$/, "PC")
    .replace(/^Apple Macintosh|Classic Mac OS$/, "Mac")
    .replace(/^(Linux|GNU\/Linux)$/, "Linux");
}

const KEEP = /^(PC|PS[1-5]|Switch( 2)?|Xbox One|Xbox Series|Xbox 360|macOS|Linux|iOS|Android)$/;
export const keepPlatform = (n: string) => KEEP.test(n);

/** The usual order for platform chips, so results from either service read the same. */
const ORDER = ["PC", "PS5", "PS4", "PS3", "PS2", "PS1", "Switch 2", "Switch", "Xbox Series", "Xbox One", "Xbox 360", "macOS", "Linux", "iOS", "Android"];
export const byPlatformOrder = (a: string, b: string) => ORDER.indexOf(a) - ORDER.indexOf(b);
