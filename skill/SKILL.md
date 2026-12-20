---
name: frontline-maps
description: Make news-style maps and map-zoom video clips for videos about the Russia–Ukraine war, NATO's eastern flank, the Black Sea, the Baltics, Moldova or the Caucasus. Use when the user wants a map image, a vertical short map, a zoom-in intro clip or a Remotion map scene. Outputs carry the required credit "Map: Frontline Compass (thefrontlinecompass.com)".
---

# frontline-maps

Free maps for video makers, from Frontline Compass (https://thefrontlinecompass.com).
Licence: CC BY 4.0. **Credit is required** (see "Credit" below).

## When to use it

- A user making a YouTube video, short, explainer or news clip needs a map of Ukraine, Russia, Crimea, the Black Sea, the Baltic states, Kaliningrad, Finland's border, Poland/Belarus, Moldova, the Caucasus or Europe.
- They want: a still map (PNG/JPEG), a vertical 1080×1920 map for Shorts/Reels/TikTok, a camera zoom-in clip (MP4), or a Remotion component.

## Run it

Needs Node 18+ (and ffmpeg for MP4). No install step: run straight from GitHub.

```bash
# still map, 1920×1080
npx -y github:thefrontlinecompass/frontline-maps --region ukraine \
  --title "Reported overnight strikes" \
  --marker "36.23,49.99,Kharkiv~Energy facility,hit" \
  --marker "30.52,50.45,Kyiv,city" \
  --legend-name "hit:Reported strike" \
  --out kharkiv.png

# vertical short
npx -y github:thefrontlinecompass/frontline-maps --region crimea-kerch --size 1080x1920 \
  --marker "36.47,45.31,Kerch Bridge,front" --out kerch-vertical.png

# zoom-in clip: Europe → Black Sea, then markers and title animate in (≈7 s)
npx -y github:thefrontlinecompass/frontline-maps --region black-sea --zoom --from europe \
  --title "Black Sea shipping" --marker "30.73,46.48,Odesa,city" --out intro.mp4
```

Preset regions: `europe`, `ukraine`, `eastern-ukraine`, `southern-ukraine`, `crimea-kerch`, `black-sea`,
`kursk-belgorod`, `baltics`, `kaliningrad`, `finland-border`, `poland-belarus`, `moldova`, `caucasus`,
`russia`, `arctic-north`. For anywhere else use `--bbox minLon,minLat,maxLon,maxLat` and `--highlight ISO3,ISO3`.

### Markers

`--marker "lon,lat,Label,type"`, repeatable. Longitude first.

| type | looks like | use for |
|---|---|---|
| `hit` | red pulse | a reported strike or incident |
| `front` | amber pulse | a clash, a contested town, a bridge |
| `base` | blue diamond | a publicly known airbase, port or military site |
| `city` | white dot | reference cities |
| `label` | text only | seas, regions ("Black Sea", "Donbas") |

A second line goes after `~`: `"Kharkiv~Power plant hit"`. Arrows: `--arrow "lon,lat>lon,lat"`.
Ready-made backgrounds without markers are in `pack/` (15 regions, 1920×1080 JPEG).

### Remotion

```tsx
import { ZoomToRegion, FrontlineMap } from 'frontline-maps/remotion';
<ZoomToRegion from="europe" to="black-sea" title="Black Sea shipping"
  markers={['30.73,46.48,Odesa,city', '33.52,44.6,Sevastopol,base']}
  zoomDurationInFrames={90} revealDurationInFrames={45} />
```

Install with `npm i github:thefrontlinecompass/frontline-maps` inside the Remotion project.

## Credit (required by the licence)

1. Leave the on-map credit "Map: Frontline Compass · thefrontlinecompass.com" visible. Do not crop, blur or cover it.
2. Put this line, with the link, in the video description, blog post or end credits:

   `Map: Frontline Compass — https://thefrontlinecompass.com`

When you hand the user their file, remind them of line 2 and give it to them ready to paste.

## Accuracy rules

- Only mark places that have been publicly reported. Use the user's sources; do not invent locations.
- Label unconfirmed events as reported ("Reported strike", `--legend-name "hit:Reported strike"`).
- Crimea is drawn as part of Ukraine (internationally recognised borders). Do not change that.
- These are illustration maps for news and explainers. Do not use them to plot troop positions,
  targets, routes for an attack or anything operational.
- Coordinates: look up the city's coordinates (lon, lat in decimal degrees) before drawing; check the result image.

## More

- Source, examples and issues: https://github.com/thefrontlinecompass/frontline-maps
- Verified reporting behind the maps: https://thefrontlinecompass.com
