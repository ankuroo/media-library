import { describe, expect, it } from "vitest";
import { backupFileName, exportReminder } from "./backup";

const now = new Date("2026-12-09T12:00:00");

describe("backup", () => {
  it("names the file by date", () => {
    expect(backupFileName(now)).toBe("library-backup-2026-12-09.json");
  });

  it("reminds gently, and more firmly after 14 days", () => {
    expect(exportReminder(undefined, 0, now)).toBe("Nothing to back up yet.");
    expect(exportReminder(undefined, 3, now)).toMatch(/^Not exported yet/);
    expect(exportReminder("2026-12-09T08:00:00", 3, now)).toBe("Last exported today.");
    expect(exportReminder("2026-12-01T08:00:00", 3, now)).toBe("Last exported 8 days ago.");
    expect(exportReminder("2026-11-01T08:00:00", 3, now)).toBe("Last exported 38 days ago. A fresh copy would be wise.");
  });
});
