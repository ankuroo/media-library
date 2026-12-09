import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { repo } from "../data";
import { resolvePendingScans } from "../domain/pendingScans";
import { lookup } from "../metadata";
import { bookPath } from "../ui/BookRow";
import { useToast } from "../ui/toast";

let running = false;

/** Ask for pending scans to be looked up now, e.g. right after a shared book link is saved. */
export const LOOK_UP_PENDING = "mlc:look-up-pending";
export const lookUpPendingNow = () => window.dispatchEvent(new Event(LOOK_UP_PENDING));

/** Looks up pending scans when the app opens and when the connection comes back. Never in the background. */
export function usePendingScans() {
  const toast = useToast();
  const nav = useNavigate();
  // useNavigate changes on every route; keep the effect to app start and reconnects.
  const navRef = useRef(nav);
  useEffect(() => {
    navRef.current = nav;
  }, [nav]);
  useEffect(() => {
    const run = async () => {
      if (running || !navigator.onLine) return;
      running = true;
      try {
        const { matched } = await resolvePendingScans(repo, lookup);
        if (matched.length === 1) {
          const [item] = matched;
          toast(`Details found: ${item.title}.`, [{ label: "Open", run: () => navRef.current(bookPath(item)) }]);
        } else if (matched.length > 1) {
          toast(`Details found for ${matched.length} books.`);
        }
      } catch {
        // tried again on the next start or reconnect
      } finally {
        running = false;
      }
    };
    void run();
    window.addEventListener("online", run);
    window.addEventListener(LOOK_UP_PENDING, run);
    return () => {
      window.removeEventListener("online", run);
      window.removeEventListener(LOOK_UP_PENDING, run);
    };
  }, [toast]);
}
