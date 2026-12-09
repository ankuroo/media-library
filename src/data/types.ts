// Types from docs/DATA-MODEL.md (spec section 3).

export type MediaType = "book" | "film" | "tv" | "game"; // books, then games (phase 3a)
export type Ownership = "inbox" | "wishlist" | "owned" | "borrowed" | "passed";
export type ReadStatus = "unread" | "in_progress" | "finished" | "dropped";
export type MatchStatus = "matched" | "unverified" | "pending";
export type Form = "novel" | "novella" | "short_story" | "collection" | "web_serial";
export type TrackMode = "each_story" | "one_book";

export const OWNERSHIPS: Ownership[] = ["inbox", "wishlist", "owned", "borrowed", "passed"];
export const STATUSES: ReadStatus[] = ["unread", "in_progress", "finished", "dropped"];
export const MATCH_STATUSES: MatchStatus[] = ["matched", "unverified", "pending"];
export const FORMS: Form[] = ["novel", "novella", "short_story", "collection", "web_serial"];
export const TRACK_MODES: TrackMode[] = ["each_story", "one_book"];
export const MEDIA_TYPES: MediaType[] = ["book", "film", "tv", "game"];

/**
 * Book-specific values kept in Item.details. Reading progress for a single book is
 * stored as pages_read of pages; the percentage is worked out, never stored.
 */
export interface BookDetails {
  isbn?: string;
  series?: string;
  position?: number;
  pages?: number;
  pages_read?: number;
  publisher?: string;
  /** From the catalogue (phase 2). */
  description?: string;
  subjects?: string[];
  first_published?: number;
  openlibrary_work?: string;
  openlibrary_edition?: string;
  google_books_id?: string;
  /** A pending scan that the catalogues could not find. */
  no_match?: boolean;
  /** Development seed data only. */
  example?: boolean;
  [key: string]: unknown;
}

export type Platform = "playstation" | "pc" | "steam_deck" | "switch";
export const PLATFORMS: Platform[] = ["playstation", "pc", "steam_deck", "switch"];
export type Store = "steam" | "playstation" | "eshop" | "other";
export const STORES: Store[] = ["steam", "playstation", "eshop", "other"];
export type HeroMode = "original" | "converted" | "own" | "shapes" | "poster";
export const HERO_MODES: HeroMode[] = ["original", "converted", "own", "shapes", "poster"];

/** Colours taken from a game's artwork once, when it is matched (spec 2.5, section 10). */
export interface GamePalette {
  base: string; // #rrggbb
  accents: [string, string, string];
  /** The image the colours came from (its URL); none for a generated palette. */
  source_image_id?: string;
  /** Made from genre, tone and title because there was no artwork to read. */
  generated?: boolean;
}

/** The hero at the top of a game page. */
export interface GameHero {
  mode: HeroMode;
  /** The Converted look, traced from the source image. */
  svg?: string;
  /** The image the Converted, Shapes and Poster heroes were drawn from (its URL). */
  art_source?: string;
  /** Your own image, converted the same way. Device only: never exported. */
  own_svg?: string;
  /** The palette read from your own image, offered in Palette. */
  own_palette?: GamePalette;
  /** The art rebuilt from about 300 rectangles; drawn the first time Shapes is chosen. */
  shapes_svg?: string;
  /** The art rebuilt from about 50 mixed shapes (circles, rectangles, triangles, semicircles, stars). */
  poster_svg?: string;
  /** Converted settings, adjustable per game. */
  colours: number; // 5..9, default 7
  simplify: number; // 1 more detail .. 3 simpler, default 2
}

/** Game-specific values kept in Item.details. */
export interface GameDetails {
  rawg_id?: number;
  rawg_slug?: string;
  /** The Wikidata item, when matched with the backup lookup ("Q29300592"). */
  wikidata_id?: string;
  /** The platforms you own it on ("You have it on"). */
  owned_on?: Platform[];
  /** The platforms you play it on; starts as a copy of owned_on. */
  plays_on?: Platform[];
  store?: Store;
  hours_played?: number;
  /** Average playtime in hours, from RAWG. */
  time_to_beat?: number;
  released?: number;
  /** Where RAWG says it is available, as RAWG names them (shown in search results). */
  available_on?: string[];
  image_url?: string;
  screenshots?: string[];
  palette?: GamePalette;
  hero?: GameHero;
}

export interface Item {
  id: string; // uuid
  type: MediaType;
  title: string;
  creator: string;
  genre?: string; // open list, written later
  tone?: string; // gothic, uneasy, tense, epic, dreamlike, bleak, playful ...
  ownership: Ownership;
  status: ReadStatus;
  rating?: number; // 1..5
  started_at?: string; // ISO date
  finished_at?: string; // required when status becomes finished (today by default)
  added_at: string;
  tags: string[];
  notes?: string;
  source?: string; // scan | search | manual | share | recommendation | ...
  recommended_by?: string;
  match_status: MatchStatus;
  form?: Form;
  parent_id?: string; // collection container; ownership inherited from it
  track_mode?: TrackMode; // on containers only
  contents_count?: number; // approximate
  url?: string;
  length?: string;
  passed_reason?: string;
  details: BookDetails & GameDetails; // isbn, pages ... for books; platforms, palette ... for games
  updated_at: string; // latest edit wins
}

export interface Reflection {
  id: string;
  item_id: string;
  worked: string[];
  didnt: string[];
  note?: string;
  created_at: string;
  /** Whether it was written on finishing or dropping (phase 3; older ones have none). */
  kind?: "finished" | "dropped";
}
export interface QueueEntry {
  item_id: string;
  position: number;
  reason?: string;
}
export interface TasteProfile {
  summary: string;
  refreshed_at: string;
  based_on_ratings: number;
}
export interface PendingScan {
  id: string;
  isbn: string;
  captured_at: string;
}
export interface Highlight {
  id: string;
  item_id: string;
  title: string;
  note?: string;
}
export interface Settings {
  theme: "light" | "system" | "dark";
  dark_style: "slate" | "oled";
  ai_provider?: string;
  ai_model?: string;
  last_exported_at?: string;
  /** RAWG API key for game search. Device only: never exported (phase 3a). */
  rawg_key?: string;
  /** Set once start and finish dates have been copied into reading days (phase 3). */
  reading_days_backfilled?: boolean;
}

/** The JSON backup written by exportAll and read by importAll. */
/** A day you read, with the books touched that day. Stored once per local date. */
export interface ReadingDay {
  date: string; // YYYY-MM-DD, local
  item_ids: string[];
}

export interface ExportFile {
  app: "media-library-curator";
  /** 2 since phase 3a (games); format 1 files still import. */
  format: 1 | 2;
  exported_at: string;
  items: Item[];
  reflections: Reflection[];
  queue: QueueEntry[];
  highlights: Highlight[];
  pending_scans: PendingScan[];
  /** Added in phase 3; older backups have none. */
  reading_days: ReadingDay[];
  taste_profile: TasteProfile | null;
  settings: Settings | null;
}
