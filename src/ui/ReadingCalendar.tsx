import { useMemo, useState } from "react";
import type { Item, ReadingDay } from "../data/types";
import { addMonths, dateOf, monthCount, monthGrid, monthKey, monthLabel, monthOf, streak, WEEKDAYS, type Month } from "../domain/calendar";
import { today } from "../domain/dates";
import { BookRow } from "./BookRow";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";

const LONG_MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const longDate = (date: string) => `${Number(date.slice(8, 10))} ${LONG_MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** A month of the days you read. Quiet: no badges, no reminders, nothing when a run ends. */
export function ReadingCalendar({ days, items }: { days: ReadingDay[]; items: Item[] }) {
  const now = today();
  const current = monthOf(now);
  const first = days.length ? monthOf(days[0].date) : current;
  const [month, setMonth] = useState<Month>(current);
  const [open, setOpen] = useState<string | null>(null);

  const readDates = useMemo(() => new Set(days.map((d) => d.date)), [days]);
  const byDate = useMemo(() => new Map(days.map((d) => [d.date, d])), [days]);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const count = monthCount(readDates, month, now);
  const run = streak(readDates, now);
  const isCurrent = monthKey(month) === monthKey(current);

  const openDay = open ? byDate.get(open) : undefined;
  const dayBooks = (openDay?.item_ids ?? []).map((id) => byId.get(id)).filter((i): i is Item => !!i);

  return (
    <section aria-label="Reading calendar" style={{ marginTop: 22 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
        <p className="label">Reading calendar</p>
        {isCurrent && run >= 2 && <span className="meta">Streak {run}</span>}
      </div>
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <button
            type="button"
            className="btn btn--icon btn--small"
            aria-label="Previous month"
            disabled={monthKey(month) <= monthKey(first)}
            onClick={() => setMonth(addMonths(month, -1))}
          >
            <Icon name="back" size={16} />
          </button>
          <div style={{ flex: 1, textAlign: "center" }}>
            <div className="title" style={{ fontSize: 17 }}>
              {monthLabel(month)}
            </div>
            <div className="meta" style={{ marginTop: 2 }}>
              {count.of ? `${count.read} of ${count.of} days` : "No days yet"}
            </div>
          </div>
          <button type="button" className="btn btn--icon btn--small" aria-label="Next month" disabled={isCurrent} onClick={() => setMonth(addMonths(month, 1))}>
            <Icon name="chev" size={16} />
          </button>
        </div>
        <div className="cal" role="grid" aria-label={monthLabel(month)}>
          <div className="cal__row" role="row">
            {WEEKDAYS.map((d, i) => (
              <span key={i} className="cal__head" role="columnheader">
                {d}
              </span>
            ))}
          </div>
          {monthGrid(month).map((week, w) => (
            <div className="cal__row" role="row" key={w}>
              {week.map((d, i) => {
                if (d === null) return <span key={i} className="cal__day cal__day--pad" role="gridcell" />;
                const date = dateOf(month, d);
                const read = readDates.has(date);
                const cls = `cal__day${read ? " is-read" : ""}${date === now ? " is-today" : ""}${date > now ? " is-future" : ""}`;
                const label = `${longDate(date)}${read ? ", read" : ""}${date === now ? ", today" : ""}`;
                return read ? (
                  <button key={i} type="button" role="gridcell" className={cls} aria-label={label} onClick={() => setOpen(date)}>
                    {d}
                  </button>
                ) : (
                  <span key={i} role="gridcell" className={cls} aria-label={label}>
                    {d}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
        <p className="note" style={{ marginTop: 12 }}>
          Days you started, finished, read pages, logged a story or wrote a reflection. Tap one to see the books.
        </p>
      </div>

      {open && (
        <Sheet label={longDate(open)} onClose={() => setOpen(null)}>
          <h2 className="h2">{longDate(open)}</h2>
          {dayBooks.length ? (
            <div className="group" style={{ marginTop: 12 }}>
              {dayBooks.map((b) => {
                const parent = b.parent_id ? byId.get(b.parent_id) : undefined;
                return <BookRow key={b.id} item={b} context={parent ? `In ${parent.title}` : undefined} />;
              })}
            </div>
          ) : (
            <p className="note" style={{ marginTop: 10 }}>
              You read that day. The book has since been deleted.
            </p>
          )}
        </Sheet>
      )}
    </section>
  );
}
