// Turning catalogue results into library items, and recognising books already there.
import type { BookDetails, Item, TrackMode } from "../data/types";
import type { BookMatch } from "../metadata/types";
import { newStory } from "./collections";
import { blankItem, type Destination } from "./newItem";

/** Catalogue details in the shape of Item.details. Undefined values are left out. */
export function matchDetails(m: BookMatch): BookDetails {
  const d: BookDetails = {
    isbn: m.isbn,
    pages: m.pages,
    publisher: m.publisher,
    series: m.series,
    position: m.position,
    description: m.description,
    subjects: m.subjects.length ? m.subjects : undefined,
    first_published: m.first_published,
    openlibrary_work: m.ids.openlibrary_work,
    openlibrary_edition: m.ids.openlibrary_edition,
    google_books_id: m.ids.google_books_id,
  };
  return Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)) as BookDetails;
}

export function matchToItem(m: BookMatch, id: string, destination: Destination, source: string, now?: string): Item {
  return {
    ...blankItem(id, now),
    title: m.title,
    creator: m.creator,
    ownership: destination,
    match_status: "matched",
    source,
    details: matchDetails(m),
  };
}

/** A scan saved before it could be looked up: the ISBN is all that is known. */
export function pendingScan(isbn: string, id: string, destination: Destination, now?: string): Item {
  return {
    ...blankItem(id, now),
    title: `ISBN ${isbn}`,
    ownership: destination,
    match_status: "pending",
    source: "scan",
    details: { isbn },
  };
}

export const isPendingScan = (i: Item) => i.match_status === "pending" && !!i.details.isbn;

/**
 * Fills an existing item from a catalogue match. Title and author take the catalogue's
 * spelling; details only fill what is missing. The owner's notes, source, recommended by,
 * rating, tags, status, dates and ownership are never touched.
 */
export function applyMatch(item: Item, m: BookMatch): Item {
  const pendingIsbn = item.match_status === "pending" ? item.details.isbn : undefined;
  return {
    ...item,
    title: m.title || item.title,
    creator: m.creator || item.creator,
    match_status: "matched",
    details: { ...matchDetails(m), ...stripUndefined(withoutNoMatch(item.details)), ...(pendingIsbn ? { isbn: pendingIsbn } : {}) },
  };
}

function stripUndefined(d: BookDetails): BookDetails {
  return Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined && v !== "")) as BookDetails;
}

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/^(the|a|an)\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * A library item that is the same book as this match: same ISBN, same catalogue id, or
 * the same title and author. Includes passed items; ignores `except` (the item being matched).
 */
export function findMatchDuplicate(items: Item[], m: BookMatch, except?: string): Item | undefined {
  const pool = items.filter((i) => !i.parent_id && i.id !== except);
  const same = (a: unknown, b: unknown) => a !== undefined && a !== "" && a === b;
  return (
    pool.find((i) => same(i.details.isbn, m.isbn)) ??
    pool.find(
      (i) =>
        same(i.details.openlibrary_work, m.ids.openlibrary_work) ||
        same(i.details.openlibrary_edition, m.ids.openlibrary_edition) ||
        same(i.details.google_books_id, m.ids.google_books_id),
    ) ??
    pool.find((i) => norm(i.title) === norm(m.title) && (!i.creator || !m.creator || norm(i.creator) === norm(m.creator)))
  );
}

/**
 * Merges a newer entry (usually a quick capture) into the book already in the library.
 * The existing entry wins; the newer one only fills gaps, and its note is appended.
 */
export function mergeInto(existing: Item, newer: Item): Item {
  const notes = [existing.notes, newer.notes].filter((n) => n && n.trim()).join("\n\n") || undefined;
  return {
    ...existing,
    notes: existing.notes && newer.notes && existing.notes.includes(newer.notes) ? existing.notes : notes,
    source: existing.source && existing.source !== "manual" ? existing.source : newer.source,
    recommended_by: existing.recommended_by ?? newer.recommended_by,
    rating: existing.rating ?? newer.rating,
    tags: [...new Set([...existing.tags, ...newer.tags])],
    details: { ...newer.details, ...stripUndefined(existing.details) },
  };
}

function withoutNoMatch(d: Item["details"]): Item["details"] {
  const { no_match: _drop, ...rest } = d;
  return rest;
}

const COLLECTION_TITLE = /\b(collections?|collected|stories|tales|omnibus|complete|anthology)\b/i;
const COLLECTION_SUBJECT = /\b(short stories|antholog(y|ies)|collections?)\b/i;

/** A catalogue hint that a book holds several works. The owner is always asked; this only decides whether to ask. */
export function looksLikeCollection(m: Pick<BookMatch, "title" | "subjects" | "contents">): boolean {
  return m.contents.length >= 2 || COLLECTION_TITLE.test(m.title) || m.subjects.some((s) => COLLECTION_SUBJECT.test(s));
}

/**
 * Turns a newly matched book into a collection, tracked the way the owner chose, and
 * optionally with the contents the catalogue listed. Returns the container first.
 */
export function asCollection(item: Item, mode: TrackMode, contents: string[], newId: () => string, now?: string): Item[] {
  const seen = new Set<string>();
  const titles = contents.map((t) => t.trim()).filter((t) => t && !seen.has(t.toLowerCase()) && seen.add(t.toLowerCase()));
  const container: Item = { ...item, form: "collection", track_mode: mode, contents_count: titles.length || item.contents_count };
  const stories = titles.map((t) => ({ ...newStory(container, t, newId(), now ?? container.added_at), source: "catalogue" }));
  return [container, ...stories];
}
