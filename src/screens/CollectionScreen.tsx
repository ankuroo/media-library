import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { deleteWithUndo, flagHighlight, removeFromQueue, saveItemRecording, saveReflection, updateItem } from "../app/actions";
import { useHighlights, useReflections } from "../app/hooks";
import { repo } from "../data";
import type { Item, Ownership, TrackMode } from "../data/types";
import { collectionTally, effectiveStatus, newStory, newTitlesFrom, switchMode, tallyLabel } from "../domain/collections";
import { today } from "../domain/dates";
import { newId } from "../domain/ids";
import { finish, markUnread, setStarted, startReading } from "../domain/transitions";
import { bookPath } from "../ui/BookRow";
import { Cover } from "../ui/Cover";
import { Icon } from "../ui/Icon";
import { applyFields, fieldsFrom, ItemForm } from "../ui/ItemForm";
import { ItemPills } from "../ui/ItemPills";
import { Rating } from "../ui/Rating";
import { ReflectionSheet, type ReflectionResult } from "../ui/ReflectionSheet";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/toast";
import { BackButton, TopBar } from "../ui/TopBar";
import { Link } from "react-router-dom";
import { NoteField } from "./BookDetailScreen";

type Panel = null | "titles" | "log" | "flag" | "more" | "count" | "edit" | "finish" | "confirm-delete";

const OWN_CHOICES: { value: Ownership; label: string }[] = [
  { value: "wishlist", label: "Wishlist" },
  { value: "owned", label: "Owned" },
  { value: "borrowed", label: "Borrowed" },
];

export const MODE_CHOICES: { mode: TrackMode; title: string; body: string }[] = [
  {
    mode: "each_story",
    title: "Each story separately",
    body: "Every work gets its own status, rating and reflection. Best for an omnibus or unrelated stories.",
  },
  {
    mode: "one_book",
    title: "As one book",
    body: "Rate it once and flag favourite stories. Best for linked stories, like retellings.",
  },
];

function ModeChooser({ onPick }: { onPick: (m: TrackMode) => void }) {
  return (
    <>
      <p className="label section-label">How do you want to track it?</p>
      <div className="stack">
        {MODE_CHOICES.map((c) => (
          <button key={c.mode} type="button" className="card" style={{ textAlign: "left" }} onClick={() => onPick(c.mode)}>
            <div className="title" style={{ fontWeight: 700 }}>
              {c.title}
            </div>
            <p className="note" style={{ marginTop: 4 }}>
              {c.body}
            </p>
          </button>
        ))}
      </div>
      <p className="note" style={{ marginTop: 12 }}>
        You can change this later without losing ratings.
      </p>
    </>
  );
}

function StoryRow({ story }: { story: Item }) {
  const done = story.status === "finished";
  const toggle = () =>
    void updateItem(story.id, (s) => (s.status === "finished" ? markUnread(s) : finish(s, today())));
  return (
    <div className="row" style={{ padding: "8px 14px" }}>
      <button type="button" className={`check${done ? " is-on" : ""}`} role="checkbox" aria-checked={done} aria-label={`Read ${story.title}`} onClick={toggle}>
        {done && <Icon name="check" size={15} />}
      </button>
      <Link to={bookPath(story)} className="row__main title" style={{ fontSize: 15, color: "inherit", textDecoration: "none", padding: "6px 0" }}>
        {story.title}
      </Link>
      {story.status === "finished" && story.rating ? (
        <span className="score" aria-label={`Rated ${story.rating} of 5`}>
          {story.rating}
        </span>
      ) : (
        <span className={`pill pill--${story.status}`}>{{ unread: "Unread", in_progress: "Reading", finished: "Read", dropped: "Dropped" }[story.status]}</span>
      )}
    </div>
  );
}

export function CollectionScreen({ item, contents }: { item: Item; contents: Item[] }) {
  const highlights = useHighlights(item.id);
  const reflections = useReflections(item.id);
  const toast = useToast();
  const nav = useNavigate();
  const [panel, setPanel] = useState<Panel>(null);
  const [titles, setTitles] = useState("");
  const [logTitle, setLogTitle] = useState("");
  const [logRating, setLogRating] = useState<number | undefined>();
  const [flag, setFlag] = useState("");
  const [count, setCount] = useState("");
  const [fields, setFields] = useState(fieldsFrom());

  const close = () => setPanel(null);
  const save = (change: (i: Item) => Item) => updateItem(item.id, change);
  const status = effectiveStatus(item, contents);
  const tally = collectionTally(contents, item.contents_count);
  const sorted = [...contents].sort((a, b) => a.added_at.localeCompare(b.added_at) || a.title.localeCompare(b.title));
  const unreadStories = sorted.filter((s) => s.status !== "finished");
  const reflection = reflections?.at(-1);

  const setMode = async (mode: TrackMode) => {
    await save((i) => switchMode({ ...i, form: "collection" }, contents, mode));
    close();
    if (item.track_mode) toast(mode === "each_story" ? "Now tracked story by story." : "Now tracked as one book.");
  };

  const addTitles = async () => {
    const list = newTitlesFrom(titles, contents);
    const t = Date.now();
    for (const [n, title] of list.entries()) await repo.saveItem(newStory(item, title, newId(), new Date(t + n).toISOString()));
    setTitles("");
    close();
    toast(list.length ? `Added ${list.length} ${list.length === 1 ? "title" : "titles"}.` : "Those titles are already here.");
  };

  const logStory = async () => {
    const title = logTitle.trim();
    if (!title) return;
    const existing = contents.find((c) => c.title.toLowerCase() === title.toLowerCase());
    const story = existing ?? newStory(item, title, newId());
    await saveItemRecording(existing, finish(story, today(), logRating));
    await removeFromQueue(story.id);
    setLogTitle("");
    setLogRating(undefined);
    close();
    toast(`Logged ${title}.`);
  };

  const addFlag = async () => {
    const title = flag.trim();
    if (!title) return;
    await flagHighlight({ id: newId(), item_id: item.id, title });
    setFlag("");
    close();
  };

  const onFinish = async (r: ReflectionResult) => {
    await save((i) => setStarted(finish(i, r.date, r.rating), r.started));
    // Editing keeps the latest reflection; a new finish or drop adds one, so earlier ones stay.
    if (r.reflection) await saveReflection(item.id, r.reflection, item.status === "finished" ? reflection : undefined, "finished");
    await removeFromQueue(item.id);
    close();
    toast(item.status === "finished" ? "Reflection saved." : "Marked as finished.");
  };

  const onDelete = async () => {
    close();
    const undo = await deleteWithUndo(item.id);
    nav(-1);
    toast(`Deleted ${item.title}.`, [{ label: "Undo", run: () => void undo() }]);
  };

  const mode = item.track_mode;
  const eachStory = mode === "each_story";

  let actions: React.ReactNode = null;
  if (eachStory) {
    actions = (
      <>
        <button type="button" className="btn" onClick={() => setPanel("titles")}>
          Add titles
        </button>
        <button type="button" className="btn btn--primary" onClick={() => setPanel("log")}>
          <Icon name="plus" size={16} /> Log a story
        </button>
      </>
    );
  } else if (mode === "one_book") {
    const primary =
      item.status === "unread" ? (
        <button type="button" className="btn btn--primary" onClick={() => void save((i) => startReading(i)).then(() => toast("Started. Good reading."))}>
          Start reading
        </button>
      ) : (
        <button type="button" className="btn btn--primary" onClick={() => setPanel("finish")}>
          {item.status === "finished" ? "Edit reflection" : "Mark as finished"}
        </button>
      );
    actions = (
      <>
        <button type="button" className="btn" onClick={() => void setMode("each_story")}>
          Track each story
        </button>
        {primary}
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

      {mode === "one_book" ? (
        <>
          <div style={{ display: "flex", justifyContent: "center", marginTop: 6 }}>
            <Cover width={130} labels {...item} />
          </div>
          <div style={{ textAlign: "center", marginTop: 18 }}>
            <h1 className="h1" style={{ fontSize: 27, lineHeight: 1.12 }}>
              {item.title}
            </h1>
            <p className="meta" style={{ marginTop: 8 }}>
              {item.creator}
            </p>
            <div style={{ display: "flex", justifyContent: "center", gap: 6, marginTop: 11 }}>
              <ItemPills item={item} status={status} />
              <span className="pill pill--quiet">One book</span>
            </div>
          </div>
        </>
      ) : (
        <div style={{ display: "flex", gap: 16, marginTop: 4 }}>
          <Cover width={92} labels {...item} />
          <div className="row__main">
            <h1 className="h2">{item.title}</h1>
            <p className="meta" style={{ marginTop: 4 }}>
              {item.creator}
            </p>
            <div className="pills" style={{ marginTop: 8 }}>
              <ItemPills item={{ ...item, track_mode: undefined }} status={status} />
              {eachStory && <span className="pill pill--quiet">Each story</span>}
            </div>
          </div>
        </div>
      )}

      {!mode && <ModeChooser onPick={(m) => void setMode(m)} />}

      {eachStory && (
        <>
          <p className="label" style={{ marginTop: 18 }}>
            {tally.total ? tallyLabel(tally) : "No stories logged yet"}
          </p>
          <div className="progress" style={{ marginTop: 8 }} role="progressbar" aria-valuenow={tally.read} aria-valuemax={tally.total} aria-label="Stories read">
            <i style={{ width: `${tally.total ? Math.round((tally.read / tally.total) * 100) : 0}%` }} />
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
            <p className="label section-label">Contents</p>
            <p className="meta">{contents.length} added so far</p>
          </div>
          {sorted.length ? (
            <div className="group">
              {sorted.map((s) => (
                <StoryRow key={s.id} story={s} />
              ))}
            </div>
          ) : (
            <p className="note empty">No stories yet. Log one when you read it, or paste the contents.</p>
          )}
          <p className="meta" style={{ textAlign: "center", marginTop: 14 }}>
            Dip in by story / add titles as you go
          </p>
        </>
      )}

      {mode === "one_book" && (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: 18, gap: 16 }}>
            <div>
              <p className="label" style={{ marginBottom: 8 }}>
                Rated once
              </p>
              <Rating value={item.rating} onChange={(rating) => void save((i) => ({ ...i, rating }))} />
            </div>
            <p className="meta" style={{ textAlign: "right", maxWidth: 140 }}>
              Stories are chapters, not separate reads
            </p>
          </div>
          <div className="card" style={{ marginTop: 18 }}>
            <p className="label" style={{ marginBottom: 6 }}>
              Your note
            </p>
            <NoteField key={item.id} item={item} />
          </div>
          <p className="label section-label">Favourite stories</p>
          <div className="chips chips--wrap">
            {highlights?.map((h) => (
              <button
                key={h.id}
                type="button"
                className="chip chip--good chip--static"
                aria-label={`Unflag ${h.title}`}
                onClick={async () => {
                  await repo.deleteHighlight(h.id);
                  toast(`Unflagged ${h.title}.`, [{ label: "Undo", run: () => void repo.saveHighlight(h) }]);
                }}
              >
                {h.title}
              </button>
            ))}
            <button type="button" className="chip" onClick={() => setPanel("flag")}>
              + Flag a story
            </button>
          </div>
          {contents.length > 0 && (
            <p className="note" style={{ marginTop: 14 }}>
              {contents.length} {contents.length === 1 ? "story is" : "stories are"} kept from story-by-story tracking.
            </p>
          )}
        </>
      )}

      {!item.parent_id && (
        <>
          <p className="label section-label">Ownership</p>
          <div className="chips chips--wrap" role="radiogroup" aria-label="Ownership">
            {OWN_CHOICES.map((o) => (
              <button key={o.value} type="button" role="radio" className="chip" aria-checked={item.ownership === o.value} onClick={() => void save((i) => ({ ...i, ownership: o.value }))}>
                {o.label}
              </button>
            ))}
          </div>
        </>
      )}

      {actions && <div className="actionbar">{actions}</div>}

      {panel === "titles" && (
        <Sheet label="Add titles" onClose={close}>
          <h2 className="h2">Add titles</h2>
          <label className="field">
            <span className="label">One per line</span>
            <textarea className="textarea" style={{ fontStyle: "normal", minHeight: 160 }} value={titles} onChange={(e) => setTitles(e.target.value)} placeholder={"The Call of Cthulhu\nThe Dunwich Horror"} />
          </label>
          <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 18 }} disabled={!titles.trim()} onClick={addTitles}>
            Add {newTitlesFrom(titles, contents).length || ""} titles
          </button>
        </Sheet>
      )}
      {panel === "log" && (
        <Sheet label="Log a story" onClose={close}>
          <h2 className="h2">Log a story</h2>
          <p className="note" style={{ marginTop: 6 }}>
            Marks it read today. Open the story later for a full reflection.
          </p>
          {unreadStories.length > 0 && (
            <>
              <p className="label section-label">From the contents</p>
              <div className="chips chips--wrap">
                {unreadStories.map((s) => (
                  <button key={s.id} type="button" className="chip" aria-pressed={logTitle === s.title} onClick={() => setLogTitle(s.title)}>
                    {s.title}
                  </button>
                ))}
              </div>
            </>
          )}
          <label className="field">
            <span className="label">{unreadStories.length ? "Or a new title" : "Title"}</span>
            <input className="input" value={logTitle} onChange={(e) => setLogTitle(e.target.value)} autoComplete="off" />
          </label>
          <p className="label section-label">Rating</p>
          <Rating value={logRating} onChange={setLogRating} />
          <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 20 }} disabled={!logTitle.trim()} onClick={logStory}>
            Log it
          </button>
        </Sheet>
      )}
      {panel === "flag" && (
        <Sheet label="Flag a favourite" onClose={close}>
          <h2 className="h2">Flag a favourite</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void addFlag();
            }}
          >
            <label className="field">
              <span className="label">Story title</span>
              <input className="input" value={flag} onChange={(e) => setFlag(e.target.value)} autoComplete="off" />
            </label>
            <button type="submit" className="btn btn--primary btn--block" style={{ marginTop: 18 }} disabled={!flag.trim()}>
              Flag it
            </button>
          </form>
        </Sheet>
      )}
      {panel === "finish" && <ReflectionSheet item={item} kind="finished" existing={item.status === "finished" ? reflection : undefined} onSave={onFinish} onClose={close} />}
      {panel === "more" && (
        <Sheet label="More" onClose={close}>
          <div className="group">
            {mode && (
              <button type="button" className="row" onClick={() => void setMode(eachStory ? "one_book" : "each_story")}>
                <span className="row__main title">{eachStory ? "Track as one book" : "Track each story"}</span>
              </button>
            )}
            {eachStory && (
              <button
                type="button"
                className="row"
                onClick={() => {
                  setCount(item.contents_count?.toString() ?? "");
                  setPanel("count");
                }}
              >
                <span className="row__main title">About how many stories?</span>
                <span className="meta">{item.contents_count ?? "Not set"}</span>
              </button>
            )}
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
            <button type="button" className="row" onClick={() => setPanel("confirm-delete")}>
              <span className="row__main title" style={{ color: "var(--danger-text)" }}>
                Delete
              </span>
            </button>
          </div>
        </Sheet>
      )}
      {panel === "count" && (
        <Sheet label="Approximate count" onClose={close}>
          <h2 className="h2">About how many stories?</h2>
          <p className="note" style={{ marginTop: 6 }}>
            An estimate is fine. Progress reads as “3 of about 20”.
          </p>
          <label className="field">
            <span className="label">Stories</span>
            <input className="input" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
          </label>
          <button
            type="button"
            className="btn btn--primary btn--block"
            style={{ marginTop: 18 }}
            onClick={() => {
              const n = parseInt(count, 10);
              void save((i) => ({ ...i, contents_count: n > 0 ? n : undefined })).then(close);
            }}
          >
            Save
          </button>
        </Sheet>
      )}
      {panel === "confirm-delete" && (
        <Sheet label="Delete" onClose={close}>
          <h2 className="h2">Delete {item.title}?</h2>
          <p className="note" style={{ marginTop: 8 }}>
            {contents.length ? `Its ${contents.length} stories, ratings and notes go too.` : "Its rating and notes go too."} You can undo for a few seconds.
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
              if (fields.title.trim()) void save((i) => applyFields(i, fields)).then(close);
            }}
          >
            <ItemForm value={fields} onChange={setFields} />
            <button type="submit" className="btn btn--primary btn--block" style={{ marginTop: 18 }} disabled={!fields.title.trim()}>
              Save
            </button>
          </form>
        </Sheet>
      )}
    </main>
  );
}
