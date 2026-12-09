import {
  FORMS,
  MATCH_STATUSES,
  HERO_MODES,
  MEDIA_TYPES,
  OWNERSHIPS,
  PLATFORMS,
  STORES,
  STATUSES,
  TRACK_MODES,
  type ExportFile,
  type Item,
} from "./types";

export class ImportError extends Error {}

type Rec = Record<string, unknown>;
const isObj = (v: unknown): v is Rec => typeof v === "object" && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === "string";
const optStr = (v: unknown) => v === undefined || v === null || isStr(v);
const strArr = (v: unknown) => Array.isArray(v) && v.every(isStr);

function fail(where: string, msg: string): never {
  throw new ImportError(`${where}: ${msg}`);
}

function checkItem(v: unknown, i: number): Item {
  const w = `items[${i}]`;
  if (!isObj(v)) fail(w, "not an object");
  for (const k of ["id", "title", "added_at", "updated_at"]) if (!isStr(v[k]) || !v[k]) fail(w, `${k} is missing`);
  if (!isStr(v.creator)) fail(w, "creator must be text");
  if (!MEDIA_TYPES.includes(v.type as never)) fail(w, `unknown type ${String(v.type)}`);
  if (!OWNERSHIPS.includes(v.ownership as never)) fail(w, `unknown ownership ${String(v.ownership)}`);
  if (!STATUSES.includes(v.status as never)) fail(w, `unknown status ${String(v.status)}`);
  if (!MATCH_STATUSES.includes(v.match_status as never)) fail(w, `unknown match_status ${String(v.match_status)}`);
  if (v.form != null && !FORMS.includes(v.form as never)) fail(w, `unknown form ${String(v.form)}`);
  if (v.track_mode != null && !TRACK_MODES.includes(v.track_mode as never)) fail(w, `unknown track_mode`);
  if (v.rating != null && !(Number.isInteger(v.rating) && (v.rating as number) >= 1 && (v.rating as number) <= 5))
    fail(w, "rating must be 1 to 5");
  if (!strArr(v.tags)) fail(w, "tags must be a list of text");
  if (!isObj(v.details)) fail(w, "details must be an object");
  for (const k of ["genre", "tone", "started_at", "finished_at", "notes", "source", "recommended_by", "parent_id", "url", "length", "passed_reason"])
    if (!optStr(v[k])) fail(w, `${k} must be text`);
  if (v.type === "game") checkGameDetails(v.details, w);
  return v as unknown as Item;
}

const HEX = /^#[0-9a-f]{6}$/i;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

const isPalette = (p: unknown): boolean =>
  isObj(p) && isStr(p.base) && HEX.test(p.base) && Array.isArray(p.accents) && p.accents.length === 3 && p.accents.every((a) => isStr(a) && HEX.test(a));

function checkGameDetails(d: Rec, w: string) {
  for (const k of ["owned_on", "plays_on"])
    if (d[k] !== undefined && !(Array.isArray(d[k]) && (d[k] as unknown[]).every((p) => PLATFORMS.includes(p as never))))
      fail(w, `${k} has an unknown platform`);
  if (d.store !== undefined && !STORES.includes(d.store as never)) fail(w, `unknown store ${String(d.store)}`);
  for (const k of ["hours_played", "time_to_beat"])
    if (d[k] !== undefined && !(isNum(d[k]) && (d[k] as number) >= 0)) fail(w, `${k} must be a number of hours`);
  if (d.wikidata_id !== undefined && !(isStr(d.wikidata_id) && /^Q\d+$/.test(d.wikidata_id))) fail(w, "wikidata_id must look like Q123");
  if (d.palette !== undefined && !isPalette(d.palette)) fail(w, "palette must be a base and three accent colours");
  if (d.hero !== undefined) {
    const h = d.hero;
    if (!isObj(h) || !HERO_MODES.includes(h.mode as never) || !optStr(h.svg) || !optStr(h.own_svg) || !optStr(h.shapes_svg) || !optStr(h.art_source) || !optStr(h.poster_svg) || (h.own_palette !== undefined && !isPalette(h.own_palette)) || !isNum(h.colours) || !isNum(h.simplify))
      fail(w, "hero is malformed");
  }
}

/** Parses and validates a JSON backup. Throws ImportError with a readable reason. */
export function parseExport(json: string): ExportFile {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new ImportError("This file is not valid JSON.");
  }
  if (!isObj(data) || data.app !== "media-library-curator") throw new ImportError("This is not a Library backup file.");
  if (data.format !== 1 && data.format !== 2) throw new ImportError(`Backup format ${String(data.format)} is not supported.`);
  if (!Array.isArray(data.items)) fail("items", "missing");
  const items = data.items.map(checkItem);

  const ids = new Set<string>();
  for (const it of items) {
    if (ids.has(it.id)) fail("items", `duplicate id ${it.id}`);
    ids.add(it.id);
  }
  for (const it of items) if (it.parent_id && !ids.has(it.parent_id)) fail("items", `${it.title} points to a missing collection`);

  const reflections = Array.isArray(data.reflections) ? data.reflections : [];
  reflections.forEach((r, i) => {
    if (!isObj(r) || !isStr(r.id) || !isStr(r.item_id) || !strArr(r.worked) || !strArr(r.didnt) || !isStr(r.created_at))
      fail(`reflections[${i}]`, "malformed");
    if (!ids.has(r.item_id as string)) fail(`reflections[${i}]`, "points to a missing book");
  });
  const queue = Array.isArray(data.queue) ? data.queue : [];
  queue.forEach((q, i) => {
    if (!isObj(q) || !isStr(q.item_id) || typeof q.position !== "number" || !optStr(q.reason)) fail(`queue[${i}]`, "malformed");
    if (!ids.has(q.item_id as string)) fail(`queue[${i}]`, "points to a missing book");
  });
  const highlights = Array.isArray(data.highlights) ? data.highlights : [];
  highlights.forEach((h, i) => {
    if (!isObj(h) || !isStr(h.id) || !isStr(h.item_id) || !isStr(h.title)) fail(`highlights[${i}]`, "malformed");
  });
  const pending = Array.isArray(data.pending_scans) ? data.pending_scans : [];
  pending.forEach((p, i) => {
    if (!isObj(p) || !isStr(p.id) || !isStr(p.isbn)) fail(`pending_scans[${i}]`, "malformed");
  });
  const readingDays = Array.isArray(data.reading_days) ? data.reading_days : [];
  const dates = new Set<string>();
  readingDays.forEach((d, i) => {
    if (!isObj(d) || !isStr(d.date) || !/^\d{4}-\d{2}-\d{2}$/.test(d.date) || !strArr(d.item_ids)) fail(`reading_days[${i}]`, "malformed");
    if (dates.has(d.date as string)) fail(`reading_days[${i}]`, `repeats ${String(d.date)}`);
    dates.add(d.date as string);
  });
  if (data.settings != null && !isObj(data.settings)) fail("settings", "malformed");
  if (data.taste_profile != null && !isObj(data.taste_profile)) fail("taste_profile", "malformed");

  return {
    app: "media-library-curator",
    format: data.format,
    exported_at: isStr(data.exported_at) ? data.exported_at : "",
    items,
    reflections: reflections as ExportFile["reflections"],
    queue: queue as ExportFile["queue"],
    highlights: highlights as ExportFile["highlights"],
    pending_scans: pending as ExportFile["pending_scans"],
    reading_days: readingDays as ExportFile["reading_days"],
    taste_profile: (data.taste_profile ?? null) as ExportFile["taste_profile"],
    settings: (data.settings ?? null) as ExportFile["settings"],
  };
}
