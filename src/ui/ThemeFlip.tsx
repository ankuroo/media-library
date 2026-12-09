import { resolveMode, systemPrefersDark } from "../theme/theme";
import { useAppearance } from "../theme/useAppearance";
import { Icon } from "./Icon";

/** Quick light/dark switch. Settings has the full Theme and Dark style choice. */
export function ThemeFlip() {
  const [a, set] = useAppearance();
  const dark = resolveMode(a.theme, systemPrefersDark()) === "dark";
  return (
    <button
      type="button"
      className="btn btn--icon"
      aria-label={dark ? "Switch to light" : "Switch to dark"}
      onClick={() => set({ theme: dark ? "light" : "dark" })}
    >
      <Icon name={dark ? "sun" : "moon"} />
    </button>
  );
}
