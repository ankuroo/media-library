// Types from docs/DATA-MODEL.md (spec section 3).

export type MediaType = "book" | "film" | "tv" | "game"; // only "book" in v1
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
  details: BookDetails; // isbn, series, position, pages, publisher ...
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
  format: 1;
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
