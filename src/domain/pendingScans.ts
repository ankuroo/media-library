import type { Repository } from "../data/repository";
import type { Item } from "../data/types";
import type { BookMatch } from "../metadata/types";
import { LookupError } from "../metadata/types";
import { applyMatch, isPendingScan } from "./match";

export interface IsbnLookup {
  byIsbn(isbn: string): Promise<BookMatch | null>;
}

export interface ResolveResult {
  matched: Item[];
  noMatch: number;
  /** Scans left pending because the catalogues could not be reached. */
  failed: number;
  /** True when the run stopped early because the connection dropped. */
  interrupted: boolean;
}

/**
 * Looks up pending scans and promotes the ones the catalogue knows. A scan nobody knows is
 * marked "no match" and not tried again. A scan whose lookup fails stays pending for next
 * time; the run stops if the connection drops.
 * Quick captures are never matched here: a title alone can match the wrong book.
 */
export async function resolvePendingScans(repo: Repository, lookup: IsbnLookup): Promise<ResolveResult> {
  const result: ResolveResult = { matched: [], noMatch: 0, failed: 0, interrupted: false };
  const waiting = (await repo.listItems()).filter((i) => isPendingScan(i) && !i.details.no_match);
  for (const item of waiting) {
    let m: BookMatch | null;
    try {
      m = await lookup.byIsbn(item.details.isbn!);
    } catch (e) {
      if (!(e instanceof LookupError)) throw e;
      if (e.reason === "offline") {
        result.interrupted = true;
        break;
      }
      // One catalogue failing for one book should not hold up the others.
      result.failed++;
      continue;
    }
    // The owner may have edited or deleted it while the lookup ran.
    const now = await repo.getItem(item.id);
    if (!now || !isPendingScan(now)) continue;
    if (m) {
      const done = applyMatch(now, m);
      await repo.saveItem(done);
      result.matched.push(done);
    } else {
      await repo.saveItem({ ...now, details: { ...now.details, no_match: true } });
      result.noMatch++;
    }
  }
  return result;
}
