# Phase 3c: films and TV

Status: draft, 9 December 2026. Nothing is built yet. The open questions below need answers first, and so do the TMDB terms findings in `docs/experiments/tmdb/README.md`: caching, derivatives and AI use.

Goal: films and TV shows become the third and fourth media types. They use the same data layer, statuses, Library, export and Inbox. Film and show pages are themed from TMDB art the same way game pages are. A show is a container of seasons and episodes, and its progress is derived from them.

Sources:
- Spec 2.9, section 10:
  - "Films and TV (third and fourth types)";
  - "TV: shows, seasons and episodes";
  - "Not decided yet";
  - section 11, build order, phase 3c.
- Design 2.9:
  - Films and TV: Library, page 19;
  - Film detail, page 20;
  - TV: shows, seasons and episodes, page 21;
  - Add a film or show, page 22.
- CLAUDE.md, "Films and TV".

## Already in place
- `MediaType` already reserves `"film"` and `"tv"`. Items have a free-form `details` object, pending matches for offline adds, generated covers, JSON export and import, and the filter sheet.
- **Collections** (`parent_id`, `track_mode`, `contents_count`) give containers with derived progress, tallies and per-content ratings. Shows reuse them.
- **From games:**
  - the per-type words (`words()`) and the Library switcher;
  - the platform-style chips and filter;
  - the palette module, the hero worker (Converted, Shapes, Poster, Your own) and the Look sheet;
  - the themed page (`useGameTheme`), art covers in rows and the grid, `useArtUpgrade` for offline adds, auto-match on reconnect, and the per-type reflection answer lists.
- **Library layout from 3b:** the switch with counts, the List or Grid choice per type, the grid with labels and progress bars, the search button, and the slim Inbox row.
- `reading_days` already records a day for reading and playing.
- **TMDB checks** (see `docs/experiments/tmdb/README.md`):
  - `image.tmdb.org` sends `access-control-allow-origin: *` and the browser can read its pixels, so no Cloudflare function is needed;
  - the API accepts browser calls with `Authorization: Bearer`.

## Tasks

1. **Film and show fields.**
   - Status values are stored as today. Labels:
     - films: Unwatched, Watched (and Dropped);
     - shows: Unwatched, Watching, Caught up, Watched (and Dropped).
   - Caught up is derived (task 7) and never stored.
   - Ownership is unchanged and means you hold a copy (disc or digital). Streaming is never ownership.
   - `creator` holds the director (films) or the show's creator.
   - `details` holds:
     - `tmdb_id`;
     - `year`;
     - `runtime` in minutes (films);
     - `seasons_count` and `episodes_count` (shows);
     - `show_status`: running, ended or unknown (shows);
     - `watch_on` (a list; see decision 2);
     - `palette` and `hero` (the same shape as games);
     - `poster_url` and `backdrop_url`.
   - **Seasons:** each season is a content item (`type: "tv"`, `parent_id` = the show, `details.season_number`) with its own rating. Its `details.episodes` is the list fetched from TMDB: number, name, air date and runtime, plus `watched_at` for each episode you tick.
   - The finished date is the date watched.
   - Validation, `docs/DATA-MODEL.md` and the export format are updated: format 3 adds films and shows. Format 1 and 2 files still import.

2. **TMDB adapter and key.**
   - `src/metadata/tmdb.ts` sits behind the same adapter shape as RAWG:
     - search movie and search TV, separately;
     - film details (director from the crew, runtime);
     - show details (creators, seasons with episode counts, status);
     - season details (episodes), fetched lazily;
     - watch providers.
   - Errors are typed for no key, bad key, rate limited (429, back off and retry once) and offline.
   - Recorded live fixtures for tests.
   - The key is the TMDB "API Read Access Token", pasted once in Settings and kept on the device. It is never exported.
   - `VITE_TMDB_KEY` is for local development only and is not set in Cloudflare.
   - The Workbox image cache covers `image.tmdb.org`, within the TMDB cache limit (decision 6).
   - **Credit:**
     - the TMDB logo (an approved file, unmodified) and "This product uses the TMDB API but is not endorsed or certified by TMDB.";
     - on the Add sheet when Film or TV is chosen, and on every film and show page;
     - also in an About or Credits row in Settings, as TMDB's FAQ asks.

3. **Search and the Add sheet.**
   - The type row reads Book, Game, Film and TV. Search, Quick and Manual work for Film and TV.
   - Search results show the title, director or creator, year and a Film or TV pill, with a small poster.
   - **Choices under the results:**
     - Watch on: chips;
     - Add to: Inbox, Watchlist or Owned (decision 3);
     - Already seen it?: Not yet, or Yes, on a date. The date picker sets `finished_at`. For a show it marks every aired episode watched up to that date.
   - **Offline:** Quick and Manual save at once with a generated palette (`match_status: "unverified"`). The titles are matched when back online, as games are now (auto-match on reconnect, exact title only), and the palette and hero upgrade once art is read.
   - Duplicate check by `tmdb_id`, then by title and year.

4. **Library: four segments and filters.**
   - The switch reads Books, Games, Films and TV, each with its count, in one track at 412 px.
   - The List or Grid choice is kept per type. Films default to Grid and TV to List (decision 4).
   - **Film chips:** All, Unwatched, Watched, Watch on (opens the filter sheet at Watch on).
   - **TV chips:** All, Watching, Up next (shows with an aired, unwatched next episode), Unwatched, Watch on.
   - **Sections:**
     - films: "Watched" and "Not yet watched";
     - TV: "Watching now", a card with a progress bar and "13 of 16 / Next S2 E6", then "Everything else".
   - The Inbox row says how many maybes are films or shows, for example "5 maybes to review / 2 films".
   - Search covers title, director or creator, and tag.
   - Rows and the grid show the hero art cropped to a poster shape. Generated covers are used where there is no art.

5. **Film page, themed from TMDB art.**
   - The same page structure as games, sharing the code rather than copying it:
     - hero to the top;
     - the palette theme;
     - the Look sheet with the five hero looks and the palette choices;
     - the generated fallback.
   - The hero starts from the backdrop. The poster is one tap away in Palette, Change.
   - **Under the title:** director / year / runtime (/ "Watched 12 Nov" when watched).
   - **Pills:** ownership and status.
   - **Rows:**
     - Watch on chips;
     - the streaming line (task 9);
     - Your rating and Runtime;
     - Your note with the reflection chips.
   - **Primary action:** "Mark as watched" asks for the date watched (today by default). Once watched it becomes "Watch again", which reopens the date. Rewatches are not logged separately; see IDEAS.
   - **More menu:** Edit details, Look, Genre and tone, Look up film details, Mark as dropped, Mark as unwatched, Delete.

6. **Show page and seasons.**
   - The show page uses the same themed hero and Look sheet.
   - **Under the title:** creator / N seasons / N episodes.
   - **Pills:** ownership, the derived status and Watch on.
   - **Up next card:** the episode's name, "S2 E6 / 47 min", and a Watched button that marks it in one tap.
   - **Then:**
     - the progress bar and "13 of 16 watched";
     - the seasons list, each with its own bar and "5 of 8 watched", and a tick when complete;
     - Your rating ("Rate a season from its page").
   - **Season page:**
     - title "Season 2", with "Show / 5 of 8 watched" and a bar;
     - episodes with a check each, and the next one highlighted;
     - the season rating;
     - a "Mark season watched" button.
   - **Episode ticks:**
     - Tap an episode to toggle it.
     - Hold an episode to mark everything up to it, asking for a start date as for books.
     - "Hold an episode to mark everything up to it" is shown under the list.
   - **Lazy fetch:**
     - Adding a show stores the show and its season and episode counts only.
     - A season's episode list is fetched from TMDB the first time it is opened, then kept on the device.
     - Offline, an unopened season shows its count and "Episodes load when you are online".
   - Specials (season 0) are hidden (decision 7).
   - Marking any episode records a watching day in `reading_days`.

7. **Derived show states** (pure functions in `src/domain/shows.ts`, never stored):
   - **Aired:** an episode with an air date on or before today. No air date means not aired.
   - **Unwatched:** nothing watched.
   - **Watching:** anything watched, and not Caught up or Watched.
   - **Caught up:** every aired episode watched while the show is running (or its status is unknown). The stored status stays `in_progress`.
   - **Watched:** the show has ended and every episode is watched (open question 4). The stored status becomes `finished`, with `finished_at` the date of the last tick.
   - **A new episode:** an episode airing after Caught up moves the show back to Watching (open question 5). Known only once that season is fetched again.
   - **Up next:** the first unwatched, aired episode in season and episode order, skipping specials.
   - **The Watched rule** also runs when the show's details are refreshed, so a show that ends while you are caught up becomes Watched.

8. **Queue.**
   - A show can be queued as a whole or by its next episode.
   - A next-episode entry is stored as the show's `item_id` plus `next_episode: true`, so it always means "whatever is next". It is shown as "Night Ledger, S2 E6".
   - When the show is Watched, the entry leaves the queue, as finished books do.
   - Films queue like books.

9. **Streaming line.**
   - While online, a film or show page fetches TMDB watch providers for your country and shows one read-only line: "Streaming in the UK: Prime Video, Apple TV+ / JustWatch". "JustWatch" is credited, and the line links to TMDB's watch page.
   - It is never stored, exported or cached beyond the page.
   - Offline, or with nothing found, the line is hidden.
   - Country: decision 8.

10. **Reflections and Taste.**
    - Films and shows get their own "worked" and "didn't work" lists (decision 9).
    - Taste treats a show as one item. Season ratings are shown on the show and are not averaged into it.

11. **Settings, export and import.**
    - **Settings rows:**
      - "Film and TV data (TMDB)", with the key (saved or not, change, remove) and a Test button;
      - the streaming country (decision 8);
      - an About or Credits row with the TMDB logo and line.
    - **Export:** items, seasons, episode ticks and dates, palettes, hero SVGs and Watch on.
    - The TMDB key and Your own hero images are left out, as for games.
    - Import validates the whole file first, as now.

12. **Tests and check.** See below.

## Tests and check

**Unit tests:**
- validation of film, show and season fields, and of the format 3 round trip with format 1 and 2 imports;
- the TMDB adapter against recorded fixtures (search, details, season and providers);
- the error types and the 429 back-off;
- the derived show states:
  - Unwatched, Watching, Caught up and Watched;
  - unaired and undated episodes, and specials ignored;
  - a new episode after Caught up;
  - a running show versus an ended one;
- Up next, hold-to-mark-up-to and Mark season watched;
- the Already seen it? date applied to a show;
- the queue next-episode entry and its label;
- the four-segment counts and the Film and TV filters;
- the per-type default view (Films Grid, TV List) and that the stored choice wins.

**Browser check at 412 px**, in light, slate and true black. TMDB is served from recorded fixtures with `page.route`, and the art from TMDB's image host if allowed (decision 6), else stand-ins.
- The Library on all four segments, in List and Grid, with the filters.
- Add a film and a show by search, and offline by Quick, then matched on reconnect.
- The film page: not watched, then watched; the Look sheet.
- The show page, a season, hold-to-mark, Mark season watched, and Caught up.
- The queue next-episode entry, the streaming line, the credits, and an export and import round trip.

## Done when
- Films and shows can be added (search, quick, manual, offline), shown in the Library under four segments with their filters, and opened on themed pages.
- Shows track episodes with derived progress, Up next, Caught up and Watched.
- The queue, the reflections, export and import cover both types.
- The TMDB credit and the JustWatch credit appear where the Spec says.
- Unit tests pass, and the browser check is done in all three themes.
- The manual check on the Pixel (yours) is done.

## Not in this phase
- Rewatch logging (parked in IDEAS).
- Subscriptions and the services you pay for.
- Streaming deep links, and storing provider data.
- Cast and crew pages.
- Trailers.
- Sharing the TMDB key across devices (phase 6).
- A Wikidata backup for films and TV, unless getting a key proves difficult.
- AI features for films and TV (phase 4, and see the TMDB AI clause).
- Share-to-app for TMDB or IMDb links.
- Notifications for new episodes.

## Decisions (suggested; please confirm)
1. **Key.** The TMDB read access token is pasted in Settings and kept on the device. `VITE_TMDB_KEY` is for local development only.
2. **Watch on.** The list is Netflix, Prime Video, Disney+, Apple TV+, Plex, Disc and Cinema, as in the Spec and Design, stored as `netflix`, `prime`, `disney`, `apple`, `plex`, `disc` and `cinema`. See open question 2 for additions.
3. **"Watchlist".** For films and TV, the wishlist ownership is labelled "Watchlist", as in the Design's Add sheet and grid. The stored value stays `wishlist`.
4. **Default views.** Films default to Grid and TV to List, as the Spec says each "suits". Your stored choice still wins, per type.
5. **Hero source.** The hero and palette start from the backdrop, with the poster one tap away (Spec). The grid and rows crop the hero art to a poster shape (Spec).
6. **Caching.** Images are cached on the device by the service worker. Stored TMDB details (title, year, runtime, episode lists) are refreshed when a page is opened online and more than 6 months old, to respect the 6-month cache limit. The palette and hero SVGs depend on your answer on derivatives; see the experiment.
7. **Specials.** They stay hidden, with no switch in this phase. See open question 3.
8. **Streaming country.** It follows the phone's region (`navigator.language`, for example en-GB → GB), with a Settings row to change it.
9. **Reflection lists.** Worked: Story, Acting, Characters, Look, Music, Pacing. Didn't: Story, Pacing, Length, Ending, Acting, Tone. These are the same for films and shows.

## Open questions (with a suggested answer)
1. **Where the film and TV genre and tone lists come from.** They're needed for generated covers and fallback palettes.
   - Suggested: start from TMDB's own genre names, merged into a short list of 12, written with the others as the Spec says: Drama, Comedy, Thriller, Crime, Science fiction, Fantasy, Horror, Romance, Documentary, Animation, Action and Adventure, Family.
   - Tones: Bright, Dark, Calm, Tense, the same as games.
   - Genre is set from TMDB's genres when matched, and can be changed in Genre and tone.
2. **The exact Watch on list.**
   - Suggested: the seven in decision 2, plus "Other" for anything else (for example a library service or a TV channel), so nothing is forced into a wrong choice.
   - No country-specific services, and no merging with the JustWatch line.
3. **Whether specials stay hidden.**
   - Suggested: hidden everywhere. They never count towards progress, Up next, Caught up or Watched.
   - A small "Specials" row at the end of the seasons list opens them if TMDB has any; ticks there are kept but never counted.
4. **A show that has ended but has unaired or unknown episodes.**
   - Suggested: only aired episodes count. An ended show is Watched once every aired episode is watched; episodes with no air date or a future one are ignored.
   - If TMDB later adds a dated episode, the show moves back to Watching.
5. **What happens to a Caught up show when a new episode airs.**
   - Suggested: it reads Watching again, as the Spec says, with Up next showing the new episode. It moves to the top of "Watching now" only if it was started most recently.
   - The app checks only when a page or the Library is opened online and that season is due a refresh (at most once a day per running show). There's no background check and no notification.
6. **TMDB terms.** Your decision, from the experiment:
   - **(a) Derivatives:** whether to make palettes and Converted, Shapes and Poster heroes from TMDB images. The terms forbid "derivatives of … TMDB Content".
     - Suggested if you want to stay strictly inside the terms: show Original only, with generated palettes.
     - Otherwise the Spec's plan stands.
   - **(b) Caching:** whether to apply the 6-month refresh to stored details, palettes and heroes.
   - **(c) AI use:** the AI clause and phase 4. Suggested: leave films and shows out of AI calls unless you decide otherwise.
