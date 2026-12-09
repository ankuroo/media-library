# Phase 3a: games

Status: approved 9 December 2026, with the suggested answers (see Decisions). Built 9 December 2026 and checked in a browser with RAWG search mocked (no key in the build environment). Still to do: a real RAWG key in Settings and the manual check on the Pixel (task 13).

Goal: games become the second media type. They share the same data layer, statuses and Library, and each game's own page is themed from its artwork.

Sources:
- Spec 2.5: section 10 ("Games (second type)" and "Game pages themed by the game"), section 11 (phase 3a) and the build-time checks on page 13.
- Design 2.5: screen 7 (Library: games), screen 8 (game detail), Games: palettes, Games: hero image, Add a game, and the Settings row "Game data (RAWG)".

## Already in place
- `MediaType` already reserves `"game"`. Items already have a free-form `details` object, a pending-match flow for offline adds, generated covers, JSON export and import, and the Library filter sheet.
- `media.rawg.io` sends `access-control-allow-origin: *`. The browser can draw RAWG images to a canvas and read the pixels, so no Cloudflare function is needed.

## Tasks

1. **Game fields.**
   - Statuses are stored as today. The labels change by type: Unplayed, Playing, Finished, Dropped. Ownership is unchanged.
   - `creator` holds the developer.
   - `details` holds:
     - `rawg_id`;
     - `owned_on` and `plays_on` (lists of platforms);
     - `store`;
     - `hours_played` (optional);
     - `time_to_beat`;
     - `palette`;
     - `hero`.
   - Platforms are `playstation`, `pc`, `steam_deck` and `switch`, shown as chips. A game can be on several, and PC and Steam Deck are separate chips. Labels as in decision 2.
   - Hours played are optional and shown only when entered.
   - Subscriptions (PS Plus, Game Pass) are not tracked.
   - Validation and `docs/DATA-MODEL.md` are updated to match.

2. **Books/Games switcher.**
   - Books and Games switch under the Library title, as in design screen 7. The choice is kept in the URL.
   - The header line for games reads "9 GAMES / 4 UNPLAYED / 2 WISHLIST".
   - The chips are All, Playing, Unplayed and Platform.
   - A game row shows its platform chip instead of a progress bar.
   - The sections are "PLAYING NOW" and "OWNED, STILL TO PLAY".
   - Search covers title, developer and tag.
   - The Inbox card counts both types and adds "N is a game".
   - Queue and Taste show all types for now. A per-type switch on those screens is not in this phase.

3. **Platform filter.**
   - The Platform chip opens the filter sheet with PlayStation, PC, Steam Deck and Switch.
   - The filter matches a game owned on or played on that platform (decision 3).
   - It is held in the URL like the other filters and shown as a removable chip.

4. **RAWG adapter.**
   - A metadata adapter beside Open Library and Google Books: search by title, then fetch details.
   - Details are developer, release year, platforms, genres and tags, average playtime (as time to beat), the main image and screenshots.
   - The key is pasted once in Settings and kept on the device (decision 1). `VITE_RAWG_KEY` is used only in local development.
   - With no key, game search is hidden and quick capture and manual entry still work.
   - The credit "Game data from RAWG" links to rawg.io. It shows on the Add sheet, on every game page and on the Library when Games is shown. RAWG's terms ask for "an active hyperlink from every page where the data of RAWG is used".

5. **Add a game.**
   - The Add sheet gets a Book/Game toggle.
   - Game has Search, Quick and Manual. There is no Scan for games.
   - Search results show the title, the developer and year, and RAWG's platform list.
   - Choosing a result shows "You have it on" (platform chips), "Store" (Steam, PlayStation, eShop, Other) and "Add to" (Inbox, Wishlist, Owned).
   - From Search, "Add to" defaults to Owned. From Quick, it defaults to the Inbox, as for books.
   - Offline, the title is saved at once with a generated palette. It is matched to RAWG when online, using the same pending-lookup path as books, and then the palette and hero are upgraded.

6. **Palette.**
   - Derived once, when a game is matched, from the same pass as the hero, and stored as `details.palette`: `{ base, accents: [a1, a2, a3], source_image_id }`.
   - The base is the largest colour region. The accents are the most colourful regions, kept clearly apart.
   - The experiment showed two near-identical dark accents on Hollow Knight, so the accents need a minimum distance and a minimum lightness.
   - The palette never changes on its own. "Palette, Change" lets you pick another RAWG screenshot or reset.

7. **Theming the game page.**
   - Only the game page is themed. Lists, the Library and Settings keep the app's colours.
   - The base tints the page, outlines and surfaces.
   - The accents replace peach, blue and green on buttons, pills, chips, ratings and progress.
   - Text neutrals stay fixed.
   - Accents are lightened into a soft range, checked in code for contrast against the text colour, and adjusted until they pass.
   - Each theme treats the palette differently: a pale tint in light, a deep tint in dark, and a near-black tint on true black, so battery savings hold.

8. **Generated fallback.**
   - With no artwork, or if the pixels cannot be read, a palette and hero are generated from the game's genre, tone and title, the same way book covers are.
   - Deterministic, so the same game always looks the same.
   - Needs the game genre and tone lists (decision 5).

9. **Hero image.**
   - Three options per game: Original, Converted (the default) and Your own. The choice is stored in `details.hero.mode`.
   - **Converted:**
     - The pipeline from `scripts/hero-experiment.mjs`, run on the device in a Web Worker when the game is matched.
     - The result is stored as an SVG in `details.hero.svg`, with `colours` (default 7) and `detail` settings adjustable per game.
     - In the experiment it came to 10 to 29 KB at a 480 px working width.
   - **Original:**
     - The RAWG image, cached on the device on first view so the page works offline, with a way to clear the cache.
     - Offered, with the RAWG credit (decision 7).
   - **Your own:**
     - An image picked from the device and converted the same way.
     - The image stays on the device and is never uploaded.
   - The bottom of the hero fades into the page.
   - Games with no artwork show the generated cover.
   - The source is RAWG's main image by default (decision 6).

10. **Game detail page.**
    - Design screen 8 in all three themes:
      - the hero;
      - title and developer, and "Started" date;
      - status pills;
      - the Hero switch;
      - "Plays on" chips;
      - Palette with Change;
      - your rating;
      - hours with "+ Log";
      - reflection and notes in Lora;
      - the RAWG credit.
    - Status changes, reading-day recording (playing days count the same way), reflections and the queue work as for books.

11. **Export and import.**
    - Game items, `details.palette` and the Converted SVG are included in exports.
    - The cached Original and Your own images are not included, because they are device-only. On import, a game whose hero was Your own falls back to Converted. A game set to Original refetches it when next viewed online.
    - The export version is bumped. Older files still import.
    - Settings keeps the export reminder.

12. **Settings.**
    - The row "Game data (RAWG)" takes the key and shows "KEY SAVED / FREE TIER".
    - A button clears cached Original images.

13. **Tests and check.**
    - Unit tests for:
      - palette derivation (base choice, accent spacing and lightness, determinism);
      - contrast checking (ratio maths, adjustment until it passes, all three theme treatments);
      - the generated fallback;
      - the data layer: game items and details validation, platform filter, switcher counts, offline add then match, and an export and import round trip with palette and hero.
    - Browser check at 412 px in light, slate and true black on the three test games.
    - A manual check on the Pixel:
      - add a game online and offline;
      - see the offline game upgrade when back online;
      - switch the hero options;
      - check the page in airplane mode.

## Added 9 December 2026: Wikidata backup and palette choices
Asked for after RAWG sign-up kept failing. IGDB stays for later (it needs a Cloudflare function).
- **Wikidata backup.** When RAWG cannot be used (no key, key refused, RAWG down), game search uses Wikidata's query service. It needs no key, answers browser calls, and its data is CC0. One query returns the title, developer, year, platforms, genres and a Commons image when there is one, which is rare. Results say they are from Wikidata and why. Offline, neither is tried. A game matched on Wikidata keeps `wikidata_id`; looking it up on RAWG later brings RAWG's facts and art and keeps your entries. Credits read "Game data from RAWG and Wikidata". More, "Look up on RAWG" is now "Look up game details".
- **Palette choices.** Palette, Change can recalculate from the selected artwork, take the colours from your own hero image ("Yours"), take them from any image you choose (only the colours are kept), or go back to generated colours. Retuning the hero keeps a palette you chose. After you add your own hero image, a toast offers its colours.
- **Steam artwork (approved 9 December 2026).** Wikidata usually records a game's Steam app id (P1733). Steam's images sit at fixed addresses and send `access-control-allow-origin: *`, so they are read on the device with no key and no server step. A Wikidata match uses Steam's wide key art (`library_hero.jpg`) for the hero and palette, with the store header and the portrait cover as the other sources in Palette. Steam art wins over a Commons image. It is treated like RAWG art: Converted and the palette are made on the device, Original is shown with "Artwork from Steam" linked to the game's Steam page, and images are cached on the device only. Only games sold on Steam get art; Switch and PlayStation exclusives wait for IGDB.
- Steam terms, as read: there is no key and the Steam Web API is not used, only the public image addresses, which neither the Web API terms nor the Steam Subscriber Agreement address. The Web API terms allow showing Steam data "to end users for their personal use" with links to Valve. The images belong to each game's publisher, as with RAWG.
- **Art to the top, art on covers (asked for 9 December 2026).** The hero now runs to the top of the screen, under the back, Online and ⋯ buttons. Android's status bar takes the average colour of the hero's top strip. A game's cover in Library, Queue and Inbox rows shows its Converted art (your own image's, if the hero uses it), cropped to the cover's shape. The generated cover stays for games with no art and in the Genre and tone preview.
- **Shapes and Poster heroes (approved 9 December 2026).** Two more hero options, after the shapes experiment (`docs/experiments/shapes/`):
  - **Shapes:** about 300 rectangles in free colours.
  - **Poster:** about 50 mixed shapes (circles, rectangles, triangles, semicircles, stars) in free colours, with a deep search per shape.

  How they work:
  - Each is drawn in the worker the first time it is chosen ("Drawing… a few seconds"), then stored as a small SVG in `hero.shapes_svg` or `hero.poster_svg`. Shapes is about 20 KB, Poster about 4 KB.
  - Both are drawn from the same image as Converted (`hero.art_source`). A new source image redraws the one in use, and the other is drawn again when next chosen.
  - Wide art is cropped to its centre (at most 1.6:1) so every shape lands in what the hero shows.
  - The game's cover in rows follows the chosen look.
  - The hero choices are now wrapping chips, since five don't fit in one segmented row.
  - Drawn in Chromium here in 1 to 2.5 s. Not yet timed on the Pixel.
- **Auto-match and game answers (approved 9 December 2026).**
  - Quick-added games are matched by themselves when the app opens and when the connection comes back, the same way pending book scans resolve. A game is filled in only when exactly one result has the title as typed (ignoring case, punctuation and a leading "The"), and no other game in the library is already that match. Anything unclear keeps "Needs details" for you to pick, and isn't searched again until the app restarts. A toast says "Details found". Your notes, platforms and ownership stay.
  - Games have their own reflection answers. What worked: Gameplay, Story, World, Art, Music, Challenge. What didn't: Gameplay, Story, Pacing, Difficulty, Length, Ending. A saved answer that isn't on the current list still shows when you edit.
- Checked in a browser with Wikidata answers recorded live, because Wikimedia rate-limits this build machine's headless browser.

## Done when
You can add a game by search, quick capture or manual entry, online or offline. It appears in the Games side of the Library and can be filtered by platform. Its page is themed from its own artwork with a Converted hero, and everything survives export and import and works offline.

## Not in this phase
- Share-to-app for store links (later).
- IGDB.
- Films and TV (phase 3b).
- Per-type Queue and Taste views.
- Time-to-beat estimates beyond RAWG's average playtime.
- Steam import (an idea).

## Decisions (approved 9 December 2026)
1. The RAWG key is pasted in Settings and kept on the device. `VITE_RAWG_KEY` is for local development only and is not set in Cloudflare.
2. Platform labels: "PlayStation", "PC", "Steam Deck" and "Switch" in sheets and filters; "PS" and "Deck" on compact row chips.
3. Both "You have it on" (`owned_on`) and "Plays on" (`plays_on`) are kept. "Plays on" starts as a copy and can be changed. The Platform filter matches either.
4. One optional store per game: Steam, PlayStation, eShop or Other.
5. Starting game genres: Action, Adventure, RPG, Strategy, Platformer, Shooter, Puzzle, Simulation, Sports and Racing, Roguelike, Horror, Cosy. Starting tones: Bright, Dark, Calm, Tense.
6. The hero starts from RAWG's main image; a screenshot is one tap away in Palette, Change.
7. Original is offered, shown with the RAWG credit and cached on the device only.

The "Streak N" label on the Taste screen stays as it is (no change requested).

## Open questions (as asked)
1. **Where the RAWG key lives.** You asked for the key to come from the environment. Spec 2.5 and the design keep it on the device, with a Settings row "KEY SAVED / FREE TIER".
   - An environment key (`VITE_RAWG_KEY` set in Cloudflare) is built into the public JavaScript bundle, so anyone can read it from the site. The free tier is 20,000 requests a month.
   - **Suggested: device key, as in the spec.** Paste the key once in Settings; it stays in IndexedDB like the AI key. `VITE_RAWG_KEY` is used only for local development and is not set in Cloudflare.
   - Or: the environment key in Cloudflare, accepting that it is public. The Settings row then reads "FROM BUILD".
2. **Platform labels.** The spec says PlayStation and Steam Deck. The design chips say PS5 and Deck.
   - **Suggested: "PlayStation", "PC", "Steam Deck" and "Switch" in sheets and filters; "PS" and "Deck" on compact row chips.** The stored values are the same either way.
   - Or: the design's "PS5" everywhere.
3. **Owned on and plays on.** The spec stores both. The Add sheet asks "You have it on" and the detail page shows "Plays on".
   - **Suggested: keep both. "Plays on" starts as a copy of "You have it on" and can be changed on the game page. The Platform filter matches either.**
   - Or: one list only.
4. **Store.**
   - **Suggested: one optional store per game (Steam, PlayStation, eShop, Other).**
   - Or: several.
5. **Game genre and tone lists** for generated covers and fallback palettes. These are needed before task 8.
   - **Suggested starting genres:** Action, Adventure, RPG, Strategy, Platformer, Shooter, Puzzle, Simulation, Sports and Racing, Roguelike, Horror, Cosy.
   - **Suggested starting tones:** Bright, Dark, Calm, Tense.
   - Or: write them together with the full book list (also still open).
6. **Which RAWG image the hero starts from.** The spec prefers screenshots to box art. In the experiment, the main key art converted far better: RDR2's silhouettes and the Hollow Knight mask were clear, while busy screenshots turned into blobs.
   - **Suggested: start from RAWG's main image, with a screenshot one tap away in Palette, Change.**
   - Or: a screenshot first, as in the spec.
7. **Whether to offer Original.** RAWG's terms say it does not own the images, require a credit link, and are silent on caching and on deriving colours or shapes. This is your decision; see the terms summary given with this draft.
   - **Suggested: offer Original, shown with the RAWG credit and cached on the device only.**
   - Or: hide Original and keep Converted and Your own.
