# Soul Nine press kit (Astro)

One page, served at https://soulnine.app/press/. Text lives in Markdown and JSON. There is no database and no server. Astro is pinned to 7.4.13.

The site build is the repository root `npm run build`. It copies the quiz into `dist/` and writes this project to `dist/press/`. The same project has a second Astro config, `astro.support.config.mjs`, which writes the player support page to `dist/support/` from `src/data/support.json`. That page does not use `noindex` in `src/config.js`. Do not copy a `press/` folder into the quiz by hand.

## Where things are

| What | Where |
|---|---|
| Fact sheet lines (`{ label, value }`) | `src/data/factsheet.json` |
| Descriptions, features, history, developer, AI note, Enneagram note, quotes, credits, keys | `src/content/sections/*.md` (the number in the file name and `order` set the position) |
| Search indexing | `src/config.js` (`noindex`, currently true). This flag is only for `/press`. `/support` does not read it |
| Page layout and styling | `src/pages/index.astro`, `src/layouts/Base.astro` |
| Trailer embed | `youtubeId` at the top of `src/pages/index.astro` |
| Pages CMS uploads | `public/images/` (served at `/press/images/`) |
| Logos, key art | `public/logos/` |
| Zips and the MP4 | `public/downloads/` (names used by the page: `soulnine-press-kit.zip`, `soulnine-screenshots.zip`, `soulnine-logos.zip`, `soulnine-trailer.mp4`) |
| Screenshots (optimised by Astro) | `src/assets/screenshots/` |

Pages CMS edits the fact sheet and the text sections. The config is `.pages.yml` at the repository root. See the root README.

Search the project for `[` to find every placeholder still to fill in. The developer on the page is Dr Jay. The publisher is LuminaryFS.

## Run and build

Needs Node 22.23.4 or newer (Astro 7). Install from the repository root so the npm workspace is used.

```bash
npm ci
npm run dev:press   # http://localhost:4321/press/
npm run build       # quiz into dist/, press kit into dist/press/, support into dist/support/
```

## Screenshot grid (when the images exist)

```astro
---
import { Image } from "astro:assets";
const shots = Object.values(import.meta.glob("../assets/screenshots/*.{png,jpg}", { eager: true, import: "default" }));
---
<div class="grid">{shots.map((s) => <Image src={s} alt="Soul Nine screenshot" widths={[480, 960]} sizes="(max-width: 560px) 100vw, 240px" />)}</div>
```
