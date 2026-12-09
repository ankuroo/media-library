import type { Item, Ownership, TrackMode } from "../data/types";

export type Destination = Extract<Ownership, "inbox" | "wishlist" | "owned">;
export const DESTINATIONS: { value: Destination; label: string }[] = [
  { value: "inbox", label: "Inbox" },
  { value: "wishlist", label: "Wishlist" },
  { value: "owned", label: "Owned" },
];
export const HEARD_FROM = ["Recommended", "Article", "Shared link", "Research", "Other"];

export interface QuickCapture {
  title: string;
  creator?: string;
  source?: string;
  recommended_by?: string;
  note?: string;
  destination: Destination;
}

const opt = (s?: string) => s?.trim() || undefined;

/** A blank book with every required field set. */
export function blankItem(id: string, now = new Date().toISOString()): Item {
  return {
    id,
    type: "book",
    title: "",
    creator: "",
    ownership: "inbox",
    status: "unread",
    match_status: "matched",
    added_at: now,
    updated_at: now,
    tags: [],
    details: {},
    source: "manual",
  };
}

/** Quick capture: saved at once as unverified, matched to a catalogue later. */
export function fromQuickCapture(q: QuickCapture, id: string, now?: string): Item {
  return {
    ...blankItem(id, now),
    title: q.title.trim(),
    creator: q.creator?.trim() ?? "",
    ownership: q.destination,
    match_status: "unverified",
    source: opt(q.source) ?? "quick",
    recommended_by: opt(q.recommended_by),
    notes: opt(q.note),
  };
}

/** Finishes a manual entry: destination and, for a collection, how to track it. */
export function withDestination(item: Item, destination: Destination, mode?: TrackMode): Item {
  const collection = item.form === "collection";
  return { ...item, ownership: destination, track_mode: collection ? mode : undefined };
}

/** Same title (and author, when both are known) already in the library, including passed items. */
export function findDuplicate(items: Item[], title: string, creator = ""): Item | undefined {
  const t = title.trim().toLowerCase();
  const c = creator.trim().toLowerCase();
  if (!t) return undefined;
  return items.find(
    (i) => !i.parent_id && i.title.trim().toLowerCase() === t && (!c || !i.creator || i.creator.trim().toLowerCase() === c),
  );
}
