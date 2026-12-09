import { describe, expect, it } from "vitest";
import { contrast, deltaE, hexToLch, hexToRgb, luminance, rgbToHex, rgbToLab, type Lab } from "./colour";
import { adjustForContrast, generatedPalette, ON_ACCENT, pageColours, paletteFromClusters, softAccent, TEXT, type Scheme } from "./palette";

const lab = (hex: string): Lab => rgbToLab(hexToRgb(hex));
const SCHEMES: Scheme[] = ["light", "slate", "oled"];

// A small deterministic generator so the sweeps below are repeatable.
function colours(n: number, seed = 1): string[] {
  let s = seed;
  const next = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32);
  return Array.from({ length: n }, () => rgbToHex([next() * 255, next() * 255, next() * 255]));
}

describe("colour maths", () => {
  it("round-trips hex through Lab", () => {
    for (const hex of ["#ba0d17", "#fba304", "#040309", "#ffffff", "#000000"]) expect(rgbToHex(hexToRgb(hex))).toBe(hex);
    expect(lab("#ffffff")[0]).toBeCloseTo(100, 0);
    expect(lab("#000000")[0]).toBeCloseTo(0, 5);
  });
  it("matches WCAG contrast", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#777777", "#ffffff")).toBeCloseTo(4.48, 1);
    expect(contrast("#2b2b2b", "#2b2b2b")).toBe(1);
  });
});

describe("palette from the artwork", () => {
  it("takes the largest colour as the base and the most colourful as accents", () => {
    const p = paletteFromClusters(
      [
        { lab: lab("#ba0d17"), share: 0.6 }, // red sky
        { lab: lab("#fba304"), share: 0.14 }, // sun
        { lab: lab("#e35b16"), share: 0.02 },
        { lab: lab("#5d0f0f"), share: 0.03 },
        { lab: lab("#120c0c"), share: 0.2 }, // black silhouettes
      ],
      "https://media.rawg.io/rdr2.jpg",
    );
    expect(p.base).toBe("#ba0d17");
    expect(p.accents[0]).toBe("#fba304");
    expect(p.source_image_id).toBe("https://media.rawg.io/rdr2.jpg");
    expect(p.generated).toBeUndefined();
  });

  it("never picks two near-identical accents (the Hollow Knight case)", () => {
    const p = paletteFromClusters([
      { lab: lab("#040309"), share: 0.55 },
      { lab: lab("#201c47"), share: 0.2 },
      { lab: lab("#24204b"), share: 0.12 },
      { lab: lab("#3e3d66"), share: 0.08 },
      { lab: lab("#c195ac"), share: 0.05 },
    ]);
    const acc = p.accents.map(lab);
    for (let i = 0; i < 3; i++) {
      expect(deltaE(acc[i], lab(p.base))).toBeGreaterThan(20);
      for (let j = i + 1; j < 3; j++) expect(deltaE(acc[i], acc[j])).toBeGreaterThan(20);
    }
  });

  it("fills in accents when the art has almost one colour", () => {
    const p = paletteFromClusters([{ lab: lab("#336699"), share: 1 }]);
    expect(new Set([p.base, ...p.accents]).size).toBe(4);
  });

  it("is deterministic", () => {
    const c = [
      { lab: lab("#0b2e26"), share: 0.5 },
      { lab: lab("#690f0c"), share: 0.3 },
      { lab: lab("#849686"), share: 0.2 },
    ];
    expect(paletteFromClusters(c)).toEqual(paletteFromClusters(c));
  });
});

describe("generated fallback", () => {
  it("is the same every time, flagged as generated, and differs by title", () => {
    const a = generatedPalette({ title: "Outer Wilds", creator: "Mobius Digital", genre: "Adventure", tone: "Calm" });
    expect(a).toEqual(generatedPalette({ title: "Outer Wilds", creator: "Mobius Digital", genre: "Adventure", tone: "Calm" }));
    expect(a.generated).toBe(true);
    expect(a.accents).toHaveLength(3);
    expect(new Set(a.accents).size).toBe(3);
    const b = generatedPalette({ title: "Inside", creator: "Mobius Digital", genre: "Adventure", tone: "Calm" });
    expect(b).not.toEqual(a);
  });
  it("gives a dark tone a darker base", () => {
    const calm = generatedPalette({ title: "X", creator: "Y", tone: "Calm" });
    const dark = generatedPalette({ title: "X", creator: "Y", tone: "Dark" });
    expect(hexToLch(dark.base)[0]).toBeLessThan(hexToLch(calm.base)[0]);
  });
});

describe("contrast checking", () => {
  it("adjusts until the ratio passes", () => {
    const out = adjustForContrast("#3366cc", "#2b2b2b", 4.5, "lighter");
    expect(contrast(out, "#2b2b2b")).toBeGreaterThanOrEqual(4.5);
    expect(adjustForContrast("#f0f0f0", "#2b2b2b", 4.5, "lighter")).toBe("#f0f0f0"); // already fine
  });

  it("softens every accent into a readable pastel, keeping its hue", () => {
    for (const hex of colours(300)) {
      const soft = softAccent(hex);
      expect(contrast(soft, ON_ACCENT)).toBeGreaterThanOrEqual(6);
      const [, C] = hexToLch(soft);
      expect(C).toBeLessThanOrEqual(40); // never neon
    }
    const [, , hue] = hexToLch(softAccent("#d01020"));
    expect(Math.abs(hue - hexToLch("#d01020")[2])).toBeLessThan(15);
  });

  it("keeps fixed text readable on every theme's surfaces, for any base", () => {
    for (const base of colours(200, 7))
      for (const s of SCHEMES) {
        const c = pageColours({ base, accents: ["#ff0000", "#00ff00", "#0000ff"] }, s);
        for (const bg of [c.canvas, c.tile, c.surface]) {
          expect(contrast(TEXT[s].ink, bg)).toBeGreaterThanOrEqual(7);
          expect(contrast(TEXT[s].muted, bg)).toBeGreaterThanOrEqual(4.5);
        }
      }
  });

  it("treats the same palette differently in each theme", () => {
    const p = { base: "#ba0d17", accents: ["#fba304", "#e35b16", "#5d0f0f"] as [string, string, string] };
    const light = pageColours(p, "light");
    const slate = pageColours(p, "slate");
    const oled = pageColours(p, "oled");
    expect(luminance(light.canvas)).toBeGreaterThan(0.7); // pale tint
    expect(luminance(slate.canvas)).toBeLessThan(0.03); // deep tint
    expect(luminance(oled.canvas)).toBeLessThan(0.002); // near black, so battery savings hold
    expect(hexToLch(light.canvas)[2]).toBeCloseTo(hexToLch(p.base)[2], -1); // same hue family
    expect(light.accents).toEqual(slate.accents); // accents carry dark text in every theme
  });
});
