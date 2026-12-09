import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { updateItem } from "../app/actions";
import { useAllItems } from "../app/hooks";
import { repo } from "../data";
import type { Item } from "../data/types";
import { applyMatch, findMatchDuplicate, mergeInto } from "../domain/match";
import { lookup, type BookMatch } from "../metadata";
import { bookPath } from "./BookRow";
import { CatalogueSearch } from "./CatalogueSearch";
import { OWNERSHIP_LABEL } from "./ItemPills";
import { MatchPreview } from "./MatchPreview";
import { Sheet } from "./Sheet";
import { useToast } from "./toast";

/** Moves queue place, reflections and highlights from one item to another, then deletes it. */
async function absorb(from: Item, into: Item) {
  await repo.saveItem(mergeInto(into, from));
  const queue = await repo.getQueue();
  if (queue.some((q) => q.item_id === from.id)) {
    const hasInto = queue.some((q) => q.item_id === into.id);
    await repo.saveQueue(hasInto ? queue.filter((q) => q.item_id !== from.id) : queue.map((q) => (q.item_id === from.id ? { ...q, item_id: into.id } : q)));
  }
  for (const r of await repo.listReflections(from.id)) await repo.saveReflection({ ...r, item_id: into.id });
  for (const h of await repo.listHighlights(from.id)) await repo.saveHighlight({ ...h, item_id: into.id });
  await repo.deleteItem(from.id);
}

/** Match a book to the catalogue. Fills missing details; never overwrites the owner's own notes or ratings. */
export function FindBookSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const items = useAllItems();
  const toast = useToast();
  const nav = useNavigate();
  const [picked, setPicked] = useState<BookMatch | null>(null);
  const [loading, setLoading] = useState(false);
  const isbn = item.match_status === "pending" ? item.details.isbn : undefined;
  const initial = isbn ?? [item.title, item.creator].filter(Boolean).join(" ");

  const pick = async (m: BookMatch) => {
    setPicked(m);
    if (m.description) return;
    setLoading(true);
    const full = await lookup.details(m);
    setPicked((cur) => (cur === m ? full : cur));
    setLoading(false);
  };

  const dup = picked && items ? findMatchDuplicate(items, picked, item.id) : undefined;

  const use = async () => {
    if (!picked) return;
    await updateItem(item.id, (i) => applyMatch(i, picked));
    onClose();
    toast("Details filled in.");
  };
  const merge = async () => {
    if (!picked || !dup) return;
    await absorb(item, dup);
    await updateItem(dup.id, (i) => applyMatch(i, picked));
    onClose();
    nav(bookPath(dup), { replace: true });
    toast(`Merged into ${dup.title}.`);
  };

  return (
    <Sheet label="Find this book" onClose={onClose}>
      <h2 className="h2">Find this book</h2>
      {picked ? (
        <>
          <button type="button" className="link" style={{ margin: "8px 0 12px" }} onClick={() => setPicked(null)}>
            Back to results
          </button>
          <MatchPreview match={picked} loading={loading} />
          <p className="note" style={{ marginTop: 12 }}>
            Fills in the title, author and missing details. Your notes, rating and where it came from stay as they are.
          </p>
          {dup ? (
            <>
              <div className="notice" role="status" style={{ borderColor: "var(--hairline)" }}>
                This is already in your library as <strong>{dup.title}</strong> ({OWNERSHIP_LABEL[dup.ownership]}
                {dup.passed_reason ? `: ${dup.passed_reason}` : ""}). Merge this entry into it?
              </div>
              <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
                <button type="button" className="btn" style={{ flex: 1 }} onClick={use}>
                  Keep both
                </button>
                <button type="button" className="btn btn--primary" style={{ flex: 1 }} onClick={merge}>
                  Merge
                </button>
              </div>
            </>
          ) : (
            <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 16 }} onClick={use}>
              Use these details
            </button>
          )}
        </>
      ) : (
        <CatalogueSearch initialQuery={initial} onPick={(m) => void pick(m)} />
      )}
    </Sheet>
  );
}
