import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { repo } from "../data";
import { findGameDuplicate, gamesToAutoMatch, pickAutoMatch } from "../domain/gameMatch";
import { GameLookupError } from "../metadata/games";
import { bookPath } from "../ui/BookRow";
import { useToast } from "../ui/toast";
import { matchGame, searchGames } from "./games";

let running = false;
/** Games looked up this visit that had no clear match: not searched again until the app restarts. */
const unclear = new Set<string>();

/**
 * Fills in quick-added games when the app opens and when the connection comes back: a game is
 * matched only when exactly one result has its title. Others keep "Needs details" for you to
 * pick. Searches RAWG, or Wikidata when RAWG cannot be used. Never in the background.
 */
export async function autoMatchGames(): Promise<string[]> {
  const items = await repo.listItems();
  const done: string[] = [];
  for (const item of gamesToAutoMatch(items).filter((i) => !unclear.has(i.id))) {
    if (!navigator.onLine) break;
    try {
      const { results } = await searchGames(item.title);
      const m = pickAutoMatch(item.title, results);
      // No single clear match, or another game in the library already is it: leave it for you.
      if (!m || findGameDuplicate(items, m, item.id)) {
        unclear.add(item.id);
        continue;
      }
      const latest = await repo.getItem(item.id);
      if (!latest || latest.match_status !== "unverified") continue; // matched by hand meanwhile
      done.push((await matchGame(latest, m)).id);
    } catch (e) {
      if (e instanceof GameLookupError && (e.reason === "offline" || e.reason === "unreachable")) break; // try again on reconnect
      unclear.add(item.id);
    }
  }
  return done;
}

export function useGameAutoMatch() {
  const toast = useToast();
  const nav = useNavigate();
  const navRef = useRef(nav);
  useEffect(() => {
    navRef.current = nav;
  }, [nav]);
  useEffect(() => {
    const run = async () => {
      if (running || !navigator.onLine) return;
      running = true;
      try {
        const ids = await autoMatchGames();
        if (ids.length === 1) {
          const item = await repo.getItem(ids[0]);
          if (item) toast(`Details found: ${item.title}.`, [{ label: "Open", run: () => navRef.current(bookPath(item)) }]);
        } else if (ids.length > 1) toast(`Details found for ${ids.length} games.`);
      } finally {
        running = false;
      }
    };
    void run();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, [toast]);
}
