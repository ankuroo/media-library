// Pure view logic for the Library screen.
import type { Item, ReadStatus } from "../data/types";
import { contentsByParent, effectiveStatus } from "./collections";
import { daysBetween } from "./dates";

export type LibraryFilter = "all" | "reading" | "unread" | "wishlist" | "finished";
export const LIBRARY_FILTERS: { key: LibraryFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "reading", label: "Reading" },
  { key: "unread", label: "Unread" },
  { key: "wishlist", label: "Wishlist" },
  { key: "finished", label: "Finished" },
];

export const INBOX_STALE_DAYS = 30;

export interface Entry {
  item: Item;
  status: ReadStatus; // effective status
  contents: Item[];
}

export interface LibraryView {
  counts: Record<LibraryFilter, number>;
  readingNow?: Entry;
  sections: { title: string; entries: Entry[] }[];
  inbox: { count: number; stale: number };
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

/** Top-level library entries: excludes the Inbox, passed items and collection contents. */
export function libraryEntries(items: Item[]): Entry[] {
  const kids = contentsByParent(items);
  return items
    .filter((i) => !i.parent_id && i.ownership !== "inbox" && i.ownership !== "passed")
    .map((item) => {
      const contents = kids.get(item.id) ?? [];
      return { item, contents, status: effectiveStatus(item, contents) };
    });
}

export function buildLibraryView(items: Item[], filter: LibraryFilter, now = new Date()): LibraryView {
  const all = libraryEntries(items);
  const counts = Object.fromEntries(
    LIBRARY_FILTERS.map(({ key }) => [key, all.filter((e) => matchesFilter(e, key)).length]),
  ) as Record<LibraryFilter, number>;
  const inboxItems = items.filter((i) => i.ownership === "inbox" && !i.parent_id);
  const inbox = { count: inboxItems.length, stale: inboxItems.filter((i) => isStale(i, now)).length };

  if (filter !== "all") {
    return { counts, inbox, sections: [{ title: "", entries: all.filter((e) => matchesFilter(e, filter)).sort(byTitle) }] };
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
      title: "Owned, still to read",
      entries: rest.filter(
        (e) => isOwned(e.item) && (e.status === "unread" || (e.status === "in_progress" && e.item.track_mode === "each_story")),
      ),
    },
    { title: "Wishlist", entries: rest.filter((e) => e.item.ownership === "wishlist" && e.status !== "finished" && e.status !== "in_progress") },
    { title: "Finished", entries: rest.filter((e) => e.status === "finished") },
    { title: "Dropped", entries: rest.filter((e) => e.status === "dropped") },
  ].map((s) => ({ ...s, entries: s.entries.sort(byTitle) }));

  return { counts, inbox, readingNow, sections: sections.filter((s) => s.entries.length > 0) };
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
