import Dexie, { type EntityTable } from "dexie";
import type { ItemFilter, Repository } from "./repository";
import type {
  ExportFile,
  Highlight,
  Item,
  PendingScan,
  QueueEntry,
  ReadingDay,
  Reflection,
  Settings,
  TasteProfile,
} from "./types";
import { forExport, keepDeviceOnly } from "../domain/games";
import { mergeDays } from "../domain/readingDays";
import { parseExport } from "./validate";

type SettingsRow = Settings & { id: "settings" };
type TasteRow = TasteProfile & { id: "taste" };

export const DEFAULT_SETTINGS: Settings = { theme: "system", dark_style: "slate" };

export class LibraryDB extends Dexie {
  items!: EntityTable<Item, "id">;
  reflections!: EntityTable<Reflection, "id">;
  queue!: EntityTable<QueueEntry, "item_id">;
  highlights!: EntityTable<Highlight, "id">;
  pending_scans!: EntityTable<PendingScan, "id">;
  taste_profile!: EntityTable<TasteRow, "id">;
  settings!: EntityTable<SettingsRow, "id">;
  reading_days!: EntityTable<ReadingDay, "date">;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      items: "id, ownership, status, parent_id, updated_at",
      reflections: "id, item_id",
      queue: "item_id, position",
      highlights: "id, item_id",
      pending_scans: "id",
      taste_profile: "id",
      settings: "id",
    });
    this.version(2).stores({ reading_days: "date" });
  }
}

const now = () => new Date().toISOString();

function withoutKey(s: Settings | null): Settings | null {
  if (!s) return s;
  const { rawg_key: _key, ...rest } = s;
  return rest;
}

export class DexieRepository implements Repository {
  readonly db: LibraryDB;
  constructor(name = "media-library") {
    this.db = new LibraryDB(name);
  }

  async listItems(filter: ItemFilter = {}): Promise<Item[]> {
    let rows: Item[];
    if (filter.parent_id !== undefined) rows = await this.db.items.where("parent_id").equals(filter.parent_id).toArray();
    else if (filter.ownership) rows = await this.db.items.where("ownership").equals(filter.ownership).toArray();
    else if (filter.status) rows = await this.db.items.where("status").equals(filter.status).toArray();
    else rows = await this.db.items.toArray();
    return rows.filter(
      (i) =>
        (filter.ownership === undefined || i.ownership === filter.ownership) &&
        (filter.status === undefined || i.status === filter.status),
    );
  }

  getItem(id: string) {
    return this.db.items.get(id);
  }

  async saveItem(item: Item): Promise<void> {
    const t = now();
    await this.db.transaction("rw", this.db.items, async () => {
      let saved = { ...item, updated_at: t };
      if (saved.parent_id) {
        // Contents inherit ownership from their container.
        const parent = await this.db.items.get(saved.parent_id);
        if (parent) saved = { ...saved, ownership: parent.ownership };
      }
      await this.db.items.put(saved);
      const kids = await this.db.items.where("parent_id").equals(saved.id).toArray();
      const stale = kids.filter((k) => k.ownership !== saved.ownership);
      if (stale.length) await this.db.items.bulkPut(stale.map((k) => ({ ...k, ownership: saved.ownership, updated_at: t })));
    });
  }

  async deleteItem(id: string): Promise<void> {
    const { items, queue, reflections, highlights, reading_days } = this.db;
    await this.db.transaction("rw", [items, queue, reflections, highlights, reading_days], async () => {
      const kids = await items.where("parent_id").equals(id).primaryKeys();
      const ids = [id, ...kids];
      await items.bulkDelete(ids);
      await queue.bulkDelete(ids);
      await reflections.where("item_id").anyOf(ids).delete();
      await highlights.where("item_id").anyOf(ids).delete();
      // The day still happened; only the link to the deleted book goes.
      await reading_days.toCollection().modify((d) => {
        d.item_ids = d.item_ids.filter((x) => !ids.includes(x));
      });
    });
  }

  getQueue() {
    return this.db.queue.orderBy("position").toArray();
  }

  async saveQueue(entries: QueueEntry[]): Promise<void> {
    await this.db.transaction("rw", this.db.queue, async () => {
      await this.db.queue.clear();
      await this.db.queue.bulkPut(entries.map((e, i) => ({ ...e, position: i })));
    });
  }

  async saveReflection(r: Reflection): Promise<void> {
    await this.db.reflections.put(r);
  }

  async listReflections(itemId?: string): Promise<Reflection[]> {
    const rows = itemId === undefined ? await this.db.reflections.toArray() : await this.db.reflections.where("item_id").equals(itemId).toArray();
    return rows.sort((a, b) => a.created_at.localeCompare(b.created_at));
  }

  listHighlights(itemId: string) {
    return this.db.highlights.where("item_id").equals(itemId).toArray();
  }

  async saveHighlight(h: Highlight): Promise<void> {
    await this.db.highlights.put(h);
  }

  async deleteHighlight(id: string): Promise<void> {
    await this.db.highlights.delete(id);
  }

  async listReadingDays(): Promise<ReadingDay[]> {
    return this.db.reading_days.orderBy("date").toArray();
  }

  async addReading(events: { date: string; item_id: string }[]): Promise<void> {
    if (!events.length) return;
    await this.db.transaction("rw", this.db.reading_days, async () => {
      const dates = [...new Set(events.map((e) => e.date))];
      const existing = (await this.db.reading_days.bulkGet(dates)).filter((d): d is ReadingDay => !!d);
      const changed = mergeDays(existing, events);
      if (changed.length) await this.db.reading_days.bulkPut(changed);
    });
  }

  async getSettings(): Promise<Settings> {
    const row = await this.db.settings.get("settings");
    if (!row) return { ...DEFAULT_SETTINGS };
    const { id: _id, ...s } = row;
    return { ...DEFAULT_SETTINGS, ...s };
  }

  async saveSettings(patch: Partial<Settings>): Promise<void> {
    const cur = await this.getSettings();
    await this.db.settings.put({ ...cur, ...patch, id: "settings" });
  }

  async exportAll(): Promise<string> {
    const db = this.db;
    const file: ExportFile = await db.transaction("r", db.tables, async () => {
      const taste = await db.taste_profile.get("taste");
      const settings = await db.settings.get("settings");
      const strip = <T extends { id: string }>(r: T | undefined) => {
        if (!r) return null;
        const { id: _id, ...rest } = r;
        return rest;
      };
      return {
        app: "media-library-curator",
        format: 2,
        exported_at: now(),
        // Device-only values stay on the device: your own hero images and the RAWG key.
        items: (await db.items.toArray()).map(forExport),
        reflections: await db.reflections.toArray(),
        queue: await db.queue.orderBy("position").toArray(),
        highlights: await db.highlights.toArray(),
        pending_scans: await db.pending_scans.toArray(),
        reading_days: await db.reading_days.orderBy("date").toArray(),
        taste_profile: strip(taste) as TasteProfile | null,
        settings: withoutKey(strip(settings) as Settings | null),
      };
    });
    return JSON.stringify(file, null, 2);
  }

  async importAll(json: string): Promise<void> {
    const data = parseExport(json); // throws before anything is touched
    const db = this.db;
    await db.transaction("rw", db.tables, async () => {
      const here = new Map((await db.items.toArray()).map((i) => [i.id, i]));
      const key = (await db.settings.get("settings"))?.rawg_key;
      await Promise.all(db.tables.map((t) => t.clear()));
      await db.items.bulkPut(data.items.map((i) => keepDeviceOnly(i, here.get(i.id))));
      await db.reflections.bulkPut(data.reflections);
      await db.queue.bulkPut(data.queue);
      await db.highlights.bulkPut(data.highlights);
      await db.pending_scans.bulkPut(data.pending_scans);
      await db.reading_days.bulkPut(data.reading_days);
      if (data.taste_profile) await db.taste_profile.put({ ...data.taste_profile, id: "taste" });
      if (data.settings || key) await db.settings.put({ ...DEFAULT_SETTINGS, ...withoutKey(data.settings), rawg_key: key, id: "settings" });
    });
  }
}
