import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { repo } from "../data";
import { resolvePendingScans } from "../domain/pendingScans";
import { lookup } from "../metadata";
import { bookPath } from "../ui/BookRow";
import { useToast } from "../ui/toast";

let running = false;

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
          toast(`Pending scan found: ${item.title}.`, [{ label: "Open", run: () => navRef.current(bookPath(item)) }]);
        } else if (matched.length > 1) {
          toast(`${matched.length} pending scans found.`);
        }
      } catch {
        // tried again on the next start or reconnect
      } finally {
        running = false;
      }
    };
    void run();
    window.addEventListener("online", run);
    return () => window.removeEventListener("online", run);
  }, [toast]);
}
