import { useNavigate } from "react-router-dom";
import { useAllItems, useAllReflections, useReadingDays } from "../app/hooks";
import { tasteChips, type TasteChip } from "../domain/taste";
import { ReadingCalendar } from "../ui/ReadingCalendar";
import { TopBar } from "../ui/TopBar";

function ChipSet({ label, chips, kind, onPick, note }: { label: string; chips: TasteChip[]; kind: "good" | "bad"; onPick: (c: TasteChip) => void; note?: string }) {
  return (
    <>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 10, margin: "18px 0 8px" }}>
        <p className="label section-label" style={{ margin: 0 }}>
          {label}
        </p>
        {note && <span className="meta">{note}</span>}
      </div>
      {chips.length ? (
        <div className="chips chips--wrap">
          {chips.map((c) => (
            <button
              key={c.label}
              type="button"
              className={`chip chip--${kind} chip--static`}
              aria-label={`${c.label}, ${c.books} books. Show them`}
              onClick={() => onPick(c)}
            >
              {c.label}
              <span className="chip__n">{c.books}</span>
            </button>
          ))}
        </div>
      ) : (
        <p className="note">Nothing yet. This fills in once the same answer comes up for two books.</p>
      )}
    </>
  );
}

/** The reader profile: a short summary (written by the AI from phase 4), what draws you in and loses you, and the calendar. */
export function TasteScreen() {
  const items = useAllItems();
  const reflections = useAllReflections();
  const days = useReadingDays();
  const nav = useNavigate();
  if (!items || !reflections || !days) return <main className="screen" />;

  const ratings = items.filter((i) => i.rating !== undefined && i.ownership !== "inbox" && i.ownership !== "passed").length;
  const chips = tasteChips(reflections);
  const show = (kind: "worked" | "didnt") => (c: TasteChip) => nav(`/?${kind}=${encodeURIComponent(c.label)}`);

  return (
    <main className="screen">
      <TopBar />
      <div className="page-head">
        <h1 className="h1">Taste</h1>
        <p className="meta">
          Not written yet / {ratings} {ratings === 1 ? "rating" : "ratings"}
        </p>
      </div>

      <div className="card">
        <p className="label" style={{ marginBottom: 6 }}>
          Your reading, in short
        </p>
        <p className="note" style={{ margin: 0 }}>
          A short written profile arrives with the AI settings in the next update. It reads your ratings and reflections only when you tap Refresh.
        </p>
      </div>

      <ChipSet label="Draws you in" chips={chips.worked} kind="good" onPick={show("worked")} note="From your reflections" />
      <ChipSet label="Loses you" chips={chips.didnt} kind="bad" onPick={show("didnt")} />

      <ReadingCalendar days={days} items={items} />
    </main>
  );
}
