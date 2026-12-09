// Catalogue subjects are many and noisy. Keep a few useful ones.

const DROP = [
  /^fiction$/i,
  /^fiction,?\s*general$/i,
  /^general$/i,
  /^literature$/i,
  /^novels?$/i,
  /^english (fiction|literature)$/i,
  /^american (fiction|literature)$/i,
  /large type/i,
  /accessible book/i,
  /protected daisy/i,
  /in library/i,
  /overdrive/i,
  /bestseller/i,
  /^reading level/i,
  /^open[_ ]syllabus/i,
  /^long now/i,
  /^choice$/i,
  /\(fictitious character\)/i,
  /^[a-z_]+:/i, // nyt:..., series:..., place:...
  /=/,
];

function key(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim().replace(/s\b/g, "");
}

/** At most `max` distinct subjects, catalogue order kept, noise removed. */
export function cleanSubjects(raw: string[] | undefined, max = 8): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const r of raw ?? []) {
    // Google Books categories look like "Fiction / Science Fiction / Apocalyptic".
    const parts = r.includes(" / ") ? r.split(" / ").slice(1) : [r];
    for (let s of parts) {
      s = s.replace(/^fiction,\s*/i, "").replace(/\.$/, "").trim();
      if (!s || s.length > 40 || DROP.some((d) => d.test(s))) continue;
      const k = key(s);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(s.charAt(0).toUpperCase() + s.slice(1));
      if (out.length >= max) return out;
    }
  }
  return out;
}
