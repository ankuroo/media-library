import { LookupError, type BookMatch, type MetadataSource } from "./types";

export interface LookupOptions {
  timeoutMs?: number;
  /** Minimum gap between calls to the same service, to respect rate limits. */
  minGapMs?: number;
  isOnline?: () => boolean;
}

type Kind = "search" | "isbn";

/**
 * Asks each source in order: the first that answers with something wins. A source that
 * fails or finds nothing hands over to the next. Throws LookupError when offline, or when
 * every source failed (as opposed to found nothing).
 */
export class Lookup {
  private readonly cache = new Map<string, unknown>();
  private readonly lastCall = new Map<string, Promise<void>>();
  private readonly timeoutMs: number;
  private readonly minGapMs: number;
  private readonly isOnline: () => boolean;

  constructor(
    private readonly sources: MetadataSource[],
    opts: LookupOptions = {},
  ) {
    this.timeoutMs = opts.timeoutMs ?? 8000;
    this.minGapMs = opts.minGapMs ?? 300;
    this.isOnline = opts.isOnline ?? (() => (typeof navigator === "undefined" ? true : navigator.onLine));
  }

  search(query: string, signal?: AbortSignal): Promise<BookMatch[]> {
    const q = query.trim().replace(/\s+/g, " ");
    if (!q) return Promise.resolve([]);
    return this.run("search", q.toLowerCase(), signal, (s, sig) => s.search(q, sig), (r) => r.length > 0, []);
  }

  byIsbn(isbn: string, signal?: AbortSignal): Promise<BookMatch | null> {
    return this.run("isbn", isbn, signal, (s, sig) => s.byIsbn(isbn, sig), (r) => r !== null, null);
  }

  /** Fills in details for a chosen result; on failure returns what it was given. */
  async details(match: BookMatch, signal?: AbortSignal): Promise<BookMatch> {
    const source = this.sources.find((s) => s.name === match.source);
    if (!source || !this.isOnline()) return match;
    try {
      return await this.withTimeout(source, (sig) => source.details(match, sig), signal);
    } catch {
      return match;
    }
  }

  private async run<T>(
    kind: Kind,
    key: string,
    signal: AbortSignal | undefined,
    call: (s: MetadataSource, sig: AbortSignal) => Promise<T>,
    found: (r: T) => boolean,
    empty: T,
  ): Promise<T> {
    const cacheKey = `${kind}:${key}`;
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey) as T;
    if (!this.isOnline()) throw new LookupError("offline");
    let failures = 0;
    for (const source of this.sources) {
      try {
        const r = await this.withTimeout(source, (sig) => call(source, sig), signal);
        if (found(r)) {
          this.cache.set(cacheKey, r);
          return r;
        }
      } catch (e) {
        if (signal?.aborted) throw e;
        failures++;
      }
    }
    if (failures === this.sources.length) throw new LookupError("unreachable");
    this.cache.set(cacheKey, empty);
    return empty;
  }

  private async withTimeout<T>(source: MetadataSource, fn: (sig: AbortSignal) => Promise<T>, outer?: AbortSignal): Promise<T> {
    await this.space(source.name);
    const ctrl = new AbortController();
    const onAbort = () => ctrl.abort();
    outer?.addEventListener("abort", onAbort);
    const timer = setTimeout(() => ctrl.abort(), this.timeoutMs);
    try {
      return await new Promise<T>((resolve, reject) => {
        ctrl.signal.addEventListener("abort", () => reject(new LookupError("unreachable")));
        fn(ctrl.signal).then(resolve, reject);
      });
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener("abort", onAbort);
    }
  }

  private space(name: string): Promise<void> {
    const prev = this.lastCall.get(name) ?? Promise.resolve();
    const next = prev.then(() => new Promise<void>((r) => setTimeout(r, this.minGapMs)));
    this.lastCall.set(name, next);
    return prev;
  }
}
