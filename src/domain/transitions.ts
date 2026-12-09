// Pure status changes for an item. Dates are local calendar dates (YYYY-MM-DD).
import type { Item } from "../data/types";
import { today } from "./dates";

/** Start reading: records started_at unless it is already known. */
export function startReading(item: Item, on = today()): Item {
  return { ...item, status: "in_progress", started_at: item.started_at ?? on };
}

/** Mark finished: records finished_at (today by default) and fills the page count. */
export function finish(item: Item, on = today(), rating = item.rating): Item {
  const details = item.details.pages ? { ...item.details, pages_read: item.details.pages } : item.details;
  return { ...item, status: "finished", finished_at: on, rating, details };
}

/** Drop a book. Started date is kept; no finished date. */
export function drop(item: Item, rating = item.rating): Item {
  const { finished_at: _f, ...rest } = item;
  return { ...rest, status: "dropped", rating };
}

/** Sets when it was started, or clears it when empty. A future or malformed date changes nothing. */
export function setStarted(item: Item, on: string | undefined): Item {
  if (!on) {
    const { started_at: _s, ...rest } = item;
    return rest;
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(on) && on <= today() ? { ...item, started_at: on } : item;
}

/** Back to unread, e.g. after a mis-tap. Dates are cleared. */
export function markUnread(item: Item): Item {
  const { started_at: _s, finished_at: _f, ...rest } = item;
  return { ...rest, status: "unread" };
}

/** Set pages read, clamped to the page count when known. */
export function setPagesRead(item: Item, pagesRead: number | undefined): Item {
  const max = item.details.pages;
  const v = pagesRead === undefined || Number.isNaN(pagesRead) ? undefined : Math.max(0, max ? Math.min(max, pagesRead) : pagesRead);
  return { ...item, details: { ...item.details, pages_read: v } };
}
