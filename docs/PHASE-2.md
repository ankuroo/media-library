# Phase 2: catalogue lookup, ISBN scanning and share (DRAFT)

Status: draft for the owner's approval. Not started.

Goal: adding a book takes seconds. Search Open Library (Google Books as fallback), scan an ISBN with the phone camera, send a link or title from another app through the Android share sheet, and match the quick captures from phase 1. Nothing that works offline today stops working offline.

Source: spec sections 2, 4 (Add book), 5 (offline), 6 (Adding books), 12 (risks), and design screens 5, 6, 7 and the States page.

## Tasks

1. **Metadata adapter.** A `MetadataSource` interface (search by text, look up by ISBN, fetch a work's details) with an Open Library adapter first and a Google Books adapter as fallback. It returns plain results: title, author, description, subjects, page count, publisher, ISBN, series where known, and the catalogue's ids. No cover images (covers stay generated). Built so TMDB or IGDB can be added later without changing the screens. Unit tests run against recorded sample responses, never the live services.
2. **Lookup rules.** Try Open Library; if it errors, times out (about 8 seconds) or finds nothing, try Google Books. Searches wait until typing pauses, and calls are spaced out to respect Open Library's rate limits. Results are cached for the session. Failures show the design's notice: "Could not reach the book lookup. Will retry when online."
3. **Search in the Add sheet.** A Search tab next to Quick and Manual. Title and author search, results as rows (title, author, first published year, page count), pick one, choose Inbox, Wishlist or Owned, save. Matched books get `match_status: matched`, and metadata fills in title, author, description, subjects, pages and publisher. When the search is for the right work but the wrong edition, the ISBN and page count can be edited after saving.
4. **Find this book.** "Find book" in the Inbox, and a new "Find this book" on any book marked Needs details, open the same search, pre-filled with the title and author. Picking a result fills in the missing details and marks the book matched. Nothing already typed by the owner (notes, source, recommended by, rating) is overwritten.
5. **Duplicates.** When a search result or scan matches a book already in the library, including a passed one (same ISBN or catalogue id, or the same title and author), the app says so and offers to merge into the existing entry instead of adding a second one.
6. **ISBN scanning.** A Scan tab, first in the Add sheet and opened by the raised button. Uses Chrome's built-in barcode reader on Android. On browsers without one, a fallback scanner library (open question 2). Manual ISBN entry is always on the same screen. The camera starts only on that tab and stops when leaving it. A scan looks the ISBN up, then shows the result with Wishlist and Mark as owned (design screen 5). Scanning needs HTTPS: test on the deployed site.
7. **Pending scans and offline.** Offline, a scan is saved at once as a pending scan (ISBN only) and listed in the quiet strip under the scanner, drawn dashed. When the app is open and online again (on start and on the browser's online event, not in the background), pending scans are looked up and promoted to full items. Quick captures with Needs details are not matched automatically, because a title alone can match the wrong book; they wait for Find this book. A scan that finds nothing stays pending with "No match: add details by hand".
8. **A collection after a scan.** If a looked-up book looks like a collection (catalogue form or subjects say so, the title says "collection", "stories", "omnibus" or "complete", or the edition lists contents), the app asks once how to track it (each story or one book) and offers to add the contents found now or later (design screen 6). Contents from the catalogue are always editable.
9. **Share to app.** The installed app appears in the Android share sheet (a share target in the manifest). A shared link or text opens Quick capture pre-filled (title from the text, link kept in Note or URL, source "Shared link") and defaulting to the Inbox. Works offline because it is a quick capture.
10. **Check.** Unit tests for both adapters, the fallback order, duplicate detection, collection detection and pending-scan promotion. A manual check on the Pixel on the deployed site: scan a real book, search, Find this book on an Inbox item, scan in airplane mode and watch it resolve when back online, and share a link from Chrome into the app.

## Done when
On the Pixel, the owner can scan a book's barcode and save it in a few seconds, search for a book by title, match an Inbox maybe to the right book, scan offline and see it fill in later, and share a link from another app into the Inbox.

## Not in this phase
AI (Reflect, Recommend, Suggest looks), Taste screen and reading calendar, markdown export, Supabase and sign-in. Paste a link to add a book is a later idea in the spec, not v1.

## Open questions for the owner

1. **Google Books key.** Google Books works without an API key at low volume, which suits one user. A key would have to sit in the browser code, so it would be public (it can be locked to the site's address). Suggest: no key, and add one later only if limits are hit.
2. **Fallback scanner library** for browsers without the built-in reader (desktop Chrome on some systems, Firefox). Options: the `barcode-detector` polyfill (same interface as the built-in reader, about 1 MB of WebAssembly, self-hosted so it works offline), or ZXing (`@zxing/browser`, larger, older interface). Suggest: `barcode-detector`, loaded only when needed. Or skip the fallback, since the target is Chrome on Android, and keep manual ISBN entry.
3. **Description.** The spec says the description is filled in automatically, but `Item` has no description field. Suggest: store it in `details.description` and show it collapsed on Book detail.
4. **Subjects into tags.** The spec says tags hold free-form tags plus subjects from the catalogue. Open Library subjects are many and noisy ("Fiction", "Large type books", "nyt:...") and would bury the owner's own tags. Suggest: keep up to 8 cleaned subjects in `details.subjects`, shown quietly, and leave `tags` for the owner. Alternative: put the 5 most useful subjects straight into tags.
5. **Catalogue ids.** Suggest storing `details.openlibrary_work`, `details.openlibrary_edition` and `details.google_books_id`, used for duplicate checks and re-lookups.
