// What another app shares into this one: a page title, some text and a link, in any mix.

export interface SharedCapture {
  title: string;
  creator?: string;
  url?: string;
  note?: string;
}

const URL_RE = /https?:\/\/\S+/i;

/** Drops a trailing " | Site" or " - Site" that page titles often carry. */
function stripSiteName(t: string): string {
  return t.replace(/\s+[|–—-]\s+[^|–—-]{2,40}$/, "").trim();
}

export function parseShare(params: URLSearchParams): SharedCapture {
  const rawTitle = (params.get("title") ?? "").trim();
  let text = (params.get("text") ?? "").trim();
  let url = (params.get("url") ?? "").trim() || undefined;
  const inText = text.match(URL_RE)?.[0];
  if (inText) {
    url ??= inText;
    text = text.replace(inText, "").trim();
  }
  const firstLine = text.split(/\r?\n/)[0]?.trim() ?? "";
  const title = stripSiteName(rawTitle || firstLine).replace(/^["“]|["”]$/g, "");
  const rest = rawTitle ? text : text.split(/\r?\n/).slice(1).join("\n").trim();
  const by = title.match(/^(.{2,}?)\s+by\s+([^,:;]{3,60})$/i);
  return { title: by ? by[1] : title, creator: by?.[2].trim(), url, note: rest || undefined };
}
