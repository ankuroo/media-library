import type { Highlight, Item, QueueEntry, ReadingDay, Reflection, Settings } from "./types";

export type ItemFilter = Partial<Pick<Item, "ownership" | "status" | "parent_id">>;

/**
 * All data access goes through this interface. Screens never touch IndexedDB
 * (or, from phase 6, Supabase) directly.
 */
export interface Repository {
  listItems(filter?: ItemFilter): Promise<Item[]>;
  getItem(id: string): Promise<Item | undefined>;
  /** Sets updated_at. Saving a container also passes its ownership down to its contents. */
  saveItem(item: Item): Promise<void>;
  /** Deleting a container also deletes its contents. Queue entries, reflections and highlights go with it. */
  deleteItem(id: string): Promise<void>;

  getQueue(): Promise<QueueEntry[]>;
  saveQueue(entries: QueueEntry[]): Promise<void>;

  saveReflection(r: Reflection): Promise<void>;
  /** One book's reflections, oldest first; all of them when no id is given. */
  listReflections(itemId?: string): Promise<Reflection[]>;

  listHighlights(itemId: string): Promise<Highlight[]>;
  saveHighlight(h: Highlight): Promise<void>;
  deleteHighlight(id: string): Promise<void>;

  listReadingDays(): Promise<ReadingDay[]>;
  /** Adds books to days, creating days as needed. Never removes a day. */
  addReading(events: { date: string; item_id: string }[]): Promise<void>;

  getSettings(): Promise<Settings>;
  saveSettings(patch: Partial<Settings>): Promise<void>;

  exportAll(): Promise<string>; // full JSON
  importAll(json: string): Promise<void>; // validate before replacing
}
