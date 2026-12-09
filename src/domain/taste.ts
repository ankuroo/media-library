// Taste chips before the AI profile: your own reflection answers, counted across books.
import type { Reflection } from "../data/types";

export interface TasteChip {
  label: string;
  books: number;
}

/** Answers given for at least `min` different books, most common first. */
export function tasteChips(reflections: Reflection[], min = 2): { worked: TasteChip[]; didnt: TasteChip[] } {
  const count = (pick: (r: Reflection) => string[]) => {
    const books = new Map<string, Set<string>>();
    for (const r of reflections) for (const a of pick(r)) (books.get(a) ?? books.set(a, new Set()).get(a)!).add(r.item_id);
    return [...books]
      .map(([label, ids]) => ({ label, books: ids.size }))
      .filter((c) => c.books >= min)
      .sort((a, b) => b.books - a.books || a.label.localeCompare(b.label));
  };
  return { worked: count((r) => r.worked), didnt: count((r) => r.didnt) };
}
