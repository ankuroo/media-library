import { useEffect, useState } from "react";
import type { GamePalette } from "../data/types";
import { pageColours, pageVars, type Scheme } from "../domain/palette";
import { applyAppearance, resolveMode, systemPrefersDark } from "../theme/theme";
import { useAppearance } from "../theme/useAppearance";

/** The theme in use right now: light, slate or true black. */
export function useScheme(): Scheme {
  const [appearance] = useAppearance();
  const [systemDark, setSystemDark] = useState(systemPrefersDark);
  useEffect(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const on = () => setSystemDark(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return resolveMode(appearance.theme, systemDark) === "light" ? "light" : appearance.dark_style;
}

/**
 * Themes the whole page from a game's palette while it is open: the base tints canvas,
 * surfaces and outlines, the accents replace peach, blue and green. Text colours stay fixed.
 * The browser chrome (Android's status bar) takes `chrome`, the colour at the top of the hero,
 * or else the tinted canvas. Everything goes back when the page closes.
 */
export function useGameTheme(palette: GamePalette | undefined, chrome?: string): Scheme {
  const scheme = useScheme();
  const [appearance] = useAppearance();
  const key = palette ? `${palette.base}${palette.accents.join("")}` : "";
  useEffect(() => {
    if (!palette) return;
    const root = document.documentElement;
    const vars = pageVars(palette, scheme);
    for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
    root.dataset.themed = "game";
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", chrome ?? pageColours(palette, scheme).canvas);
    return () => {
      for (const k of Object.keys(vars)) root.style.removeProperty(k);
      delete root.dataset.themed;
      applyAppearance(appearance);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` stands for the palette's colours
  }, [key, scheme, appearance, chrome]);
  return scheme;
}
