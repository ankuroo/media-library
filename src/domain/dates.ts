/** Local calendar date as YYYY-MM-DD (used for started_at and finished_at). */
export function today(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function daysBetween(fromIso: string, to = new Date()): number {
  const from = new Date(fromIso);
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2 Dec", or "2 Dec 2025" when not in the current year. */
export function shortDate(iso: string, now = new Date()): string {
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const s = `${d} ${MONTHS[m - 1]}`;
  return y === now.getFullYear() ? s : `${s} ${y}`;
}

/** "today", "3 days ago", "6 weeks ago". */
export function ago(iso: string, now = new Date()): string {
  const n = daysBetween(iso, now);
  if (n <= 0) return "today";
  if (n === 1) return "yesterday";
  if (n < 14) return `${n} days ago`;
  if (n < 60) return `${Math.round(n / 7)} weeks ago`;
  return `${Math.round(n / 30)} months ago`;
}
