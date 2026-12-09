import type { Item, QueueEntry } from "../data/types";
import { effectiveStatus } from "./collections";

/** Moves an entry and renumbers positions. */
export function moveEntry(entries: QueueEntry[], from: number, to: number): QueueEntry[] {
  if (from === to || from < 0 || to < 0 || from >= entries.length || to >= entries.length) return entries;
  const next = [...entries];
  const [e] = next.splice(from, 1);
  next.splice(to, 0, e);
  return next.map((x, i) => ({ ...x, position: i }));
}

export function removeEntry(entries: QueueEntry[], itemId: string): QueueEntry[] {
  return entries.filter((e) => e.item_id !== itemId).map((x, i) => ({ ...x, position: i }));
}

export function setReason(entries: QueueEntry[], itemId: string, reason: string): QueueEntry[] {
  return entries.map((e) => (e.item_id === itemId ? { ...e, reason: reason.trim() || undefined } : e));
}

/**
 * Can this go in the queue? Not Inbox or passed items, not finished or dropped, and not
 * a whole each-story collection (queue a single story from it instead).
 */
export function isQueueable(item: Item, contents: Item[] = []): boolean {
  if (item.ownership === "inbox" || item.ownership === "passed") return false;
  if (item.track_mode === "each_story") return false;
  const s = effectiveStatus(item, contents);
  return s === "unread" || s === "in_progress";
}
