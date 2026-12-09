# Shapes experiment: rebuilding game art from simple shapes

Throwaway test of an idea (see `docs/IDEAS.md`). Nothing here is wired into the app.

Script: `scripts/shapes-experiment.mjs`

```
npm i --no-save jpeg-js pngjs
node scripts/shapes-experiment.mjs <image file> <name> <outDir> [--width 200] [--shapes 300]
```

## Method (shape fitting)
1. Area-average resize to 200 px wide, about 200 by 112. The SVG scales up from there.
2. Fill the canvas with the art's mean colour. In palette mode, use the closest palette colour.
3. For each new shape:
   - Try 64 random candidates and keep the one that most reduces the squared error against the art.
   - Nudge its position, size and angle. Stop after 120 nudges in a row that don't help.
   - Shapes are opaque. Free colours: each shape takes the mean colour of the pixels it covers. Palette colours: it takes the closest of the art's 7 k-means colours, the same count the Converted hero uses.
4. One run of 300 shapes gives snapshots at 100, 200 and 300.

The shape sets are circles, rectangles (rotated), triangles, and a mix of all of these plus semicircles and five-point stars. The runs are seeded, so they repeat exactly.

## Results (9 December 2026, Node on the build machine, one thread)

Artwork: the RAWG main images listed in `docs/experiments/hero/README.md` (Hollow Knight, Hades, Red Dead Redemption 2). For comparison, today's Converted hero at 7 colours is 13, 19 and 16 KB.

| Shapes | Colours | Count | Time (ms, HK / Hades / RDR2) | Error (RMSE, HK / Hades / RDR2) | SVG size |
|---|---|---|---|---|---|
| Circles | free | 100 | 1051 / 1426 / 969 | 24.17 / 26.28 / 30.37 | 5 KB |
| Circles | free | 300 | 2328 / 3123 / 2584 | 18.75 / 21 / 23.67 | 15 KB |
| Circles | palette | 100 | 971 / 1137 / 1218 | 25.58 / 27.48 / 31.97 | 5 KB |
| Circles | palette | 300 | 2876 / 3254 / 3849 | 20.16 / 23.68 / 27.46 | 15 KB |
| Rectangles | free | 100 | 1143 / 608 / 692 | 20.68 / 23.37 / 26.49 | 7 KB |
| Rectangles | free | 300 | 2084 / 1052 / 1305 | 14.13 / 18.13 / 19.1 | 22 KB |
| Rectangles | palette | 100 | 759 / 459 / 523 | 22.01 / 24.88 / 27.49 | 7 KB |
| Rectangles | palette | 300 | 1398 / 907 / 1399 | 15.95 / 20.85 / 21.98 | 22 KB |
| Triangles | free | 100 | 1002 / 640 / 719 | 19.57 / 23.08 / 25.05 | 6 KB |
| Triangles | free | 300 | 1640 / 1144 / 1242 | 12.98 / 17.51 / 18.28 | 19 KB |
| Triangles | palette | 100 | 579 / 816 / 554 | 20.79 / 25 / 26.85 | 6 KB |
| Triangles | palette | 300 | 1118 / 1221 / 1044 | 15.33 / 20.39 / 21.55 | 19 KB |
| Mix | free | 100 | 677 / 857 / 884 | 21.96 / 24.45 / 26.92 | 8 KB |
| Mix | free | 300 | 1758 / 1668 / 1702 | 14.79 / 18.59 / 19.72 | 22 KB |
| Mix | palette | 100 | 767 / 671 / 733 | 22.13 / 26.07 / 28.8 | 7 KB |
| Mix | palette | 300 | 1698 / 1859 / 2430 | 16.73 / 21.49 / 22.8 | 22 KB |

Error is per channel, on a 0 to 255 scale, at the working size. Lower is closer to the art.

## What it showed
- **Triangles and rectangles read best.**
  - They have the lowest error.
  - At 300 shapes the Hollow Knight mask, RDR2's hat, gun and riders, and the Hades figures are all clear.
  - Triangles give a faceted, low-poly look; rectangles a blocky, collage look.
- **Circles look like bokeh.** They're the softest and least recognisable: the shape of the art is there, but the detail isn't.
- **Palette colours fit the app better.** They're flat and quiet, closer to the Converted look and the design rules, with a little more error. Free colours add soft shading, which is closer to a painting.
- **The mix adds little.**
  - The fitting rarely picks stars and semicircles, because they cover the art less well.
  - When it does, they read as decoration rather than shape.
  - Stars only appear if forced, for example by fixing a share of each shape type.
- **100 shapes is abstract; 300 is recognisable.** The 300-shape files are 15 to 23 KB, about the same as Converted.
- **Speed:** 1 to 3 seconds for 300 shapes here. A phone is likely 3 to 5 times slower, so roughly 5 to 15 seconds once per game in the worker. That's still not measured on the Pixel.
- **Converted is still crisper for silhouettes**, because region tracing follows real edges. Shapes trade that for a deliberate, geometric style.

## What is committed, and what is not
As with the hero experiment, the repo is public and the art belongs to its publishers. The shape SVGs and the comparison sheets are not committed; they were shared privately in the session. The JSON reports hold the settings and results for every run.

## Follow-up: deep search, few shapes (9 December 2026)
Asked for after the first sheets. The owner preferred rectangles in free colours, and saw potential in the mix in free colours with more search per shape and fewer shapes.

Settings: free colours, 512 random tries per shape (8 times the first run), 500 nudges without improvement (about 4 times), snapshots at 30, 50 and 100 shapes. Rectangles and the mix only. Reports: `*-deep.json`.

| Game | Rectangles at 100, standard / deep | Mix at 100, standard / deep | Mix at 50, deep | Rectangles at 300, standard |
|---|---|---|---|---|
| Hollow Knight | 20.68 / 19.10 | 21.96 / 20.45 | 25.00 | 14.13 |
| Hades | 23.37 / 22.53 | 24.45 / 23.14 | 27.06 | 18.13 |
| RDR2 | 26.49 / 24.18 | 26.92 / 25.16 | 30.61 | 19.10 |

(RMSE, lower is closer.) For 100 shapes, a deep run takes 2.6 to 3 s for rectangles and 4 to 5 s for the mix here, about 1.5 to 2 times the standard run.

- **Deep search helps a little.** At the same count, the error drops by about 4 to 9 percent. Shapes sit more neatly on edges, such as the Hollow Knight mask's horns and RDR2's hat brim.
- **With fewer shapes the stars and semicircles show.** Each shape covers more, so the mix's character comes through. At 30 to 50 shapes it reads as a bold poster: you know the game by its colours and its big masses, not its details.
- **Size is small:** 2 to 4 KB at 30 to 50 shapes, and 7 KB at 100.
- **Rectangles at 300 with standard search are still the most recognisable.** The low-count mix is the more distinctive style.
