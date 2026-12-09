import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useAllItems } from "../app/hooks";
import { percentRead } from "../domain/collections";
import { shortDate } from "../domain/dates";
import { buildLibraryView, LIBRARY_FILTERS, searchItems, type Entry, type LibraryFilter } from "../domain/library";
import { BookRow, bookPath } from "../ui/BookRow";
import { Cover } from "../ui/Cover";
import { Icon } from "../ui/Icon";
import { ItemPills } from "../ui/ItemPills";
import { ThemeFlip } from "../ui/ThemeFlip";
import { TopBar } from "../ui/TopBar";
import type { Item } from "../data/types";

function ReadingNow({ entry }: { entry: Entry }) {
  const { item } = entry;
  const pct = percentRead(item);
  return (
    <>
      <p className="label section-label">Reading now</p>
      <Link className="card reading-card" to={bookPath(item)}>
        <Cover width={66} labels {...item} />
        <div className="row__main">
          <div className="title" style={{ fontSize: 19, fontWeight: 700 }}>
            {item.title}
          </div>
          <div className="meta" style={{ marginTop: 3 }}>
            {item.creator}
          </div>
          <div style={{ marginTop: 8 }}>
            <ItemPills item={item} status={entry.status} contents={entry.contents} />
          </div>
          {pct !== undefined && (
            <div className="progress" style={{ marginTop: 12 }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Read">
              <i style={{ width: `${pct}%` }} />
            </div>
          )}
          <div className="meta" style={{ marginTop: 8 }}>
            {[pct !== undefined && `${pct}%`, item.started_at && `Started ${shortDate(item.started_at)}`].filter(Boolean).join(" / ")}
          </div>
        </div>
      </Link>
    </>
  );
}

function SearchResults({ items, results }: { items: Item[]; results: Item[] }) {
  if (!results.length) return <p className="note empty">Nothing in your library matches that.</p>;
  const byId = new Map(items.map((i) => [i.id, i]));
  return (
    <div className="group">
      {results.map((i) => {
        const parent = i.parent_id ? byId.get(i.parent_id) : undefined;
        return <BookRow key={i.id} item={i} context={parent ? `In ${parent.title}` : undefined} />;
      })}
    </div>
  );
}

export function LibraryScreen() {
  const items = useAllItems();
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [query, setQuery] = useState("");
  const view = useMemo(() => buildLibraryView(items ?? [], filter), [items, filter]);
  const results = useMemo(() => searchItems(items ?? [], query), [items, query]);

  if (!items) return <main className="screen" />;
  const { counts, inbox } = view;
  const empty = counts.all === 0 && inbox.count === 0;

  return (
    <main className="screen">
      <TopBar
        left={
          <Link to="/settings" className="btn btn--icon" aria-label="Settings">
            <Icon name="user" />
          </Link>
        }
        right={<ThemeFlip />}
      />
      <div className="page-head">
        <h1 className="h1">Library</h1>
        <p className="meta">
          {counts.all} {counts.all === 1 ? "book" : "books"} / {counts.unread} unread / {counts.wishlist} wishlist
        </p>
      </div>

      <label className="search">
        <Icon name="search" size={18} />
        <span className="visually-hidden">Search</span>
        <input
          type="search"
          placeholder="Search title, author, tag"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          autoComplete="off"
        />
      </label>

      {query.trim() ? (
        <div style={{ marginTop: 14 }}>
          <SearchResults items={items} results={results} />
        </div>
      ) : (
        <>
          <div className="chips" role="group" aria-label="Filter" style={{ marginTop: 10 }}>
            {LIBRARY_FILTERS.map((f) => (
              <button key={f.key} type="button" className="chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
                {f.label}
                <span className="chip__n">{counts[f.key]}</span>
              </button>
            ))}
          </div>

          {inbox.count > 0 && (
            <Link to="/inbox" className="inbox-card">
              <Icon name="inbox" size={20} />
              <span className="row__main">
                <span className="label" style={{ color: "var(--ink)", display: "block" }}>
                  {inbox.count} {inbox.count === 1 ? "maybe" : "maybes"} to review
                </span>
                {inbox.stale > 0 && (
                  <span className="note" style={{ display: "block" }}>
                    {inbox.stale} {inbox.stale === 1 ? "is" : "are"} older than 30 days
                  </span>
                )}
              </span>
              <span className="btn btn--small">Review</span>
            </Link>
          )}

          {empty && (
            <div className="card empty" style={{ marginTop: 16 }}>
              <div className="h2" style={{ fontSize: 20 }}>
                Your library is empty
              </div>
              <p className="note" style={{ marginTop: 6 }}>
                Add a book with the button in the middle of the bar below.
              </p>
            </div>
          )}

          {view.readingNow && <ReadingNow entry={view.readingNow} />}

          {view.sections.map((s) => (
            <section key={s.title || "list"}>
              {s.title ? <p className="label section-label">{s.title}</p> : <div style={{ height: 12 }} />}
              {s.entries.length ? (
                <div className="group">
                  {s.entries.map((e) => (
                    <BookRow key={e.item.id} item={e.item} status={e.status} contents={e.contents} />
                  ))}
                </div>
              ) : (
                <p className="note empty">Nothing here yet.</p>
              )}
            </section>
          ))}
        </>
      )}
    </main>
  );
}
