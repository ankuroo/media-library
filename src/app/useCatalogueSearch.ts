import { useEffect, useState } from "react";
import { lookup, LookupError, type BookMatch } from "../metadata";

export type SearchState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; results: BookMatch[] }
  | { kind: "offline" }
  | { kind: "unreachable" };

type Settled = Exclude<SearchState, { kind: "idle" } | { kind: "loading" }>;

/** Searches the catalogue after typing pauses. Earlier requests are cancelled. */
export function useCatalogueSearch(query: string, delayMs = 500): [SearchState, () => void] {
  const [attempt, setAttempt] = useState(0);
  const [settled, setSettled] = useState<{ key: string; state: Settled } | null>(null);
  const q = query.trim();
  const key = `${attempt}:${q}`;

  useEffect(() => {
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      lookup
        .search(q, ctrl.signal)
        .then((results) => {
          if (!ctrl.signal.aborted) setSettled({ key, state: { kind: "done", results } });
        })
        .catch((e) => {
          if (ctrl.signal.aborted) return;
          setSettled({ key, state: { kind: e instanceof LookupError && e.reason === "offline" ? "offline" : "unreachable" } });
        });
    }, delayMs);
    return () => {
      ctrl.abort();
      window.clearTimeout(t);
    };
  }, [q, key, delayMs]);

  const state: SearchState = q.length < 2 ? { kind: "idle" } : settled?.key === key ? settled.state : { kind: "loading" };

  // Try again when the connection comes back.
  const failed = state.kind === "offline" || state.kind === "unreachable";
  useEffect(() => {
    if (!failed) return;
    const on = () => setAttempt((a) => a + 1);
    window.addEventListener("online", on);
    return () => window.removeEventListener("online", on);
  }, [failed]);

  return [state, () => setAttempt((a) => a + 1)];
}
