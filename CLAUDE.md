# Media Library Curator: instructions for Claude Code

Read `README.md`, then the two PDFs in `docs/`. The spec and design are approved and are the source of truth. If this file and a PDF disagree, stop and ask.

## What this is
A single-user personal media library (books first, then games, then films and TV) that replaces a chat-based book curator. It tracks books, backlog, wishlist and an Inbox of maybes, and uses the owner's own AI key for reflection and recommendations. The schema is generic so games (next), then films and TV, share the same data layer.

## Stack (decided)
- React + Vite + TypeScript, with a PWA plugin. Installable, Android first, offline shell.
- Phases 1 to 5 are local-first: data in IndexedDB (use Dexie or `idb`) behind a data-layer interface. No backend.
- Phase 6 adds Supabase (Postgres, Google sign-in, row-level security) as a second adapter, with a one-time upload of local data. Do not build Supabase code before phase 6.
- Hosting: Cloudflare Pages at library.jotunnheim.cloud. The repo connects to Pages; every push to main deploys.
- Metadata: Open Library first, Google Books as fallback, behind an adapter interface. Games use RAWG (browser key, credit required; IGDB later needs a server step). TMDB for films and TV later.
- ISBN scanning: native `BarcodeDetector` on Chrome Android, a fallback library, then manual entry. Needs HTTPS.
- AI: the user's own API key, stored on the device, provider-agnostic (Gemini free tier first). Calls go straight from the browser. Runs only when the user taps an action, never in the background. Include a paste-into-chat fallback.

## Architecture rules
1. All data access goes through one `Repository` interface (see `docs/DATA-MODEL.md`). Screens never touch IndexedDB or Supabase directly.
2. Ownership (inbox, wishlist, owned, borrowed, passed) and reading status (unread, in_progress, finished, dropped) are separate fields.
3. Collections: a container (the book you own) holds contents (the works inside). Ownership lives on the container. Progress is derived, never stored. Two modes: each_story and one_book.
4. Writes while offline are never lost. Pending ISBN scans and unverified titles resolve when online.
5. Marking a book finished records `finished_at` (and `started_at` where known). A yearly Wrapped summary is a later idea that depends on these.
6. JSON export and import ship in phase 1. Local-only data is lost if the browser data is cleared, so remind the user to export.
7. Never commit secrets. API keys live on the device or in environment variables, never in the repo.

## Design rules (see the Design PDF and `prototype/index.html`)
- Quiet, professional, rounded. The reference app informs the feel; this app is quieter and more muted than it.
- Everything is a design token. Light, Dark (slate) and Dark (true black, OLED) are token sets, not separate designs. Theme: Light, System or Dark; dark style: Slate or True black.
- Tokens: light canvas #F5F2EE, surface #FCFBF9, ink #2B2B2B, hairline #DDD6CB. Slate canvas gap #181B20, tile #20242B, surface #2E2E2E, text #F1F4FA. OLED canvas #000000, surface #141414, text #EEF1F6, hairline #2A2A2A. Pastels, same in every theme: peach #EBC39B, blue #9AB3D1, green #A9C8A4, lavender #CBBBD9, coral #D68989.
- Meaning by colour: wishlist lavender, owned blue, in progress peach, finished green, dropped coral. Never colour alone: always a label or icon.
- Type: a serif (Lora) for titles and the user's notes, a monospace (JetBrains Mono) for labels, dates and numbers. Long text is never monospace.
- Outlines and the 3 to 4px tactile lower edge on cards and key buttons only.
- Five tabs: Library, Queue, (raised Scan button), Taste, Settings. The Inbox is a pinned card on the Library.
- Book covers are generated, never fetched: genre picks a motif, tone adds one detail, author picks the colour family, title picks the accent and mirrors the shape. Deterministic. The motifs in the prototype are placeholders; the full genre list and final motifs come later.
- AVOID: faux-vintage textures, neon, glows, heavy shadows, game-style badges, streak pressure, cute copy.

## Games (spec 2.2 to 2.8, phase 3a, before films and TV)
- Same data layer and status values; labels change (Unplayed, Playing). Platforms: PlayStation, PC, Steam Deck, Switch. Hours played optional; subscriptions not tracked. One Library with a Books/Games switcher. No barcode scanning.
- Each game detail page is themed from the game's artwork: base plus three accents, extracted once and stored in `details.palette`. Accents lightened and contrast-checked; text neutrals stay fixed; light, dark and true-black treatments differ. Generated fallback when no art.
- Game hero image, five options per game: Original, Converted (default), Shapes, Poster, Your own, chosen in the Look sheet (opened from the game page menu, together with the palette). Converted = edge-preserving smooth, about 5 to 7 flat colours, speckle removed, regions traced as simplified polygons, stored as a small SVG. Shapes (about 300 rectangles) and Poster (about 50 mixed shapes) are drawn on first choice and stored. The hero runs to the top of the screen and fades into the page; game covers in rows show the hero art. Book covers stay generated.
- Check at build time: RAWG image terms (whether Original may be shown and cached), whether pixels can be read on the device or a Cloudflare function is needed, and tune the Converted look on real artwork.

## Library layout (spec 2.6 to 2.9)
- The Library header is kept short: the Books/Games switch carries the counts, search is a button beside the title, the Inbox card is one slim row.
- List or Grid, chosen with buttons beside the title and remembered separately for Books and Games. No Settings row for it. Grid is three covers across with a title and a status label under each (never colour alone), a thin progress bar on anything in progress and a tally on collections. The Reading now card appears in List only.
- The reading calendar has no streak.
- With films and TV the switch has four segments: Books, Games, Films, TV, each with its count.

## Films and TV (spec 2.9, phase 3c, after games)
- Same data layer. Labels: films Unwatched and Watched; shows Unwatched, Watching, Caught up and Watched. Ownership means you hold a copy; streaming is never ownership. Subscriptions are not tracked.
- Source: TMDB, key pasted once in Settings and kept on the device, like RAWG. TMDB's credit and the not-endorsed line are shown on the Add sheet and every film and show page. Film and TV are searched separately. A Wikidata backup only if getting a key proves difficult.
- Film and show pages are themed from TMDB art exactly as game pages are: same palette rules, the five hero looks, the Look sheet and the generated fallback. Rows and the grid show hero art cropped to a poster shape.
- Details: tmdb id, year, runtime, seasons and episode counts, `watch_on` (Netflix, Prime Video, Disney+, Apple TV+, Plex, disc, cinema). The finished date is the date watched. A read-only "streaming in your country" line (TMDB watch providers, credited to JustWatch) is shown online and never stored.
- A show is a container like a collection: seasons and episodes are its contents, progress is derived and never stored. Episodes are fetched when a season is first opened and kept on the device. Specials hidden by default. Up next is the first unwatched aired episode, with one tap to mark it. Hold an episode to mark everything up to it. Mark season watched. Caught up means every aired episode watched while the show runs; Watched only when it has ended and all are watched.
- Film and TV Library filters: Unwatched, Watched, Watch on; Watching, Up next, Unwatched, Watch on. Films suit a grid, TV a list.
- Check at build time: TMDB's terms for caching and for images (including palette and shape extraction), whether its image host allows reading pixels in the browser, and rate limits for long shows.

## Working agreements
- Work phase by phase from `docs/PHASE-1.md`. Small commits with clear messages. Run the app and check it in a browser before saying a task is done.
- Test the data layer and the collection and derived-progress logic with unit tests.
- Keep the prototype's behaviour as the reference for interactions. Rebuild it properly; do not copy its code wholesale.
- Do not add features beyond the spec. Put new ideas in `docs/IDEAS.md`.
- When something in the spec is unclear or blocked, ask rather than guess.

## Open items (resolve during the build)
- Full genre list and final cover motifs (examples only so far).
- Whether the chosen AI provider accepts browser calls (Gemini should).
- How biometric unlock is built in phase 6 (Google sign-in plus a device biometric check; Supabase has no passkey login of its own).
- Real statuses and ratings for the owner's 15 seed books, needed at import.
