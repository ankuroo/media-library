# TMDB checks for phase 3c (9 December 2026)

Build-time checks from Spec 2.9 (Films and TV): whether the browser can read TMDB image pixels, what TMDB's terms say, and the hero pipeline on TMDB art. Nothing here is wired into the app. This is a reading of the terms for your decision, not legal advice.

## 1. Can the browser read pixels from TMDB images?

Yes. No Cloudflare function is needed.

Response headers, requested with `Origin: https://library.jotunnheim.cloud`:

| Request | Status | Relevant headers |
|---|---|---|
| `image.tmdb.org/t/p/w500/…jpg` | 200 | `access-control-allow-origin: *`, `access-control-expose-headers: *`, `cache-control: public, max-age=31919000` (about a year), served by BunnyCDN |
| `image.tmdb.org/t/p/w1280/…jpg` | 200 | same |
| `api.themoviedb.org/3/configuration` (no key) | 401 | `access-control-allow-origin: *` |
| preflight `OPTIONS api.themoviedb.org/3/search/movie` | 200 | `access-control-allow-origin: *`, `access-control-allow-headers: Authorization, …` |

In headless Chromium:
- An `<img crossOrigin="anonymous">` drawn to a canvas: `getImageData` worked at w500 and w1280, with no tainted-canvas error.
- `fetch()` followed by `createImageBitmap()`, which is what the hero worker does, also worked.

The API also allows browser calls with an `Authorization: Bearer` header, so the read access token works from the device the way the RAWG key does.

## 2. TMDB terms: what they say

Sources, read on 9 December 2026:
- API Terms of Use, "last updated on: October 20, 2023": https://www.themoviedb.org/api-terms-of-use
- FAQ: https://developer.themoviedb.org/docs/faq
- Logos and attribution: https://www.themoviedb.org/about/logos-attribution
- Watch providers: https://developer.themoviedb.org/reference/movie-watch-providers
- Rate limiting: https://developer.themoviedb.org/docs/rate-limiting
- Site Terms of Use: https://www.themoviedb.org/terms-of-use

### Caching
> "You must not: … Cache, for longer than 6 months, any information obtained through or from TMDB or the TMDB APIs." (API Terms 1.C)

> "If TMDB terminates Your license, or You terminate your license, You must immediately cease all use of the TMDB APIs, TMDB Content, and any TMDB API key(s), and you must promptly delete or otherwise purge all TMDB Content, including any cached content." (API Terms 1.D)

What this means for the design:
- The spec stores titles, years, runtimes, episode lists, palettes and hero SVGs on the device with no end date.
- Read strictly, anything taken from TMDB would need refreshing (or dropping) within 6 months.

### Derivatives (the palette, Converted, Shapes and Poster)
> "TMDB reserves all rights not expressly granted herein, including the right to make derivatives of the TMDB APIs or TMDB Content …" (API Terms 1.A)

> "You must not: … Make derivatives of the TMDB APIs or TMDB Content." (API Terms 1.C)

> "We do not claim ownership of any of the images or data in the API." (FAQ)

- The terms don't mention colours or shapes. A palette (four colours) and the Converted, Shapes and Poster SVGs are all made from TMDB images, so a strict reading counts them as derivatives.
- Showing the Original image is plainly allowed. The FAQ says the API is for "using our movie, TV show or actor images and/or data in your application".
- RAWG's terms were silent on this. TMDB's are not.

### AI use
> "You must not: … Use the TMDB APIs or TMDB Content in connection with, including for training, a machine learning (ML) or artificial intelligence (AI) based Application." (API Terms 1.C)

- This matters for phase 4. Reflect, Recommend and Suggest looks send library data to your AI key, and that data would include film and show titles and details from TMDB.
- Even sending only the titles you typed may count as "in connection with".
- The Site Terms of Use separately forbid training AI on TMDB material. We don't train anything, but the API clause is wider than training.

### Showing images and the TMDB credit
> "You must use the TMDB logo to identify Your use of TMDB, the TMDB APIs, or TMDB Content. Any use of any TMDB logos in Your Application must be less prominent than the logos or marks that primarily describe or identify Your Application … In addition, You must place the following notice prominently in or on Your Application: 'This [website, program, service, application, product] uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.'" (API Terms 3)

> "When attributing TMDB, the attribution must be within your application's 'About' or 'Credits' type section. When using a TMDB logo, we require you to use one of our approved logos." (FAQ)

> "Our logo should not be modified in color, aspect ratio, flipped or rotated except where otherwise noted. Our logo can be white, black or any of the approved colors used throughout our branding." (FAQ)

> "Use TMDB as an image hosting service for banner advertisements, graphics, etc." (forbidden, API Terms 1.C)

- The spec's plan (the logo plus the not-endorsed line on the Add sheet and on every film and show page) is more than the minimum.
- The terms also want the credit in an About or Credits section. Settings would be the place.
- The logo is a file from TMDB's logo page. It needs to be added to the repo, unmodified, which their terms allow.

### Commercial use
> "Our API is free to use for non-commercial purposes as long as you attribute TMDB as the source of the data and/or images." (FAQ)

A single-user personal app with no revenue is non-commercial.

### Watch providers (JustWatch)
> "Powered by our partnership with JustWatch, you can query this method to get a list of the streaming/rental/purchase availabilities per country by provider. This is not going to return full deep links, but rather, it's just enough information to display what's available where. You can link to the provided TMDB URL to help support TMDB and provide the actual deep links to the content."

> "JustWatch Attribution Required. In order to use this data you must attribute the source of the data as JustWatch. If we find any usage not complying with these terms we will revoke access to the API."

- The spec's plan fits: a read-only line credited to JustWatch, shown online and never stored. The design's "/ JustWatch" link on the line meets this.
- JustWatch's own site has no public attribution rules for this use. Its streaming-API page is a sales form for their commercial data product (https://www.justwatch.com/us/JustWatch-Streaming-API). TMDB's line above is the rule that applies.

### Rate limits
> "As of December 16, 2019, we have disabled the original API rate limiting (40 requests every 10 seconds.) … we do still have some upper limits to help mitigate needlessly high bulk scraping. They sit somewhere in the 40 requests per second range. This limit could change at any time so be respectful of the service we have built and respect the 429 if you receive one."

- Episodes come one request per season.
- A long show, say 30 seasons, is about 30 requests if every season were opened at once.
- With the lazy fetch the spec asks for, it's one request per season you open. No problem, but back off on a 429.

## 3. Hero pipeline on TMDB art: not run

No TMDB key is available in this environment, so I couldn't search for titles or find their image paths.

What's needed:
- A free TMDB account, then Settings → API → the "API Read Access Token".
- That token can be saved as a network secret for `api.themoviedb.org` in this cloud environment, so the proxy adds it to requests and it never enters the chat or the repo.
- The image host itself needs no key.

Before running it, consider the derivatives clause in section 2. Running the pipeline on TMDB art is the kind of use that clause covers.
