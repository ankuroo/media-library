import { useState } from "react";
import { saveReflection } from "../app/actions";
import type { Reflection } from "../data/types";
import { shortDate } from "../domain/dates";
import { ReflectionAnswers } from "./ReflectionSheet";
import { Sheet } from "./Sheet";

const KIND = { finished: "Finished", dropped: "Dropped" } as const;
const heading = (r: Reflection) => `${r.kind ? KIND[r.kind] : "Reflection"}, ${shortDate(r.created_at.slice(0, 10))}`;

function EditSheet({ r, type, onClose }: { r: Reflection; type: string; onClose: () => void }) {
  const [worked, setWorked] = useState(r.worked);
  const [didnt, setDidnt] = useState(r.didnt);
  const [note, setNote] = useState(r.note ?? "");
  return (
    <Sheet label={`Edit reflection: ${heading(r)}`} onClose={onClose}>
      <p className="label">Earlier reflection</p>
      <h2 className="h2" style={{ marginTop: 4 }}>
        {heading(r)}
      </h2>
      <ReflectionAnswers type={type} kind={r.kind ?? "finished"} worked={worked} didnt={didnt} note={note} onWorked={setWorked} onDidnt={setDidnt} onNote={setNote} />
      <div style={{ display: "flex", gap: 12, marginTop: 20 }}>
        <button
          type="button"
          className="btn btn--primary"
          style={{ flex: 2 }}
          onClick={async () => {
            await saveReflection(r.item_id, { worked, didnt, note }, r);
            onClose();
          }}
        >
          Save
        </button>
        <button type="button" className="btn" style={{ flex: 1 }} onClick={onClose}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}

/** Reflections before the latest one (a drop then a finish, a reread), newest first. */
export function EarlierReflections({ reflections, type }: { reflections: Reflection[]; type: string }) {
  const [editing, setEditing] = useState<Reflection | null>(null);
  const earlier = reflections.slice(0, -1).reverse();
  if (!earlier.length) return null;
  return (
    <section style={{ marginTop: 18 }}>
      <p className="label section-label">Earlier reflections</p>
      <div className="group">
        {earlier.map((r) => (
          <button key={r.id} type="button" className="row" style={{ alignItems: "flex-start" }} onClick={() => setEditing(r)} aria-label={`${heading(r)}. Edit`}>
            <span className="row__main">
              <span className="meta" style={{ display: "block" }}>
                {heading(r)}
              </span>
              {(r.worked.length > 0 || r.didnt.length > 0) && (
                <span className="chips chips--wrap" style={{ marginTop: 6 }}>
                  {r.worked.map((w) => (
                    <span key={`w${w}`} className="chip chip--good chip--static">
                      <span className="visually-hidden">Worked: </span>
                      {w}
                    </span>
                  ))}
                  {r.didnt.map((w) => (
                    <span key={`d${w}`} className="chip chip--bad chip--static">
                      <span className="visually-hidden">Did not work: </span>
                      {w}
                    </span>
                  ))}
                </span>
              )}
              {r.note && (
                <span className="note" style={{ display: "block", marginTop: 6 }}>
                  “{r.note}”
                </span>
              )}
            </span>
            <span className="link" aria-hidden="true">
              Edit
            </span>
          </button>
        ))}
      </div>
      {editing && <EditSheet r={editing} type={type} onClose={() => setEditing(null)} />}
    </section>
  );
}
