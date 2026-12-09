import { useState } from "react";
import { updateItem } from "../app/actions";
import type { Item } from "../data/types";
import { today } from "../domain/dates";
import { setStarted } from "../domain/transitions";

/** When you started, changeable while in progress (for things begun before the app). */
export function StartedField({ item }: { item: Item }) {
  const [value, setValue] = useState(item.started_at ?? "");
  return (
    <label className="field started-field">
      <span className="label">Started on</span>
      <input
        className="input"
        type="date"
        value={value}
        max={today()}
        onChange={(e) => {
          const v = e.target.value;
          setValue(v);
          if (v && v <= today()) void updateItem(item.id, (i) => setStarted(i, v));
        }}
      />
    </label>
  );
}
