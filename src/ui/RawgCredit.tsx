import { RAWG_CREDIT_URL } from "../metadata/rawg";
import { WIKIDATA_CREDIT_URL } from "../metadata/wikidata";

/**
 * Where the game data came from. RAWG asks for a credit and an active link on every page where
 * its data is used; Wikidata's data is CC0 and needs none, but it is named all the same.
 * Artwork from Steam links to the game's Steam page.
 */
export function RawgCredit({ extra, rawg = true, wikidata = true, steamApp }: { extra?: string; rawg?: boolean; wikidata?: boolean; steamApp?: string }) {
  if (!rawg && !wikidata && !steamApp) return null;
  return (
    <p className="meta rawg-credit">
      {(rawg || wikidata) && "Game data from "}
      {rawg && (
        <a href={RAWG_CREDIT_URL} target="_blank" rel="noreferrer">
          RAWG
        </a>
      )}
      {rawg && wikidata && " and "}
      {wikidata && (
        <a href={WIKIDATA_CREDIT_URL} target="_blank" rel="noreferrer">
          Wikidata
        </a>
      )}
      {steamApp && (
        <>
          {(rawg || wikidata) && " / "}
          Artwork from{" "}
          <a href={`https://store.steampowered.com/app/${steamApp}`} target="_blank" rel="noreferrer">
            Steam
          </a>
        </>
      )}
      {extra ? ` / ${extra}` : ""}
    </p>
  );
}
