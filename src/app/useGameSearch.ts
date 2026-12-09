import { useEffect, useState } from "react";
import { GameLookupError, type GameLookupFailure, type GameMatch } from "../metadata/games";
import { searchGames, type GameSearchResult } from "./games";

export type GameSearchState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; results: GameMatch[]; backup?: GameSearchResult["backup"] }
  | { kind: "failed"; reason: GameLookupFailure };
type Settled = Exclude<GameSearchState, { kind: "idle" } | { kind: "loading" }>;

/** Searches RAWG (or Wikidata, when RAWG cannot be used) after typing pauses. Earlier requests are cancelled; tries again on reconnect. */
export function useGameSearch(query: string, delayMs = 500): [GameSearchState, () => void] {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{ key: string; state: Settled } | null>(null);
  const q = query.trim();
  const key = `${attempt}:${q}`;

  useEffect(() => {
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      searchGames(q, ctrl.signal)
        .then(({ results, backup }) => {
          if (!ctrl.signal.aborted) setSettled({ key, state: { kind: "done", results, backup } });
        })
        .catch((e) => {
          if (ctrl.signal.aborted) return;
          setSettled({ key, state: { kind: "failed", reason: e instanceof GameLookupError ? e.reason : "unreachable" } });
        });
    }, delayMs);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [q, key, delayMs]);

  const state: GameSearchState = q.length < 2 ? { kind: "idle" } : settled?.key === key ? settled.state : { kind: "loading" };
  const failed = state.kind === "failed" && (state.reason === "offline" || state.reason === "unreachable");
  useEffect(() => {
    if (!failed) return;
    const on = () => setAttempt((a) => a + 1);
    window.addEventListener("online", on);
    return () => window.removeEventListener("online", on);
  }, [failed]);

  return [state, () => setAttempt((a) => a + 1)];
}
