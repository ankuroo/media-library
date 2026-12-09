import { getJson, joinAuthors } from "./http";
import { cleanSubjects } from "./subjects";
import type { BookMatch, Fetcher, MetadataSource } from "./types";

const BASE = "https://www.googleapis.com/books/v1/volumes";

interface Volume {
  id: string;
  volumeInfo: {
    title?: string;
    subtitle?: string;
    authors?: string[];
    publisher?: string;
    publishedDate?: string;
    description?: string;
    industryIdentifiers?: { type: string; identifier: string }[];
    pageCount?: number;
    categories?: string[];
  };
}
interface VolumesResponse {
  items?: Volume[];
}

function stripHtml(s: string | undefined): string | undefined {
  if (!s) return undefined;
  const text = s
    .replace(/<br\s*\/?>|<\/p>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || undefined;
}

function fromVolume(v: Volume): BookMatch {
  const i = v.volumeInfo;
  const year = parseInt(i.publishedDate?.slice(0, 4) ?? "", 10);
  return {
    source: "googlebooks",
    title: i.title ?? "",
    creator: joinAuthors(i.authors),
    first_published: Number.isFinite(year) ? year : undefined,
    pages: i.pageCount || undefined,
    publisher: i.publisher,
    isbn: i.industryIdentifiers?.find((x) => x.type === "ISBN_13")?.identifier,
    description: stripHtml(i.description),
    subjects: cleanSubjects(i.categories),
    contents: [],
    ids: { google_books_id: v.id },
  };
}

/** Fallback source. No API key: keyless use suits one person's volume. */
export class GoogleBooks implements MetadataSource {
  readonly name = "googlebooks" as const;
  constructor(private readonly fetcher: Fetcher) {}

  async search(query: string, signal?: AbortSignal): Promise<BookMatch[]> {
    const res = await getJson<VolumesResponse>(this.fetcher, `${BASE}?q=${encodeURIComponent(query)}&maxResults=10&printType=books`, signal);
    return (res?.items ?? []).map(fromVolume).filter((m) => m.title);
  }

  async byIsbn(isbn: string, signal?: AbortSignal): Promise<BookMatch | null> {
    const res = await getJson<VolumesResponse>(this.fetcher, `${BASE}?q=isbn:${isbn}&maxResults=1`, signal);
    const v = res?.items?.[0];
    return v ? { ...fromVolume(v), isbn } : null;
  }

  async details(match: BookMatch): Promise<BookMatch> {
    return match; // the volumes list already carries everything
  }
}
