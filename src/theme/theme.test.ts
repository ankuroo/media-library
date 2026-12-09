import { describe, expect, it } from "vitest";
import { parseAppearance, resolveMode } from "./theme";

describe("theme", () => {
  it("resolves system to the phone's preference", () => {
    expect(resolveMode("system", true)).toBe("dark");
    expect(resolveMode("system", false)).toBe("light");
    expect(resolveMode("light", true)).toBe("light");
    expect(resolveMode("dark", false)).toBe("dark");
  });

  it("falls back to defaults for missing or bad stored values", () => {
    expect(parseAppearance(null)).toEqual({ theme: "system", dark_style: "slate" });
    expect(parseAppearance("not json")).toEqual({ theme: "system", dark_style: "slate" });
    expect(parseAppearance('{"theme":"neon","dark_style":"oled"}')).toEqual({ theme: "system", dark_style: "oled" });
  });
});
