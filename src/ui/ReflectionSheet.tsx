import { useState } from "react";
import type { Item, Reflection } from "../data/types";
import { today } from "../domain/dates";
import { Rating } from "./Rating";
import { Sheet } from "./Sheet";

export const WORKED = ["Pacing", "Prose", "Characters", "Ideas", "Ending", "Atmosphere"];
export const DIDNT = ["Pacing", "Prose", "Characters", "Ideas", "Ending", "Loose ends"];

export interface ReflectionResult {
  rating?: number;
  date: string;
  reflection?: Pick<Reflection, "worked" | "didnt" | "note">;
}

interface Props {
  item: Item;
  kind: "finished" | "dropped";
  existing?: Reflection;
  onSave: (r: ReflectionResult) => void;
  onClose: () => void;
}

function toggle(list: string[], v: string) {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

/** The moment the why is captured. Every field is optional. */
export function ReflectionSheet({ item, kind, existing, onSave, onClose }: Props) {
  const [rating, setRating] = useState(item.rating);
  const [worked, setWorked] = useState(existing?.worked ?? []);
  const [didnt, setDidnt] = useState(existing?.didnt ?? []);
  const [note, setNote] = useState(existing?.note ?? "");
  const [date, setDate] = useState(kind === "finished" ? (item.finished_at ?? today()) : today());
  const editing = item.status === kind;

  const save = (withReflection: boolean) =>
    onSave({
      rating,
      date: date || today(),
      reflection: withReflection && (worked.length || didnt.length || note.trim()) ? { worked, didnt, note } : undefined,
    });

  return (
    <Sheet label={kind === "finished" ? "Finished" : "Dropped"} onClose={onClose}>
      <p className="label">{kind === "finished" ? "Finished" : "Dropped"}</p>
      <h2 className="h2" style={{ marginTop: 4 }}>
        {item.title}
      </h2>
      <p className="meta" style={{ marginTop: 6 }}>
        Two quick questions / all optional
      </p>

      <p className="label section-label">{kind === "finished" ? "How was it?" : "Your rating, if any"}</p>
      <Rating value={rating} onChange={setRating} />

      <p className="label section-label">{kind === "finished" ? "What worked" : "Anything that worked"}</p>
      <div className="chips chips--wrap">
        {WORKED.map((w) => (
          <button key={w} type="button" className="chip chip--good" aria-pressed={worked.includes(w)} onClick={() => setWorked(toggle(worked, w))}>
            {w}
          </button>
        ))}
      </div>

      <p className="label section-label">{kind === "finished" ? "What did not" : "What lost you"}</p>
      <div className="chips chips--wrap">
        {DIDNT.map((w) => (
          <button key={w} type="button" className="chip chip--bad" aria-pressed={didnt.includes(w)} onClick={() => setDidnt(toggle(didnt, w))}>
            {w}
          </button>
        ))}
      </div>

      <label className="field">
        <span className="label">In a line, why?</span>
        <textarea className="textarea" value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === "finished" ? "What stayed with you?" : "Why did you stop?"} />
      </label>

      {kind === "finished" && (
        <label className="field">
          <span className="label">Finished on</span>
          <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
        </label>
      )}

      <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
        <button type="button" className="btn btn--primary" style={{ flex: 2 }} onClick={() => save(true)}>
          Save reflection
        </button>
        <button type="button" className="btn" style={{ flex: 1 }} onClick={() => (editing ? onClose() : save(false))}>
          {editing ? "Cancel" : "Skip"}
        </button>
      </div>
    </Sheet>
  );
}
