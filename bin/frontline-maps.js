#!/usr/bin/env node
/**
 * frontline-maps CLI
 *
 *   frontline-maps --region ukraine --title "Overnight strikes" \
 *     --marker "36.23,49.99,Kharkiv~Energy facility,hit" --marker "30.52,50.45,Kyiv,city" \
 *     --out kharkiv.png
 *
 *   frontline-maps --region black-sea --zoom --from europe --out intro.mp4
 *
 * Run with --help for every option. Every output carries the credit
 * "Map: Frontline Compass · thefrontlinecompass.com", which the CC BY 4.0 licence requires you to keep
 * and to repeat, with a link, in your video description or credits.
 */
import { parseArgs } from 'node:util';
import { saveMap, renderZoomVideo, presets } from '../src/node.js';

const HELP = `frontline-maps — news-style conflict maps for videos (PNG, JPEG, MP4)

Area (one of):
  --region <name>        preset area: ${Object.keys(presets).join(', ')}
  --bbox minLon,minLat,maxLon,maxLat

Content:
  --highlight UKR,RUS    countries to tint (ISO3, names or numeric codes)
  --tint 2f6fb3          colour for highlighted countries other than Ukraine/Russia
  --marker "lon,lat,Label,type"   repeatable; type = hit | city | base | front | label
                         a second line goes after "~":  "36.23,49.99,Kharkiv~Power plant,hit"
  --arrow "lon,lat>lon,lat"       repeatable curved arrow
  --title "Text"         title card (top right) with the legend inside
  --legend-name "hit:Reported strike"   repeatable custom legend wording
  --no-country-labels    --no-legend    --no-rivers

Output:
  --out file.png|.jpg|.mp4   (default map.png)
  --size 1920x1080           (default; use 1080x1920 for vertical shorts, 3840x2160 for 4K)
  --zoom                     MP4: camera zoom into the area, then markers animate in
  --from <region|bbox>       zoom start (default europe)
  --fps 30  --zoom-seconds 3  --reveal-seconds 1.5  --hold-seconds 2.5

Licence: CC BY 4.0. Keep the on-map credit and credit "Map: Frontline Compass (https://thefrontlinecompass.com)"
with a link in your video description or credits.
`;

const { values: v } = parseArgs({
  options: {
    region: { type: 'string' }, bbox: { type: 'string' }, highlight: { type: 'string' }, tint: { type: 'string' },
    marker: { type: 'string', multiple: true }, arrow: { type: 'string', multiple: true }, title: { type: 'string' },
    'legend-name': { type: 'string', multiple: true }, 'no-country-labels': { type: 'boolean' }, 'no-legend': { type: 'boolean' },
    'no-rivers': { type: 'boolean' }, out: { type: 'string', default: 'map.png' }, size: { type: 'string', default: '1920x1080' },
    zoom: { type: 'boolean' }, from: { type: 'string', default: 'europe' }, fps: { type: 'string', default: '30' },
    'zoom-seconds': { type: 'string', default: '3' }, 'reveal-seconds': { type: 'string', default: '1.5' }, 'hold-seconds': { type: 'string', default: '2.5' },
    help: { type: 'boolean', short: 'h' },
  },
});

if (v.help || (!v.region && !v.bbox)) {
  console.log(HELP);
  process.exit(v.help ? 0 : 1);
}

const nums = (s) => s.split(',').map(Number);
const [width, height] = v.size.split('x').map(Number);
const opt = {
  width, height,
  region: v.region,
  ...(v.bbox ? { bbox: nums(v.bbox) } : {}),
  ...(v.highlight ? { highlight: v.highlight.split(',') } : {}),
  tint: v.tint,
  markers: v.marker || [],
  arrows: (v.arrow || []).map((a) => a.split('>').map(nums)),
  title: v.title,
  legendNames: Object.fromEntries((v['legend-name'] || []).map((s) => [s.slice(0, s.indexOf(':')), s.slice(s.indexOf(':') + 1)])),
  countryLabels: !v['no-country-labels'],
  legend: !v['no-legend'],
  rivers: !v['no-rivers'],
};

try {
  if (v.zoom || /\.mp4$/i.test(v.out)) {
    const from = /^[-\d.,\s]+$/.test(v.from) ? nums(v.from) : v.from;
    await renderZoomVideo(opt, v.out, { fps: +v.fps, zoomSeconds: +v['zoom-seconds'], revealSeconds: +v['reveal-seconds'], holdSeconds: +v['hold-seconds'], from });
  } else {
    await saveMap(opt, v.out);
  }
  console.log(`Saved ${v.out}\nCredit required: Map: Frontline Compass (https://thefrontlinecompass.com)`);
} catch (e) {
  console.error(String(e.message || e));
  process.exit(1);
}
