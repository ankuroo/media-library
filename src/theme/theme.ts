export type ThemePref = "light" | "system" | "dark";
export type DarkStyle = "slate" | "oled";
export interface Appearance {
  theme: ThemePref;
  dark_style: DarkStyle;
}

export const DEFAULT_APPEARANCE: Appearance = { theme: "system", dark_style: "slate" };
const KEY = "mlc.appearance";

/** Canvas colour per resolved theme, used for the browser chrome (theme-color). */
const CANVAS = { light: "#F5F2EE", slate: "#181B20", oled: "#000000" } as const;

export function resolveMode(theme: ThemePref, systemDark: boolean): "light" | "dark" {
  if (theme === "system") return systemDark ? "dark" : "light";
  return theme;
}

export function parseAppearance(raw: string | null): Appearance {
  try {
    const v = JSON.parse(raw ?? "{}") as Partial<Appearance>;
    return {
      theme: v.theme === "light" || v.theme === "dark" || v.theme === "system" ? v.theme : DEFAULT_APPEARANCE.theme,
      dark_style: v.dark_style === "oled" || v.dark_style === "slate" ? v.dark_style : DEFAULT_APPEARANCE.dark_style,
    };
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function loadAppearance(): Appearance {
  try {
    return parseAppearance(localStorage.getItem(KEY));
  } catch {
    return { ...DEFAULT_APPEARANCE };
  }
}

export function saveAppearance(a: Appearance): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(a));
  } catch {
    /* storage unavailable: the choice lasts for this session only */
  }
}

export function systemPrefersDark(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
}

export function applyAppearance(a: Appearance, systemDark = systemPrefersDark()): void {
  const mode = resolveMode(a.theme, systemDark);
  const root = document.documentElement;
  root.dataset.mode = mode;
  root.dataset.dark = a.dark_style;
  const color = mode === "light" ? CANVAS.light : CANVAS[a.dark_style];
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
}
