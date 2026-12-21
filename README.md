# frontline-maps

[![DOI](https://zenodo.org/badge/DOI/10.5281/zenodo.25494807.svg)](https://doi.org/10.5281/zenodo.25494807)

**Free, broadcast-style maps for videos about the Russia–Ukraine war, NATO's eastern flank, the Black Sea and the Baltics.**
Still images, vertical shorts, camera zoom-in clips and Remotion scenes, from one command, with an AI-assistant skill included.

Made by [Frontline Compass](https://thefrontlinecompass.com), an independent newsroom covering the war and European security.

![Strike map example](examples/strikes.jpg)

| Zoom-in clip | Vertical short |
|---|---|
| ![Zoom from Europe into the Black Sea](examples/zoom-black-sea.gif) | <img src="examples/vertical-kerch.jpg" width="260" alt="Vertical map of the Kerch Strait"> |

## How to cite

Kell, A. (2026). *frontline-maps: free news-style conflict maps for video makers* [Computer software]. Frontline Compass. Zenodo. https://doi.org/10.5281/zenodo.25494807

Maps you publish still need the on-screen credit described below.

## Free to use, with credit

Everything here is **CC BY 4.0**: use it in monetised videos, newsrooms, classes and client work.
The one condition is credit:

1. keep the on-map line **"Map: Frontline Compass · thefrontlinecompass.com"** visible, and
2. add this to your video description, article or end credits, with the link:

```
Map: Frontline Compass — https://thefrontlinecompass.com
```

See [LICENSE](LICENSE) for the exact terms.

## Quick start

Node 18+ (ffmpeg for MP4). No install needed:

```bash
npx -y github:thefrontlinecompass/frontline-maps --region ukraine \
  --title "Reported overnight strikes" \
  --marker "36.23,49.99,Kharkiv~Energy facility,hit" \
  --marker "35.14,47.84,Zaporizhzhia,hit" \
  --marker "30.52,50.45,Kyiv,city" \
  --legend-name "hit:Reported strike" --legend-name "city:City" \
  --out strikes.png
```

Vertical (Shorts, Reels, TikTok):

```bash
npx -y github:thefrontlinecompass/frontline-maps --region crimea-kerch --size 1080x1920 \
  --title "Kerch Strait" --marker "36.47,45.31,Kerch Bridge,front" --out kerch.png
```

Zoom-in intro clip (camera flies from Europe to the area, then markers, arrows and the title card animate in):

```bash
npx -y github:thefrontlinecompass/frontline-maps --region black-sea --zoom --from europe \
  --title "Black Sea shipping" --marker "30.73,46.48,Odesa,city" --marker "33.52,44.6,Sevastopol,base" \
  --out intro.mp4
```

`--size 3840x2160` gives 4K. `--zoom-seconds`, `--reveal-seconds`, `--hold-seconds` and `--fps` control timing.

## Options

| Option | What it does |
|---|---|
| `--region <name>` | preset area (below) |
| `--bbox minLon,minLat,maxLon,maxLat` | any other area |
| `--highlight UKR,RUS` | tint countries (ISO3 codes, English names or numeric codes) |
| `--tint 2f6fb3` | colour for highlighted countries other than Ukraine and Russia |
| `--marker "lon,lat,Label,type"` | repeatable; `type` is `hit`, `front`, `base`, `city` or `label`; a second line goes after `~` |
| `--arrow "lon,lat>lon,lat"` | repeatable curved arrow |
| `--title "Text"` | title card with the legend inside |
| `--legend-name "hit:Reported strike"` | custom legend wording |
| `--no-country-labels`, `--no-legend`, `--no-rivers` | switch layers off |
| `--out file.png / .jpg / .mp4` | output file |

**Preset regions:** `europe`, `ukraine`, `eastern-ukraine`, `southern-ukraine`, `crimea-kerch`, `black-sea`,
`kursk-belgorod`, `baltics`, `kaliningrad`, `finland-border`, `poland-belarus`, `moldova`, `caucasus`, `russia`, `arctic-north`.

| Marker | Looks like | Use for |
|---|---|---|
| `hit` | red pulse | a reported strike or incident |
| `front` | amber pulse | a clash, a contested town, a bridge |
| `base` | blue diamond | a publicly known airbase, port or military site |
| `city` | white dot | reference cities |
| `label` | text only | seas and regions |

## Ready-made map pack

No code at all: [`pack/`](pack) has 15 clean 1920×1080 backgrounds (Europe, Ukraine, eastern and southern Ukraine,
Crimea and Kerch, Black Sea, Kursk–Belgorod, Baltics, Kaliningrad, Finland border, Poland–Belarus, Moldova,
Caucasus, Russia, High North). Drop one into any editor and add your own text.

![Baltics example](examples/baltics.jpg)

## Remotion

```bash
npm i github:thefrontlinecompass/frontline-maps
```

```tsx
import { ZoomToRegion, FrontlineMap } from 'frontline-maps/remotion';

export const Intro = () => (
  <ZoomToRegion from="europe" to="black-sea" title="Black Sea shipping"
    markers={['30.73,46.48,Odesa,city', '33.52,44.6,Sevastopol,base']}
    zoomDurationInFrames={90} revealDurationInFrames={45} />
);

export const Still = () => (
  <FrontlineMap region="baltics" markers={['24.1,56.95,Riga,city', '25.28,54.69,Vilnius,city']} />
);
```

Both components size themselves to the composition (landscape or vertical) and load their own fonts.

## Use it from code

```js
import { saveMap, renderZoomVideo } from 'frontline-maps';

await saveMap({ region: 'ukraine', title: 'Reported strikes', markers: ['36.23,49.99,Kharkiv,hit'] }, 'map.png');
await renderZoomVideo({ region: 'baltics', markers: ['24.1,56.95,Riga,city'] }, 'zoom.mp4', { from: 'europe' });
```

`frontline-maps/core` exports `drawMap(ctx, data, options, env)`, which paints onto any 2D canvas (browser or Node).

## For AI assistants

[`skill/SKILL.md`](skill/SKILL.md) is a ready-to-use skill for Claude and other agents: when a user asks for a map for a
video about these regions, the assistant can make it with one command and give the user the credit line to paste.

## Accuracy and responsible use

- Crimea is drawn as part of Ukraine, in line with internationally recognised borders.
- Mark only publicly reported places, and label unconfirmed events as reported.
- These maps are for news and explainers. They are not for plotting troop positions, targets or anything operational.
- For the reporting behind the events, see [thefrontlinecompass.com](https://thefrontlinecompass.com) and the free
  [Frontline Terminal](https://thefrontlinecompass.com/terminal/).

## Data and fonts

Natural Earth (public domain) via world-atlas, Archivo and Geist Sans fonts (SIL OFL). Details in [NOTICE.md](NOTICE.md).
