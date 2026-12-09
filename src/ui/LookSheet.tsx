import type { Item } from "../data/types";
import { EXAMPLE_GENRES, EXAMPLE_TONES } from "../domain/cover";
import { Cover } from "./Cover";
import { Sheet } from "./Sheet";

interface Props {
  item: Item;
  onChange: (patch: Pick<Item, "genre" | "tone">) => void;
  onClose: () => void;
}

/** Set genre and tone by hand. Lists are examples until the full genre list is written. */
export function LookSheet({ item, onChange, onClose }: Props) {
  const pick = (cur: string | undefined, v: string) => (cur === v ? undefined : v);
  return (
    <Sheet label="Cover look" onClose={onClose}>
      <h2 className="h2">Look</h2>
      <div style={{ display: "flex", justifyContent: "center", margin: "14px 0" }}>
        <Cover width={96} labels {...item} />
      </div>
      <p className="label section-label">Genre (examples for now)</p>
      <div className="chips chips--wrap">
        {EXAMPLE_GENRES.map((g) => (
          <button key={g} type="button" className="chip" aria-pressed={item.genre === g} onClick={() => onChange({ genre: pick(item.genre, g), tone: item.tone })}>
            {g}
          </button>
        ))}
      </div>
      <p className="label section-label">Tone</p>
      <div className="chips chips--wrap">
        {EXAMPLE_TONES.map((t) => (
          <button key={t} type="button" className="chip" aria-pressed={item.tone === t} onClick={() => onChange({ genre: item.genre, tone: pick(item.tone, t) })}>
            {t}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn--block" style={{ marginTop: 20 }} onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}
