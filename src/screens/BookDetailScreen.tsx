import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { addToQueue, deleteWithUndo, removeFromQueue, saveReflection, updateItem } from "../app/actions";
import { useContents, useItem, useQueue, useReflections } from "../app/hooks";
import type { Item, Ownership } from "../data/types";
import { effectiveStatus, isCollection, percentRead } from "../domain/collections";
import { shortDate } from "../domain/dates";
import { drop, finish, markUnread, setStarted, setPagesRead, startReading } from "../domain/transitions";
import { bookPath } from "../ui/BookRow";
import { Cover } from "../ui/Cover";
import { Icon } from "../ui/Icon";
import { AboutBook } from "../ui/AboutBook";
import { EarlierReflections } from "../ui/EarlierReflections";
import { FindBookSheet } from "../ui/FindBookSheet";
import { applyFields, fieldsFrom, ItemForm } from "../ui/ItemForm";
import { ItemPills } from "../ui/ItemPills";
import { LookSheet } from "../ui/LookSheet";
import { Rating } from "../ui/Rating";
import { ReflectionSheet, type ReflectionResult } from "../ui/ReflectionSheet";
import { Sheet } from "../ui/Sheet";
import { StartedField } from "../ui/StartedField";
import { useToast } from "../ui/toast";
import { BackButton, TopBar } from "../ui/TopBar";
import { CollectionScreen } from "./CollectionScreen";
import { GameDetailScreen } from "./GameDetailScreen";

/** Where a book came from, in words. "manual" is the default and not worth showing. */
export function sourceText(source?: string): string | undefined {
  if (!source || ["manual", "quick", "search", "scan", "catalogue"].includes(source)) return undefined;
  return source.charAt(0).toUpperCase() + source.slice(1);
}

type Panel = null | "finish" | "drop" | "look" | "more" | "edit" | "confirm-delete" | "find";

const OWN_CHOICES: { value: Ownership; label: string }[] = [
  { value: "wishlist", label: "Wishlist" },
  { value: "owned", label: "Owned" },
  { value: "borrowed", label: "Borrowed" },
];

/** A textarea that saves itself shortly after typing stops and when leaving. */
export function NoteField({ item }: { item: Item }) {
  const [text, setText] = useState(item.notes ?? "");
  const latest = useRef(text);
  const saved = useRef(item.notes ?? "");
  useEffect(() => {
    latest.current = text;
    if (text === saved.current) return;
    const t = window.setTimeout(() => {
      saved.current = text;
      void updateItem(item.id, (i) => ({ ...i, notes: text.trim() ? text : undefined }));
    }, 600);
    return () => window.clearTimeout(t);
  }, [text, item.id]);
  useEffect(
    () => () => {
      if (latest.current !== saved.current) void updateItem(item.id, (i) => ({ ...i, notes: latest.current.trim() ? latest.current : undefined }));
    },
    [item.id],
  );
  return (
    <textarea
      className="note-input"
      aria-label="Your note"
      placeholder="Add a note"
      value={text}
      onChange={(e) => setText(e.target.value)}
    />
  );
}

function Progress({ item }: { item: Item }) {
  const pct = percentRead(item);
  const { pages, pages_read } = item.details;
  const setRead = (v: string) => void updateItem(item.id, (i) => setPagesRead(i, v === "" ? undefined : Number(v)));
  const setPages = (v: string) => {
    const n = parseInt(v, 10);
    void updateItem(item.id, (i) => setPagesRead({ ...i, details: { ...i.details, pages: n > 0 ? n : undefined } }, i.details.pages_read));
  };
  return (
    <div style={{ marginTop: 16 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span className="label" style={{ flex: 1 }}>
          {pct !== undefined ? `${pct}% read` : "Progress"}
        </span>
        <label className="pages">
          <span className="visually-hidden">Pages read</span>
          <input className="input" inputMode="numeric" value={pages_read ?? ""} placeholder="0" onChange={(e) => setRead(e.target.value)} />
        </label>
        <span className="meta">of</span>
        <label className="pages">
          <span className="visually-hidden">Total pages</span>
          <input className="input" inputMode="numeric" defaultValue={pages ?? ""} placeholder="pages" onBlur={(e) => setPages(e.target.value)} />
        </label>
      </div>
      {pages ? (
        <input
          type="range"
          className="range"
          min={0}
          max={pages}
          value={pages_read ?? 0}
          aria-label="Pages read"
          onChange={(e) => setRead(e.target.value)}
        />
      ) : (
        <p className="note" style={{ marginTop: 6 }}>
          Add the page count to see how far through you are.
        </p>
      )}
    </div>
  );
}

export function BookDetailScreen() {
  const { id } = useParams();
  const item = useItem(id);
  const contents = useContents(id);
  const parent = useItem(item?.parent_id);
  const queue = useQueue();
  const reflections = useReflections(id);
  const toast = useToast();
  const nav = useNavigate();
  const [panel, setPanel] = useState<Panel>(null);
  const [fields, setFields] = useState(fieldsFrom());

  if (item === undefined || contents === undefined) return <main className="screen" />;
  if (item === null)
    return (
      <main className="screen">
        <TopBar left={<BackButton />} />
        <div className="card empty" style={{ marginTop: 20 }}>
          <div className="h2">Not in your library</div>
          <p className="note" style={{ marginTop: 6 }}>
            It may have been deleted.
          </p>
        </div>
      </main>
    );
  if (item.type === "game") return <GameDetailScreen key={item.id} item={item} />;
  if (isCollection(item)) return <CollectionScreen item={item} contents={contents} />;

  const status = effectiveStatus(item, contents);
  const inQueue = queue?.some((q) => q.item_id === item.id) ?? false;
  const reflection = reflections?.at(-1);
  const undecided = item.ownership === "inbox" || item.ownership === "passed";
  const close = () => setPanel(null);
  const save = (change: (i: Item) => Item) => updateItem(item.id, change);

  const onStart = async () => {
    await save((i) => startReading(i));
    await removeFromQueue(item.id);
    toast("Started. Good reading.");
  };
  const onToggleQueue = async () => {
    if (inQueue) {
      await removeFromQueue(item.id);
      toast("Removed from the queue.", [{ label: "Undo", run: () => void addToQueue(item.id) }]);
    } else {
      await addToQueue(item.id);
      toast("Added to the queue.");
    }
  };
  const onReflect = (kind: "finished" | "dropped") => async (r: ReflectionResult) => {
    const before = item;
    await save((i) => setStarted(kind === "finished" ? finish(i, r.date, r.rating) : drop(i, r.rating), r.started));
    // Editing keeps the latest reflection; a new finish or drop adds one, so earlier ones stay.
    if (r.reflection) await saveReflection(item.id, r.reflection, before.status === kind ? reflection : undefined, kind);
    if (before.status !== kind) await removeFromQueue(item.id);
    close();
    toast(before.status === kind ? "Reflection saved." : kind === "finished" ? "Marked as finished." : "Marked as dropped.");
  };
  const onDelete = async () => {
    close();
    const undo = await deleteWithUndo(item.id);
    nav(-1);
    toast(`Deleted ${item.title}.`, [{ label: "Undo", run: () => void undo() }]);
  };

  const dates = [
    item.started_at && `Started ${shortDate(item.started_at)}`,
    item.finished_at && `Finished ${shortDate(item.finished_at)}`,
  ].filter(Boolean);

  let actions: React.ReactNode;
  if (undecided) {
    actions = (
      <>
        <button type="button" className="btn" onClick={() => void save((i) => ({ ...i, ownership: "passed" })).then(() => toast("Passed."))}>
          Pass
        </button>
        <button type="button" className="btn btn--primary" onClick={() => void save((i) => ({ ...i, ownership: "wishlist" })).then(() => toast("Kept. Moved to your wishlist."))}>
          Keep
        </button>
      </>
    );
  } else if (status === "unread") {
    actions = (
      <>
        <button type="button" className="btn" onClick={onToggleQueue}>
          {inQueue ? "In queue" : "Add to queue"}
        </button>
        <button type="button" className="btn btn--primary" onClick={onStart}>
          Start reading
        </button>
      </>
    );
  } else if (status === "in_progress") {
    actions = (
      <>
        <button type="button" className="btn" onClick={onToggleQueue}>
          {inQueue ? "In queue" : "Add to queue"}
        </button>
        <button type="button" className="btn btn--primary" onClick={() => setPanel("finish")}>
          <Icon name="check" size={18} /> Mark as finished
        </button>
      </>
    );
  } else {
    actions = (
      <>
        {status === "dropped" && (
          <button type="button" className="btn" onClick={onStart}>
            Start again
          </button>
        )}
        <button type="button" className="btn btn--primary" onClick={() => setPanel(status === "finished" ? "finish" : "drop")}>
          Edit reflection
        </button>
      </>
    );
  }

  return (
    <main className="screen screen--with-bar">
      <TopBar
        left={<BackButton />}
        right={
          <button type="button" className="btn btn--icon" aria-label="More" onClick={() => setPanel("more")}>
            <Icon name="more" />
          </button>
        }
      />

      <div style={{ display: "flex", justifyContent: "center", marginTop: 6 }}>
        <Cover width={150} labels {...item} />
      </div>
      <div style={{ textAlign: "center", marginTop: 22 }}>
        <h1 className="h1" style={{ fontSize: 27, lineHeight: 1.12 }}>
          {item.title}
        </h1>
        <p className="meta" style={{ marginTop: 8 }}>
          {[item.creator || "Author unknown", ...dates].join(" / ")}
        </p>
        {parent && (
          <p className="note" style={{ marginTop: 6 }}>
            In <Link to={bookPath(parent)}>{parent.title}</Link>
          </p>
        )}
        <div style={{ display: "flex", justifyContent: "center", marginTop: 11 }}>
          <ItemPills item={item} status={status} />
        </div>
        <p className="meta" style={{ marginTop: 11 }}>
          Look: {item.genre ?? "unset"} / {item.tone ?? "unset"}{" "}
          <button type="button" className="link" onClick={() => setPanel("look")}>
            Edit
          </button>
        </p>
      </div>

      {(item.match_status === "unverified" || item.match_status === "pending") && !item.parent_id && (
        <div className="notice" style={{ display: "flex", alignItems: "center", gap: 12, borderColor: "var(--hairline)" }}>
          <span className="row__main">{item.match_status !== "pending"
            ? "Needs details: only the title is known."
            : item.details.no_match
              ? "No match: add details by hand, or try another search."
              : "Waiting to look up this ISBN. It is looked up when you are online."}</span>
          <button type="button" className="btn btn--small" style={{ marginBottom: 3 }} onClick={() => setPanel("find")}>
            Find this book
          </button>
        </div>
      )}

      {!undecided && (
        <div style={{ marginTop: 18 }}>
          <p className="label" style={{ marginBottom: 8 }}>
            Your rating
          </p>
          <Rating value={item.rating} onChange={(rating) => void save((i) => ({ ...i, rating }))} />
        </div>
      )}

      {status === "in_progress" && <StartedField item={item} />}
      {status === "in_progress" && <Progress item={item} />}

      {!item.parent_id && !undecided && (
        <>
          <p className="label section-label">Ownership</p>
          <div className="chips chips--wrap" role="radiogroup" aria-label="Ownership">
            {OWN_CHOICES.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                className="chip"
                aria-checked={item.ownership === o.value}
                onClick={() => void save((i) => ({ ...i, ownership: o.value }))}
              >
                {o.label}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="card" style={{ marginTop: 18 }}>
        <p className="label" style={{ marginBottom: 6 }}>
          Your note
        </p>
        <NoteField key={item.id} item={item} />
        {reflection && (reflection.worked.length > 0 || reflection.didnt.length > 0) && (
          <div className="chips chips--wrap" style={{ marginTop: 8 }}>
            {reflection.worked.map((w) => (
              <span key={`w${w}`} className="chip chip--good chip--static">
                <span className="visually-hidden">Worked: </span>
                {w}
              </span>
            ))}
            {reflection.didnt.map((w) => (
              <span key={`d${w}`} className="chip chip--bad chip--static">
                <span className="visually-hidden">Did not work: </span>
                {w}
              </span>
            ))}
          </div>
        )}
        {reflection?.note && (
          <p className="note" style={{ marginTop: 8 }}>
            “{reflection.note}”
          </p>
        )}
      </div>

      {reflections && <EarlierReflections reflections={reflections} type={item.type} />}

      <AboutBook item={item} />

      {(sourceText(item.source) || item.recommended_by) && (
        <p className="note" style={{ marginTop: 14 }}>
          {item.recommended_by && /^recommended$/i.test(item.source ?? "")
            ? `Recommended by ${item.recommended_by}`
            : [sourceText(item.source), item.recommended_by && `recommended by ${item.recommended_by}`].filter(Boolean).join(", ")}
        </p>
      )}

      <div className="actionbar">{actions}</div>

      {panel === "finish" && <ReflectionSheet item={item} kind="finished" existing={item.status === "finished" ? reflection : undefined} onSave={onReflect("finished")} onClose={close} />}
      {panel === "drop" && <ReflectionSheet item={item} kind="dropped" existing={item.status === "dropped" ? reflection : undefined} onSave={onReflect("dropped")} onClose={close} />}
      {panel === "find" && <FindBookSheet item={item} onClose={close} />}
      {panel === "look" && <LookSheet item={item} onChange={(p) => void save((i) => ({ ...i, ...p }))} onClose={close} />}
      {panel === "more" && (
        <Sheet label="More" onClose={close}>
          <div className="group">
            <button
              type="button"
              className="row"
              onClick={() => {
                setFields(fieldsFrom(item));
                setPanel("edit");
              }}
            >
              <span className="row__main title">Edit details</span>
            </button>
            {!item.parent_id && (
              <button type="button" className="row" onClick={() => setPanel("find")}>
                <span className="row__main title">Look up in the catalogue</span>
              </button>
            )}
            {status === "unread" && !undecided && (
              <button type="button" className="row" onClick={() => setPanel("finish")}>
                <span className="row__main">
                  <span className="title" style={{ display: "block" }}>
                    Mark as finished
                  </span>
                  <span className="note">Read it before? Set when you started and finished.</span>
                </span>
              </button>
            )}
            {(status === "in_progress" || status === "unread") && !undecided && (
              <button type="button" className="row" onClick={() => setPanel("drop")}>
                <span className="row__main title">Mark as dropped</span>
              </button>
            )}
            {(status === "finished" || status === "dropped" || status === "in_progress") && (
              <button
                type="button"
                className="row"
                onClick={() => {
                  close();
                  void save(markUnread).then(() => toast("Marked as unread. Dates cleared."));
                }}
              >
                <span className="row__main title">Mark as unread</span>
              </button>
            )}
            <button type="button" className="row" onClick={() => setPanel("confirm-delete")}>
              <span className="row__main title" style={{ color: "var(--danger-text)" }}>
                Delete
              </span>
            </button>
          </div>
        </Sheet>
      )}
      {panel === "confirm-delete" && (
        <Sheet label="Delete" onClose={close}>
          <h2 className="h2">Delete {item.title}?</h2>
          <p className="note" style={{ marginTop: 8 }}>
            Its rating, notes and reflections go too. You can undo for a few seconds.
          </p>
          <div style={{ display: "flex", gap: 12, marginTop: 18 }}>
            <button type="button" className="btn" style={{ flex: 1 }} onClick={close}>
              Cancel
            </button>
            <button type="button" className="btn btn--danger" style={{ flex: 1 }} onClick={onDelete}>
              Delete
            </button>
          </div>
        </Sheet>
      )}
      {panel === "edit" && (
        <Sheet label="Edit details" onClose={close}>
          <h2 className="h2">Edit details</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!fields.title.trim()) return;
              void save((i) => applyFields(i, fields)).then(close);
            }}
          >
            <ItemForm value={fields} onChange={setFields} compact={!!item.parent_id} />
            <button type="submit" className="btn btn--primary btn--block" style={{ marginTop: 18 }} disabled={!fields.title.trim()}>
              Save
            </button>
          </form>
        </Sheet>
      )}
    </main>
  );
}

