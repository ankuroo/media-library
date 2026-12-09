# Hero experiment: Converted image from RAWG artwork

Throwaway test for the Converted hero (Spec 2.5, game pages). Nothing here is wired into the app.

Script: `scripts/hero-experiment.mjs`

```
npm i --no-save jpeg-js pngjs imagetracerjs
node scripts/hero-experiment.mjs <url|file> <name> [outDir] [--width 480]
```

Pipeline:
1. Area-average resize to a working width (480 px by default).
2. Edge-preserving smoothing: bilateral filter in Lab, two passes.
3. k-means++ in Lab at 5, 7 and 9 colours.
4. Speckle cleanup: majority (categorical median) filter, then tiny regions merged into a neighbour.
5. Each colour region traced as straight-line polygons (imagetracerjs).
6. Palette PNG: the base (largest cluster) and three accents (most colourful clusters, kept apart).

## What is committed, and what is not

The repo is public. The artwork belongs to the publishers, and RAWG says it does not own it (see the terms summary in the PR or chat). For that reason the following are **not committed**:
- the original images;
- the converted SVGs, which are traced copies of the artwork;
- the side-by-side comparison sheets.

What is committed:
- the palette PNGs (four flat swatches each);
- a JSON report per image, with its source URL, sizes and palette.

The sheets were shared privately in the session. Re-run the script to regenerate everything.

## Sources (RAWG, 9 December 2026)

| Game | Main image | Screenshot |
|---|---|---|
| Red Dead Redemption 2 | [main](https://media.rawg.io/media/games/511/5118aff5091cb3efec399c808f8c598f.jpg) | [screenshot](https://media.rawg.io/media/screenshots/f3d/f3d6c0eaf1db2bdbb44ad84f15e43f4f.jpg) |
| Hollow Knight | [main](https://media.rawg.io/media/games/4cf/4cfc6b7f1850590a4634b08bfab308ab.jpg) | [screenshot](https://media.rawg.io/media/screenshots/ca4/ca4909c2379c114977b8b3309244e52a.jpg) |
| Hades (2018) | [main](https://media.rawg.io/media/games/1f4/1f47a270b8f241e4676b14d39ec620f7.jpg) | [screenshot](https://media.rawg.io/media/screenshots/256/2565225aa66cb2d213315135da2279e0.jpg) |

## Can the browser read the pixels?

Yes, no Cloudflare function is needed.
- `media.rawg.io` sends `access-control-allow-origin: *` and `cache-control: max-age=31536000`.
- In Chromium, an `<img crossOrigin="anonymous">` drawn to a canvas allows `getImageData`.
- Without `crossOrigin`, the read is blocked (SecurityError).

## SVG sizes

All sizes are at a 480 px working width, given as raw / gzip, in KB.

| Image | 5 colours | 7 colours | 9 colours |
|---|---|---|---|
| RDR2 main | 13.5 / 5.3 | 16.5 / 6.3 | 17.9 / 6.8 |
| RDR2 screenshot | 15.1 / 6.1 | 19.8 / 7.8 | 23.9 / 9.3 |
| Hollow Knight main | 10.1 / 4.1 | 13.3 / 5.3 | 17.5 / 6.7 |
| Hollow Knight screenshot | 19.6 / 7.7 | 21.3 / 8.2 | 28.8 / 11.2 |
| Hades main | 16.9 / 6.6 | 19.3 / 7.4 | 21.7 / 8.2 |
| Hades screenshot | 12.6 / 5.0 | 14.8 / 5.8 | 16.5 / 6.4 |

Every case fits the spec's 15 to 30 KB budget.

At a 960 px working width, RDR2 main comes out at 31.6, 34.1 and 37.1 KB. The detail is finer but the result is over budget, and it takes about 8 seconds instead of about 3. At 720 px it is about 26 KB.

Time per image at 480 px: 2 to 3 seconds in Node. A phone will be slower, so run it once at add time, off the main thread.

## Findings

- **7 colours looks best.**
  - 5 colours loses faces and shapes. In RDR2 the face merges with the hat.
  - 9 colours adds banding and noise for more bytes.
- **Key art converts better than screenshots.**
  - These convert well: the RDR2 silhouettes, sun and revolver, and the Hollow Knight mask on dark.
  - Busy screenshots turn into blobs.
  - This goes against the spec's preference for screenshots. Box or key art without a logo looks better.
- **Hades main is muddy.** The faces and skulls are lost in dark, low-contrast tones.
- **Soft glows turn into concentric bands** at every setting.
- **Small text breaks at every setting.** It disappears rather than becoming a smudge. Examples:
  - In Hades, the "50 50" and "33" counters.
  - In Hollow Knight, the geo count and the small health masks. Only the larger soul vessel survives, as a plain shape.
- **Why small text disappears.** Strokes under about 3 working px are removed by the speckle cleanup, and so are regions under about 52 px². At 1920 px wide, 3 working px is about 12 source px.
- **Large title lettering is untested.** None of these images has a logo.
- **The palette picker sometimes chooses two near-identical dark accents.** In Hollow Knight main, #201c47 and #3e3d66 are both dark blues. It needs a stronger spacing rule, or a minimum lightness for the accents.
