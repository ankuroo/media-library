import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAllItems } from "../app/hooks";
import { repo } from "../data";
import type { Item, TrackMode } from "../data/types";
import { newId } from "../domain/ids";
import { findMatchDuplicate, matchToItem } from "../domain/match";
import { blankItem, DESTINATIONS, findDuplicate, fromQuickCapture, HEARD_FROM, withDestination, type Destination } from "../domain/newItem";
import { lookup, type BookMatch } from "../metadata";
import { bookPath } from "../ui/BookRow";
import { CatalogueSearch } from "../ui/CatalogueSearch";
import { applyFields, fieldsFrom, ItemForm } from "../ui/ItemForm";
import { OWNERSHIP_LABEL } from "../ui/ItemPills";
import { MatchPreview } from "../ui/MatchPreview";
import { Segmented } from "../ui/Segmented";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/toast";
import { MODE_CHOICES } from "./CollectionScreen";

export type AddMode = "search" | "quick" | "manual";

export interface AddPrefill {
  title?: string;
  note?: string;
  url?: string;
  source?: string;
}

interface Props {
  initialDestination?: Destination;
  initialMode?: AddMode;
  prefill?: AddPrefill;
  onClose: () => void;
}

function DestinationPicker({ value, onChange }: { value: Destination; onChange: (d: Destination) => void }) {
  return (
    <>
      <p className="label section-label" style={{ marginTop: 14 }}>
        Add to
      </p>
      <Segmented start label="Add to" value={value} onChange={onChange} options={DESTINATIONS} />
    </>
  );
}

/** Notice for a book that is already in the library, with what can be done about it. */
function AlreadyHere({ dup, onOpen, children }: { dup: Item; onOpen: () => void; children?: React.ReactNode }) {
  return (
    <div className="notice" role="status" style={{ borderColor: "var(--hairline)" }}>
      <strong>{dup.title}</strong> is already in your library ({OWNERSHIP_LABEL[dup.ownership]}
      {dup.ownership === "passed" && dup.passed_reason ? `: ${dup.passed_reason}` : ""}).
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8 }}>
        <button type="button" className="link" onClick={onOpen}>
          Open it
        </button>
        {children}
      </div>
    </div>
  );
}

/** Add a book: catalogue search, quick capture or manual entry. */
export function AddSheet({ initialDestination = "inbox", initialMode, prefill, onClose }: Props) {
  const items = useAllItems();
  const toast = useToast();
  const nav = useNavigate();
  const [mode, setMode] = useState<AddMode>(initialMode ?? (prefill ? "quick" : "search"));
  const [dest, setDest] = useState<Destination>(initialDestination);

  // Search
  const [picked, setPicked] = useState<BookMatch | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Quick capture
  const [title, setTitle] = useState(prefill?.title ?? "");
  const [creator, setCreator] = useState("");
  const [heard, setHeard] = useState<string | undefined>(prefill?.source);
  const [by, setBy] = useState("");
  const [note, setNote] = useState([prefill?.note, prefill?.url].filter(Boolean).join(" "));

  // Manual entry
  const [fields, setFields] = useState(fieldsFrom());
  const [track, setTrack] = useState<TrackMode>("each_story");

  const pick = async (m: BookMatch) => {
    setPicked(m);
    if (m.description) return;
    setLoadingDetails(true);
    const full = await lookup.details(m);
    setPicked((cur) => (cur === m ? full : cur));
    setLoadingDetails(false);
  };

  const saved = (item: Item, where = OWNERSHIP_LABEL[dest]) => {
    onClose();
    toast(`Saved to ${where}.`, [{ label: "Open", run: () => nav(bookPath(item)) }]);
  };
  const open = (item: Item) => {
    onClose();
    nav(bookPath(item));
  };

  const saveMatch = async () => {
    if (!picked) return;
    const item = matchToItem(picked, newId(), dest, "search");
    await repo.saveItem(item);
    saved(item);
  };

  const saveTyped = async () => {
    const t = mode === "quick" ? title : fields.title;
    if (!t.trim()) return;
    const item =
      mode === "quick"
        ? fromQuickCapture({ title, creator, source: heard, recommended_by: by, note, destination: dest }, newId())
        : withDestination(applyFields(blankItem(newId()), fields), dest, track);
    await repo.saveItem(item);
    saved(item);
  };

  const byHand = (
    <button
      type="button"
      className="link"
      onClick={() => {
        setPicked(null);
        setMode("quick");
      }}
    >
      Save the title with Quick instead
    </button>
  );

  const typedTitle = mode === "quick" ? title : fields.title;
  const typedDup = items && mode !== "search" ? findDuplicate(items, typedTitle, mode === "quick" ? creator : fields.creator) : undefined;
  const matchDup = items && picked ? findMatchDuplicate(items, picked) : undefined;

  return (
    <Sheet label="Add a book" onClose={onClose}>
      <h2 className="h2">Add a book</h2>
      <div style={{ margin: "12px 0 4px" }}>
        <Segmented
          start
          label="How to add"
          value={mode}
          onChange={(m) => {
            setPicked(null);
            setMode(m);
          }}
          options={[
            { value: "search", label: "Search" },
            { value: "quick", label: "Quick" },
            { value: "manual", label: "Manual" },
          ]}
        />
      </div>

      {mode === "search" &&
        (picked ? (
          <>
            <button type="button" className="link" style={{ margin: "8px 0 12px" }} onClick={() => setPicked(null)}>
              Back to results
            </button>
            <MatchPreview match={picked} loading={loadingDetails} />
            {matchDup && <AlreadyHere dup={matchDup} onOpen={() => open(matchDup)} />}
            <DestinationPicker value={dest} onChange={setDest} />
            <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 18 }} onClick={saveMatch}>
              {matchDup ? "Add another copy" : `Save to ${OWNERSHIP_LABEL[dest]}`}
            </button>
          </>
        ) : (
          <CatalogueSearch onPick={(m) => void pick(m)} fallback={byHand} />
        ))}

      {mode !== "search" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveTyped();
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

          <DestinationPicker value={dest} onChange={setDest} />
          {typedDup && <AlreadyHere dup={typedDup} onOpen={() => open(typedDup)} />}

          <button type="submit" className="btn btn--primary btn--block" style={{ marginTop: 18 }} disabled={!typedTitle.trim()}>
            Save to {OWNERSHIP_LABEL[dest]}
          </button>
          {mode === "quick" && (
            <p className="meta" style={{ textAlign: "center", marginTop: 4 }}>
              Works offline / find the book later
            </p>
          )}
        </form>
      )}
    </Sheet>
  );
}
