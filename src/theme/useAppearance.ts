import { useCallback, useEffect, useSyncExternalStore } from "react";
import { applyAppearance, loadAppearance, saveAppearance, type Appearance } from "./theme";

// A tiny store so every component sees the same appearance and the system
// preference is followed live when the theme is "system".
let current: Appearance = loadAppearance();
const listeners = new Set<() => void>();

function emit() {
  applyAppearance(current);
  listeners.forEach((l) => l());
}

export function setAppearance(next: Partial<Appearance>): void {
  current = { ...current, ...next };
  saveAppearance(current);
  emit();
}

export function useAppearance(): [Appearance, (next: Partial<Appearance>) => void] {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => current,
  );
  useEffect(() => {
    applyAppearance(current);
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => emit();
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  const set = useCallback((n: Partial<Appearance>) => setAppearance(n), []);
  return [value, set];
}
