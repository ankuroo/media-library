import { PLATFORMS, type Ownership } from "../data/types";
import { PLATFORM_LABEL, words } from "../domain/games";
import { EMPTY_QUERY, FILTER_OWNERSHIP, type LibraryQuery, type LibraryType } from "../domain/library";
import { OWNERSHIP_LABEL } from "./ItemPills";
import { Sheet } from "./Sheet";

const RATINGS: { value: number | undefined; label: string }[] = [
  { value: undefined, label: "Any" },
  { value: 3, label: "3 and up" },
  { value: 4, label: "4 and up" },
  { value: 5, label: "5" },
];

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Ownership, tags and minimum rating. Changes apply at once; the list behind updates live. */
export function LibraryFilterSheet({
  type = "book",
  query,
  tags,
  matching,
  onChange,
  onClose,
}: {
  type?: LibraryType;
  query: LibraryQuery;
  tags: string[];
  matching: number;
  onChange: (q: LibraryQuery) => void;
  onClose: () => void;
}) {
  return (
    <Sheet label="Filter the library" onClose={onClose}>
      <h2 className="h2">Filter</h2>

      {type === "game" && (
        <>
          <p className="label section-label">Platform</p>
          <div className="chips chips--wrap" role="group" aria-label="Platform">
            {PLATFORMS.map((p) => (
              <button key={p} type="button" className="chip" aria-pressed={query.platforms.includes(p)} onClick={() => onChange({ ...query, platforms: toggle(query.platforms, p) })}>
                {PLATFORM_LABEL[p]}
              </button>
            ))}
          </div>
          <p className="note" style={{ marginTop: 6 }}>
            Games you own on, or play on, any of these.
          </p>
        </>
      )}

      <p className="label section-label">Ownership</p>
      <div className="chips chips--wrap" role="group" aria-label="Ownership">
        {FILTER_OWNERSHIP.map((o: Ownership) => (
          <button key={o} type="button" className="chip" aria-pressed={query.own.includes(o)} onClick={() => onChange({ ...query, own: toggle(query.own, o) })}>
            {OWNERSHIP_LABEL[o]}
          </button>
        ))}
      </div>

      <p className="label section-label">Your rating</p>
      <div className="chips chips--wrap" role="radiogroup" aria-label="Minimum rating">
        {RATINGS.map((r) => (
          <button
            key={r.label}
            type="button"
            role="radio"
            className="chip"
            aria-checked={query.minRating === r.value}
            onClick={() => onChange({ ...query, minRating: r.value })}
          >
            {r.label}
          </button>
        ))}
      </div>

      <p className="label section-label">Tags</p>
      {tags.length ? (
        <div className="chips chips--wrap" role="group" aria-label="Tags">
          {tags.map((t) => (
            <button key={t} type="button" className="chip" aria-pressed={query.tags.includes(t)} onClick={() => onChange({ ...query, tags: toggle(query.tags, t) })}>
              {t}
            </button>
          ))}
        </div>
      ) : (
        <p className="note">No tags yet. Add them on a {words(type).one}'s page.</p>
      )}

      <div style={{ display: "flex", gap: 12, marginTop: 22 }}>
        <button type="button" className="btn" style={{ flex: 1 }} onClick={() => onChange(EMPTY_QUERY)}>
          Clear
        </button>
        <button type="button" className="btn btn--primary" style={{ flex: 1.4 }} onClick={onClose}>
          Show {matching} {matching === 1 ? words(type).one : words(type).many}
        </button>
      </div>
    </Sheet>
  );
}
