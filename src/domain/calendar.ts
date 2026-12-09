// The reading calendar: a month grid, Monday first, and quiet counts.
import { today } from "./dates";

export const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];
const MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export interface Month {
  year: number;
  month: number; // 1-12
}

export const monthOf = (date: string): Month => ({ year: Number(date.slice(0, 4)), month: Number(date.slice(5, 7)) });
export const monthLabel = (m: Month) => `${MONTH_NAMES[m.month - 1]} ${m.year}`;
export const daysInMonth = (m: Month) => new Date(m.year, m.month, 0).getDate();
const pad = (n: number) => String(n).padStart(2, "0");
export const dateOf = (m: Month, day: number) => `${m.year}-${pad(m.month)}-${pad(day)}`;
export const monthKey = (m: Month) => m.year * 12 + m.month - 1;

export function addMonths(m: Month, n: number): Month {
  const k = monthKey(m) + n;
  return { year: Math.floor(k / 12), month: (k % 12) + 1 };
}

/** Weeks of the month, Monday first; null pads the first and last week. */
export function monthGrid(m: Month): (number | null)[][] {
  const lead = (new Date(m.year, m.month - 1, 1).getDay() + 6) % 7;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth(m) }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

/** "7 of 9 days": days read in the month out of the days so far (all of them, for a past month). */
export function monthCount(readDates: Set<string>, m: Month, now = today()): { read: number; of: number } {
  const total = daysInMonth(m);
  const cur = monthOf(now);
  const of = monthKey(m) < monthKey(cur) ? total : monthKey(m) > monthKey(cur) ? 0 : Number(now.slice(8, 10));
  let read = 0;
  for (let d = 1; d <= of; d++) if (readDates.has(dateOf(m, d))) read++;
  return { read, of };
}

function shift(date: string, days: number): string {
  const [y, mo, d] = date.split("-").map(Number);
  return today(new Date(y, mo - 1, d + days));
}

/**
 * Consecutive days read, ending today, or yesterday when today has no reading yet (so the
 * number does not vanish in the morning). Shown only at 2 or more; nothing is said when it ends.
 */
export function streak(readDates: Set<string>, now = today()): number {
  let day = readDates.has(now) ? now : shift(now, -1);
  let n = 0;
  while (readDates.has(day)) {
    n++;
    day = shift(day, -1);
  }
  return n;
}
