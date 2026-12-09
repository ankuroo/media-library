// A game's page colours (spec 2.5, "Game pages themed by the game"). A palette is a base and
// three accents, read once from the artwork and stored. How the page uses them is worked out
// here: accents softened and contrast-checked, and a different tint for each theme. Text
// colours never change.
import type { GamePalette } from "../data/types";
import { contrast, deltaE, hexToLch, labToLch, labToRgb, lchToHex, lchToLab, rgbToHex, type Lab, type Lch } from "./colour";
import { COVER_PALETTE, coverSpec, crc32, type CoverInput } from "./cover";

export interface Cluster {
  lab: Lab;
  /** Share of the image, 0..1. */
  share: number;
}

/** Text on an accent: the same dark ink as on the app's pastels, in every theme. */
export const ON_ACCENT = "#2b2b2b";
/** Fixed text neutrals per theme (from tokens.css): ink and muted. */
export const TEXT = {
  light: { ink: "#2b2b2b", muted: "#6b655e" },
  slate: { ink: "#f1f4fa", muted: "#9ba2ae" },
  oled: { ink: "#eef1f6", muted: "#8e95a1" },
} as const;
export type Scheme = keyof typeof TEXT;

const MIN_APART = 20; // ΔE between accents, and from the base
const chroma = (c: Cluster) => Math.hypot(c.lab[1], c.lab[2]);

/**
 * Base: the colour covering most of the image. Accents: the most colourful of the rest,
 * weighted by area, kept clearly apart from the base and from each other. Near-black and
 * near-white clusters only count when nothing else is left. When the art has too few
 * distinct colours, the missing accents are made from the strongest one by turning its hue.
 */
/** source_image_id of generated colours you chose over the artwork's. */
export const CHOSEN = "chosen";

export function paletteFromClusters(clusters: Cluster[], sourceImageId?: string): GamePalette {
  const sorted = [...clusters].filter((c) => c.share > 0).sort((a, b) => b.share - a.share);
  if (!sorted.length) throw new Error("no colours");
  const base = sorted[0];
  const ranked = sorted
    .slice(1)
    .filter((c) => c.share > 0.01)
    .sort((a, b) => score(b) - score(a));
  const accents: Lab[] = [];
  const apart = (lab: Lab) => deltaE(lab, base.lab) > MIN_APART && accents.every((a) => deltaE(a, lab) > MIN_APART);
  for (const c of ranked) if (accents.length < 3 && apart(c.lab)) accents.push(c.lab);
  // Fill: turn the hue of the strongest colour so the page still has three distinct accents.
  const seed = labToLch(accents[0] ?? ranked[0]?.lab ?? base.lab);
  for (let turn = 1; accents.length < 3 && turn < 12; turn++) {
    const lch: Lch = [Math.min(80, Math.max(45, seed[0])), Math.max(30, seed[1]), (seed[2] + turn * 47) % 360];
    const lab = lchToLab(lch);
    if (apart(lab)) accents.push(lab);
  }
  const hex = (l: Lab) => rgbToHex(labToRgb(l));
  return {
    base: hex(base.lab),
    accents: [hex(accents[0]), hex(accents[1]), hex(accents[2])],
    ...(sourceImageId ? { source_image_id: sourceImageId } : {}),
  };
}

function score(c: Cluster): number {
  const L = c.lab[0];
  const extreme = L < 12 || L > 94 ? 0.25 : 1; // near-black and near-white make poor accents
  return (chroma(c) + 4) * Math.sqrt(c.share) * extreme;
}


/**
 * A palette for a game with no artwork, or whose colours cannot be read: made from genre,
 * tone and title the same way book covers are, so it never changes. Replaced when the game
 * is matched and its art is read.
 */
export function generatedPalette(input: CoverInput): GamePalette {
  const spec = coverSpec(input);
  const rest = COVER_PALETTE.filter((c) => c !== spec.base && c !== spec.accent);
  const h = crc32((input.title ?? "").trim().toLowerCase());
  const third = [rest[h % rest.length], rest[(h + 1) % rest.length]];
  const dark = /^(dark|tense|bleak|gothic)$/i.test(input.tone ?? "");
  const [L, C, hue] = hexToLch(spec.base);
  return {
    base: lchToHex([dark ? L - 35 : L, C, hue]),
    accents: [spec.accent, third[0], third[1]],
    generated: true,
  };
}

/** Raises or lowers lightness, keeping hue, until the contrast with `against` reaches `min`. */
export function adjustForContrast(hex: string, against: string, min: number, direction: "lighter" | "darker"): string {
  const [L0, C0, h] = hexToLch(hex);
  let L = L0;
  let C = C0;
  let out = hex;
  for (let i = 0; i < 100 && contrast(out, against) < min; i++) {
    L = direction === "lighter" ? Math.min(100, L + 1) : Math.max(0, L - 1);
    C = Math.max(0, C - 0.4); // ease off colour as it moves, so it does not clip
    out = lchToHex([L, C, h]);
  }
  return out;
}

/**
 * An accent as the page uses it: lightened into the same soft range as the app's pastels,
 * colour capped so it never turns neon, then checked against the dark text it carries.
 */
export function softAccent(hex: string): string {
  const [L, C, h] = hexToLch(hex);
  const soft = lchToHex([Math.min(86, Math.max(74, L)), Math.min(C, 38), h]);
  return adjustForContrast(soft, ON_ACCENT, 6, "lighter");
}

/** One tint of the base hue, with chroma capped. */
const tint = (base: string, L: number, maxC: number) => {
  const [, C, h] = hexToLch(base);
  return lchToHex([L, Math.min(C, maxC), h]);
};

/** Each theme's surfaces: a pale tint in light, a deep tint in dark, a near-black tint on true black. */
const SURFACES: Record<Scheme, { canvas: [number, number]; tile: [number, number]; surface: [number, number]; hairline: [number, number]; track: [number, number] }> = {
  light: { canvas: [94.5, 9], tile: [91.5, 10], surface: [98.5, 4], hairline: [85, 12], track: [88, 10] },
  slate: { canvas: [10, 9], tile: [14, 10], surface: [19, 10], hairline: [28, 10], track: [28, 10] },
  oled: { canvas: [1.2, 3], tile: [4, 4], surface: [8.5, 6], hairline: [17, 6], track: [17, 6] },
};

export interface PageColours {
  canvas: string;
  tile: string;
  surface: string;
  hairline: string;
  track: string;
  accents: [string, string, string];
}

/**
 * The colours one theme gives a palette. Surfaces are then checked against the fixed text
 * colours (ink at 7:1, muted at 4.5:1) and moved towards white or black until they pass.
 */
export function pageColours(p: GamePalette, scheme: Scheme): PageColours {
  const s = SURFACES[scheme];
  const { ink, muted } = TEXT[scheme];
  const dir = scheme === "light" ? "lighter" : "darker";
  const fit = (hex: string) => adjustForContrast(adjustForContrast(hex, ink, 7, dir), muted, 4.5, dir);
  const accents = p.accents.map(softAccent) as PageColours["accents"];
  return {
    canvas: fit(tint(p.base, ...s.canvas)),
    tile: fit(tint(p.base, ...s.tile)),
    surface: fit(tint(p.base, ...s.surface)),
    hairline: tint(p.base, ...s.hairline),
    track: tint(p.base, ...s.track),
    accents,
  };
}

/** CSS variables for a themed game page; they override the app's tokens while the page is open. */
export function pageVars(p: GamePalette, scheme: Scheme): Record<string, string> {
  const c = pageColours(p, scheme);
  return {
    "--canvas": c.canvas,
    "--grid-tile": c.tile,
    "--surface": c.surface,
    "--hairline": c.hairline,
    "--track": c.track,
    "--peach": c.accents[0],
    "--blue": c.accents[1],
    "--green": c.accents[2],
  };
}
