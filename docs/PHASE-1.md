# Phase 1: local-first app, hosted

Goal: a usable, installable app with the owner's library stored on the phone, deployed to library.jotunnheim.cloud. Open Library lookups and ISBN scanning are phase 2; everything here works with manual entry.

## Tasks
1. **Project setup.** Vite + React + TypeScript, PWA plugin (manifest, icons, offline app shell), ESLint, Vitest. Commit a working empty shell.
2. **Design tokens.** CSS variables for light, slate and OLED themes; theme switch (Light, System, Dark) and dark style (Slate, True black), remembered on the device. Fonts: Lora and JetBrains Mono.
3. **Data layer.** Implement the `Repository` interface (see `DATA-MODEL.md`) over IndexedDB. Seed 15 example books for development, clearly marked as examples.
4. **Generated covers.** A pure function from (title, author, genre, tone) to a cover, deterministic. Placeholder motifs per genre as in the prototype.
5. **Library screen.** Search, filter chips (All, Reading, Unread, Wishlist, Finished), Reading now card, sections, rows with ownership and status pills, pinned Inbox card.
6. **Book detail.** Rating, progress, note, ownership, Start reading, Mark as finished with the reflection sheet. Finished and started dates recorded.
7. **Collections.** Each-story and one-book modes, derived tally, lazy contents entry.
8. **Inbox.** Keep, Pass (one tap, Undo, optional reason), Find book placeholder, 30-day flag.
9. **Add flow (manual only).** Quick capture and manual entry, with destination (Inbox, Wishlist, Owned). Unverified items marked "Needs details".
10. **Queue.** Reorder, reasons, add and remove.
11. **Settings.** Theme, dark style, export JSON, import JSON, a gentle export reminder.
12. **Offline shell.** App loads and works with no connection; update prompt on new versions.
13. **Deploy.** Connect the repo to Cloudflare Pages, build command `npm run build`, output `dist`, custom domain library.jotunnheim.cloud. Document the steps in `docs/DEPLOY.md`.
14. **Check.** Unit tests for the repository and derived progress; manual check on an Android phone at about 412 px width; export then import round-trips with no data loss.

## Done when
The owner can install it on a Pixel, add and edit books, triage the Inbox, mark books finished, switch themes, export a backup and restore it, all with the phone in airplane mode.

## Not in this phase
Open Library, ISBN scanning, AI features, Taste screen, Suggestions, Supabase, sign-in.
