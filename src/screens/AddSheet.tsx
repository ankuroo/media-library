import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAllItems } from "../app/hooks";
import { repo } from "../data";
import type { TrackMode } from "../data/types";
import { newId } from "../domain/ids";
import { blankItem, DESTINATIONS, findDuplicate, fromQuickCapture, HEARD_FROM, withDestination, type Destination } from "../domain/newItem";
import { bookPath } from "../ui/BookRow";
import { applyFields, fieldsFrom, ItemForm } from "../ui/ItemForm";
import { OWNERSHIP_LABEL } from "../ui/ItemPills";
import { Segmented } from "../ui/Segmented";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/toast";
import { MODE_CHOICES } from "./CollectionScreen";

type Mode = "quick" | "manual";

interface Props {
  initialDestination?: Destination;
  onClose: () => void;
}

/** Add a book: quick capture or manual entry. Search and ISBN scan arrive with catalogue lookup. */
export function AddSheet({ initialDestination = "inbox", onClose }: Props) {
  const items = useAllItems();
  const toast = useToast();
  const nav = useNavigate();
  const [mode, setMode] = useState<Mode>("quick");
  const [dest, setDest] = useState<Destination>(initialDestination);

  // Quick capture
  const [title, setTitle] = useState("");
  const [creator, setCreator] = useState("");
  const [heard, setHeard] = useState<string | undefined>();
  const [by, setBy] = useState("");
  const [note, setNote] = useState("");

  // Manual entry
  const [fields, setFields] = useState(fieldsFrom());
  const [track, setTrack] = useState<TrackMode>("each_story");

  const curTitle = mode === "quick" ? title : fields.title;
  const curCreator = mode === "quick" ? creator : fields.creator;
  const dup = items ? findDuplicate(items, curTitle, curCreator) : undefined;

  const save = async () => {
    if (!curTitle.trim()) return;
    const item =
      mode === "quick"
        ? fromQuickCapture({ title, creator, source: heard, recommended_by: by, note, destination: dest }, newId())
        : withDestination(applyFields(blankItem(newId()), fields), dest, track);
    await repo.saveItem(item);
    onClose();
    toast(`Saved to ${OWNERSHIP_LABEL[dest]}.`, [{ label: "Open", run: () => nav(bookPath(item)) }]);
  };

  return (
    <Sheet label="Add a book" onClose={onClose}>
      <h2 className="h2">Add a book</h2>
      <div style={{ display: "flex", margin: "12px 0 4px" }}>
        <Segmented
          start
          label="How to add"
          value={mode}
          onChange={setMode}
          options={[
            { value: "quick", label: "Quick" },
            { value: "manual", label: "Manual" },
          ]}
        />
      </div>
      <p className="note">Scan and search arrive with catalogue lookup in the next phase.</p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {mode === "quick" ? (
          <>
            <label className="field">
              <span className="label">Title</span>
              <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoComplete="off" required />
            </label>
            <label className="field">
              <span className="label">Author, if you know it</span>
              <input className="input" value={creator} onChange={(e) => setCreator(e.target.value)} placeholder="Optional" autoComplete="off" />
            </label>
            <p className="label section-label" style={{ marginTop: 14 }}>
              Where did you hear about it?
            </p>
            <div className="chips chips--wrap">
              {HEARD_FROM.map((h) => (
                <button key={h} type="button" className="chip chip--good" aria-pressed={heard === h} onClick={() => setHeard(heard === h ? undefined : h)}>
                  {h}
                </button>
              ))}
            </div>
            <label className="field">
              <span className="label">Recommended by</span>
              <input className="input" value={by} onChange={(e) => setBy(e.target.value)} placeholder="Optional" autoComplete="off" />
            </label>
            <label className="field">
              <span className="label">Note</span>
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" autoComplete="off" />
            </label>
          </>
        ) : (
          <>
            <ItemForm value={fields} onChange={setFields} />
            {fields.form === "collection" && (
              <>
                <p className="label section-label">How do you want to track it?</p>
                <div className="stack" role="radiogroup" aria-label="Tracking">
                  {MODE_CHOICES.map((c) => (
                    <button key={c.mode} type="button" role="radio" aria-checked={track === c.mode} className={`choice${track === c.mode ? " is-on" : ""}`} onClick={() => setTrack(c.mode)}>
                      <span className="title" style={{ fontWeight: 700 }}>
                        {c.title}
                      </span>
                      <span className="note" style={{ display: "block" }}>
                        {c.body}
                      </span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        <p className="label section-label" style={{ marginTop: 14 }}>
          Add to
        </p>
        <div style={{ display: "flex" }}>
          <Segmented start label="Add to" value={dest} onChange={setDest} options={DESTINATIONS} />
        </div>

        {dup && (
          <p className="note" style={{ marginTop: 12, color: "var(--ink)" }} role="status">
            {dup.title} is already here ({OWNERSHIP_LABEL[dup.ownership]}
            {dup.ownership === "passed" && dup.passed_reason ? `: ${dup.passed_reason}` : ""}). You can still save it.
          </p>
        )}

        <button type="submit" className="btn btn--primary btn--block" style={{ marginTop: 18 }} disabled={!curTitle.trim()}>
          Save to {OWNERSHIP_LABEL[dest]}
        </button>
        {mode === "quick" && (
          <p className="meta" style={{ textAlign: "center", marginTop: 4 }}>
            Works offline / details are matched later
          </p>
        )}
      </form>
    </Sheet>
  );
}
