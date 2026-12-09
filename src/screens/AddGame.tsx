import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { gameMatchDetails, readGameArt } from "../app/games";
import { useAllItems } from "../app/hooks";
import { repo } from "../data";
import type { Item, Platform, Store } from "../data/types";
import { blankGame, findGameDuplicate, gameMatchToItem, withGeneratedPalette } from "../domain/gameMatch";
import { GAME_GENRES } from "../domain/games";
import { newId } from "../domain/ids";
import { DESTINATIONS, type Destination } from "../domain/newItem";
import type { GameMatch } from "../metadata/games";
import { bookPath } from "../ui/BookRow";
import { GameSearch, gameMeta } from "../ui/GameSearch";
import { OWNERSHIP_LABEL } from "../ui/ItemPills";
import { PlatformPicker, StorePicker } from "../ui/PlatformPicker";
import { RawgCredit } from "../ui/RawgCredit";
import { Segmented } from "../ui/Segmented";
import { useToast } from "../ui/toast";

export type GameAddMode = "search" | "quick" | "manual";

function Destinations({ value, onChange }: { value: Destination; onChange: (d: Destination) => void }) {
  return (
    <>
      <p className="label section-label">Add to</p>
      <Segmented start label="Add to" value={value} onChange={onChange} options={DESTINATIONS} />
    </>
  );
}

/** Add a game: search (RAWG, or Wikidata as the backup), quick capture or manual entry. No barcode scanning for games. */
export function AddGame({ initialMode = "search", initialDestination, onClose }: { initialMode?: GameAddMode; initialDestination?: Destination; onClose: () => void }) {
  const items = useAllItems();
  const toast = useToast();
  const nav = useNavigate();
  const [mode, setMode] = useState<GameAddMode>(initialMode);
  // From search a game is usually one you have; a quick capture is usually a maybe.
  const [dest, setDest] = useState<Destination>(initialDestination ?? (initialMode === "search" ? "owned" : "inbox"));
  const [picked, setPicked] = useState<GameMatch | null>(null);
  const [loading, setLoading] = useState(false);
  const [owned, setOwned] = useState<Platform[]>([]);
  const [store, setStore] = useState<Store | undefined>();
  const [title, setTitle] = useState("");
  const [developer, setDeveloper] = useState("");
  const [note, setNote] = useState("");
  const [year, setYear] = useState("");
  const [genre, setGenre] = useState<string | undefined>();

  const changeMode = (m: GameAddMode) => {
    setPicked(null);
    setMode(m);
    if (!initialDestination) setDest(m === "quick" ? "inbox" : "owned");
  };

  const pick = async (m: GameMatch) => {
    setPicked(m);
    setLoading(true);
    const full = await gameMatchDetails(m);
    setPicked((cur) => (cur === m ? full : cur));
    setLoading(false);
  };

  const done = (item: Item) => {
    onClose();
    toast(`Saved to ${OWNERSHIP_LABEL[item.ownership]}.`, [{ label: "Open", run: () => nav(bookPath(item)) }]);
  };

  const saveMatch = async () => {
    if (!picked) return;
    const item = gameMatchToItem(picked, newId(), dest, { owned_on: owned, store });
    await repo.saveItem(item);
    void readGameArt(item.id); // palette and Converted hero, off the main thread
    done(item);
  };

  const saveTyped = async () => {
    if (!title.trim()) return;
    const base = blankGame(newId());
    const n = parseInt(year, 10);
    const item: Item = withGeneratedPalette({
      ...base,
      title: title.trim(),
      creator: developer.trim(),
      ownership: dest,
      notes: note.trim() || undefined,
      genre: mode === "manual" ? genre : undefined,
      // A title alone is saved at once, offline too, and matched later.
      match_status: mode === "quick" ? "unverified" : "matched",
      source: mode,
      details: {
        ...base.details,
        ...(owned.length ? { owned_on: owned, plays_on: owned } : {}),
        ...(store ? { store } : {}),
        ...(mode === "manual" && n > 1950 && n < 2100 ? { released: n } : {}),
      },
    });
    await repo.saveItem(item);
    done(item);
  };

  const dupTyped = items && mode !== "search" ? findGameDuplicate(items, { title }) : undefined;
  const dupMatch = items && picked ? findGameDuplicate(items, picked) : undefined;
  const already = (dup: Item) => (
    <div className="notice" role="status" style={{ borderColor: "var(--hairline)" }}>
      <strong>{dup.title}</strong> is already in your library ({OWNERSHIP_LABEL[dup.ownership]}).{" "}
      <button
        type="button"
        className="link"
        onClick={() => {
          onClose();
          nav(bookPath(dup));
        }}
      >
        Open it
      </button>
    </div>
  );

  return (
    <>
      <div style={{ margin: "12px 0 4px" }}>
        <Segmented
          start
          label="How to add"
          value={mode}
          onChange={changeMode}
          options={[
            { value: "search", label: "Search" },
            { value: "quick", label: "Quick" },
            { value: "manual", label: "Manual" },
          ]}
        />
      </div>

      {mode === "search" && !picked && (
        <GameSearch
          onPick={(m) => void pick(m)}
          onLeave={onClose}
          fallback={
            <button type="button" className="link" onClick={() => changeMode("quick")}>
              Save the title with Quick instead
            </button>
          }
        />
      )}

      {mode === "search" && picked && (
        <>
          <button type="button" className="link" style={{ margin: "8px 0 12px" }} onClick={() => setPicked(null)}>
            Back to results
          </button>
          <div className="card">
            <div className="title" style={{ fontSize: 19, fontWeight: 700 }}>
              {picked.title}
            </div>
            <p className="meta" style={{ marginTop: 4 }}>
              {loading ? "Loading details…" : gameMeta(picked)}
            </p>
            {picked.available_on.length > 0 && <p className="note" style={{ marginTop: 6 }}>On {picked.available_on.join(", ")}</p>}
          </div>
          {dupMatch && already(dupMatch)}
          <PlatformPicker label="You have it on" value={owned} onChange={setOwned} />
          <StorePicker value={store} onChange={setStore} />
          <Destinations value={dest} onChange={setDest} />
          <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 18 }} onClick={() => void saveMatch()}>
            {dupMatch ? "Add another copy" : `Add to ${OWNERSHIP_LABEL[dest]}`}
          </button>
        </>
      )}

      {mode !== "search" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void saveTyped();
          }}
        >
          <label className="field">
            <span className="label">Title</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} autoComplete="off" required />
          </label>
          <label className="field">
            <span className="label">{mode === "quick" ? "Developer, if you know it" : "Developer"}</span>
            <input className="input" value={developer} onChange={(e) => setDeveloper(e.target.value)} placeholder="Optional" autoComplete="off" />
          </label>
          {mode === "manual" && (
            <>
              <label className="field">
                <span className="label">Year</span>
                <input className="input mono" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} placeholder="Optional" autoComplete="off" />
              </label>
              <p className="label section-label">Genre</p>
              <div className="chips chips--wrap" role="radiogroup" aria-label="Genre">
                {GAME_GENRES.map((g) => (
                  <button key={g} type="button" role="radio" className="chip" aria-checked={genre === g} onClick={() => setGenre(genre === g ? undefined : g)}>
                    {g}
                  </button>
                ))}
              </div>
              <PlatformPicker label="You have it on" value={owned} onChange={setOwned} />
              <StorePicker value={store} onChange={setStore} />
            </>
          )}
          {mode === "quick" && (
            <label className="field">
              <span className="label">Note</span>
              <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" autoComplete="off" />
            </label>
          )}
          <Destinations value={dest} onChange={setDest} />
          {dupTyped && already(dupTyped)}
          <button type="submit" className="btn btn--primary btn--block" style={{ marginTop: 18 }} disabled={!title.trim()}>
            Add to {OWNERSHIP_LABEL[dest]}
          </button>
          {mode === "quick" && (
            <p className="meta" style={{ textAlign: "center", marginTop: 4 }}>
              Works offline / look it up later
            </p>
          )}
        </form>
      )}

      <div style={{ textAlign: "center", marginTop: 14 }}>
        <RawgCredit extra="no barcode scanning for games" />
      </div>
    </>
  );
}
