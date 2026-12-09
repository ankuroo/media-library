// What another app shares into this one: a page title, some text and a link, in any mix.
// Book sites word their shares differently, so the parsing is forgiving, and the link
// is read too: a Waterstones book link ends in the ISBN, which gives an exact match.
import { isValidIsbn13 } from "../metadata/isbn";

export interface SharedCapture {
  title: string;
  creator?: string;
  url?: string;
  note?: string;
  /** Found in the link; the book can then be looked up exactly. */
  isbn?: string;
}

const URL_RE = /https?:\/\/\S+/gi;
const SITES = "goodreads|waterstones|amazon|storygraph|the storygraph|bookshop\\.org|bookshop|blackwell'?s|hive|open library|google books";
const FORMATS = "paperback|hardback|hardcover|mass market paperback|kindle edition|kindle|ebook|e-book|audiobook|audio cd|audio download|large print|signed edition|special edition";

/** "Check out Piranesi by Susanna Clarke on Goodreads!" → "Piranesi by Susanna Clarke" */
export function cleanSharedTitle(raw: string): string {
  let t = raw.replace(URL_RE, " ").replace(/\s+/g, " ").trim();
  // "Check out this book on Goodreads: Piranesi by Susanna Clarke"
  const colon = t.match(/^[^:]{0,60}:\s*(.+)$/);
  if (colon && /\bby\b/i.test(colon[1]) && !/\bby\b/i.test(t.slice(0, t.length - colon[1].length))) t = colon[1];
  t = t.replace(/^(check out|check this out:?|have a look at|look at|i'?m reading|i am reading|currently reading|just finished|i finished|i want to read|want to read|reading)\s+/i, "");
  t = t.replace(new RegExp(`\\s*[|\\u2013\\u2014-]\\s*(${SITES})(\\.com|\\.co\\.uk)?\\s*$`, "i"), "");
  t = t.replace(new RegExp(`\\s+(on|at|from|via)\\s+(${SITES})(\\.com|\\.co\\.uk)?[\\s.!:]*$`, "i"), "");
  // Generic " | Site name" left over from page titles.
  t = t.replace(/\s+[|–—]\s+[^|–—]{2,40}$/, "");
  for (let i = 0; i < 3; i++) {
    t = t
      .replace(new RegExp(`\\s*[(\\[]\\s*(${FORMATS})\\s*[)\\]]\\s*$`, "i"), "")
      .replace(new RegExp(`\\s*[,:\\u2013\\u2014-]\\s*(${FORMATS})\\s*$`, "i"), "")
      .replace(/[\s.!:]+$/, "");
  }
  return t.replace(/^["“'‘]+|["”'’]+$/g, "").trim();
}

/** Splits "Title by Author", dropping a Goodreads series note such as "(Southern Reach, #1)". */
export function splitTitleAuthor(t: string): { title: string; creator?: string } {
  const by = t.match(/^(.{2,}?)\s+by\s+([^,:;()]{3,60})$/i);
  const title = (by ? by[1] : t).replace(/\s*\([^()]*#\s*\d+(\.\d+)?\)\s*$/, "").trim();
  return { title, creator: by?.[2].trim() };
}

const words = (slug: string) =>
  decodeURIComponent(slug)
    .replace(/[-_+]+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());

/** What a book link itself says: an ISBN anywhere in the path, and a title or author from the slug. */
export function fromBookUrl(url: string): { isbn?: string; title?: string; creator?: string } {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return {};
  }
  const isbn = u.pathname.match(/(?<!\d)97[89]\d{10}(?!\d)/g)?.find(isValidIsbn13);
  const host = u.hostname.replace(/^www\./, "");
  const parts = u.pathname.split("/").filter(Boolean);
  if (host.endsWith("waterstones.com") && parts[0] === "book" && parts.length >= 3) {
    return { isbn, title: words(parts[1]), creator: parts.length >= 4 ? words(parts[2]) : undefined };
  }
  if (host.endsWith("goodreads.com") && parts[0] === "book" && parts[1] === "show" && parts[2]) {
    const slug = parts[2].replace(/^\d+[-.]?/, "");
    return { isbn, title: slug ? words(slug) : undefined };
  }
  return { isbn };
}

export function parseShare(params: URLSearchParams): SharedCapture {
  const rawTitle = (params.get("title") ?? "").trim();
  const rawText = (params.get("text") ?? "").trim();
  const url = (params.get("url") ?? "").trim() || rawText.match(URL_RE)?.[0] || rawTitle.match(URL_RE)?.[0] || undefined;
  const text = rawText.replace(URL_RE, " ").replace(/[ \t]+/g, " ").trim();
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

  // Prefer whichever of title and text names a book ("… by …"); apps differ in which they fill.
  const candidates = [rawTitle, lines[0] ?? ""].map(cleanSharedTitle).filter(Boolean);
  const named = candidates.find((c) => /\sby\s/i.test(c)) ?? candidates[0] ?? "";
  const fromLink = url ? fromBookUrl(url) : {};
  const split = splitTitleAuthor(named);
  const title = split.title || fromLink.title || "";
  const creator = split.creator ?? fromLink.creator;

  const used = cleanSharedTitle(lines[0] ?? "") === named;
  const rest = (rawTitle && !used ? lines : lines.slice(1)).join("\n").trim();
  return { title, creator, url, note: rest || undefined, isbn: fromLink.isbn };
}
