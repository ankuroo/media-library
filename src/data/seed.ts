// Fifteen example books for development, from the prototype. Titles are real books
// from the owner's reading list; statuses, ratings and notes are illustrative.
// Every seeded item carries details.example = true and the "example" tag.
import type { ExportFile, Highlight, Item, QueueEntry, Reflection } from "./types";
import type { Repository } from "./repository";

type Spec = Partial<Item> & Pick<Item, "title" | "creator">;

export function buildExampleLibrary(now = new Date()): ExportFile {
  const iso = now.toISOString();
  const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
  const dateAgo = (n: number) => daysAgo(n).slice(0, 10);
  let n = 0;
  const id = () => `example-${String(++n).padStart(3, "0")}`;

  const items: Item[] = [];
  const reflections: Reflection[] = [];
  const highlights: Highlight[] = [];

  const add = (s: Spec, addedDaysAgo = 60): Item => {
    const it: Item = {
      id: id(),
      type: "book",
      ownership: "owned",
      status: "unread",
      match_status: "matched",
      source: "manual",
      form: "novel",
      ...s,
      tags: ["example", ...(s.tags ?? [])],
      details: { example: true, ...(s.details ?? {}) },
      added_at: daysAgo(addedDaysAgo),
      updated_at: iso,
    };
    items.push(it);
    return it;
  };
  const reflect = (it: Item, worked: string[], didnt: string[] = [], note?: string) =>
    reflections.push({ id: `${it.id}-r`, item_id: it.id, worked, didnt, note, created_at: iso });

  add({
    title: "Kafka on the Shore", creator: "Haruki Murakami", genre: "Literary", tone: "dreamlike",
    status: "in_progress", started_at: dateAgo(7), details: { pages: 505, pages_read: 313 },
    notes: "Dreamlike and oddly calm. The cats do more work than the plot.",
  });
  add({
    title: "There Is No Antimemetic Division", creator: "qntm", genre: "Sci-fi", tone: "tense",
    status: "in_progress", started_at: dateAgo(3), details: { pages: 352, pages_read: 106 },
  });
  const orwell = add({
    title: "1984", creator: "George Orwell", genre: "Sci-fi", tone: "bleak", status: "finished", rating: 5,
    started_at: "2026-09-02", finished_at: "2026-09-20", notes: "Still the template for dread.",
  });
  reflect(orwell, ["Ideas", "Ending"]);
  const wool = add({
    title: "Wool", creator: "Hugh Howey", genre: "Sci-fi", tone: "bleak", status: "finished", rating: 5,
    started_at: "2026-10-01", finished_at: "2026-10-14", details: { series: "Silo", position: 1 },
  });
  reflect(wool, ["Pacing", "Atmosphere"]);
  add({
    title: "Shift", creator: "Hugh Howey", genre: "Sci-fi", tone: "bleak", status: "finished", rating: 4,
    started_at: "2026-10-20", finished_at: "2026-11-08", details: { series: "Silo", position: 2 },
  });
  const dust = add({ title: "Dust", creator: "Hugh Howey", genre: "Sci-fi", tone: "tense", details: { series: "Silo", position: 3 } });
  const live = add({
    title: "We Used to Live Here", creator: "Marcus Kliewer", genre: "Horror", tone: "uneasy", status: "finished", rating: 4,
    started_at: "2026-08-10", finished_at: "2026-08-16",
  });
  reflect(live, ["Atmosphere"]);
  const care = add({ title: "The Caretaker", creator: "Marcus Kliewer", genre: "Horror", tone: "uneasy" });
  const kings = add({ title: "Kings of the Wyld", creator: "Nicholas Eames", genre: "Fantasy", tone: "playful", ownership: "wishlist" });

  const verne = add({
    title: "Jules Verne collection", creator: "Jules Verne", genre: "Adventure", tone: "epic",
    form: "collection", track_mode: "each_story",
  });
  const story = (parent: Item, title: string, extra: Partial<Item> = {}) =>
    add({ title, creator: parent.creator, parent_id: parent.id, form: "short_story", genre: parent.genre, tone: parent.tone, ...extra });
  story(verne, "Twenty Thousand Leagues Under the Sea", { form: "novel", status: "finished", rating: 5, finished_at: "2026-06-30" });
  story(verne, "Around the World in 80 Days", { form: "novel", status: "finished", rating: 4, finished_at: "2026-07-21" });
  const journey = story(verne, "Journey to the Centre of the Earth", { form: "novel" });

  const lovecraft = add({
    title: "H. P. Lovecraft collection", creator: "H. P. Lovecraft", genre: "Horror", tone: "gothic",
    form: "collection", track_mode: "each_story", contents_count: 20,
  });
  story(lovecraft, "The Call of Cthulhu", { status: "finished", rating: 5, finished_at: "2026-11-02" });
  story(lovecraft, "The Colour Out of Space", { status: "finished", rating: 4, finished_at: "2026-11-12" });
  story(lovecraft, "The Rats in the Walls", { status: "finished", rating: 4, finished_at: "2026-11-25" });
  story(lovecraft, "At the Mountains of Madness", { form: "novella" });
  story(lovecraft, "The Shadow over Innsmouth", { form: "novella" });
  story(lovecraft, "The Dunwich Horror");

  const norse = add({
    title: "Norse Mythology", creator: "Neil Gaiman", genre: "Fantasy", tone: "epic", form: "collection",
    track_mode: "one_book", status: "finished", rating: 5, started_at: "2026-05-01", finished_at: "2026-05-19",
    notes: "Retellings that read like campfire tales. Loki steals every chapter.",
  });
  highlights.push(
    { id: "example-h1", item_id: norse.id, title: "The Master Builder" },
    { id: "example-h2", item_id: norse.id, title: "Freya's Unusual Wedding" },
  );

  add({ title: "The Scarlet Papers", creator: "Matthew Richardson", genre: "Adventure", tone: "gothic", ownership: "inbox", source: "Newspaper list", recommended_by: "Sam" }, 41);
  add({ title: "Hooked", creator: "Asako Yuzuki", genre: "Thriller", tone: "tense", ownership: "inbox", source: "Podcast" }, 9);
  add({ title: "Our Wives Under the Sea", creator: "", genre: "Horror", tone: "dreamlike", ownership: "inbox", source: "Recommended", recommended_by: "Priya", match_status: "unverified", notes: "Said it is unsettling in the best way." }, 3);

  const queue: QueueEntry[] = [
    { item_id: dust.id, position: 0, reason: "Next in the series: you finished Shift last month." },
    { item_id: care.id, position: 1, reason: "Same author as We Used to Live Here, which you rated 4." },
    { item_id: kings.id, position: 2, reason: "Lighter fantasy after a run of heavy reads." },
    { item_id: journey.id, position: 3, reason: "In your Verne collection. You liked the other two." },
  ];

  return {
    app: "media-library-curator",
    format: 1,
    exported_at: iso,
    items,
    reflections,
    queue,
    highlights,
    pending_scans: [],
    reading_days: [],
    taste_profile: null,
    settings: null,
  };
}

/** Development only: fills an empty library with the examples. */
export async function seedIfEmpty(repo: Repository): Promise<boolean> {
  if ((await repo.listItems()).length > 0) return false;
  await repo.importAll(JSON.stringify(buildExampleLibrary()));
  return true;
}
