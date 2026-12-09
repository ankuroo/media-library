import type { Item } from "../data/types";

/** Catalogue facts for a book: collapsed description, edition details and subjects. */
export function AboutBook({ item }: { item: Item }) {
  const d = item.details;
  const facts = [d.publisher, d.first_published && `First published ${d.first_published}`, d.pages && `${d.pages} pages`, d.isbn && `ISBN ${d.isbn}`].filter(Boolean);
  if (!d.description && !facts.length && !d.subjects?.length) return null;
  return (
    <details className="about">
      <summary className="label">About this book</summary>
      {d.description && (
        <p className="about__text" style={{ whiteSpace: "pre-line" }}>
          {d.description}
        </p>
      )}
      {facts.length > 0 && <p className="meta" style={{ marginTop: 10 }}>{facts.join(" / ")}</p>}
      {d.subjects && d.subjects.length > 0 && (
        <p className="meta" style={{ marginTop: 6 }}>
          Subjects: {d.subjects.join(", ")}
        </p>
      )}
    </details>
  );
}
