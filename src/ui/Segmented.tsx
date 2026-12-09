import type { ReactNode } from "react";

interface Option<T extends string> {
  value: T;
  label: ReactNode;
}

interface Props<T extends string> {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  start?: boolean;
  /** One track across the full width, each option taking an equal share (the Books and Games switch). */
  fill?: boolean;
}

/** A single-choice row of chips, used for Theme, Dark style and destinations. */
export function Segmented<T extends string>({ label, value, options, onChange, start, fill }: Props<T>) {
  return (
    <div className={`seg${start ? " seg--start" : ""}${fill ? " seg--fill" : ""}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          className="chip"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
