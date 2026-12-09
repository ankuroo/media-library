# Data model

Matches section 3 of the spec. Types first (used by the local adapter), then the later Supabase schema.

## TypeScript types

```ts
export type MediaType = "book" | "film" | "tv" | "game"; // books, then games (phase 3a)
export type Ownership = "inbox" | "wishlist" | "owned" | "borrowed" | "passed";
export type ReadStatus = "unread" | "in_progress" | "finished" | "dropped";
export type MatchStatus = "matched" | "unverified" | "pending";
export type Form = "novel" | "novella" | "short_story" | "collection" | "web_serial";
export type TrackMode = "each_story" | "one_book";

export interface Item {
  id: string;                 // uuid
  type: MediaType;
  title: string;
  creator: string;
  genre?: string;             // open list, written later
  tone?: string;              // gothic, uneasy, tense, epic, dreamlike, bleak, playful ...
  ownership: Ownership;
  status: ReadStatus;
  rating?: number;            // 1..5
  started_at?: string;        // ISO date
  finished_at?: string;       // required when status becomes finished (today by default)
  added_at: string;
  tags: string[];
  notes?: string;
  source?: string;            // scan | search | manual | share | recommendation | ...
  recommended_by?: string;
  match_status: MatchStatus;
  form?: Form;
  parent_id?: string;         // collection container; ownership inherited from it
  track_mode?: TrackMode;     // on containers only
  contents_count?: number;    // approximate
  url?: string;
  length?: string;
  passed_reason?: string;
  details: Record<string, unknown>; // isbn, series, position, pages, publisher ...
  updated_at: string;         // latest edit wins
}

export interface Reflection { id: string; item_id: string; worked: string[]; didnt: string[]; note?: string; created_at: string }
export interface QueueEntry { item_id: string; position: number; reason?: string }
export interface TasteProfile { summary: string; refreshed_at: string; based_on_ratings: number }
export interface ReadingDay { date: string /* YYYY-MM-DD, local */; item_ids: string[] }
export interface PendingScan { id: string; isbn: string; captured_at: string }
export interface Highlight { id: string; item_id: string; title: string; note?: string }
export interface Settings { theme: "light" | "system" | "dark"; dark_style: "slate" | "oled"; ai_provider?: string; ai_model?: string; last_exported_at?: string; rawg_key?: string /* device only */ }
```

Derived values (never stored): collection progress (read of total), "finished" for a collection (everything in it finished), look of a cover, and a single book's percent read (from `details.pages_read` of `details.pages`).

Book-specific keys in `details` used so far: `isbn`, `series`, `position`, `pages`, `pages_read`, `publisher`, and `example` (development seed data only).

## Repository interface

All screens use this. Phase 1 implements it over IndexedDB; phase 6 adds a Supabase adapter and a sync layer.

```ts
export interface Repository {
  listItems(filter?: Partial<Pick<Item, "ownership" | "status" | "parent_id">>): Promise<Item[]>;
  getItem(id: string): Promise<Item | undefined>;
  saveItem(item: Item): Promise<void>;          // sets updated_at
  deleteItem(id: string): Promise<void>;
  getQueue(): Promise<QueueEntry[]>;
  saveQueue(entries: QueueEntry[]): Promise<void>;
  saveReflection(r: Reflection): Promise<void>;
  listReflections(itemId: string): Promise<Reflection[]>;
  listHighlights(itemId: string): Promise<Highlight[]>;
  saveHighlight(h: Highlight): Promise<void>;
  deleteHighlight(id: string): Promise<void>;
  getSettings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<void>;
  exportAll(): Promise<string>;                 // full JSON
  importAll(json: string): Promise<void>;       // validate before replacing
}
```

Added in phase 1 (task 3): reflections, highlights and settings reads and writes, needed by book detail, one-book collections and Settings. `saveItem` on a container passes its ownership down to its contents; `deleteItem` on a container removes its contents and their queue entries, reflections and highlights.

Theme and dark style are also mirrored in `localStorage` so the theme applies before the database opens (no flash on start).

### Pending scans (phase 2)

A scan saved offline is stored as an ordinary `Item` with `match_status: "pending"`, `title: "ISBN …"`, `source: "scan"`, `details.isbn` and the chosen ownership, so it shows in the library and can be edited like any book. When the app opens or comes back online it is looked up and filled in. A scan no catalogue knows gets `details.no_match: true` and is not tried again. The `pending_scans` table is kept (and exported) but unused.

### Reading days (phase 3)

One row per local date you read, with the books involved. Recorded automatically: a start or finish counts on its own date, new pages read, a drop, a logged or flagged story and a reflection count today (a reflection on a finished book counts on its finish date). Undoing records nothing and removes nothing. Deleting a book removes it from its days but keeps the days. On first run of phase 3, existing start and finish dates are copied in (`settings.reading_days_backfilled`). Repository: `listReadingDays()` and `addReading(events)`.

### Games (phase 3a)

A game is an `Item` with `type: "game"`. Status values are the same as books; only the labels change (Unplayed, Playing). `creator` holds the developer. Game keys in `details`:

```ts
type Platform = "playstation" | "pc" | "steam_deck" | "switch";
type Store = "steam" | "playstation" | "eshop" | "other";
interface GameDetails {
  rawg_id?: number; rawg_slug?: string;
  wikidata_id?: string;       // "Q29300592", when matched with the Wikidata backup
  owned_on?: Platform[];      // "You have it on"
  plays_on?: Platform[];      // starts as a copy of owned_on
  store?: Store;              // one, optional
  hours_played?: number;      // optional, shown only once entered
  time_to_beat?: number;      // RAWG average playtime, hours
  released?: number; available_on?: string[]; image_url?: string; screenshots?: string[]; description?: string;
  palette?: { base: string; accents: [string, string, string]; source_image_id?: string; generated?: boolean };
  hero?: { mode: "original" | "converted" | "own" | "shapes" | "poster"; svg?: string; art_source?: string; own_svg?: string /* device only */; own_palette?: Palette; shapes_svg?: string; poster_svg?: string; colours: number; simplify: number };
}
```

The palette and the Converted hero SVG come from one pass over the artwork when the game is matched, and never change on their own. `palette.source_image_id` is the image's URL, or `"own"` (your own hero image, whose colours are kept in `hero.own_palette`), `"file"` (an image chosen in Palette only for its colours), or `"chosen"` with `generated: true` (generated colours picked over the art, which the art is then not read over). With no artwork, or before it can be read, the palette is generated from genre, tone and title (`generated: true`) and upgraded once the art is read. How the page uses a palette (softened accents, contrast checks, per-theme tints) is worked out from it, never stored. Logging hours counts as a day played in `reading_days`.

### JSON backup format

`{ app: "media-library-curator", format: 2, exported_at, items, reflections, queue, highlights, pending_scans, reading_days, taste_profile, settings }` (`reading_days` from phase 3; older files without it still import). Format 2 (phase 3a) adds games; format 1 files still import. Device-only values are left out of a backup: `settings.rawg_key` and a game's `hero.own_svg` (a hero set to Your own is exported as Converted). Importing on the same device puts them back. Import validates the whole file first and replaces everything in one transaction, so a bad file changes nothing.

## Supabase schema (phase 6 only, do not build earlier)

```sql
create table items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id),
  type text not null default 'book',
  title text not null,
  creator text not null default '',
  genre text, tone text,
  ownership text not null default 'inbox',
  status text not null default 'unread',
  rating smallint check (rating between 1 and 5),
  started_at date, finished_at date,
  added_at timestamptz not null default now(),
  tags text[] not null default '{}',
  notes text, source text, recommended_by text,
  match_status text not null default 'matched',
  form text, parent_id uuid references items(id) on delete set null,
  track_mode text, contents_count int, url text, length text, passed_reason text,
  details jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
alter table items enable row level security;
create policy "own items" on items for all using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Repeat the same user_id and row-level security pattern for: reflections, queue,
-- taste_profile, pending_scans, highlights, settings.
```
