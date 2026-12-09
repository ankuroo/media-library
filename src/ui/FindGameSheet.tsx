import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { matchGame } from "../app/games";
import { useAllItems } from "../app/hooks";
import type { Item } from "../data/types";
import { findGameDuplicate } from "../domain/gameMatch";
import type { GameMatch } from "../metadata/games";
import { bookPath } from "./BookRow";
import { FindBookSheet } from "./FindBookSheet";
import { GameSearch, gameMeta } from "./GameSearch";
import { OWNERSHIP_LABEL } from "./ItemPills";
import { RawgCredit } from "./RawgCredit";
import { Sheet } from "./Sheet";
import { useToast } from "./toast";

/** Match a game to RAWG (or Wikidata, when RAWG cannot be used). Fills in details and reads its art; never touches your notes, platforms or hours. */
export function FindGameSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const items = useAllItems();
  const toast = useToast();
  const nav = useNavigate();
  const [picked, setPicked] = useState<GameMatch | null>(null);
  const dup = items && picked ? findGameDuplicate(items, picked, item.id) : undefined;

  const confirm = async () => {
    if (!picked) return;
    const done = await matchGame(item, picked);
    onClose();
    toast(`Matched: ${done.title}.`);
  };

  return (
    <Sheet label="Find this game" onClose={onClose}>
      <h2 className="h2">Find this game</h2>
      {!picked ? (
        <GameSearch initialQuery={item.title} onPick={setPicked} onLeave={onClose} />
      ) : (
        <>
          <button type="button" className="link" style={{ margin: "8px 0 12px" }} onClick={() => setPicked(null)}>
            Back to results
          </button>
          <div className="card">
            <div className="title" style={{ fontSize: 19, fontWeight: 700 }}>
              {picked.title}
            </div>
            <p className="meta" style={{ marginTop: 4 }}>
              {gameMeta(picked)}
            </p>
          </div>
          {dup && (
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
          )}
          <p className="note" style={{ marginTop: 12 }}>
            Fills in the developer, year and artwork, and reads the page colours. Your notes, platforms and hours stay as they are.
          </p>
          <button type="button" className="btn btn--primary btn--block" style={{ marginTop: 16 }} onClick={() => void confirm()}>
            Use this match
          </button>
        </>
      )}
      <div style={{ textAlign: "center", marginTop: 14 }}>
        <RawgCredit />
      </div>
    </Sheet>
  );
}

/** Find book or find game, by type. */
export function FindSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  return item.type === "game" ? <FindGameSheet item={item} onClose={onClose} /> : <FindBookSheet item={item} onClose={onClose} />;
}
