import { RAWG_CREDIT_URL } from "../metadata/rawg";

/** RAWG asks for a credit and an active link on every page where its data is used. */
export function RawgCredit({ extra }: { extra?: string }) {
  return (
    <p className="meta rawg-credit">
      Game data from{" "}
      <a href={RAWG_CREDIT_URL} target="_blank" rel="noreferrer">
        RAWG
      </a>
      {extra ? ` / ${extra}` : ""}
    </p>
  );
}
