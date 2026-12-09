import { backfillReadingDays } from "../app/actions";
import { useEffect, useRef, useState } from "react";
import { useAllItems, useSettings } from "../app/hooks";
import { isPersisted } from "../app/storage";
import { repo } from "../data";
import { parseExport } from "../data/validate";
import { backupFileName, exportReminder } from "../domain/backup";
import { shortDate } from "../domain/dates";
import { useAppearance } from "../theme/useAppearance";
import { Icon } from "../ui/Icon";
import { Segmented } from "../ui/Segmented";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/toast";
import { TopBar } from "../ui/TopBar";

interface PendingImport {
  json: string;
  books: number;
  exportedAt: string;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function SettingsScreen() {
  const [appearance, setAppearance] = useAppearance();
  const settings = useSettings();
  const items = useAllItems();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<PendingImport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [persisted, setPersisted] = useState<boolean | undefined>();

  useEffect(() => {
    void isPersisted().then(setPersisted);
  }, []);

  // Keep the stored settings in step with the device's appearance, so a backup carries it.
  useEffect(() => {
    if (settings && (settings.theme !== appearance.theme || settings.dark_style !== appearance.dark_style)) {
      void repo.saveSettings({ theme: appearance.theme, dark_style: appearance.dark_style });
    }
  }, [settings, appearance]);

  const books = items?.filter((i) => !i.parent_id).length ?? 0;

  const onExport = async () => {
    const json = await repo.exportAll();
    download(backupFileName(), json);
    await repo.saveSettings({ last_exported_at: new Date().toISOString() });
    toast("Backup saved to your downloads.");
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    try {
      const json = await file.text();
      const data = parseExport(json);
      setPending({ json, books: data.items.filter((i) => !i.parent_id).length, exportedAt: data.exported_at });
    } catch (e) {
      setError(e instanceof Error ? e.message : "That file could not be read.");
    } finally {
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const onConfirmImport = async () => {
    if (!pending) return;
    try {
      await repo.importAll(pending.json);
      await backfillReadingDays(); // older backups have no reading days
      const s = await repo.getSettings();
      setAppearance({ theme: s.theme, dark_style: s.dark_style });
      setPending(null);
      toast(`Restored ${pending.books} books.`);
    } catch (e) {
      setPending(null);
      setError(e instanceof Error ? e.message : "The backup could not be restored. Nothing was changed.");
    }
  };

  return (
    <main className="screen">
      <TopBar />
      <div className="page-head">
        <h1 className="h1">Settings</h1>
      </div>

      <p className="label section-label">Appearance</p>
      <div className="group">
        <div className="row">
          <span className="row__main title">Theme</span>
          <Segmented
            label="Theme"
            value={appearance.theme}
            onChange={(theme) => setAppearance({ theme })}
            options={[
              { value: "light", label: "Light" },
              { value: "system", label: "System" },
              { value: "dark", label: "Dark" },
            ]}
          />
        </div>
        <div className="row">
          <span className="row__main">
            <span className="title" style={{ display: "block" }}>
              Dark style
            </span>
            {appearance.theme === "light" && <span className="meta">Used when dark is on</span>}
          </span>
          <Segmented
            label="Dark style"
            value={appearance.dark_style}
            onChange={(dark_style) => setAppearance({ dark_style })}
            options={[
              { value: "slate", label: "Slate" },
              { value: "oled", label: "True black" },
            ]}
          />
        </div>
      </div>

      <p className="label section-label">Data</p>
      <div className="group">
        <button type="button" className="row" onClick={onExport}>
          <span className="row__main">
            <span className="title" style={{ display: "block" }}>
              Export JSON backup
            </span>
            <span className="note">{settings && exportReminder(settings.last_exported_at, books)}</span>
          </span>
          <span className="row__chev">
            <Icon name="download" size={20} />
          </span>
        </button>
        <button type="button" className="row" onClick={() => fileRef.current?.click()}>
          <span className="row__main">
            <span className="title" style={{ display: "block" }}>
              Restore from a backup
            </span>
            <span className="meta">Replaces everything on this device</span>
          </span>
          <span className="row__chev">
            <Icon name="upload" size={20} />
          </span>
        </button>
      </div>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => void onFile(e.target.files?.[0])} />
      {error && (
        <div className="notice" role="alert">
          {error} Nothing was changed.
        </div>
      )}

      <p className="label section-label">Storage</p>
      <div className="group">
        <div className="row">
          <span className="row__main">
            <span className="title" style={{ display: "block" }}>
              On this device only
            </span>
            <span className="note">
              {persisted
                ? "The browser has agreed to keep this data. Clearing site data would still erase it."
                : "Clearing browser data erases your library. Export a backup now and then."}
            </span>
          </span>
        </div>
      </div>

      <p className="meta" style={{ textAlign: "center", marginTop: 24 }}>
        Library / version {__APP_VERSION__}
      </p>

      {pending && (
        <Sheet label="Restore backup" onClose={() => setPending(null)}>
          <h2 className="h2">Restore this backup?</h2>
          <p className="note" style={{ marginTop: 8 }}>
            {pending.books} books{pending.exportedAt ? `, exported ${shortDate(pending.exportedAt)}` : ""}. Everything on this device is replaced, including
            the {books} books here now.
          </p>
          <div style={{ display: "flex", gap: 12, marginTop: 18 }}>
            <button type="button" className="btn" style={{ flex: 1 }} onClick={() => setPending(null)}>
              Cancel
            </button>
            <button type="button" className="btn btn--primary" style={{ flex: 1 }} onClick={onConfirmImport}>
              Restore
            </button>
          </div>
        </Sheet>
      )}
    </main>
  );
}
