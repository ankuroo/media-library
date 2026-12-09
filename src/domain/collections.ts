// Collections: a container (the book you own) holds contents (the works inside).
// Progress is always derived from the contents, never stored.
import type { Item, ReadStatus } from "../data/types";

export function isCollection(item: Pick<Item, "form" | "track_mode">): boolean {
  return item.form === "collection" || item.track_mode !== undefined;
}

export interface Tally {
  /** Stories finished. */
  read: number;
  /** Stories entered so far. */
  known: number;
  /** Best estimate of the whole: the larger of entered and the approximate count. */
  total: number;
  /** True when total comes from an approximate count rather than the entered list. */
  approx: boolean;
}

export function collectionTally(contents: Pick<Item, "status">[], contentsCount?: number): Tally {
  const known = contents.length;
  const read = contents.filter((c) => c.status === "finished").length;
  const approx = contentsCount !== undefined && contentsCount > known;
  return { read, known, total: approx ? contentsCount : known, approx };
}

export function tallyLabel(t: Tally): string {
  return `${t.read} of ${t.approx ? "about " : ""}${t.total} read`;
}

/**
 * Reading status of an item as shown to the user. For an each-story collection it is
 * worked out from the contents: finished only when everything in it is finished
 * (dropped stories count as done), in progress once anything is read or started.
 * One-book collections and single books use their own stored status.
 */
export function effectiveStatus(item: Item, contents: Item[] = []): ReadStatus {
  if (item.track_mode !== "each_story" || contents.length === 0) return item.status;
  const t = collectionTally(contents, item.contents_count);
  const done = contents.filter((c) => c.status === "finished" || c.status === "dropped").length;
  if (!t.approx && done === contents.length && t.read > 0) return "finished";
  if (done > 0 || contents.some((c) => c.status === "in_progress")) return "in_progress";
  return "unread";
}

/** Percent read of a single book, from pages_read of pages. Undefined when unknown. */
export function percentRead(item: Pick<Item, "details" | "status">): number | undefined {
  if (item.status === "finished") return 100;
  const { pages, pages_read } = item.details;
  if (!pages || pages <= 0 || pages_read === undefined) return undefined;
  return Math.max(0, Math.min(100, Math.round((pages_read / pages) * 100)));
}

/** Groups contents by their container id. */
export function contentsByParent(items: Item[]): Map<string, Item[]> {
  const m = new Map<string, Item[]>();
  for (const i of items) {
    if (!i.parent_id) continue;
    const list = m.get(i.parent_id);
    if (list) list.push(i);
    else m.set(i.parent_id, [i]);
  }
  return m;
}

/** Titles from pasted text (one per line) that are not already in the collection. */
export function newTitlesFrom(text: string, existing: Pick<Item, "title">[]): string[] {
  const seen = new Set(existing.map((e) => e.title.trim().toLowerCase()));
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const t = raw.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim();
    if (!t || seen.has(t.toLowerCase())) continue;
    seen.add(t.toLowerCase());
    out.push(t);
  }
  return out;
}

/**
 * Change how a collection is tracked. Contents and their ratings are never touched;
 * moving to one-book keeps the status the contents showed at that moment.
 */
export function switchMode(container: Item, contents: Item[], mode: "each_story" | "one_book"): Item {
  if (container.track_mode === mode) return container;
  if (mode === "one_book") return { ...container, track_mode: mode, status: effectiveStatus(container, contents) };
  return { ...container, track_mode: mode };
}

/** A new story inside a collection, inheriting author and look from it. */
export function newStory(container: Item, title: string, id: string, now = new Date().toISOString()): Item {
  return {
    id,
    type: container.type,
    title,
    creator: container.creator,
    genre: container.genre,
    tone: container.tone,
    ownership: container.ownership,
    status: "unread",
    added_at: now,
    updated_at: now,
    tags: [],
    match_status: "matched",
    form: "short_story",
    parent_id: container.id,
    source: "manual",
    details: {},
  };
}
