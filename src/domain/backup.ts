import { daysBetween, today } from "./dates";

export function backupFileName(now = new Date()): string {
  return `library-backup-${today(now)}.json`;
}

/** The quiet line under Export in Settings. */
export function exportReminder(lastExportedAt: string | undefined, bookCount: number, now = new Date()): string {
  if (!lastExportedAt) {
    return bookCount ? "Not exported yet. Your library lives only on this device, so keep a copy somewhere safe." : "Nothing to back up yet.";
  }
  const days = daysBetween(lastExportedAt, now);
  const when = days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
  return days > 14 ? `Last exported ${when}. A fresh copy would be wise.` : `Last exported ${when}.`;
}
