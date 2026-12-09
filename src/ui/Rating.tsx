interface Props {
  value?: number;
  onChange: (v: number | undefined) => void;
  label?: string;
}

/** Five rounded squares, filled in peach. Tapping the current value clears it. */
export function Rating({ value = 0, onChange, label = "Rating" }: Props) {
  return (
    <div className="rating" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={n === value}
          aria-label={`${n} of 5`}
          className={n <= value ? "is-filled" : undefined}
          onClick={() => onChange(n === value ? undefined : n)}
        />
      ))}
    </div>
  );
}
