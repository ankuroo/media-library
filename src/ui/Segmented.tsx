interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  label: string;
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  start?: boolean;
}

/** A single-choice row of chips, used for Theme, Dark style and destinations. */
export function Segmented<T extends string>({ label, value, options, onChange, start }: Props<T>) {
  return (
    <div className={`seg${start ? " seg--start" : ""}`} role="radiogroup" aria-label={label}>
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
