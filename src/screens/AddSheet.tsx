import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAllItems } from "../app/hooks";
import { lookUpPendingNow } from "../app/usePendingScans";
import { repo } from "../data";
import type { Item, TrackMode } from "../data/types";
import { newId } from "../domain/ids";
import { asCollection, findMatchDuplicate, isPendingScan, looksLikeCollection, matchToItem, pendingScan } from "../domain/match";
import { blankItem, DESTINATIONS, findDuplicate, fromQuickCapture, HEARD_FROM, withDestination, type Destination } from "../domain/newItem";
import { lookup, LookupError, type BookMatch } from "../metadata";
import { bookPath } from "../ui/BookRow";
import { CatalogueSearch } from "../ui/CatalogueSearch";
import { applyFields, fieldsFrom, ItemForm } from "../ui/ItemForm";
import { OWNERSHIP_LABEL } from "../ui/ItemPills";
import { MatchPreview } from "../ui/MatchPreview";
import { Scanner } from "../ui/Scanner";
import { Segmented } from "../ui/Segmented";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/toast";
import { MODE_CHOICES } from "./CollectionScreen";
import { AddGame } from "./AddGame";

export type AddMode = "scan" | "search" | "quick" | "manual";

export interface AddPrefill {
  title?: string;
  creator?: string;
  note?: string;
  url?: string;
  source?: string;
  /** From a shared book link: the capture is looked up by ISBN as soon as it can be. */
  isbn?: string;
}

interface Props {
  initialKind?: "book" | "game";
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
      {dup.ownership === "passed" && dup.passed_reason ? `: ${dup.passed_reason}` : ""}
      ).
      <div style={{ display: "flex", gap: 14, flexWrap: "wrap", marginTop: 8 }}>
        <button type="button" className="link" onClick={onOpen}>
          Open it
        </button>
        {children}
      </div>
    </div>
  );
}

const SINGLE = { mode: "single" as const, title: "Not a collection", body: "Track it like any other book." };

function TrackChoice<T extends string>({ value, onChange, extra = [] }: { value: T; onChange: (v: T) => void; extra?: { mode: T; title: string; body: string }[] }) {
  return (
    <div className="stack" role="radiogroup" aria-label="Tracking">
      {[...(MODE_CHOICES as { mode: T; title: string; body: string }[]), ...extra].map((c) => (
        <button key={c.mode} type="button" role="radio" aria-checked={value === c.mode} className={`choice${value === c.mode ? " is-on" : ""}`} onClick={() => onChange(c.mode)}>
          <span className="title" style={{ fontWeight: 700 }}>
            {c.title}
          </span>
          <span className="note" style={{ display: "block" }}>
            {c.body}
          </span>
        </button>
      ))}
    </div>
  );
}

/** Scans saved before they could be looked up, drawn as a quiet dashed strip. */
function PendingStrip({ items, onOpen }: { items: Item[]; onOpen: (i: Item) => void }) {
  if (!items.length) return null;
  return (
    <div className="pending-strip">
      <p className="label">Pending scans</p>
      {items.map((i) => (
        <button key={i.id} type="button" className="row" onClick={() => onOpen(i)}>
          <span className="row__main">
            <span className="mono">{i.details.isbn}</span>
            <span className="note" style={{ display: "block", margin: 0 }}>
              {i.details.no_match ? "No match: add details by hand" : "Looks up when you are online"}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** Add a book: barcode scan, catalogue search, quick capture or manual entry. */
export function AddSheet({ initialKind = "book", initialDestination, initialMode, prefill, onClose }: Props) {
  const [kind, setKind] = useState(initialKind);
  const toggle = (
    <div style={{ marginTop: 12 }}>
      <Segmented
        start
        label="Book or game"
        value={kind}
        onChange={setKind}
        options={[
          { value: "book", label: "Book" },
          { value: "game", label: "Game" },
        ]}
      />
    </div>
  );
  if (kind === "game")
    return (
      <Sheet label="Add a game" onClose={onClose}>
        <h2 className="h2">Add a game</h2>
        {toggle}
        <AddGame
          initialDestination={initialDestination}
          initialMode={initialMode === "quick" || initialMode === "manual" ? initialMode : "search"}
          onClose={onClose}
        />
      </Sheet>
    );
  return <AddBook initialDestination={initialDestination} initialMode={initialMode} prefill={prefill} onClose={onClose} toggle={prefill ? undefined : toggle} />;
}

function AddBook({ initialDestination = "inbox", initialMode, prefill, onClose, toggle }: Omit<Props, "initialKind"> & { toggle?: React.ReactNode }) {
  const items = useAllItems();
  const toast = useToast();
  const nav = useNavigate();
  const [mode, setMode] = useState<AddMode>(initialMode ?? (prefill ? "quick" : "scan"));
  const [dest, setDest] = useState<Destination>(initialDestination);

  // Search
  const [picked, setPicked] = useState<BookMatch | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  // Scan
  const [scanBusy, setScanBusy] = useState(false);
  const [noMatch, setNoMatch] = useState<string | null>(null);
  const [scannedIsbn, setScannedIsbn] = useState<string | null>(null);

  // Quick capture
  const [title, setTitle] = useState(prefill?.title ?? "");
  const [creator, setCreator] = useState(prefill?.creator ?? "");
  const [heard, setHeard] = useState<string | undefined>(prefill?.source);
  const [by, setBy] = useState("");
  const [note, setNote] = useState([prefill?.note, prefill?.url].filter(Boolean).join(" "));

  // Manual entry
  const [fields, setFields] = useState(fieldsFrom());
  const [track, setTrack] = useState<TrackMode>("each_story");

  // A matched book that looks like a collection
  const [matchTrack, setMatchTrack] = useState<TrackMode | "single">("each_story");
  const [addContents, setAddContents] = useState(true);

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

  const savePending = async (isbn: string, why: string, noMatchFound = false) => {
    const item = pendingScan(isbn, newId(), dest);
    if (noMatchFound) item.details.no_match = true;
    await repo.saveItem(item);
    onClose();
    toast(why, [{ label: "Open", run: () => nav(bookPath(item)) }]);
  };

  const scanned = async (isbn: string) => {
    const known = items?.find((i) => !i.parent_id && i.details.isbn === isbn);
    if (known && isPendingScan(known)) {
      onClose();
      toast("That ISBN is already waiting in your pending scans.");
      return;
    }
    if (!navigator.onLine) return savePending(isbn, "Saved as a pending scan. It is looked up when you are online.");
    setScanBusy(true);
    try {
      const m = await lookup.byIsbn(isbn);
      setScannedIsbn(isbn);
      if (m) setPicked(m);
      else setNoMatch(isbn);
    } catch (e) {
      if (e instanceof LookupError) await savePending(isbn, "Could not reach the catalogue. Saved as a pending scan.");
      else throw e;
    } finally {
      setScanBusy(false);
    }
  };

  const saveMatch = async () => {
    if (!picked) return;
    const item = matchToItem(picked, newId(), dest, mode === "scan" ? "scan" : "search");
    if (mode === "scan" && scannedIsbn) item.details.isbn = scannedIsbn;
    if (looksLikeCollection(picked) && matchTrack !== "single") {
      const [container, ...stories] = asCollection(item, matchTrack, picked.contents, newId);
      await repo.saveItem(container);
      if (addContents) for (const st of stories) await repo.saveItem(st);
      return saved(container);
    }
    await repo.saveItem(item);
    saved(item);
  };

  const saveTyped = async () => {
    const t = mode === "quick" ? title : fields.title;
    if (!t.trim()) return;
    const item =
      mode === "quick"
        ? fromQuickCapture(
            {
              title,
              creator,
              source: heard,
              recommended_by: by,
              note,
              destination: dest,
            },
            newId(),
          )
        : withDestination(applyFields(blankItem(newId()), fields), dest, track);
    if (mode === "quick" && prefill?.isbn) {
      item.match_status = "pending";
      item.details = { ...item.details, isbn: prefill.isbn };
    }
    await repo.saveItem(item);
    if (item.match_status === "pending") lookUpPendingNow();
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
  const typedDup = items && (mode === "quick" || mode === "manual") ? findDuplicate(items, typedTitle, mode === "quick" ? creator : fields.creator) : undefined;
  const matchDup = items && picked ? findMatchDuplicate(items, picked) : undefined;

  return (
    <Sheet label="Add a book" onClose={onClose}>
      <h2 className="h2">Add a book</h2>
      {toggle}
      <div style={{ margin: "12px 0 4px" }}>
        <Segmented
          start
          label="How to add"
          value={mode}
          onChange={(m) => {
            setPicked(null);
            setNoMatch(null);
            setMode(m);
          }}
          options={[
            { value: "scan", label: "Scan" },
            { value: "search", label: "Search" },
            { value: "quick", label: "Quick" },
            { value: "manual", label: "Manual" },
          ]}
        />
      </div>

      {(mode === "search" || mode === "scan") && picked && (
        <>
          {mode === "scan" ? (
            <p className="label" style={{ margin: "12px 0" }}>
              Matched from ISBN {scannedIsbn}
            </p>
          ) : (
            <button type="button" className="link" style={{ margin: "8px 0 12px" }} onClick={() => setPicked(null)}>
              Back to results
            </button>
          )}
          <MatchPreview match={picked} loading={loadingDetails} />
          {matchDup && <AlreadyHere dup={matchDup} onOpen={() => open(matchDup)} />}
          {looksLikeCollection(picked) && (
            <>
              <p className="label section-label" style={{ marginTop: 16 }}>
                This looks like a collection. How do you want to track it?
              </p>
              <TrackChoice value={matchTrack} onChange={setMatchTrack} extra={[SINGLE]} />
              {matchTrack !== "single" && picked.contents.length > 0 && (
                <label className="check" style={{ marginTop: 12 }}>
                  <input type="checkbox" checked={addContents} onChange={(e) => setAddContents(e.target.checked)} />
                  <span>Add the {picked.contents.length} works the catalogue lists. You can edit them, or add them later.</span>
                </label>
              )}
            </>
          )}
          <DestinationPicker value={dest} onChange={setDest} />
          <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 18 }} onClick={saveMatch}>
            {matchDup ? "Add another copy" : `Save to ${OWNERSHIP_LABEL[dest]}`}
          </button>
        </>
      )}
      {mode === "search" && !picked && <CatalogueSearch onPick={(m) => void pick(m)} fallback={byHand} />}
      {mode === "scan" && !picked && noMatch && (
        <div style={{ marginTop: 12 }}>
          <div className="notice" role="status" style={{ borderColor: "var(--hairline)" }}>
            No catalogue has ISBN <span className="mono">{noMatch}</span>. Save it and add the details by hand, or try another way.
          </div>
          <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
            <button type="button" className="btn" style={{ flex: 1 }} onClick={() => setNoMatch(null)}>
              Scan again
            </button>
            <button
              type="button"
              className="btn btn--primary"
              style={{ flex: 1 }}
              onClick={() => void savePending(noMatch, "Saved. Add the details on the book page.", true)}
            >
              Save the ISBN
            </button>
          </div>
          <DestinationPicker value={dest} onChange={setDest} />
        </div>
      )}
      {mode === "scan" && !picked && !noMatch && (
        <div style={{ marginTop: 12 }}>
          <Scanner busy={scanBusy} onIsbn={(isbn) => void scanned(isbn)} />
          <DestinationPicker value={dest} onChange={setDest} />
          <PendingStrip items={(items ?? []).filter(isPendingScan)} onOpen={open} />
        </div>
      )}

      {(mode === "quick" || mode === "manual") && (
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
                  <TrackChoice value={track} onChange={setTrack} />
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
              {prefill?.isbn ? `ISBN ${prefill.isbn} from the link / details fill in automatically` : "Works offline / find the book later"}
            </p>
          )}
        </form>
      )}
    </Sheet>
  );
}
