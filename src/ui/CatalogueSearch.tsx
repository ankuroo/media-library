import { useState } from "react";
import { useCatalogueSearch } from "../app/useCatalogueSearch";
import type { BookMatch } from "../metadata";
import { Cover } from "./Cover";
import { Icon } from "./Icon";

export function matchMeta(m: BookMatch): string {
  return [m.creator || "Author unknown", m.first_published, m.pages && `${m.pages} pages`].filter(Boolean).join(" / ");
}

interface Props {
  initialQuery?: string;
  onPick: (m: BookMatch) => void;
  /** Shown under "no matches" and offline, e.g. a link to manual entry. */
  fallback?: React.ReactNode;
}

/** Title and author search against the catalogue, with plain states for offline and errors. */
export function CatalogueSearch({ initialQuery = "", onPick, fallback }: Props) {
  const [query, setQuery] = useState(initialQuery);
  const [state, retry] = useCatalogueSearch(query);

  return (
    <>
      <label className="search" style={{ marginTop: 12 }}>
        <Icon name="search" size={18} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Title and author"
          autoComplete="off"
          aria-label="Search the catalogue"
          autoFocus={!initialQuery}
        />
      </label>
      <div style={{ marginTop: 12 }} aria-live="polite">
        {state.kind === "idle" && <p className="note">Search Open Library by title and author.</p>}
        {state.kind === "loading" && <p className="meta">Searching…</p>}
        {state.kind === "offline" && (
          <div className="notice">
            Search needs a connection. It will try again when you are back online.
            {fallback && <div style={{ marginTop: 8 }}>{fallback}</div>}
          </div>
        )}
        {state.kind === "unreachable" && (
          <div className="notice">
            Could not reach the book lookup.{" "}
            <button type="button" className="link" onClick={retry}>
              Try again
            </button>
            {fallback && <div style={{ marginTop: 8 }}>{fallback}</div>}
          </div>
        )}
        {state.kind === "done" &&
          (state.results.length ? (
            <div className="group">
              {state.results.map((m, i) => (
                <button key={`${m.ids.openlibrary_work ?? m.ids.google_books_id ?? i}`} type="button" className="row" onClick={() => onPick(m)}>
                  <Cover width={34} title={m.title} creator={m.creator} />
                  <span className="row__main">
                    <span className="title" style={{ display: "block", fontSize: 15 }}>
                      {m.title}
                    </span>
                    <span className="meta">{matchMeta(m)}</span>
                  </span>
                  <span className="row__chev">
                    <Icon name="chev" size={16} />
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="note">
              No matches. Try fewer words, or add it by hand.
              {fallback && <span style={{ display: "block", marginTop: 8 }}>{fallback}</span>}
            </p>
          ))}
      </div>
    </>
  );
}
