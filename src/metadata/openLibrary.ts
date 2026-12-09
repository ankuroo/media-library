import { getJson, joinAuthors } from "./http";
import { cleanSubjects } from "./subjects";
import type { BookMatch, Fetcher, MetadataSource } from "./types";

const BASE = "https://openlibrary.org";
const FIELDS = "key,title,author_name,first_publish_year,number_of_pages_median,subject,publisher,series_name,series_position";

interface SearchDoc {
  key: string;
  title: string;
  author_name?: string[];
  first_publish_year?: number;
  number_of_pages_median?: number;
  subject?: string[];
  publisher?: string[];
  series_name?: string[];
  series_position?: string[];
}
interface SearchResponse {
  docs: SearchDoc[];
}
interface Edition {
  key: string;
  title?: string;
  publishers?: string[];
  number_of_pages?: number;
  isbn_13?: string[];
  works?: { key: string }[];
  series?: string[];
  table_of_contents?: { title?: string; label?: string; level?: number }[];
}
interface Work {
  key: string;
  title?: string;
  description?: string | { value?: string };
  subjects?: string[];
}

const id = (key: string | undefined) => key?.split("/").pop();

function fromDoc(d: SearchDoc): BookMatch {
  const pos = parseInt(d.series_position?.[0] ?? "", 10);
  return {
    source: "openlibrary",
    title: d.title,
    creator: joinAuthors(d.author_name),
    first_published: d.first_publish_year,
    pages: d.number_of_pages_median,
    publisher: d.publisher?.[0],
    subjects: cleanSubjects(d.subject),
    series: d.series_name?.[0],
    position: Number.isFinite(pos) ? pos : undefined,
    contents: [],
    ids: { openlibrary_work: id(d.key) },
  };
}

/** Open Library descriptions are loose Markdown, often with a source footnote. Plain text only. */
export function plainDescription(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const text = raw
    .replace(/\r\n/g, "\n")
    .split(/\n-{3,}\s*\n|\n\[\d+\]:/)[0] // drop "----" separated extras and link definitions
    .replace(/\(\[[^\]]*\]\[\d+\]\)/g, "") // ([source][1])
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1") // [text](url)
    .replace(/\[([^\]]+)\]\[\d+\]/g, "$1") // [text][1]
    .replace(/(\*\*|__)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])[*_]([^*_\n]+)[*_](?=[^\w*]|$)/g, "$1$2")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text || undefined;
}

function descriptionOf(w: Work | null): string | undefined {
  return plainDescription(typeof w?.description === "string" ? w.description : w?.description?.value);
}

export class OpenLibrary implements MetadataSource {
  readonly name = "openlibrary" as const;
  constructor(private readonly fetcher: Fetcher) {}

  async search(query: string, signal?: AbortSignal): Promise<BookMatch[]> {
    const url = `${BASE}/search.json?q=${encodeURIComponent(query)}&limit=10&fields=${FIELDS}`;
    const res = await getJson<SearchResponse>(this.fetcher, url, signal);
    return (res?.docs ?? []).filter((d) => d.title).map(fromDoc);
  }

  async byIsbn(isbn: string, signal?: AbortSignal): Promise<BookMatch | null> {
    const [res, edition] = await Promise.all([
      getJson<SearchResponse>(this.fetcher, `${BASE}/search.json?q=isbn:${isbn}&limit=1&fields=${FIELDS}`, signal),
      getJson<Edition>(this.fetcher, `${BASE}/isbn/${isbn}.json`, signal),
    ]);
    const doc = res?.docs?.[0];
    if (!doc && !edition?.title) return null;
    const base: BookMatch = doc
      ? fromDoc(doc)
      : { source: "openlibrary", title: edition!.title ?? "", creator: "", subjects: [], contents: [], ids: {} };
    const match: BookMatch = {
      ...base,
      isbn,
      title: base.title || edition?.title || "",
      pages: edition?.number_of_pages ?? base.pages,
      publisher: edition?.publishers?.[0] ?? base.publisher,
      series: base.series ?? edition?.series?.[0],
      contents: (edition?.table_of_contents ?? [])
        .map((t) => (t.title ?? "").trim())
        .filter((t) => t && !/^(contents|introduction|preface|notes?|foreword|afterword|acknowledg\w*)$/i.test(t)),
      ids: {
        ...base.ids,
        openlibrary_work: base.ids.openlibrary_work ?? id(edition?.works?.[0]?.key),
        openlibrary_edition: id(edition?.key),
      },
    };
    return this.details(match, signal);
  }

  async details(match: BookMatch, signal?: AbortSignal): Promise<BookMatch> {
    if (match.description || !match.ids.openlibrary_work) return match;
    const work = await getJson<Work>(this.fetcher, `${BASE}/works/${match.ids.openlibrary_work}.json`, signal);
    return {
      ...match,
      title: match.title || work?.title || "",
      description: descriptionOf(work),
      subjects: match.subjects.length ? match.subjects : cleanSubjects(work?.subjects),
    };
  }
}
