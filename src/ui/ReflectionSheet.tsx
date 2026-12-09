import { useState } from "react";
import type { Item, Reflection } from "../data/types";
import { today } from "../domain/dates";
import { Rating } from "./Rating";
import { Sheet } from "./Sheet";

export const WORKED = ["Pacing", "Prose", "Characters", "Ideas", "Ending", "Atmosphere"];
export const DIDNT = ["Pacing", "Prose", "Characters", "Ideas", "Ending", "Loose ends"];
/** Games have their own answers (approved 9 December 2026). */
export const GAME_WORKED = ["Gameplay", "Story", "World", "Art", "Music", "Challenge"];
export const GAME_DIDNT = ["Gameplay", "Story", "Pacing", "Difficulty", "Length", "Ending"];

/** The answers offered for a type, plus any saved answer no longer on the list, so nothing is hidden. */
export function answerLists(type: string, worked: string[] = [], didnt: string[] = []): { worked: string[]; didnt: string[] } {
  const [w, d] = type === "game" ? [GAME_WORKED, GAME_DIDNT] : [WORKED, DIDNT];
  return { worked: [...w, ...worked.filter((x) => !w.includes(x))], didnt: [...d, ...didnt.filter((x) => !d.includes(x))] };
}

export interface ReflectionResult {
  rating?: number;
  date: string;
  /** When it was started, if known. Empty clears it. */
  started: string;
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

/** What worked, what did not and a line of why: shared by the finish, drop and edit sheets. */
export function ReflectionAnswers({
  type,
  kind,
  worked,
  didnt,
  note,
  onWorked,
  onDidnt,
  onNote,
}: {
  type: string;
  kind: "finished" | "dropped";
  worked: string[];
  didnt: string[];
  note: string;
  onWorked: (v: string[]) => void;
  onDidnt: (v: string[]) => void;
  onNote: (v: string) => void;
}) {
  // The lists keep the answers saved when the sheet opened, so ticking one off does not hide it.
  const [lists] = useState(() => answerLists(type, worked, didnt));
  return (
    <>
      <p className="label section-label">{kind === "finished" ? "What worked" : "Anything that worked"}</p>
      <div className="chips chips--wrap">
        {lists.worked.map((w) => (
          <button key={w} type="button" className="chip chip--good" aria-pressed={worked.includes(w)} onClick={() => onWorked(toggle(worked, w))}>
            {w}
          </button>
        ))}
      </div>

      <p className="label section-label">{kind === "finished" ? "What did not" : "What lost you"}</p>
      <div className="chips chips--wrap">
        {lists.didnt.map((w) => (
          <button key={w} type="button" className="chip chip--bad" aria-pressed={didnt.includes(w)} onClick={() => onDidnt(toggle(didnt, w))}>
            {w}
          </button>
        ))}
      </div>

      <label className="field">
        <span className="label">In a line, why?</span>
        <textarea className="textarea" value={note} onChange={(e) => onNote(e.target.value)} placeholder={kind === "finished" ? "What stayed with you?" : "Why did you stop?"} />
      </label>
    </>
  );
}

/** The moment the why is captured. Every field is optional. */
export function ReflectionSheet({ item, kind, existing, onSave, onClose }: Props) {
  const [rating, setRating] = useState(item.rating);
  const [worked, setWorked] = useState(existing?.worked ?? []);
  const [didnt, setDidnt] = useState(existing?.didnt ?? []);
  const [note, setNote] = useState(existing?.note ?? "");
  const [date, setDate] = useState(kind === "finished" ? (item.finished_at ?? today()) : today());
  const [started, setStarted] = useState(item.started_at ?? "");
  const editing = item.status === kind;
  const end = kind === "finished" ? date || today() : today();
  const badStart = !!started && started > end;

  const save = (withReflection: boolean) =>
    !badStart &&
    onSave({
      rating,
      date: date || today(),
      started,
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

      <ReflectionAnswers type={item.type} kind={kind} worked={worked} didnt={didnt} note={note} onWorked={setWorked} onDidnt={setDidnt} onNote={setNote} />

      <div style={{ display: "flex", gap: 12 }}>
        <label className="field" style={{ flex: 1 }}>
          <span className="label">Started on</span>
          <input className="input" type="date" value={started} max={end} onChange={(e) => setStarted(e.target.value)} aria-describedby="started-hint" />
        </label>
        {kind === "finished" && (
          <label className="field" style={{ flex: 1 }}>
            <span className="label">Finished on</span>
            <input className="input" type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </label>
        )}
      </div>
      <p id="started-hint" className={badStart ? "notice" : "meta"} role={badStart ? "alert" : undefined} style={{ marginTop: 4 }}>
        {badStart ? "The start date is after the finish date." : "Optional. Leave the start empty if you do not remember."}
      </p>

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
