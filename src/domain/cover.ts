// Generated covers: a pure, deterministic function of (title, author, genre, tone).
// Genre picks the motif, tone adds one detail, author picks the colour family,
// title picks the accent and mirrors the shape. Motifs are placeholders until the
// full genre list and final artwork are designed.

export type Motif = "arch" | "sun" | "bars" | "split" | "dots" | "ring";
export type ToneDetail = "dark-edge" | "inset-frame" | "hatching" | "heavy-rule" | "soft-wash" | "drained" | "small-dots" | "none";

export interface CoverInput {
  title: string;
  creator: string;
  genre?: string;
  tone?: string;
}

export interface CoverSpec {
  motif: Motif;
  base: string; // background, from the author
  accent: string; // shape colour, from the title
  mirrored: boolean;
  detail: ToneDetail;
}

/** The five pastels, identical in every theme. */
export const COVER_PALETTE = ["#EBC39B", "#9AB3D1", "#A9C8A4", "#CBBBD9", "#D68989"] as const;

/** Example genres and their motifs (previsualisation, not a locked list). */
export const GENRE_MOTIFS: Record<string, Motif> = {
  horror: "arch",
  fantasy: "sun",
  "sci-fi": "bars",
  literary: "ring",
  adventure: "split",
  thriller: "dots",
  // Games (phase 3a starting list; placeholders like the book motifs)
  action: "split",
  rpg: "ring",
  strategy: "bars",
  platformer: "bars",
  shooter: "dots",
  puzzle: "ring",
  simulation: "bars",
  "sports and racing": "split",
  roguelike: "arch",
  cosy: "sun",
};
export const EXAMPLE_GENRES = ["Horror", "Fantasy", "Sci-fi", "Literary", "Adventure", "Thriller"];

export const TONE_DETAILS: Record<string, ToneDetail> = {
  gothic: "dark-edge",
  uneasy: "inset-frame",
  tense: "hatching",
  epic: "heavy-rule",
  dreamlike: "soft-wash",
  bleak: "drained",
  playful: "small-dots",
  // Games
  bright: "small-dots",
  dark: "dark-edge",
  calm: "soft-wash",
};
export const EXAMPLE_TONES = ["gothic", "uneasy", "tense", "epic", "dreamlike", "bleak", "playful"];

const MOTIFS: Motif[] = ["arch", "sun", "bars", "split", "dots", "ring"];

let table: number[] | undefined;
/** CRC-32 of a string's UTF-16 code units: a stable, well-spread hash. */
export function crc32(s: string): number {
  if (!table) {
    table = [];
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (let i = 0; i < s.length; i++) crc = table[(crc ^ s.charCodeAt(i)) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

const norm = (s: string | undefined) => (s ?? "").trim().toLowerCase().replace(/\s+/g, " ");

export function coverSpec({ title, creator, genre, tone }: CoverInput): CoverSpec {
  const ha = crc32(norm(creator) || "unknown");
  const ht = crc32(norm(title));
  const i = ha % 5;
  const j = (i + 1 + (ht % 4)) % 5; // always differs from the base
  return {
    motif: GENRE_MOTIFS[norm(genre)] ?? MOTIFS[ht % MOTIFS.length],
    base: COVER_PALETTE[i],
    accent: COVER_PALETTE[j],
    mirrored: ht % 2 === 1,
    detail: TONE_DETAILS[norm(tone)] ?? "none",
  };
}
