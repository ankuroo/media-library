import { GoogleBooks } from "./googleBooks";
import { Lookup } from "./lookup";
import { OpenLibrary } from "./openLibrary";

const fetcher = (url: string, init?: { signal?: AbortSignal }) => fetch(url, { signal: init?.signal, headers: { Accept: "application/json" } });

/** Open Library first, Google Books as fallback. */
export const lookup = new Lookup([new OpenLibrary(fetcher), new GoogleBooks(fetcher)]);

export type { BookMatch } from "./types";
export { LookupError } from "./types";
