// Small use-cases shared by screens. All writes go through the Repository.
import { repo } from "../data";
import type { Highlight, Item, QueueEntry, Reflection } from "../data/types";
import { today } from "../domain/dates";
import { newId } from "../domain/ids";
import { backfillEvents, readingEvents } from "../domain/readingDays";

/** Saves a book and records any reading the change shows (started, finished, pages, dropped). */
export async function saveItemRecording(before: Item | undefined, after: Item): Promise<void> {
  await repo.saveItem(after);
  await repo.addReading(readingEvents(before, after));
}

export async function updateItem(id: string, change: (i: Item) => Item): Promise<Item | undefined> {
  const cur = await repo.getItem(id);
  if (!cur) return undefined;
  const next = change(cur);
  await saveItemRecording(cur, next);
  return next;
}

/** Flagging a favourite story counts as reading today. */
export async function flagHighlight(h: Highlight): Promise<void> {
  await repo.saveHighlight(h);
  await repo.addReading([{ date: today(), item_id: h.item_id }]);
}

/** Copies existing start and finish dates into reading days, once. Safe to run again. */
export async function backfillReadingDays(): Promise<void> {
  const s = await repo.getSettings();
  if (s.reading_days_backfilled) return;
  await repo.addReading(backfillEvents(await repo.listItems()));
  await repo.saveSettings({ reading_days_backfilled: true });
}

export async function removeFromQueue(itemId: string): Promise<boolean> {
  const q = await repo.getQueue();
  if (!q.some((e) => e.item_id === itemId)) return false;
  await repo.saveQueue(q.filter((e) => e.item_id !== itemId));
  return true;
}

export async function addToQueue(itemId: string, reason?: string): Promise<void> {
  const q = await repo.getQueue();
  if (q.some((e) => e.item_id === itemId)) return;
  await repo.saveQueue([...q, { item_id: itemId, position: q.length, reason } satisfies QueueEntry]);
}

/**
 * Saves a new reflection, or updates `existing` (keeping its date). Counts as reading on the
 * finish date, or today.
 */
export async function saveReflection(
  itemId: string,
  r: Pick<Reflection, "worked" | "didnt" | "note">,
  existing?: Reflection,
  kind?: Reflection["kind"],
) {
  const item = await repo.getItem(itemId);
  if (item && !existing) await repo.addReading([{ date: item.status === "finished" && item.finished_at ? item.finished_at : today(), item_id: itemId }]);
  await repo.saveReflection({
    id: existing?.id ?? newId(),
    item_id: itemId,
    worked: r.worked,
    didnt: r.didnt,
    note: r.note?.trim() || undefined,
    created_at: existing?.created_at ?? new Date().toISOString(),
    kind: kind ?? existing?.kind,
  });
}

/** Deletes an item (and a collection's contents) and returns a function that puts it all back. */
export async function deleteWithUndo(id: string): Promise<() => Promise<void>> {
  const item = await repo.getItem(id);
  if (!item) return async () => {};
  const contents = await repo.listItems({ parent_id: id });
  const all = [item, ...contents];
  const reflections = (await Promise.all(all.map((i) => repo.listReflections(i.id)))).flat();
  const highlights = (await Promise.all(all.map((i) => repo.listHighlights(i.id)))).flat();
  const queue = await repo.getQueue();
  await repo.deleteItem(id);
  return async () => {
    for (const i of all) await repo.saveItem(i);
    for (const r of reflections) await repo.saveReflection(r);
    for (const h of highlights) await repo.saveHighlight(h);
    const now = await repo.getQueue();
    const restored = queue.filter((e) => all.some((i) => i.id === e.item_id) || now.some((n) => n.item_id === e.item_id));
    const extra = now.filter((n) => !restored.some((e) => e.item_id === n.item_id));
    await repo.saveQueue([...restored, ...extra]);
  };
}
