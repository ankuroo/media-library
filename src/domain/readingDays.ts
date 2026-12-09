// Days you read, recorded from what you already do: no extra taps and no "log today" prompt.
import type { Item, ReadingDay } from "../data/types";
import { today } from "./dates";

export interface ReadingEvent {
  date: string; // local YYYY-MM-DD
  item_id: string;
}

const isDate = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s);

/**
 * What a change to a book says about reading. Starting and finishing count on their own dates
 * (a finish date can be set in the past); new progress counts today. Undoing (back to unread)
 * records nothing and removes nothing: the day still happened.
 */
export function readingEvents(before: Item | undefined, after: Item, on = today()): ReadingEvent[] {
  const out: ReadingEvent[] = [];
  const add = (date: string) => out.push({ date, item_id: after.id });
  if (isDate(after.started_at) && after.started_at !== before?.started_at) add(after.started_at);
  if (isDate(after.finished_at) && after.finished_at !== before?.finished_at) add(after.finished_at);
  const pagesBefore = before?.details.pages_read ?? 0;
  const pagesAfter = after.details.pages_read ?? 0;
  const finishing = after.status === "finished" && before?.status !== "finished";
  if (pagesAfter > pagesBefore && !finishing) add(on);
  // Logging hours on a game counts as a day played.
  if ((after.details.hours_played ?? 0) > (before?.details.hours_played ?? 0) && !finishing) add(on);
  if (after.status === "dropped" && before?.status !== "dropped") add(on);
  return dedupe(out);
}

/** Start and finish dates already in the library, so the calendar is not empty on day one. */
export function backfillEvents(items: Item[]): ReadingEvent[] {
  return dedupe(items.flatMap((i) => [i.started_at, i.finished_at].filter(isDate).map((date) => ({ date, item_id: i.id }))));
}

function dedupe(events: ReadingEvent[]): ReadingEvent[] {
  const seen = new Set<string>();
  return events.filter((e) => !seen.has(`${e.date}|${e.item_id}`) && !!seen.add(`${e.date}|${e.item_id}`));
}

/** Adds events to stored days. Returns only the days that changed. */
export function mergeDays(existing: ReadingDay[], events: ReadingEvent[]): ReadingDay[] {
  const days = new Map(existing.map((d) => [d.date, d]));
  const changed = new Set<string>();
  for (const e of events) {
    const cur = days.get(e.date) ?? { date: e.date, item_ids: [] };
    if (days.has(e.date) && cur.item_ids.includes(e.item_id)) continue;
    days.set(e.date, { date: e.date, item_ids: cur.item_ids.includes(e.item_id) ? cur.item_ids : [...cur.item_ids, e.item_id] });
    changed.add(e.date);
  }
  return [...changed].map((d) => days.get(d)!);
}
