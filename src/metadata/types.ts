// What a catalogue lookup returns, independent of the service it came from.

export type SourceName = "openlibrary" | "googlebooks";

export interface CatalogueIds {
  openlibrary_work?: string;
  openlibrary_edition?: string;
  google_books_id?: string;
}

export interface BookMatch {
  source: SourceName;
  title: string;
  creator: string;
  first_published?: number;
  pages?: number;
  publisher?: string;
  isbn?: string;
  description?: string;
  /** Cleaned, at most 8. */
  subjects: string[];
  series?: string;
  position?: number;
  /** Titles from the edition's table of contents, if any. */
  contents: string[];
  ids: CatalogueIds;
}

export type Fetcher = (url: string, init?: { signal?: AbortSignal; headers?: Record<string, string> }) => Promise<Response>;

/** One metadata service (Open Library, Google Books; later TMDB or IGDB for other media). */
export interface MetadataSource {
  readonly name: SourceName;
  search(query: string, signal?: AbortSignal): Promise<BookMatch[]>;
  byIsbn(isbn: string, signal?: AbortSignal): Promise<BookMatch | null>;
  /** Fills in what a search result leaves out (description, edition details). */
  details(match: BookMatch, signal?: AbortSignal): Promise<BookMatch>;
}

export type LookupFailure = "offline" | "unreachable";

export class LookupError extends Error {
  constructor(readonly reason: LookupFailure) {
    super(reason === "offline" ? "No connection." : "Could not reach the book lookup.");
  }
}
