import { useState } from "react";
import { Link } from "react-router-dom";
import { useGameSearch } from "../app/useGameSearch";
import { matchKey, type GameMatch } from "../metadata/games";
import { Icon } from "./Icon";

export const gameMeta = (m: GameMatch) => [m.developer, m.released].filter(Boolean).join(" / ") || "Year unknown";

/** Title search against RAWG, or Wikidata when RAWG cannot be used, with plain states for no key, offline and errors. */

const BACKUP_REASON = {
  "no-key": "There is no RAWG key yet",
  "bad-key": "RAWG did not accept the key",
  unreachable: "RAWG could not be reached",
} as const;
export function GameSearch({ initialQuery = "", onPick, fallback, onLeave }: { initialQuery?: string; onPick: (m: GameMatch) => void; fallback?: React.ReactNode; onLeave?: () => void }) {
  const [query, setQuery] = useState(initialQuery);
  const [state, retry] = useGameSearch(query);
  return (
    <>
      <label className="search" style={{ marginTop: 12 }}>
        <Icon name="search" size={18} />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Game title"
          autoComplete="off"
          aria-label="Search games"
          autoFocus={!initialQuery}
        />
      </label>
      <div style={{ marginTop: 12 }} aria-live="polite">
        {state.kind === "idle" && <p className="note">Search by title.</p>}
        {state.kind === "loading" && <p className="meta">Searching…</p>}
        {state.kind === "failed" && (
          <div className="notice">
            {state.reason === "no-key" && (
              <>
                Wikidata could not be reached, and RAWG needs a free key.{" "}
                <Link to="/settings" onClick={onLeave}>
                  Add it in Settings
                </Link>
                .
              </>
            )}
            {state.reason === "bad-key" && (
              <>
                Wikidata could not be reached, and RAWG did not accept the key.{" "}
                <Link to="/settings" onClick={onLeave}>
                  Check it in Settings
                </Link>
                .
              </>
            )}
            {state.reason === "offline" && "Search needs a connection. It will try again when you are back online."}
            {state.reason === "unreachable" && (
              <>
                Could not reach RAWG or Wikidata.{" "}
                <button type="button" className="link" onClick={retry}>
                  Try again
                </button>
              </>
            )}
            {fallback && <div style={{ marginTop: 8 }}>{fallback}</div>}
          </div>
        )}
        {state.kind === "done" && state.backup && (
          <p className="note" style={{ marginBottom: 10 }}>
            {BACKUP_REASON[state.backup]}, so these are from Wikidata, with artwork from Steam for games sold there. You can look a game up on RAWG later.{" "}
            {state.backup !== "unreachable" && (
              <Link to="/settings" onClick={onLeave}>
                {state.backup === "no-key" ? "Add a key" : "Check the key"}
              </Link>
            )}
          </p>
        )}
        {state.kind === "done" &&
          (state.results.length ? (
            <div className="group">
              {state.results.map((m) => (
                <button key={matchKey(m)} type="button" className="row" onClick={() => onPick(m)}>
                  <span className="row__main">
                    <span className="title" style={{ display: "block", fontSize: 15 }}>
                      {m.title}
                    </span>
                    <span className="meta">{gameMeta(m)}</span>
                    {m.available_on.length > 0 && (
                      <span className="pills" style={{ marginTop: 6 }}>
                        {m.available_on.slice(0, 5).map((p) => (
                          <span key={p} className="pill pill--quiet pill--platform">
                            {p}
                          </span>
                        ))}
                      </span>
                    )}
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
