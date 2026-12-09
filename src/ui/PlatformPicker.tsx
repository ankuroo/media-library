import { PLATFORMS, STORES, type Platform, type Store } from "../data/types";
import { PLATFORM_LABEL, STORE_LABEL } from "../domain/games";

/** Several platforms can be on at once; PC and Steam Deck are separate. */
export function PlatformPicker({ label, value, onChange }: { label: string; value: Platform[]; onChange: (v: Platform[]) => void }) {
  return (
    <>
      <p className="label section-label">{label}</p>
      <div className="chips chips--wrap" role="group" aria-label={label}>
        {PLATFORMS.map((p) => (
          <button
            key={p}
            type="button"
            className="chip"
            aria-pressed={value.includes(p)}
            onClick={() => onChange(value.includes(p) ? value.filter((x) => x !== p) : PLATFORMS.filter((x) => x === p || value.includes(x)))}
          >
            {PLATFORM_LABEL[p]}
          </button>
        ))}
      </div>
    </>
  );
}

/** One optional store; tap again to clear. */
export function StorePicker({ value, onChange }: { value?: Store; onChange: (v: Store | undefined) => void }) {
  return (
    <>
      <p className="label section-label">Store</p>
      <div className="chips chips--wrap" role="radiogroup" aria-label="Store">
        {STORES.map((s) => (
          <button key={s} type="button" role="radio" className="chip" aria-checked={value === s} onClick={() => onChange(value === s ? undefined : s)}>
            {STORE_LABEL[s]}
          </button>
        ))}
      </div>
    </>
  );
}
