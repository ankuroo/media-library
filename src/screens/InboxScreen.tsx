import { useState } from "react";
import { Link } from "react-router-dom";
import { updateItem } from "../app/actions";
import { useOpenAdd } from "../app/addSheet";
import { useAllItems } from "../app/hooks";
import type { Item } from "../data/types";
import { inboxItems, isStale, originLine, passedItems } from "../domain/inbox";
import { daysBetween } from "../domain/dates";
import { bookPath } from "../ui/BookRow";
import { Cover } from "../ui/Cover";
import { Icon } from "../ui/Icon";
import { FindSheet } from "../ui/FindGameSheet";
import { words } from "../domain/games";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/toast";
import { BackButton, TopBar } from "../ui/TopBar";

function UnknownCover() {
  return (
    <div className="cover cover--unknown" aria-hidden="true" style={{ width: 52, height: 76 }}>
      ?
    </div>
  );
}

function InboxCard({ item, onPass, onFind }: { item: Item; onPass: (i: Item) => void; onFind: (i: Item) => void }) {
  const toast = useToast();
  const stale = isStale(item);
  const keep = async () => {
    await updateItem(item.id, (i) => ({ ...i, ownership: "wishlist" }));
    toast("Kept. Moved to your wishlist.", [{ label: "Undo", run: () => void updateItem(item.id, (i) => ({ ...i, ownership: "inbox" })) }]);
  };
  return (
    <article className="card">
      <Link to={bookPath(item)} style={{ display: "flex", gap: 13, color: "inherit", textDecoration: "none" }}>
        {item.match_status !== "matched" ? <UnknownCover /> : <Cover width={52} {...item} />}
        <div className="row__main">
          <div className="title" style={{ fontSize: 17, fontWeight: 700 }}>
            {item.title}
          </div>
          <div className="meta" style={{ marginTop: 3 }}>
            {item.creator || words(item.type).creatorUnknown}
          </div>
          <p className="note" style={{ marginTop: 6 }}>
            {originLine(item)}
          </p>
          <div className="pills" style={{ marginTop: 8 }}>
            <span className="pill pill--inbox">Inbox</span>
            {item.type === "game" && <span className="pill pill--quiet">Game</span>}
            {item.match_status === "unverified" && <span className="pill pill--pending">Needs details</span>}
            {stale && <span className="pill pill--old">{daysBetween(item.added_at)} days</span>}
            {item.details.example && <span className="pill pill--example">Example</span>}
          </div>
        </div>
      </Link>
      <div style={{ display: "flex", gap: 9, marginTop: 12 }}>
        <button type="button" className="btn btn--small btn--primary" style={{ flex: 1 }} onClick={keep}>
          Keep
        </button>
        <button type="button" className="btn btn--small" style={{ flex: 1 }} onClick={() => onPass(item)}>
          Pass
        </button>
        <button type="button" className="btn btn--small" style={{ flex: 1.2 }} onClick={() => onFind(item)}>
          {item.type === "game" ? "Find game" : "Find book"}
        </button>
      </div>
    </article>
  );
}

export function InboxScreen() {
  const items = useAllItems();
  const openAdd = useOpenAdd();
  const toast = useToast();
  const [reasonFor, setReasonFor] = useState<Item | null>(null);
  const [reason, setReason] = useState("");
  const [showPassed, setShowPassed] = useState(false);
  const [finding, setFinding] = useState<Item | null>(null);

  if (!items) return <main className="screen" />;
  const inbox = inboxItems(items);
  const passed = passedItems(items);
  const stale = inbox.filter((i) => isStale(i)).length;

  const pass = async (item: Item) => {
    await updateItem(item.id, (i) => ({ ...i, ownership: "passed" }));
    toast("Passed. Add a reason?", [
      { label: "Undo", run: () => void updateItem(item.id, (i) => ({ ...i, ownership: "inbox" })) },
      {
        label: "Add",
        run: () => {
          setReason(item.passed_reason ?? "");
          setReasonFor(item);
        },
      },
    ]);
  };

  return (
    <main className="screen">
      <TopBar
        left={<BackButton />}
        right={
          <button type="button" className="btn btn--small" style={{ marginBottom: 0 }} onClick={() => openAdd({ destination: "inbox" })}>
            <Icon name="plus" size={15} /> Add
          </button>
        }
      />
      <div className="page-head">
        <h1 className="h1">Inbox</h1>
        <p className="meta">
          {inbox.length} {inbox.length === 1 ? "maybe" : "maybes"}
          {stale > 0 && ` / ${stale} older than 30 days`}
        </p>
      </div>

      {inbox.length ? (
        <div className="stack" style={{ gap: 16 }}>
          {inbox.map((i) => (
            <InboxCard key={i.id} item={i} onPass={pass} onFind={setFinding} />
          ))}
        </div>
      ) : (
        <div className="card empty">
          <div className="h2" style={{ fontSize: 20 }}>
            Nothing waiting
          </div>
          <p className="note" style={{ marginTop: 6 }}>
            Maybes land here when you add a book or game you have only heard about.
          </p>
        </div>
      )}

      <p className="meta" style={{ textAlign: "center", marginTop: 18 }}>
        Pass keeps a quiet record, so you do not re-add it
      </p>

      {passed.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <button type="button" className="link" aria-expanded={showPassed} onClick={() => setShowPassed(!showPassed)}>
            {showPassed ? "Hide" : "Show"} passed ({passed.length})
          </button>
          {showPassed && (
            <div className="group" style={{ marginTop: 10 }}>
              {passed.map((p) => (
                <div key={p.id} className="row">
                  <div className="row__main">
                    <div className="title" style={{ color: "var(--muted)" }}>
                      {p.title}
                    </div>
                    {p.passed_reason && <p className="note">{p.passed_reason}</p>}
                  </div>
                  <button type="button" className="link" onClick={() => void updateItem(p.id, (i) => ({ ...i, ownership: "inbox" }))}>
                    Restore
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {finding && <FindSheet item={finding} onClose={() => setFinding(null)} />}

      {reasonFor && (
        <Sheet label="Why pass?" onClose={() => setReasonFor(null)}>
          <h2 className="h2">Why pass on {reasonFor.title}?</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const r = reason.trim();
              void updateItem(reasonFor.id, (i) => ({ ...i, passed_reason: r || undefined })).then(() => setReasonFor(null));
            }}
          >
            <label className="field">
              <span className="label">Optional, in a line</span>
              <input className="input" value={reason} onChange={(e) => setReason(e.target.value)} autoComplete="off" autoFocus />
            </label>
            <button type="submit" className="btn btn--primary btn--block" style={{ marginTop: 18 }}>
              Save
            </button>
          </form>
        </Sheet>
      )}
    </main>
  );
}
