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
