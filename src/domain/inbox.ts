import type { Item } from "../data/types";
import { ago } from "./dates";
import { isStale } from "./library";

/** "Recommended by Priya, today" / "Newspaper list, recommended by Sam, 6 weeks ago". */
export function originLine(item: Item, now = new Date()): string {
  const hidden = ["manual", "quick", "recommended", "recommendation"];
  const source = item.source && !hidden.includes(item.source.toLowerCase()) ? item.source : undefined;
  const parts: string[] = [];
  if (source && item.recommended_by) parts.push(`${source}, recommended by ${item.recommended_by}`);
  else if (item.recommended_by) parts.push(`Recommended by ${item.recommended_by}`);
  else if (source) parts.push(source);
  else parts.push("Added");
  return `${parts.join("")}, ${ago(item.added_at, now)}`;
}

/** Inbox items, newest first. */
export function inboxItems(items: Item[]): Item[] {
  return items.filter((i) => i.ownership === "inbox" && !i.parent_id).sort((a, b) => b.added_at.localeCompare(a.added_at));
}

export function passedItems(items: Item[]): Item[] {
  return items.filter((i) => i.ownership === "passed" && !i.parent_id).sort((a, b) => b.updated_at.localeCompare(a.updated_at));
}

export { isStale };
