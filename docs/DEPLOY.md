# Deploying to Cloudflare Pages

The app is a static build (no backend in phases 1 to 5). Cloudflare Pages builds it from GitHub on every push and serves it over HTTPS at library.jotunnheim.cloud.

## One-time setup (owner, in the Cloudflare dashboard)

1. **Workers & Pages → Create → Pages → Connect to Git.** Authorise GitHub if asked and pick `ankuroo/media-library`.
2. **Build settings**
   - Production branch: `main`
   - Framework preset: `None` (or `Vite`; the values below are what matter)
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Root directory: leave empty
   - Environment variables: none needed. Node 22 is picked up from `.node-version`. If the build log shows an older Node, add `NODE_VERSION = 22`.
3. **Save and Deploy.** The first build takes a minute or two and gives a `*.pages.dev` address.
4. **Custom domain.** In the project: **Custom domains → Set up a custom domain → `library.jotunnheim.cloud`.** The jotunnheim.cloud DNS is already in Cloudflare, so it offers to add the CNAME record itself; accept. HTTPS is issued automatically (a few minutes).

## Day to day

- Every push to `main` deploys to library.jotunnheim.cloud.
- Every push to any other branch gets its own preview address (`<branch>.<project>.pages.dev`), handy for checking a change on the phone before merging.
- Open the app once after a deploy; it downloads the new version in the background and shows **A new version is ready / Update**.

## Notes

- No secrets are needed or stored. Phase 4 AI keys stay on the device; phase 6 Supabase keys will go in Pages environment variables, never in the repo.
- `public/_headers` sets caching: hashed files under `/assets/` are cached for a year, `sw.js` and the manifest are always revalidated.
- Pages serves `index.html` for unknown paths (there is no `404.html`), so deep links such as `/book/<id>` work on a cold load. Offline, the service worker does the same.
- Installing on Android: open the site in Chrome, then **⋮ → Add to Home screen / Install app**.

## Rolling back

In the Pages project, **Deployments → pick an earlier one → Rollback**. Data is on the phone, so a rollback never touches it.
