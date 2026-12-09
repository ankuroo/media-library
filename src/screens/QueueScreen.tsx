import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  DndContext,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { useAllItems, useQueue } from "../app/hooks";
import { repo } from "../data";
import type { Item, QueueEntry } from "../data/types";
import { contentsByParent } from "../domain/collections";
import { isQueueable, moveEntry, removeEntry, setReason } from "../domain/queue";
import { bookPath } from "../ui/BookRow";
import { Cover } from "../ui/Cover";
import { Icon } from "../ui/Icon";
import { OwnershipPill } from "../ui/ItemPills";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/toast";
import { TopBar } from "../ui/TopBar";

interface CardProps {
  entry: QueueEntry;
  index: number;
  count: number;
  item: Item;
  parent?: Item;
  onMove: (from: number, to: number) => void;
  onEdit: () => void;
  onRemove: () => void;
}

function QueueCard({ entry, index, count, item, parent, onMove, onEdit, onRemove }: CardProps) {
  // Hold-and-drag by pointer; keyboard and screen reader users reorder with the arrow buttons.
  const { listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: entry.item_id });
  const owner = parent ?? item;
  return (
    <article
      ref={setNodeRef}
      className={`card queue-card${isDragging ? " is-lifted" : ""}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...listeners}
      aria-label={`${index + 1}. ${item.title}`}
    >
      <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <Cover width={46} {...item} />
        <Link to={bookPath(item)} className="row__main" style={{ color: "inherit", textDecoration: "none" }}>
          {index === 0 && <span className="pill pill--in_progress" style={{ marginBottom: 6 }}>Next</span>}
          <div className="title" style={{ fontWeight: 700 }}>
            {item.title}
          </div>
          {parent ? <p className="note">In your {parent.title}</p> : <div className="meta" style={{ marginTop: 3 }}>{item.creator}</div>}
        </Link>
        <div className="queue-card__side">
          <span className="queue-card__n mono">{index + 1}</span>
          <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <button type="button" className="mini" aria-label="Move up" disabled={index === 0} onClick={() => onMove(index, index - 1)}>
              <Icon name="up" size={16} />
            </button>
            <button type="button" className="mini" aria-label="Move down" disabled={index === count - 1} onClick={() => onMove(index, index + 1)}>
              <Icon name="down" size={16} />
            </button>
          </div>
        </div>
      </div>
      <button type="button" className="queue-card__reason" onClick={onEdit}>
        {entry.reason ? <span className="prose" style={{ fontSize: 14 }}>{entry.reason}</span> : <span className="note">Add a reason</span>}
      </button>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
        <OwnershipPill ownership={owner.ownership} />
        <span className="spacer" />
        <button type="button" className="link" onClick={onRemove}>
          Remove
        </button>
      </div>
    </article>
  );
}

export function QueueScreen() {
  const queue = useQueue();
  const items = useAllItems();
  const toast = useToast();
  const [editing, setEditing] = useState<QueueEntry | null>(null);
  const [reason, setReasonText] = useState("");
  const [adding, setAdding] = useState(false);
  const [pick, setPick] = useState("");

  const sensors = useSensors(
    // Hold briefly to lift, so a normal swipe still scrolls the page.
    useSensor(PointerSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
  );

  const byId = useMemo(() => new Map((items ?? []).map((i) => [i.id, i])), [items]);
  const kids = useMemo(() => contentsByParent(items ?? []), [items]);
  if (!queue || !items) return <main className="screen" />;

  const entries = queue.filter((e) => byId.has(e.item_id));
  const save = (next: QueueEntry[]) => repo.saveQueue(next);
  const move = (from: number, to: number) => void save(moveEntry(entries, from, to));
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    move(
      entries.findIndex((e) => e.item_id === active.id),
      entries.findIndex((e) => e.item_id === over.id),
    );
  };
  const remove = (e: QueueEntry) => {
    const before = entries;
    void save(removeEntry(entries, e.item_id));
    toast("Removed from the queue.", [{ label: "Undo", run: () => void save(before) }]);
  };

  const candidates = items
    .filter((i) => !entries.some((e) => e.item_id === i.id) && isQueueable(i, kids.get(i.id)))
    .filter((i) => {
      const q = pick.trim().toLowerCase();
      return !q || `${i.title} ${i.creator}`.toLowerCase().includes(q);
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  return (
    <main className="screen">
      <TopBar
        right={
          <button type="button" className="btn btn--icon" aria-label="Add to the queue" onClick={() => setAdding(true)}>
            <Icon name="plus" />
          </button>
        }
      />
      <div className="page-head">
        <h1 className="h1">Up next</h1>
        <p className="meta">
          {entries.length} {entries.length === 1 ? "book" : "books"}
          {entries.length > 1 && " / hold and drag to reorder"}
        </p>
      </div>

      {entries.length ? (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
          <SortableContext items={entries.map((e) => e.item_id)} strategy={verticalListSortingStrategy}>
            <div className="stack" style={{ gap: 16 }}>
              {entries.map((e, i) => {
                const item = byId.get(e.item_id)!;
                return (
                  <QueueCard
                    key={e.item_id}
                    entry={e}
                    index={i}
                    count={entries.length}
                    item={item}
                    parent={item.parent_id ? byId.get(item.parent_id) : undefined}
                    onMove={move}
                    onRemove={() => remove(e)}
                    onEdit={() => {
                      setReasonText(e.reason ?? "");
                      setEditing(e);
                    }}
                  />
                );
              })}
            </div>
          </SortableContext>
        </DndContext>
      ) : (
        <div className="card empty">
          <div className="h2" style={{ fontSize: 20 }}>
            Nothing queued yet
          </div>
          <p className="note" style={{ marginTop: 6 }}>
            Add books from your library.
          </p>
          <button type="button" className="btn btn--primary" style={{ marginTop: 16 }} onClick={() => setAdding(true)}>
            Add to the queue
          </button>
        </div>
      )}

      {editing && (
        <Sheet label="Reason" onClose={() => setEditing(null)}>
          <h2 className="h2">Why this one?</h2>
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              void save(setReason(entries, editing.item_id, reason)).then(() => setEditing(null));
            }}
          >
            <label className="field">
              <span className="label">One line</span>
              <input className="input" value={reason} onChange={(ev) => setReasonText(ev.target.value)} autoComplete="off" autoFocus />
            </label>
            <button type="submit" className="btn btn--primary btn--block" style={{ marginTop: 18 }}>
              Save
            </button>
          </form>
        </Sheet>
      )}

      {adding && (
        <Sheet label="Add to the queue" onClose={() => setAdding(false)}>
          <h2 className="h2">Add to the queue</h2>
          <label className="search" style={{ marginTop: 12 }}>
            <Icon name="search" size={18} />
            <input value={pick} onChange={(ev) => setPick(ev.target.value)} placeholder="Title or author" autoComplete="off" aria-label="Find a book" />
          </label>
          <div className="group" style={{ marginTop: 12 }}>
            {candidates.length ? (
              candidates.map((i) => {
                const parent = i.parent_id ? byId.get(i.parent_id) : undefined;
                return (
                  <button
                    key={i.id}
                    type="button"
                    className="row"
                    onClick={() => {
                      void save([...entries, { item_id: i.id, position: entries.length }]);
                      setAdding(false);
                      setPick("");
                      toast(`Added ${i.title}.`);
                    }}
                  >
                    <Cover width={34} {...i} />
                    <span className="row__main">
                      <span className="title" style={{ display: "block", fontSize: 15 }}>
                        {i.title}
                      </span>
                      <span className="meta">{parent ? `In ${parent.title}` : i.creator}</span>
                    </span>
                    <Icon name="plus" size={18} />
                  </button>
                );
              })
            ) : (
              <p className="note" style={{ padding: 16 }}>
                Nothing to add. Finished books, the Inbox and whole collections stay out; open a collection to queue one story.
              </p>
            )}
          </div>
        </Sheet>
      )}
    </main>
  );
}
