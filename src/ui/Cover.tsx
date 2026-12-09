import { useId, type CSSProperties, type ReactNode } from "react";
import type { GameHero } from "../data/types";
import { coverSpec, type CoverInput } from "../domain/cover";

const INK = "#2B2B2B";
const W = 100;
const H = 146;

interface Props extends CoverInput {
  width: number;
  /** Show the title and author on the cover (detail views). */
  labels?: boolean;
  /** A game's Converted art is shown in place of the generated cover when it has one. */
  type?: string;
  details?: { hero?: GameHero };
  /** False to always show the generated cover (the genre and tone preview). */
  art?: boolean;
  /** Fill the width of its cell (the Library grid) instead of a fixed width. */
  fluid?: boolean;
}

/** The art a game's cover shows: the hero's look (your own image, Shapes or Poster) when it has one, else Converted. */
export function gameCoverSvg(type: string | undefined, hero: GameHero | undefined): string | undefined {
  if (type !== "game" || !hero) return undefined;
  const chosen = { own: hero.own_svg, shapes: hero.shapes_svg, poster: hero.poster_svg }[hero.mode as "own" | "shapes" | "poster"];
  return chosen || hero.svg || undefined;
}

/** A generated cover, or a game's Converted art. Decorative: the title is always shown as text next to it. */
export function Cover({ width, labels = false, art = true, fluid = false, type, details, ...book }: Props) {
  const size: CSSProperties = fluid ? { width: "100%", aspectRatio: `${W} / ${H}` } : { width, height: Math.round(width * (H / W)) };
  const svg = art ? gameCoverSvg(type, details?.hero) : undefined;
  if (svg) return <ArtCover svg={svg} size={size} />;
  return <GeneratedCover size={size} width={width} labels={labels} {...book} />;
}

/** The Converted SVG, cropped to the cover's shape. Shown as an image, never run. */
function ArtCover({ svg, size }: { svg: string; size: CSSProperties }) {
  return (
    <div className="cover cover--art" aria-hidden="true" style={size}>
      <img src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} alt="" decoding="async" />
    </div>
  );
}

function GeneratedCover({ size, width, labels, ...book }: CoverInput & { size: CSSProperties; width: number; labels: boolean }) {
  const s = coverSpec(book);
  const uid = useId().replace(/:/g, "");

  let shape: ReactNode = null;
  switch (s.motif) {
    case "arch":
      shape = (
        <>
          <path d={`M20 ${H} V96 A30 30 0 0 1 80 96 V${H} Z`} fill={s.accent} stroke={INK} strokeWidth="1.5" />
          <circle cx="50" cy="104" r="12" fill={INK} />
        </>
      );
      break;
    case "sun":
      shape = (
        <>
          <circle cx="65" cy="66" r="23" fill={s.accent} stroke={INK} strokeWidth="1.5" />
          <rect x="0" y={H - 32} width={W} height="32" fill={INK} />
        </>
      );
      break;
    case "bars":
      shape = (
        <>
          {[0, 1, 2, 3].map((n) => (
            <rect key={n} x={8 + n * 4} y={64 + n * 19} width={70 - n * 14} height="11" rx="5" fill={n % 2 ? INK : s.accent} />
          ))}
        </>
      );
      break;
    case "split":
      shape = (
        <>
          <path d={`M${W} 52 V${H} H0 Z`} fill={s.accent} />
          <circle cx="25" cy="118" r="11" fill={INK} />
        </>
      );
      break;
    case "dots":
      shape = (
        <>
          <defs>
            <pattern id={`d${uid}`} width="16" height="16" patternUnits="userSpaceOnUse">
              <circle cx="8" cy="8" r="3.2" fill={INK} />
            </pattern>
          </defs>
          <rect x="0" y="56" width={W} height={H - 56} fill={s.accent} />
          <rect x="0" y="56" width={W} height={H - 56} fill={`url(#d${uid})`} />
        </>
      );
      break;
    case "ring":
      shape = (
        <>
          <circle cx="50" cy="76" r="32" fill={s.accent} stroke={INK} strokeWidth="1.5" />
          <circle cx="50" cy="76" r="16" fill={s.base} stroke={INK} strokeWidth="1.5" />
        </>
      );
      break;
  }

  let detail: ReactNode = null;
  switch (s.detail) {
    case "dark-edge":
      detail = <rect x={W - 7} y="0" width="7" height={H} fill={INK} />;
      break;
    case "inset-frame":
      detail = <rect x="4" y="4" width={W - 8} height={H - 8} rx="5" fill="none" stroke={INK} strokeWidth="1.5" opacity="0.55" />;
      break;
    case "hatching":
      detail = (
        <>
          <defs>
            <pattern id={`h${uid}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="1" height="7" fill={INK} />
            </pattern>
          </defs>
          <rect width={W} height={H} fill={`url(#h${uid})`} opacity="0.16" />
        </>
      );
      break;
    case "heavy-rule":
      detail = <rect x="0" y="52" width={W} height="3" fill={INK} />;
      break;
    case "soft-wash":
      detail = (
        <>
          <defs>
            <linearGradient id={`w${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0.45" />
              <stop offset="0.65" stopColor="#fff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width={W} height={H} fill={`url(#w${uid})`} />
        </>
      );
      break;
    case "small-dots":
      detail = (
        <>
          {[0, 1, 2].map((n) => (
            <circle key={n} cx={75 + n * 6} cy="52" r="1.8" fill={INK} />
          ))}
        </>
      );
      break;
  }

  return (
    <div
      className="cover"
      aria-hidden="true"
      style={{ ...size, filter: s.detail === "drained" ? "saturate(.4) brightness(.94)" : undefined }}
    >
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none">
        <rect width={W} height={H} fill={s.base} />
        <g transform={s.mirrored ? `translate(${W} 0) scale(-1 1)` : undefined}>{shape}</g>
        {detail}
      </svg>
      {labels && (
        <>
          <div className="cover__title" style={{ fontSize: Math.max(8, width * 0.115) }}>
            {book.title}
          </div>
          <div className="cover__author" style={{ fontSize: Math.max(5, width * 0.055) }}>
            {book.creator}
          </div>
        </>
      )}
    </div>
  );
}
