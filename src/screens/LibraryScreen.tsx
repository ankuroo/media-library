import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useAllItems, useAllReflections } from "../app/hooks";
import { useLibraryLayout } from "../app/libraryView";
import { percentRead } from "../domain/collections";
import { shortDate } from "../domain/dates";
import { formatHours, PLATFORM_LABEL, words } from "../domain/games";
import {
  buildLibraryView,
  coverProgress,
  EMPTY_QUERY,
  gridEntries,
  gridLabel,
  isRefined,
  libraryFilters,
  paramsFromQuery,
  queryFromParams,
  searchItems,
  tagsInUse,
  typeTotals,
  type Entry,
  type LibraryFilter,
  type LibraryQuery,
  type LibraryType,
} from "../domain/library";
import { BookRow, bookPath } from "../ui/BookRow";
import { Cover } from "../ui/Cover";
import { Icon } from "../ui/Icon";
import { ItemPills, OWNERSHIP_LABEL } from "../ui/ItemPills";
import { LibraryFilterSheet } from "../ui/LibraryFilterSheet";
import { RawgCredit } from "../ui/RawgCredit";
import { Segmented } from "../ui/Segmented";
import { ThemeFlip } from "../ui/ThemeFlip";
import { TopBar } from "../ui/TopBar";
import type { Item } from "../data/types";

function ReadingNow({ entry }: { entry: Entry }) {
  const { item } = entry;
  const game = item.type === "game";
  const pct = game ? undefined : percentRead(item);
  const hours = item.details.hours_played;
  return (
    <>
      <p className="label section-label">{words(item.type).now}</p>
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
            {[pct !== undefined && `${pct}%`, game && hours && formatHours(hours), item.started_at && `Started ${shortDate(item.started_at)}`].filter(Boolean).join(" / ")}
          </div>
        </div>
      </Link>
    </>
  );
}

/** One cover in the Grid: the cover, its title (two lines at most) and one status label in words. */
function GridCell({ entry }: { entry: Entry }) {
  const { item } = entry;
  const label = gridLabel(entry);
  const pct = coverProgress(entry);
  return (
    <Link className="grid-cell" to={bookPath(item)}>
      <span className="grid-cell__cover">
        <Cover width={110} fluid {...item} />
        {pct !== undefined && (
          <span className="grid-cell__bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${pct}% read`}>
            <i style={{ width: `${pct}%` }} />
          </span>
        )}
      </span>
      <span className="grid-cell__title">{item.title}</span>
      <span className={`pill pill--${label.tone}`}>{label.text}</span>
    </Link>
  );
}

function LibraryGrid({ entries, none, hide }: { entries: Entry[]; none: string; hide: boolean }) {
  if (hide) return null;
  if (!entries.length) return <p className="note empty">{none}</p>;
  return (
    <div className="lib-grid">
      {entries.map((e) => (
        <GridCell key={e.item.id} entry={e} />
      ))}
    </div>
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

/** The active filters beyond the status chips, each removable. */
function ActiveFilters({ q, type, onChange }: { q: LibraryQuery; type: LibraryType; onChange: (q: LibraryQuery) => void }) {
  const chips: { key: string; label: string; next: LibraryQuery }[] = [
    ...q.own.map((o) => ({ key: `o${o}`, label: OWNERSHIP_LABEL[o], next: { ...q, own: q.own.filter((x) => x !== o) } })),
    ...q.platforms.map((p) => ({ key: `p${p}`, label: PLATFORM_LABEL[p], next: { ...q, platforms: q.platforms.filter((x) => x !== p) } })),
    ...q.tags.map((t) => ({ key: `t${t}`, label: `Tag: ${t}`, next: { ...q, tags: q.tags.filter((x) => x !== t) } })),
    ...(q.minRating !== undefined ? [{ key: "r", label: q.minRating === 5 ? "Rated 5" : `Rated ${q.minRating} and up`, next: { ...q, minRating: undefined } }] : []),
    ...(q.worked ? [{ key: "w", label: `Worked: ${q.worked}`, next: { ...q, worked: undefined } }] : []),
    ...(q.didnt ? [{ key: "d", label: `Did not: ${q.didnt}`, next: { ...q, didnt: undefined } }] : []),
  ];
  return (
    <div className="chips chips--wrap" role="group" aria-label="Active filters" style={{ marginTop: 10 }}>
      {chips.map((c) => (
        <button key={c.key} type="button" className="chip chip--on" aria-label={`Remove filter ${c.label}`} onClick={() => onChange(c.next)}>
          {c.label}
          <Icon name="x" size={13} />
        </button>
      ))}
      <button type="button" className="link" style={{ marginLeft: 4 }} onClick={() => onChange(EMPTY_QUERY)}>
        Show all {words(type).many}
      </button>
    </div>
  );
}

export function LibraryScreen() {
  const items = useAllItems();
  const reflections = useAllReflections();
  const [params, setParams] = useSearchParams();
  const lq = useMemo(() => queryFromParams(params), [params]);
  const type: LibraryType = params.get("type") === "game" ? "game" : "book";
  const [filtering, setFiltering] = useState(false);
  const [filter, setFilter] = useState<LibraryFilter>("all");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [layout, setLayout] = useLibraryLayout(type);
  const closeSearch = () => {
    setSearching(false);
    setQuery("");
  };
  const view = useMemo(() => buildLibraryView(items ?? [], filter, new Date(), lq, reflections ?? [], type), [items, filter, lq, reflections, type]);
  const w = words(type);
  const setLq = (q: LibraryQuery) => setParams(paramsFromQuery(q, type), { replace: true });
  const setType = (t: LibraryType) => {
    setFilter("all");
    // Filters belong to one type; switching starts clean.
    setParams(paramsFromQuery(EMPTY_QUERY, t), { replace: true });
  };
  const refined = isRefined(lq);
  const activeCount = lq.own.length + lq.tags.length + lq.platforms.length + (lq.minRating !== undefined ? 1 : 0) + (lq.worked ? 1 : 0) + (lq.didnt ? 1 : 0);
  const results = useMemo(() => searchItems(items ?? [], query), [items, query]);
  const perType = useMemo(() => typeTotals(items ?? []), [items]);

  if (!items) return <main className="screen" />;
  const { counts, totals, inbox } = view;
  const empty = totals.all === 0 && inbox.count === 0;
  const emptyType = totals.all === 0;
  const inboxText = [
    `${inbox.count} ${inbox.count === 1 ? "maybe" : "maybes"} to review`,
    inbox.games > 0 && (inbox.games === inbox.count ? (inbox.count === 1 ? "it is a game" : "all are games") : `${inbox.games} ${inbox.games === 1 ? "is a game" : "are games"}`),
  ]
    .filter(Boolean)
    .join(" / ");

  return (
    <main className="screen">
      <TopBar
        left={
          <Link to="/settings" className="btn btn--icon" aria-label="Settings">
            <Icon name="user" />
          </Link>
        }
        right={
          <div style={{ display: "flex", gap: 8 }}>
            <ThemeFlip />
            <button
              type="button"
              className={`btn btn--icon${refined ? " btn--primary" : ""}`}
              aria-label={refined ? `Filter, ${activeCount} active` : "Filter"}
              onClick={() => setFiltering(true)}
            >
              <Icon name="sliders" />
            </button>
          </div>
        }
      />
      <div className="page-head page-head--library">
        <div className="title-row">
          <h1 className="h1">Library</h1>
          <div className="title-row__tools">
            <button
              type="button"
              className="btn btn--icon btn--tool"
              aria-label="Search"
              aria-expanded={searching}
              aria-pressed={searching}
              onClick={() => (searching ? closeSearch() : setSearching(true))}
            >
              <Icon name="search" size={18} />
            </button>
            <button type="button" className="btn btn--icon btn--tool" aria-label="List" aria-pressed={layout === "list"} onClick={() => setLayout("list")}>
              <Icon name="rows" size={18} />
            </button>
            <button type="button" className="btn btn--icon btn--tool" aria-label="Grid" aria-pressed={layout === "grid"} onClick={() => setLayout("grid")}>
              <Icon name="grid" size={18} />
            </button>
          </div>
        </div>
        {searching && (
          <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 10 }}>
            <label className="search search--plain" style={{ flex: 1 }}>
              <Icon name="search" size={18} />
              <span className="visually-hidden">Search</span>
              <input
                type="search"
                placeholder={type === "game" ? "Search title, developer, tag" : "Search title, author, tag"}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Escape" && closeSearch()}
                autoComplete="off"
                autoFocus
              />
            </label>
            <button type="button" className="btn btn--icon btn--tool" aria-label="Close search" onClick={closeSearch}>
              <Icon name="x" size={18} />
            </button>
          </div>
        )}
        <div style={{ marginTop: 12 }}>
          <Segmented
            fill
            label="Books or games"
            value={type}
            onChange={setType}
            options={[
              { value: "book", label: <>Books <span className="chip__n">{perType.book}</span></> },
              { value: "game", label: <>Games <span className="chip__n">{perType.game}</span></> },
            ]}
          />
        </div>
      </div>

      {query.trim() ? (
        <div style={{ marginTop: 14 }}>
          <SearchResults items={items} results={results} />
        </div>
      ) : (
        <>
          <div className="chips" role="group" aria-label="Filter" style={{ marginTop: 10 }}>
            {libraryFilters(type).map((f) => (
              <button key={f.key} type="button" className="chip" aria-pressed={filter === f.key} onClick={() => setFilter(f.key)}>
                {f.label}
                <span className="chip__n">{counts[f.key]}</span>
              </button>
            ))}
            {type === "game" && (
              <button type="button" className="chip" aria-pressed={lq.platforms.length > 0} onClick={() => setFiltering(true)}>
                Platform
                {lq.platforms.length > 0 && <span className="chip__n">{lq.platforms.length}</span>}
              </button>
            )}
          </div>

          {refined && <ActiveFilters q={lq} type={type} onChange={setLq} />}

          {inbox.count > 0 && !refined && (
            <Link to="/inbox" className="inbox-card" aria-label={`${inboxText}. Review`}>
              <Icon name="inbox" size={16} />
              <span className="inbox-card__text label">{inboxText}</span>
              <span className="link">Review</span>
            </Link>
          )}

          {(empty || (emptyType && !refined)) && (
            <div className="card empty" style={{ marginTop: 16 }}>
              <div className="h2" style={{ fontSize: 20 }}>
                {empty ? "Your library is empty" : `No ${w.many} yet`}
              </div>
              <p className="note" style={{ marginTop: 6 }}>
                Add {type === "game" ? "a game" : "a book"} with the button in the middle of the bar below.
              </p>
            </div>
          )}

          {layout === "grid" ? (
            !empty && <LibraryGrid entries={gridEntries(view)} none={refined ? `No ${w.many} match these filters.` : "Nothing here yet."} hide={emptyType && !refined} />
          ) : (
            <>
              {view.readingNow && <ReadingNow entry={view.readingNow} />}

              {!empty && view.sections.map((s) => (
                <section key={s.title || "list"}>
                  {s.title ? <p className="label section-label">{s.title}</p> : <div style={{ height: 12 }} />}
                  {s.entries.length ? (
                    <div className="group">
                      {s.entries.map((e) => (
                        <BookRow key={e.item.id} item={e.item} status={e.status} contents={e.contents} />
                      ))}
                    </div>
                  ) : (
                    <p className="note empty">{refined ? `No ${w.many} match these filters.` : "Nothing here yet."}</p>
                  )}
                </section>
              ))}
            </>
          )}
          {type === "game" && <RawgCredit />}
        </>
      )}
      {filtering && (
        <LibraryFilterSheet
          type={type}
          query={lq}
          tags={tagsInUse(items, type)}
          matching={view.sections.reduce((n, s) => n + s.entries.length, view.readingNow ? 1 : 0)}
          onChange={setLq}
          onClose={() => setFiltering(false)}
        />
      )}
    </main>
  );
}
