import type { BookMatch } from "../metadata";
import { Cover } from "./Cover";
import { matchMeta } from "./CatalogueSearch";

/** A chosen catalogue result, before saving. */
export function MatchPreview({ match, loading }: { match: BookMatch; loading?: boolean }) {
  return (
    <div style={{ display: "flex", gap: 14 }}>
      <Cover width={70} labels title={match.title} creator={match.creator} />
      <div className="row__main">
        <div className="title" style={{ fontSize: 19, fontWeight: 700 }}>
          {match.title}
        </div>
        <div className="meta" style={{ marginTop: 4 }}>
          {matchMeta(match)}
        </div>
        {match.publisher && <div className="meta">{match.publisher}</div>}
        {loading ? (
          <p className="meta" style={{ marginTop: 8 }}>
            Fetching details…
          </p>
        ) : (
          match.description && (
            <p className="note clamp" style={{ marginTop: 8 }}>
              {match.description}
            </p>
          )
        )}
      </div>
    </div>
  );
}
