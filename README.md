# Media Library Curator

A personal media-library curator: track what you own, want, are reading and have finished, keep an Inbox of maybes, and get reasoned recommendations from your own AI key. v1 covers books only; the data model is generic so films, TV and games can follow.

Single user. Android-first installable PWA. Starts local-first (data on the device), then adds Supabase for sign-in and sync.

## Where things are

| Path | What it is |
|---|---|
| `CLAUDE.md` | Rules and decisions for Claude Code. Read this first. |
| `docs/Media Library Curator - Spec 2.1.pdf` | The approved specification. |
| `docs/Media Library Curator - Design 2.1.pdf` | The approved design: tokens, components and every screen. |
| `docs/PHASE-1.md` | Task list for the first build phase. |
| `docs/DATA-MODEL.md` | Types for the local data layer and the later Supabase schema. |
| `prototype/index.html` | A clickable single-file prototype of the approved design. Open it in a browser to see intended behaviour. |
| `prompts/OPENING-PROMPT.md` | The prompt to start the first build session. |
| `docs/DEPLOY.md` | How the app is deployed to Cloudflare. |
| `docs/IDEAS.md` | Ideas outside the spec, parked for later. |


## Development

```sh
npm install
npm run dev      # http://localhost:5173, seeds 15 example books into an empty library
npm test         # unit tests (data layer, collections, derived progress, covers)
npm run lint
npm run build    # production build in dist/ (starts with an empty library)
```

The example books exist only in development builds. They carry the `example` tag and an Example pill.

## Status

Design approved 9 December 2026. Phase 1 (local-first PWA) built; see `docs/PHASE-1.md`. Phase 2 (Open Library, Google Books fallback, ISBN scanning, share target) built; see `docs/PHASE-2.md`. Phase 3 (reading calendar, Taste screen, library filters, earlier reflections) built; see `docs/PHASE-3.md`. Waiting on a check on a real phone.
