# Deploying to Cloudflare

The app is a static build (no backend in phases 1 to 5). Cloudflare builds it from GitHub on every push and serves it as a Worker with static assets, over HTTPS at library.jotunnheim.cloud. There is no server code: `wrangler.jsonc` just points Cloudflare at `dist/`.

## One-time setup (owner, in the Cloudflare dashboard)

1. **Workers & Pages → Create application → Import a repository.** Authorise GitHub if asked and pick `ankuroo/media-library`.
2. **Settings**
   - Project name: `media-library` (must match `name` in `wrangler.jsonc`)
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy` (the default)
   - Production branch: `main` (under Advanced settings if not shown)
   - Root directory: leave empty. No environment variables needed. Node 22 comes from `.node-version`.
3. **Create and deploy.** The first build takes a minute or two and gives a `*.workers.dev` address.
4. **Custom domain.** In the Worker: **Settings → Domains & Routes → Add → Custom domain → `library.jotunnheim.cloud`.** The jotunnheim.cloud DNS is already in Cloudflare, so the record and HTTPS certificate are created for you (a few minutes).

## Day to day

- Every push to `main` deploys to library.jotunnheim.cloud.
- Pushes to other branches build a preview version with its own address (if "non-production branch builds" is on in the Worker's build settings), handy for checking a change on the phone before merging.
- Open the app once after a deploy; it downloads the new version in the background and shows **A new version is ready / Update**.

## Notes

- No secrets are needed or stored. Phase 4 AI keys stay on the device; phase 6 Supabase keys will go in the Worker's environment variables, never in the repo.
- `public/_headers` sets caching: hashed files under `/assets/` are cached for a year, `sw.js` and the manifest are always revalidated.
- `not_found_handling: single-page-application` serves `index.html` for unknown paths, so deep links such as `/book/<id>` work on a cold load. Offline, the service worker does the same.
- Check locally with `npm run build && npx wrangler dev`.
- Installing on Android: open the site in Chrome, then **⋮ → Add to Home screen / Install app**.

## Rolling back

In the Worker, **Deployments → pick an earlier version → Deploy**. Data is on the phone, so a rollback never touches it.
