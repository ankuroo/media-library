import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { addToQueue, deleteWithUndo, removeFromQueue, saveReflection, updateItem } from "../app/actions";
import { chooseGeneratedPalette, chooseOwnPalette, drawHeroStyle, paletteFromFile, readGameArt, setOwnImage, useArtUpgrade } from "../app/games";
import { useQueue, useReflections } from "../app/hooks";
import { useGameTheme } from "../app/useGameTheme";
import type { HeroMode, Item, Ownership, Platform, Store } from "../data/types";
import { shortDate } from "../domain/dates";
import { withGeneratedPalette } from "../domain/gameMatch";
import { addHours, formatHours, heroOf, STORE_LABEL, PLATFORM_LABEL, words } from "../domain/games";
import { generatedPalette } from "../domain/palette";
import { drop, finish, markUnread, setStarted, startReading } from "../domain/transitions";
import { Cover } from "../ui/Cover";
import { EarlierReflections } from "../ui/EarlierReflections";
import { FindGameSheet } from "../ui/FindGameSheet";
import { Icon } from "../ui/Icon";
import { ItemPills } from "../ui/ItemPills";
import { LookSheet } from "../ui/LookSheet";
import { PlatformPicker, StorePicker } from "../ui/PlatformPicker";
import { Rating } from "../ui/Rating";
import { steamAppId } from "../metadata/wikidata";
import { RawgCredit } from "../ui/RawgCredit";
import { ReflectionSheet, type ReflectionResult } from "../ui/ReflectionSheet";
import { Segmented } from "../ui/Segmented";
import { Sheet } from "../ui/Sheet";
import { StartedField } from "../ui/StartedField";
import { useToast } from "../ui/toast";
import { BackButton, TopBar } from "../ui/TopBar";
import { NoteField, sourceText } from "./BookDetailScreen";

type Panel = null | "finish" | "drop" | "genre" | "look" | "more" | "edit" | "confirm-delete" | "find" | "palette" | "hours";

const OWN_CHOICES: { value: Ownership; label: string }[] = [
  { value: "wishlist", label: "Wishlist" },
  { value: "owned", label: "Owned" },
  { value: "borrowed", label: "Borrowed" },
];

/** An SVG string as an image source: shown, never run. */
const svgSrc = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** The average colour of the top strip of an image, for the status bar above it. Undefined if the pixels cannot be read. */
function topColour(img: HTMLImageElement): string | undefined {
  try {
    const c = document.createElement("canvas");
    c.width = 24;
    c.height = 24;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    if (!ctx) return undefined;
    ctx.drawImage(img, 0, 0, 24, 24);
    const d = ctx.getImageData(0, 0, 24, 2).data;
    let r = 0, g = 0, b = 0;
    for (let i = 0; i < d.length; i += 4) [r, g, b] = [r + d[i], g + d[i + 1], b + d[i + 2]];
    const n = d.length / 4;
    return "#" + [r, g, b].map((v) => Math.round(v / n).toString(16).padStart(2, "0")).join("");
  } catch {
    return undefined;
  }
}

/** The hero at the top of the page, under the top bar. Falls back to Converted, then to the generated cover. */
/** The image a hero mode shows, if it has one yet. */
function heroImage(item: Item, mode: HeroMode, originalOk = true): string | undefined {
  const hero = heroOf(item);
  if (mode === "original") return originalOk ? item.details.image_url : undefined;
  if (mode === "own") return hero.own_svg && svgSrc(hero.own_svg);
  if (mode === "shapes") return hero.shapes_svg && svgSrc(hero.shapes_svg);
  if (mode === "poster") return hero.poster_svg && svgSrc(hero.poster_svg);
  return hero.svg && svgSrc(hero.svg);
}

function Hero({ item, mode, onTop }: { item: Item; mode: HeroMode; onTop: (colour: string | undefined) => void }) {
  const hero = heroOf(item);
  const [broken, setBroken] = useState(false);
  const src = heroImage(item, mode, !broken) ?? (hero.svg ? svgSrc(hero.svg) : undefined);
  return (
    <div className="game-hero" aria-hidden="true">
      {src ? (
        <img
          key={src}
          src={src}
          alt=""
          crossOrigin={src.startsWith("http") ? "anonymous" : undefined}
          onError={() => setBroken(true)}
          onLoad={(e) => onTop(topColour(e.currentTarget))}
          decoding="async"
        />
      ) : (
        <div className="game-hero__cover">
          <Cover width={104} labels {...item} />
        </div>
      )}
    </div>
  );
}

function Swatches({ item }: { item: Item }) {
  const p = item.details.palette ?? generatedPalette(item);
  return (
    <span className="swatches" aria-hidden="true">
      {[p.base, ...p.accents].map((c, i) => (
        <span key={i} className="swatch" style={{ background: c }} />
      ))}
    </span>
  );
}

/** Where the palette came from, in a few words. */
function paletteOrigin(item: Item): string {
  const p = item.details.palette;
  if (!p || p.generated) return "Generated from genre, tone and title";
  if (p.source_image_id === "own") return "From your own image";
  if (p.source_image_id === "file") return "From an image you chose";
  return "Base and three accents from the artwork";
}

/** Pick the image the colours come from, and tune the Converted look. */
function PaletteSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const toast = useToast();
  const hero = heroOf(item);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const p = item.details.palette;
  const sources = [item.details.image_url, ...(item.details.screenshots ?? [])].filter((s): s is string => !!s);
  const fromArt = p && !p.generated && p.source_image_id?.startsWith("https://") ? p.source_image_id : undefined;
  const online = navigator.onLine;
  const work = async (job: Promise<boolean>, done: string) => {
    setBusy(true);
    const ok = await job;
    setBusy(false);
    toast(ok ? done : "Could not read that image. The colours stay as they were.");
  };
  const run = (opts: Parameters<typeof readGameArt>[1], done: string) => work(readGameArt(item.id, opts), done);
  const onFile = (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (file) void work(paletteFromFile(item.id, file), "Colours taken from your image.");
  };
  return (
    <Sheet label="Palette" onClose={onClose}>
      <h2 className="h2">Palette</h2>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 12 }}>
        <Swatches item={item} />
        <span className="meta">{paletteOrigin(item)}</span>
      </div>

      <p className="label section-label">Take the colours from</p>
      {sources.length > 0 && !online && <p className="note">Needs a connection to read the artwork.</p>}
      {(sources.length > 0 || hero.own_palette) && (
        <div className="source-grid">
          {sources.map((s, i) => (
            <button
              key={s}
              type="button"
              className="source"
              aria-pressed={fromArt === s}
              aria-label={i === 0 ? "Main image" : `Screenshot ${i}`}
              disabled={busy || !online}
              onClick={() => void run({ source: s }, "Colours updated.")}
            >
              <img src={s} alt="" crossOrigin="anonymous" loading="lazy" />
              <span className="meta">{i === 0 ? "Main" : `Shot ${i}`}</span>
            </button>
          ))}
          {hero.own_palette && hero.own_svg && (
            <button
              type="button"
              className="source"
              aria-pressed={p?.source_image_id === "own"}
              aria-label="Your own image"
              disabled={busy}
              onClick={() => void chooseOwnPalette(item.id).then((ok) => toast(ok ? "Colours from your own image." : "Could not use your image."))}
            >
              <img src={svgSrc(hero.own_svg)} alt="" />
              <span className="meta">Yours</span>
            </button>
          )}
        </div>
      )}
      {sources.length === 0 && (
        <p className="note">No artwork yet. Look the game up to take colours from its art, or choose an image.</p>
      )}
      <div className="group" style={{ marginTop: 12 }}>
        {fromArt && (
          <button type="button" className="row" disabled={busy || !online} onClick={() => void run({ source: fromArt, fresh: true }, "Colours read again.")}>
            <span className="row__main">
              <span className="title" style={{ display: "block" }}>
                Recalculate colours
              </span>
              <span className="note">Reads the selected artwork again.</span>
            </span>
          </button>
        )}
        <button type="button" className="row" disabled={busy} onClick={() => fileRef.current?.click()}>
          <span className="row__main">
            <span className="title" style={{ display: "block" }}>
              Choose an image
            </span>
            <span className="note">A photo of the box or a screenshot. Only its colours are kept.</span>
          </span>
        </button>
        {p && !p.generated && (
          <button type="button" className="row" disabled={busy} onClick={() => void chooseGeneratedPalette(item.id).then(() => toast("Generated colours."))}>
            <span className="row__main title">Use generated colours</span>
          </button>
        )}
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />

      {busy && <p className="meta">Reading the image…</p>}
      <button type="button" className="btn btn--block" style={{ marginTop: 20 }} onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}

const HERO_MODES: { value: HeroMode; label: string }[] = [
  { value: "original", label: "Original" },
  { value: "converted", label: "Converted" },
  { value: "shapes", label: "Shapes" },
  { value: "poster", label: "Poster" },
  { value: "own", label: "Your own" },
];

/** Hero and palette: set once per game, so they live here and not on the page. The page behind updates as you choose. */
function GameLookSheet({
  item,
  status,
  onHero,
  onOwnImage,
  onPalette,
  onClose,
}: {
  item: Item;
  status?: string;
  onHero: (mode: HeroMode) => void;
  onOwnImage: () => void;
  onPalette: () => void;
  onClose: () => void;
}) {
  const toast = useToast();
  const hero = heroOf(item);
  const [busy, setBusy] = useState(false);
  const art = item.details.image_url;
  const needsArt = (m: HeroMode) => m === "original" || m === "shapes" || m === "poster";
  const retune = async (opts: Parameters<typeof readGameArt>[1]) => {
    setBusy(true);
    const ok = await readGameArt(item.id, opts);
    setBusy(false);
    toast(ok ? "Hero redrawn." : "Could not read the artwork. Try again when online.");
  };
  return (
    <Sheet label="Look" onClose={onClose}>
      <h2 className="h2">Look</h2>
      <p className="label section-label">Hero</p>
      <div className="look-heroes" role="radiogroup" aria-label="Hero">
        {HERO_MODES.map((o) => {
          // Shapes and Poster not drawn yet show the artwork they will be drawn from.
          const src = heroImage(item, o.value) ?? (needsArt(o.value) ? art : undefined);
          const off = needsArt(o.value) && !art;
          return (
            <button key={o.value} type="button" role="radio" className="look-hero" aria-checked={hero.mode === o.value} disabled={off} onClick={() => onHero(o.value)}>
              <span className="look-hero__img">
                {src ? <img src={src} alt="" crossOrigin={src.startsWith("http") ? "anonymous" : undefined} loading="lazy" /> : <Icon name="plus" size={18} />}
              </span>
              <span className="look-hero__name">{o.label}</span>
            </button>
          );
        })}
      </div>
      <p className="meta" style={{ marginTop: 8 }} aria-live="polite">
        {status ?? (art ? "Shapes and Poster are drawn the first time you pick them." : "Original, Shapes and Poster need the game's artwork. Look the game up to get it.")}
      </p>
      {hero.mode === "own" && hero.own_svg && (
        <button type="button" className="link" style={{ marginTop: 8 }} onClick={onOwnImage}>
          Choose another image
        </button>
      )}
      {art && hero.mode === "converted" && (
        <>
          <div className="row" style={{ padding: "6px 0", marginTop: 6 }}>
            <span className="row__main title">Colours</span>
            <Segmented
              label="Colours"
              value={String(hero.colours)}
              onChange={(v) => void retune({ colours: Number(v) })}
              options={[
                { value: "5", label: "5" },
                { value: "7", label: "7" },
                { value: "9", label: "9" },
              ]}
            />
          </div>
          <div className="row" style={{ padding: "6px 0" }}>
            <span className="row__main title">Detail</span>
            <Segmented
              label="Detail"
              value={String(hero.simplify)}
              onChange={(v) => void retune({ simplify: Number(v) })}
              options={[
                { value: "1", label: "More" },
                { value: "2", label: "Normal" },
                { value: "3", label: "Less" },
              ]}
            />
          </div>
          {busy && <p className="meta">Redrawing…</p>}
        </>
      )}

      <p className="label section-label">Palette</p>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Swatches item={item} />
        <span className="row__main" />
        <button type="button" className="link" onClick={onPalette}>
          Change
        </button>
      </div>
      <p className="meta" style={{ marginTop: 8 }}>
        {paletteOrigin(item)}
      </p>
      <button type="button" className="btn btn--block" style={{ marginTop: 20 }} onClick={onClose}>
        Done
      </button>
    </Sheet>
  );
}

function HoursSheet({ item, onClose }: { item: Item; onClose: () => void }) {
  const toast = useToast();
  const [custom, setCustom] = useState("");
  const log = async (h: number) => {
    const next = await updateItem(item.id, (i) => addHours(i, h));
    onClose();
    if (next?.details.hours_played) toast(`Logged. ${formatHours(next.details.hours_played)} in all.`);
  };
  const n = Number(custom.replace(",", "."));
  return (
    <Sheet label="Log hours" onClose={onClose}>
      <h2 className="h2">Log hours</h2>
      <p className="note" style={{ marginTop: 6 }}>
        Optional. Adds to the total{item.details.hours_played ? ` of ${formatHours(item.details.hours_played)}` : ""}.
      </p>
      <div className="chips chips--wrap" style={{ marginTop: 12 }}>
        {[0.5, 1, 2, 3].map((h) => (
          <button key={h} type="button" className="chip" onClick={() => void log(h)}>
            + {formatHours(h)}
          </button>
        ))}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (n > 0) void log(n);
        }}
        style={{ display: "flex", gap: 10, alignItems: "flex-end", marginTop: 6 }}
      >
        <label className="field" style={{ flex: 1 }}>
          <span className="label">Other</span>
          <input className="input mono" inputMode="decimal" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="Hours" />
        </label>
        <button type="submit" className="btn btn--primary" disabled={!(n > 0)}>
          Add
        </button>
      </form>
      {item.details.hours_played ? (
        <button
          type="button"
          className="link"
          style={{ marginTop: 14 }}
          onClick={() =>
            void updateItem(item.id, (i) => ({ ...i, details: { ...i.details, hours_played: undefined } })).then(() => {
              onClose();
              toast("Hours cleared.");
            })
          }
        >
          Clear the hours
        </button>
      ) : null}
    </Sheet>
  );
}

function EditGame({ item, onClose }: { item: Item; onClose: () => void }) {
  const [title, setTitle] = useState(item.title);
  const [developer, setDeveloper] = useState(item.creator);
  const [year, setYear] = useState(item.details.released ? String(item.details.released) : "");
  const [owned, setOwned] = useState<Platform[]>(item.details.owned_on ?? []);
  const [store, setStore] = useState<Store | undefined>(item.details.store);
  const save = async () => {
    const n = parseInt(year, 10);
    await updateItem(item.id, (i) =>
      withGeneratedPalette({
        ...i,
        title: title.trim(),
        creator: developer.trim(),
        details: { ...i.details, owned_on: owned.length ? owned : undefined, store, released: n > 1950 && n < 2100 ? n : undefined },
      }),
    );
    onClose();
  };
  return (
    <Sheet label="Edit details" onClose={onClose}>
      <h2 className="h2">Edit details</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) void save();
        }}
      >
        <label className="field">
          <span className="label">Title</span>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </label>
        <label className="field">
          <span className="label">Developer</span>
          <input className="input" value={developer} onChange={(e) => setDeveloper(e.target.value)} />
        </label>
        <label className="field">
          <span className="label">Year</span>
          <input className="input mono" inputMode="numeric" value={year} onChange={(e) => setYear(e.target.value)} />
        </label>
        <PlatformPicker label="You have it on" value={owned} onChange={setOwned} />
        <StorePicker value={store} onChange={setStore} />
        <button type="submit" className="btn btn--primary btn--block" style={{ marginTop: 18 }} disabled={!title.trim()}>
          Save
        </button>
      </form>
    </Sheet>
  );
}

/** A game's own page, themed from its artwork (spec 2.5): the one deliberately bold page. */
export function GameDetailScreen({ item }: { item: Item }) {
  const queue = useQueue();
  const reflections = useReflections(item.id);
  const toast = useToast();
  const nav = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [converting, setConverting] = useState(false);
  const [drawing, setDrawing] = useState<"shapes" | "poster" | null>(null);
  // The status bar takes the colour at the top of the hero, while the hero shows an image.
  const [heroTop, setHeroTop] = useState<string>();
  const heroHasImage = !!(heroOf(item).svg || heroOf(item).own_svg || item.details.image_url);
  useGameTheme(item.details.palette ?? generatedPalette(item), heroHasImage ? heroTop : undefined);
  useArtUpgrade(item);

  const w = words("game");
  const hero = heroOf(item);
  const status = item.status;
  const inQueue = queue?.some((q) => q.item_id === item.id) ?? false;
  const reflection = reflections?.at(-1);
  const undecided = item.ownership === "inbox" || item.ownership === "passed";
  const close = () => setPanel(null);
  const save = (change: (i: Item) => Item) => updateItem(item.id, change);
  const d = item.details;
  // Artwork from Steam (via the Wikidata backup) is credited while it is shown or its colours are used.
  const steamApp = steamAppId(d.image_url) ?? steamAppId(d.palette?.source_image_id);

  const setHero = (mode: HeroMode) => {
    if (mode === "own" && !hero.own_svg) {
      fileRef.current?.click();
      return;
    }
    void save((i) => ({ ...i, details: { ...i.details, hero: { ...heroOf(i), mode } } }));
    // Shapes and Poster are drawn the first time they are chosen, then kept.
    if ((mode === "shapes" && !hero.shapes_svg) || (mode === "poster" && !hero.poster_svg)) {
      setDrawing(mode);
      void drawHeroStyle(item.id, mode).then((ok) => {
        setDrawing(null);
        if (!ok) toast("Could not read the artwork. Try again when online.");
      });
    }
  };
  const onOwnFile = async (file: File | undefined) => {
    if (fileRef.current) fileRef.current.value = "";
    if (!file) return;
    setConverting(true);
    const ok = await setOwnImage(item.id, file);
    setConverting(false);
    if (!ok) return toast("That image could not be read.");
    toast("Your image is converted. It stays on this device.", [{ label: "Use its colours", run: () => void chooseOwnPalette(item.id) }]);
  };

  const onStart = async () => {
    await save((i) => startReading(i));
    await removeFromQueue(item.id);
    toast(w.started);
  };
  const onToggleQueue = async () => {
    if (inQueue) {
      await removeFromQueue(item.id);
      toast("Removed from the queue.", [{ label: "Undo", run: () => void addToQueue(item.id) }]);
    } else {
      await addToQueue(item.id);
      toast("Added to the queue.");
    }
  };
  const onReflect = (kind: "finished" | "dropped") => async (r: ReflectionResult) => {
    const before = item;
    await save((i) => setStarted(kind === "finished" ? finish(i, r.date, r.rating) : drop(i, r.rating), r.started));
    if (r.reflection) await saveReflection(item.id, r.reflection, before.status === kind ? reflection : undefined, kind);
    if (before.status !== kind) await removeFromQueue(item.id);
    close();
    toast(before.status === kind ? "Reflection saved." : kind === "finished" ? "Marked as finished." : "Marked as dropped.");
  };
  const onDelete = async () => {
    close();
    const undo = await deleteWithUndo(item.id);
    nav(-1);
    toast(`Deleted ${item.title}.`, [{ label: "Undo", run: () => void undo() }]);
  };

  let actions: React.ReactNode;
  if (undecided) {
    actions = (
      <>
        <button type="button" className="btn" onClick={() => void save((i) => ({ ...i, ownership: "passed" })).then(() => toast("Passed."))}>
          Pass
        </button>
        <button type="button" className="btn btn--primary" onClick={() => void save((i) => ({ ...i, ownership: "wishlist" })).then(() => toast("Kept. Moved to your wishlist."))}>
          Keep
        </button>
      </>
    );
  } else if (status === "unread" || status === "in_progress") {
    actions = (
      <>
        <button type="button" className="btn" onClick={onToggleQueue}>
          {inQueue ? "In queue" : "Add to queue"}
        </button>
        {status === "unread" ? (
          <button type="button" className="btn btn--primary" onClick={onStart}>
            {w.start}
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={() => setPanel("finish")}>
            <Icon name="check" size={18} /> Mark as finished
          </button>
        )}
      </>
    );
  } else {
    actions = (
      <>
        {status === "dropped" && (
          <button type="button" className="btn" onClick={onStart}>
            Start again
          </button>
        )}
        <button type="button" className="btn btn--primary" onClick={() => setPanel(status === "finished" ? "finish" : "drop")}>
          Edit reflection
        </button>
      </>
    );
  }

  const meta = [item.creator || w.creatorUnknown, item.started_at && `Started ${shortDate(item.started_at)}`, item.finished_at && `Finished ${shortDate(item.finished_at)}`].filter(Boolean);
  const facts = [
    d.released && `Released ${d.released}`,
    d.time_to_beat && `About ${formatHours(d.time_to_beat)} to beat (RAWG average)`,
    d.owned_on?.length && `You have it on ${d.owned_on.map((p) => PLATFORM_LABEL[p]).join(", ")}`,
    d.store && `Store: ${STORE_LABEL[d.store]}`,
    d.available_on?.length && `Also on ${d.available_on.join(", ")}`,
  ].filter(Boolean);

  return (
    <main className="screen screen--with-bar game-page">
      <TopBar
        left={<BackButton />}
        right={
          <button type="button" className="btn btn--icon" aria-label="More" onClick={() => setPanel("more")}>
            <Icon name="more" />
          </button>
        }
      />
      <Hero item={item} mode={hero.mode} onTop={setHeroTop} />

      <div className="game-head">
        <h1 className="h1" style={{ fontSize: 28, lineHeight: 1.12 }}>
          {item.title}
        </h1>
        <p className="meta" style={{ marginTop: 6 }}>
          {meta.join(" / ")}
        </p>
        <div style={{ marginTop: 10 }}>
          <ItemPills item={{ ...item, details: { ...d, owned_on: [], plays_on: [] } }} status={status} />
        </div>
      </div>

      {(item.match_status === "unverified" || item.match_status === "pending") && (
        <div className="notice" style={{ display: "flex", alignItems: "center", gap: 12, borderColor: "var(--hairline)" }}>
          <span className="row__main">Needs details: only the title is known.</span>
          <button type="button" className="btn btn--small" style={{ marginBottom: 3 }} onClick={() => setPanel("find")}>
            Find this game
          </button>
        </div>
      )}

      <div className="game-rows">
        <div className="game-row game-row--wrap">
          <span className="label">Plays on</span>
          <div className="chips chips--wrap" role="group" aria-label="Plays on">
            {(["steam_deck", "pc", "playstation", "switch"] as Platform[]).map((p) => {
              const on = d.plays_on?.includes(p) ?? false;
              return (
                <button
                  key={p}
                  type="button"
                  className="chip"
                  aria-pressed={on}
                  onClick={() =>
                    void save((i) => {
                      const cur = i.details.plays_on ?? [];
                      const next = cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p];
                      return { ...i, details: { ...i.details, plays_on: next.length ? next : undefined } };
                    })
                  }
                >
                  {p === "steam_deck" ? "Deck" : p === "playstation" ? "PS" : PLATFORM_LABEL[p]}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => void onOwnFile(e.target.files?.[0])} />

      {!undecided && (
        <div style={{ marginTop: 18, display: "flex", alignItems: "flex-end", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <p className="label" style={{ marginBottom: 8 }}>
              Your rating
            </p>
            <Rating value={item.rating} onChange={(rating) => void save((i) => ({ ...i, rating }))} />
          </div>
          <span className="mono">{d.hours_played ? formatHours(d.hours_played).toUpperCase() : ""}</span>
          <button type="button" className="btn btn--small" style={{ marginBottom: 3 }} onClick={() => setPanel("hours")}>
            + Log
          </button>
        </div>
      )}

      {status === "in_progress" && <StartedField item={item} />}

      {!undecided && (
        <>
          <p className="label section-label">Ownership</p>
          <div className="chips chips--wrap" role="radiogroup" aria-label="Ownership">
            {OWN_CHOICES.map((o) => (
              <button
                key={o.value}
                type="button"
                role="radio"
                className="chip"
                aria-checked={item.ownership === o.value}
                onClick={() => void save((i) => ({ ...i, ownership: o.value }))}
              >
                {o.label}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="card" style={{ marginTop: 18 }}>
        <p className="label" style={{ marginBottom: 6 }}>
          Your note
        </p>
        <NoteField key={item.id} item={item} />
        {reflection && (reflection.worked.length > 0 || reflection.didnt.length > 0) && (
          <div className="chips chips--wrap" style={{ marginTop: 8 }}>
            {reflection.worked.map((x) => (
              <span key={`w${x}`} className="chip chip--good chip--static">
                <span className="visually-hidden">Worked: </span>
                {x}
              </span>
            ))}
            {reflection.didnt.map((x) => (
              <span key={`d${x}`} className="chip chip--bad chip--static">
                <span className="visually-hidden">Did not work: </span>
                {x}
              </span>
            ))}
          </div>
        )}
        {reflection?.note && (
          <p className="note" style={{ marginTop: 8 }}>
            “{reflection.note}”
          </p>
        )}
      </div>

      {reflections && <EarlierReflections reflections={reflections} type="game" />}

      {(d.description || facts.length > 0) && (
        <details className="about">
          <summary className="label">About this game</summary>
          {d.description && (
            <p className="about__text" style={{ whiteSpace: "pre-line" }}>
              {d.description}
            </p>
          )}
          {facts.length > 0 && (
            <p className="meta" style={{ marginTop: 10 }}>
              {facts.join(" / ")}
            </p>
          )}
        </details>
      )}

      {(sourceText(item.source) || item.recommended_by) && (
        <p className="note" style={{ marginTop: 14 }}>
          {[sourceText(item.source), item.recommended_by && `recommended by ${item.recommended_by}`].filter(Boolean).join(", ")}
        </p>
      )}

      {(d.rawg_id !== undefined || d.wikidata_id || steamApp) && (
        <div style={{ marginTop: 18 }}>
          <RawgCredit rawg={d.rawg_id !== undefined} wikidata={!!d.wikidata_id} steamApp={steamApp} />
        </div>
      )}

      <div className="actionbar">{actions}</div>

      {panel === "finish" && <ReflectionSheet item={item} kind="finished" existing={item.status === "finished" ? reflection : undefined} onSave={onReflect("finished")} onClose={close} />}
      {panel === "drop" && <ReflectionSheet item={item} kind="dropped" existing={item.status === "dropped" ? reflection : undefined} onSave={onReflect("dropped")} onClose={close} />}
      {panel === "find" && <FindGameSheet item={item} onClose={close} />}
      {panel === "palette" && <PaletteSheet item={item} onClose={() => setPanel("look")} />}
      {panel === "look" && (
        <GameLookSheet
          item={item}
          status={converting ? "Converting your image…" : drawing ? `Drawing ${drawing === "shapes" ? "shapes" : "the poster"}… a few seconds` : undefined}
          onHero={setHero}
          onOwnImage={() => fileRef.current?.click()}
          onPalette={() => setPanel("palette")}
          onClose={close}
        />
      )}
      {panel === "hours" && <HoursSheet item={item} onClose={close} />}
      {panel === "edit" && <EditGame item={item} onClose={close} />}
      {panel === "genre" && <LookSheet item={item} onChange={(p) => void save((i) => withGeneratedPalette({ ...i, ...p }))} onClose={close} />}
      {panel === "more" && (
        <Sheet label="More" onClose={close}>
          <div className="group">
            <button type="button" className="row" onClick={() => setPanel("edit")}>
              <span className="row__main title">Edit details</span>
            </button>
            <button type="button" className="row" onClick={() => setPanel("look")}>
              <span className="row__main">
                <span className="title" style={{ display: "block" }}>
                  Look
                </span>
                <span className="note">Hero image and palette.</span>
              </span>
            </button>
            <button type="button" className="row" onClick={() => setPanel("genre")}>
              <span className="row__main title">Genre and tone</span>
            </button>
            <button type="button" className="row" onClick={() => setPanel("find")}>
              <span className="row__main title">Look up game details</span>
            </button>
            {status === "unread" && !undecided && (
              <button type="button" className="row" onClick={() => setPanel("finish")}>
                <span className="row__main">
                  <span className="title" style={{ display: "block" }}>
                    Mark as finished
                  </span>
                  <span className="note">Played it before? Set when you started and finished.</span>
                </span>
              </button>
            )}
            {(status === "in_progress" || status === "unread") && !undecided && (
              <button type="button" className="row" onClick={() => setPanel("drop")}>
                <span className="row__main title">Mark as dropped</span>
              </button>
            )}
            {(status === "finished" || status === "dropped" || status === "in_progress") && (
              <button
                type="button"
                className="row"
                onClick={() => {
                  close();
                  void save(markUnread).then(() => toast("Marked as unplayed. Dates cleared."));
                }}
              >
                <span className="row__main title">Mark as unplayed</span>
              </button>
            )}
            <button type="button" className="row" onClick={() => setPanel("confirm-delete")}>
              <span className="row__main title" style={{ color: "var(--danger-text)" }}>
                Delete
              </span>
            </button>
          </div>
        </Sheet>
      )}
      {panel === "confirm-delete" && (
        <Sheet label="Delete" onClose={close}>
          <h2 className="h2">Delete {item.title}?</h2>
          <p className="note" style={{ marginTop: 8 }}>
            Its rating, notes, hours and reflections go too. You can undo for a few seconds.
          </p>
          <div style={{ display: "flex", gap: 12, marginTop: 18 }}>
            <button type="button" className="btn" style={{ flex: 1 }} onClick={close}>
              Cancel
            </button>
            <button type="button" className="btn btn--danger" style={{ flex: 1 }} onClick={onDelete}>
              Delete
            </button>
          </div>
        </Sheet>
      )}
    </main>
  );
}
