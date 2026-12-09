import type { Form, Item } from "../data/types";

export interface ItemFields {
  title: string;
  creator: string;
  form: Form | "";
  pages: string;
  series: string;
  position: string;
  isbn: string;
  publisher: string;
  tags: string;
  source: string;
  recommended_by: string;
  url: string;
  notes: string;
}

export const FORM_LABEL: Record<Form, string> = {
  novel: "Novel",
  novella: "Novella",
  short_story: "Short story",
  collection: "Collection",
  web_serial: "Web serial",
};

export function fieldsFrom(item?: Partial<Item>): ItemFields {
  const d = item?.details ?? {};
  return {
    title: item?.title ?? "",
    creator: item?.creator ?? "",
    form: item?.form ?? "",
    pages: d.pages?.toString() ?? "",
    series: d.series ?? "",
    position: d.position?.toString() ?? "",
    isbn: d.isbn ?? "",
    publisher: d.publisher ?? "",
    tags: (item?.tags ?? []).filter((t) => t !== "example").join(", "),
    source: item?.source ?? "",
    recommended_by: item?.recommended_by ?? "",
    url: item?.url ?? "",
    notes: item?.notes ?? "",
  };
}

const num = (s: string) => {
  const n = parseInt(s, 10);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};
const opt = (s: string) => s.trim() || undefined;

/** Applies form fields onto an item. Unknown detail keys are kept. */
export function applyFields(item: Item, f: ItemFields): Item {
  const keepExample = item.tags.includes("example") ? ["example"] : [];
  const tags = [...keepExample, ...f.tags.split(",").map((t) => t.trim()).filter(Boolean)];
  return {
    ...item,
    title: f.title.trim(),
    creator: f.creator.trim(),
    form: f.form || undefined,
    tags: [...new Set(tags)],
    source: opt(f.source),
    recommended_by: opt(f.recommended_by),
    url: opt(f.url),
    notes: opt(f.notes),
    details: {
      ...item.details,
      pages: num(f.pages),
      series: opt(f.series),
      position: num(f.position),
      isbn: opt(f.isbn.replace(/[^0-9Xx]/g, "")),
      publisher: opt(f.publisher),
    },
  };
}

interface Props {
  value: ItemFields;
  onChange: (v: ItemFields) => void;
  /** Hide fields that make no sense for a story inside a collection. */
  compact?: boolean;
}

export function ItemForm({ value: v, onChange, compact }: Props) {
  const set = (k: keyof ItemFields) => (e: { target: { value: string } }) => onChange({ ...v, [k]: e.target.value });
  return (
    <>
      <label className="field">
        <span className="label">Title (required)</span>
        <input className="input" value={v.title} onChange={set("title")} autoComplete="off" required />
      </label>
      <label className="field">
        <span className="label">Author</span>
        <input className="input" value={v.creator} onChange={set("creator")} autoComplete="off" />
      </label>
      <div style={{ display: "flex", gap: 10 }}>
        <label className="field" style={{ flex: 1 }}>
          <span className="label">Form</span>
          <select className="select" value={v.form} onChange={set("form")}>
            <option value="">Not set</option>
            {(Object.keys(FORM_LABEL) as Form[]).map((f) => (
              <option key={f} value={f}>
                {FORM_LABEL[f]}
              </option>
            ))}
          </select>
        </label>
        <label className="field" style={{ width: 110 }}>
          <span className="label">Pages</span>
          <input className="input" inputMode="numeric" value={v.pages} onChange={set("pages")} />
        </label>
      </div>
      {!compact && (
        <>
          <div style={{ display: "flex", gap: 10 }}>
            <label className="field" style={{ flex: 1 }}>
              <span className="label">Series</span>
              <input className="input" value={v.series} onChange={set("series")} autoComplete="off" />
            </label>
            <label className="field" style={{ width: 110 }}>
              <span className="label">Number</span>
              <input className="input" inputMode="numeric" value={v.position} onChange={set("position")} />
            </label>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <label className="field" style={{ flex: 1 }}>
              <span className="label">ISBN</span>
              <input className="input" inputMode="numeric" value={v.isbn} onChange={set("isbn")} autoComplete="off" />
            </label>
            <label className="field" style={{ flex: 1 }}>
              <span className="label">Publisher</span>
              <input className="input" value={v.publisher} onChange={set("publisher")} autoComplete="off" />
            </label>
          </div>
        </>
      )}
      <label className="field">
        <span className="label">Tags, comma separated</span>
        <input className="input" value={v.tags} onChange={set("tags")} autoComplete="off" />
      </label>
      {!compact && (
        <>
          <div style={{ display: "flex", gap: 10 }}>
            <label className="field" style={{ flex: 1 }}>
              <span className="label">Where from</span>
              <input className="input" value={v.source} onChange={set("source")} autoComplete="off" />
            </label>
            <label className="field" style={{ flex: 1 }}>
              <span className="label">Recommended by</span>
              <input className="input" value={v.recommended_by} onChange={set("recommended_by")} autoComplete="off" />
            </label>
          </div>
          <label className="field">
            <span className="label">Link (web fiction)</span>
            <input className="input" type="url" value={v.url} onChange={set("url")} autoComplete="off" />
          </label>
        </>
      )}
    </>
  );
}
