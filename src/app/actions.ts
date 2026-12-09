// Small use-cases shared by screens. All writes go through the Repository.
import { repo } from "../data";
import type { Item, QueueEntry, Reflection } from "../data/types";
import { newId } from "../domain/ids";

export async function updateItem(id: string, change: (i: Item) => Item): Promise<Item | undefined> {
  const cur = await repo.getItem(id);
  if (!cur) return undefined;
  const next = change(cur);
  await repo.saveItem(next);
  return next;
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

/** Saves or replaces the latest reflection for an item. */
export async function saveReflection(itemId: string, r: Pick<Reflection, "worked" | "didnt" | "note">, replaceId?: string) {
  await repo.saveReflection({
    id: replaceId ?? newId(),
    item_id: itemId,
    worked: r.worked,
    didnt: r.didnt,
    note: r.note?.trim() || undefined,
    created_at: new Date().toISOString(),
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
