import { backfillReadingDays } from "../app/actions";
import { useEffect, useRef, useState } from "react";
import { clearRawgImages } from "../app/games";
import { useAllItems, useSettings } from "../app/hooks";
import { isPersisted } from "../app/storage";
import { repo } from "../data";
import { parseExport } from "../data/validate";
import { backupFileName, exportReminder } from "../domain/backup";
import { shortDate } from "../domain/dates";
import { useAppearance } from "../theme/useAppearance";
import { Icon } from "../ui/Icon";
import { Segmented } from "../ui/Segmented";
import { RawgCredit } from "../ui/RawgCredit";
import { Sheet } from "../ui/Sheet";
import { useToast } from "../ui/toast";
import { TopBar } from "../ui/TopBar";

interface PendingImport {
  json: string;
  what: string;
  exportedAt: string;
}

/** "12 books and 3 games", for the restore messages. */
export function libraryCount(items: { type: string; parent_id?: string }[]): string {
  const top = items.filter((i) => !i.parent_id);
  const games = top.filter((i) => i.type === "game").length;
  const books = top.length - games;
  const b = `${books} ${books === 1 ? "book" : "books"}`;
  return games ? `${b} and ${games} ${games === 1 ? "game" : "games"}` : b;
}

/** The RAWG key: pasted once, kept on this device, never in backups. */
function RawgKeySheet({ current, onClose }: { current?: string; onClose: () => void }) {
  const [key, setKey] = useState(current ?? "");
  const toast = useToast();
  const save = async (value: string | undefined) => {
    await repo.saveSettings({ rawg_key: value });
    onClose();
    toast(value ? "Key saved on this device." : "Key removed.");
  };
  return (
    <Sheet label="Game data from RAWG" onClose={onClose}>
      <h2 className="h2">Game data (RAWG)</h2>
      <p className="note" style={{ marginTop: 8 }}>
        Game search uses RAWG. Get a free key at{" "}
        <a href="https://rawg.io/apidocs" target="_blank" rel="noreferrer">
          rawg.io/apidocs
        </a>{" "}
        and paste it here. It stays on this device and is never put in a backup. The free tier allows 20,000 lookups a month. Without a key, or when RAWG is down, search uses Wikidata, which needs no key, with artwork from Steam for games sold there.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save(key.trim() || undefined);
        }}
      >
        <label className="field">
          <span className="label">API key</span>
          <input className="input mono" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} placeholder="Paste your key" />
        </label>
        <div style={{ display: "flex", gap: 12, marginTop: 18 }}>
          {current && (
            <button type="button" className="btn" style={{ flex: 1 }} onClick={() => void save(undefined)}>
              Remove
            </button>
          )}
          <button type="submit" className="btn btn--primary" style={{ flex: 1.4 }} disabled={!key.trim() || key.trim() === current}>
            Save key
          </button>
        </div>
      </form>
    </Sheet>
  );
}

const masked = (k: string) => `••••${k.slice(-4)}`;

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
  const [keySheet, setKeySheet] = useState(false);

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
      setPending({ json, what: libraryCount(data.items), exportedAt: data.exported_at });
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
      toast(`Restored ${pending.what}.`);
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

      <p className="label section-label">Games</p>
      <div className="group">
        <button type="button" className="row" onClick={() => setKeySheet(true)}>
          <span className="row__main">
            <span className="title" style={{ display: "block" }}>
              Game data (RAWG)
            </span>
            <span className="meta">{settings?.rawg_key ? `Key saved / free tier / ${masked(settings.rawg_key)}` : "No key / searching Wikidata instead"}</span>
          </span>
          <span className="row__chev">
            <Icon name="chev" size={18} />
          </span>
        </button>
        <button
          type="button"
          className="row"
          onClick={() => void clearRawgImages().then(() => toast("Cached game images cleared. They load again when you are online."))}
        >
          <span className="row__main">
            <span className="title" style={{ display: "block" }}>
              Clear cached game images
            </span>
            <span className="note">Original artwork kept on this device for offline use. Palettes and converted heroes stay.</span>
          </span>
        </button>
      </div>
      <div style={{ marginTop: 8 }}>
        <RawgCredit />
      </div>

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

      {keySheet && <RawgKeySheet current={settings?.rawg_key} onClose={() => setKeySheet(false)} />}
      {pending && (
        <Sheet label="Restore backup" onClose={() => setPending(null)}>
          <h2 className="h2">Restore this backup?</h2>
          <p className="note" style={{ marginTop: 8 }}>
            {pending.what}{pending.exportedAt ? `, exported ${shortDate(pending.exportedAt)}` : ""}. Everything on this device is replaced, including
            the {items ? libraryCount(items) : "items"} here now.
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
