// Pure view logic for the Library screen.
import { PLATFORMS, type Item, type MediaType, type Ownership, type Platform, type ReadStatus, type Reflection } from "../data/types";
import { collectionTally, contentsByParent, effectiveStatus, percentRead } from "./collections";
import { daysBetween } from "./dates";
import { platformsOf, statusLabel, words } from "./games";

/** The Library shows one type at a time; Books and Games switch under the title. */
export type LibraryType = Extract<MediaType, "book" | "game">;
export const typeFromParams = (p: URLSearchParams): LibraryType => (p.get("type") === "game" ? "game" : "book");

export type LibraryFilter = "all" | "reading" | "unread" | "wishlist" | "finished";
export const LIBRARY_FILTERS: { key: LibraryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "reading", label: "Reading" },
  { key: "unread", label: "Unread" },
  { key: "wishlist", label: "Wishlist" },
  { key: "finished", label: "Finished" },
];

/** The status chips in the words of a type. */
export function libraryFilters(type: LibraryType): { key: LibraryFilter; label: string }[] {
  const w = words(type);
  return LIBRARY_FILTERS.map((f) => (f.key === "reading" ? { ...f, label: w.doing } : f.key === "unread" ? { ...f, label: w.unread } : f));
}

export const INBOX_STALE_DAYS = 30;

export interface Entry {
  item: Item;
  status: ReadStatus; // effective status
  contents: Item[];
}

export interface LibraryView {
  /** Per status chip, within the active filters. */
  counts: Record<LibraryFilter, number>;
  /** Per status chip, across the whole library (for the header). */
  totals: Record<LibraryFilter, number>;
  readingNow?: Entry;
  sections: { title: string; entries: Entry[] }[];
  /** The Inbox holds every type; `games` says how many are games. */
  inbox: { count: number; stale: number; games: number };
}

const isOwned = (i: Item) => i.ownership === "owned" || i.ownership === "borrowed";
const byTitle = (a: Entry, b: Entry) => a.item.title.localeCompare(b.item.title);

export function isStale(item: Item, now = new Date()): boolean {
  return item.ownership === "inbox" && daysBetween(item.added_at, now) > INBOX_STALE_DAYS;
}

export function matchesFilter(e: Entry, f: LibraryFilter): boolean {
  switch (f) {
    case "all":
      return true;
    case "reading":
      return e.status === "in_progress";
    case "unread":
      return isOwned(e.item) && e.status === "unread";
    case "wishlist":
      return e.item.ownership === "wishlist";
    case "finished":
      return e.status === "finished";
  }
}

const isType = (i: Item, type: LibraryType) => (type === "game" ? i.type === "game" : i.type !== "game");

/** Top-level library entries of one type: excludes the Inbox, collection contents and (unless asked) passed items. */
export function libraryEntries(items: Item[], includePassed = false, type: LibraryType = "book"): Entry[] {
  const kids = contentsByParent(items);
  return items
    .filter((i) => !i.parent_id && isType(i, type) && i.ownership !== "inbox" && (includePassed || i.ownership !== "passed"))
    .map((item) => {
      const contents = kids.get(item.id) ?? [];
      return { item, contents, status: effectiveStatus(item, contents) };
    });
}

/** Filters beyond the status chips. Every part narrows the list. */
export interface LibraryQuery {
  own: Ownership[];
  tags: string[];
  /** Games owned on or played on any of these. */
  platforms: Platform[];
  minRating?: number;
  /** A reflection answer under "What worked", from a Taste chip. */
  worked?: string;
  didnt?: string;
}

export const EMPTY_QUERY: LibraryQuery = { own: [], tags: [], platforms: [] };
export const FILTER_OWNERSHIP: Ownership[] = ["owned", "borrowed", "wishlist", "passed"];

export const isRefined = (q: LibraryQuery) => q.own.length > 0 || q.tags.length > 0 || q.platforms.length > 0 || q.minRating !== undefined || !!q.worked || !!q.didnt;

export function queryFromParams(p: URLSearchParams): LibraryQuery {
  const own = (p.get("own") ?? "").split(",").filter((o): o is Ownership => (FILTER_OWNERSHIP as string[]).includes(o));
  const rating = Number(p.get("rating"));
  const platforms = (p.get("platform") ?? "").split(",").filter((x): x is Platform => (PLATFORMS as string[]).includes(x));
  return {
    own,
    tags: p.getAll("tag").filter(Boolean),
    platforms,
    minRating: rating >= 1 && rating <= 5 ? rating : undefined,
    worked: p.get("worked") || undefined,
    didnt: p.get("didnt") || undefined,
  };
}

export function paramsFromQuery(q: LibraryQuery, type: LibraryType = "book"): URLSearchParams {
  const p = new URLSearchParams();
  if (type === "game") p.set("type", "game");
  if (q.platforms.length) p.set("platform", q.platforms.join(","));
  if (q.own.length) p.set("own", q.own.join(","));
  for (const t of q.tags) p.append("tag", t);
  if (q.minRating !== undefined) p.set("rating", String(q.minRating));
  if (q.worked) p.set("worked", q.worked);
  if (q.didnt) p.set("didnt", q.didnt);
  return p;
}

/** Narrows entries. A collection matches when it or one of its stories does (rating and reflections). */
export function refine(entries: Entry[], q: LibraryQuery, reflections: Reflection[] = []): Entry[] {
  const answers = (kind: "worked" | "didnt", label: string) => new Set(reflections.filter((r) => r[kind].includes(label)).map((r) => r.item_id));
  const worked = q.worked ? answers("worked", q.worked) : undefined;
  const didnt = q.didnt ? answers("didnt", q.didnt) : undefined;
  return entries.filter((e) => {
    const all = [e.item, ...e.contents];
    if (q.own.length && !q.own.includes(e.item.ownership)) return false;
    if (q.tags.length && !q.tags.every((t) => e.item.tags.includes(t))) return false;
    if (q.platforms.length && !platformsOf(e.item).some((p) => q.platforms.includes(p))) return false;
    if (q.minRating !== undefined && !all.some((i) => (i.rating ?? 0) >= q.minRating!)) return false;
    if (worked && !all.some((i) => worked.has(i.id))) return false;
    if (didnt && !all.some((i) => didnt.has(i.id))) return false;
    return true;
  });
}

/** Tags in use on library books (or games), most used first. */
export function tagsInUse(items: Item[], type: LibraryType = "book"): string[] {
  const n = new Map<string, number>();
  for (const i of items) if (!i.parent_id && isType(i, type) && i.ownership !== "inbox") for (const t of i.tags) n.set(t, (n.get(t) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t);
}

export function buildLibraryView(
  items: Item[],
  filter: LibraryFilter,
  now = new Date(),
  query: LibraryQuery = EMPTY_QUERY,
  reflections: Reflection[] = [],
  type: LibraryType = "book",
): LibraryView {
  const refined = isRefined(query);
  const all = refined ? refine(libraryEntries(items, query.own.includes("passed"), type), query, reflections) : libraryEntries(items, false, type);
  const countOf = (entries: Entry[]) =>
    Object.fromEntries(LIBRARY_FILTERS.map(({ key }) => [key, entries.filter((e) => matchesFilter(e, key)).length])) as Record<LibraryFilter, number>;
  const counts = countOf(all);
  const totals = refined ? countOf(libraryEntries(items, false, type)) : counts;
  const inboxItems = items.filter((i) => i.ownership === "inbox" && !i.parent_id);
  const inbox = { count: inboxItems.length, stale: inboxItems.filter((i) => isStale(i, now)).length, games: inboxItems.filter((i) => i.type === "game").length };

  if (filter !== "all" || refined) {
    return { counts, totals, inbox, sections: [{ title: "", entries: all.filter((e) => matchesFilter(e, filter)).sort(byTitle) }] };
  }

  // Reading now: the most recently started single book (not an each-story collection).
  const reading = all
    .filter((e) => e.status === "in_progress" && e.item.track_mode !== "each_story")
    .sort((a, b) => (b.item.started_at ?? "").localeCompare(a.item.started_at ?? ""));
  const readingNow = reading[0];
  const rest = all.filter((e) => e !== readingNow);

  const sections = [
    { title: "Also in progress", entries: reading.slice(1) },
    {
      title: words(type).stillTo,
      entries: rest.filter(
        (e) => isOwned(e.item) && (e.status === "unread" || (e.status === "in_progress" && e.item.track_mode === "each_story")),
      ),
    },
    { title: "Wishlist", entries: rest.filter((e) => e.item.ownership === "wishlist" && e.status !== "finished" && e.status !== "in_progress") },
    { title: "Finished", entries: rest.filter((e) => e.status === "finished") },
    { title: "Dropped", entries: rest.filter((e) => e.status === "dropped") },
  ].map((s) => ({ ...s, entries: s.entries.sort(byTitle) }));

  return { counts, totals, inbox, readingNow, sections: sections.filter((s) => s.entries.length > 0) };
}

/** Search title, author and tags across everything, including the Inbox and stories in collections. */
export function searchItems(items: Item[], query: string): Item[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return items
    .filter((i) => {
      const hay = [i.title, i.creator, ...i.tags].join(" ").toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}

/** How many of each type the Library holds, for the Books and Games switch. Same rule as the list: no Inbox, no passed, no contents. */
export function typeTotals(items: Item[]): Record<LibraryType, number> {
  return { book: libraryEntries(items, false, "book").length, game: libraryEntries(items, false, "game").length };
}

/** The Grid shows the same entries as the List, in the same order, without headings (what you are reading comes first). */
export function gridEntries(view: Pick<LibraryView, "readingNow" | "sections">): Entry[] {
  return [...(view.readingNow ? [view.readingNow] : []), ...view.sections.flatMap((s) => s.entries)];
}

/** The one label under a grid cover. Always words, so colour is never the only signal. */
export function gridLabel(e: Entry): { text: string; tone: ReadStatus | Ownership } {
  const { item, status, contents } = e;
  if (item.ownership === "passed") return { text: "Passed", tone: "passed" };
  if (item.track_mode === "each_story" && (contents.length > 0 || item.contents_count)) {
    const t = collectionTally(contents, item.contents_count);
    return { text: `${t.read} of ${t.approx ? "about " : ""}${t.total}`, tone: status === "finished" ? "finished" : "in_progress" };
  }
  if (item.ownership === "wishlist" && status === "unread") return { text: "Wishlist", tone: "wishlist" };
  return { text: statusLabel(item.type, status), tone: status };
}

/** The thin bar on a grid cover: how far through a book in progress is, when that is known. Games show none. */
export function coverProgress(e: Entry): number | undefined {
  if (e.status !== "in_progress" || e.item.type === "game" || e.item.track_mode === "each_story") return undefined;
  return percentRead(e.item);
}
