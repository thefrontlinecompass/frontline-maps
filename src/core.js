/**
 * frontline-maps — drawing core.
 *
 * One pure function, drawMap(ctx, data, options, env), paints a news-style map on any
 * HTML5-compatible 2D canvas: a browser <canvas> (Remotion, web apps) or @napi-rs/canvas in Node.
 *
 * Every map carries the credit line "Map: Frontline Compass · thefrontlinecompass.com".
 * The licence (CC BY 4.0) requires that credit, with a link, wherever the map is used.
 *
 * Crimea is drawn as part of Ukraine (internationally recognised borders).
 */
import { geoMercator, geoPath, geoCentroid, geoGraticule, geoDistance, geoBounds } from 'd3-geo';
import { feature, mesh } from 'topojson-client';

export const CREDIT = 'Map: Frontline Compass · thefrontlinecompass.com';

export const FONT_HEAD = '"Archivo", "Archivo Variable", system-ui, sans-serif';
export const FONT_SANS = '"Geist Sans", "Geist", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

const C = {
  seaTop: '#0b2140',
  seaBottom: '#06142a',
  shelf: 'rgba(86,150,214,.20)',
  land: '#24364d',
  ua: '#3f6a96',
  ru: '#5a2f3b',
  tint: '#33506f',
  border: 'rgba(222,233,246,.62)',
  borderShadow: 'rgba(3,8,18,.7)',
  coast: 'rgba(170,205,240,.38)',
  river: 'rgba(98,160,222,.55)',
  grat: 'rgba(160,190,225,.07)',
  hit: '#ff3b30',
  base: '#3d9bff',
  city: '#f4f7fb',
  front: '#ffb020',
  ink: '#f4f7fb',
  muted: 'rgba(205,220,238,.62)',
};

export const MARKER_TYPES = ['hit', 'city', 'base', 'front', 'label'];

/** ISO 3166 alpha-3 → numeric id used by world-atlas, for the countries people ask for most. */
export const ISO3 = {
  UKR: '804', RUS: '643', BLR: '112', POL: '616', EST: '233', LVA: '428', LTU: '440', FIN: '246', MDA: '498',
  ROU: '642', BGR: '100', TUR: '792', GEO: '268', ARM: '051', AZE: '031', KAZ: '398', DEU: '276', FRA: '250',
  GBR: '826', NOR: '578', SWE: '752', DNK: '208', NLD: '528', BEL: '056', CZE: '203', SVK: '703', HUN: '348',
  AUT: '040', ITA: '380', ESP: '724', PRT: '620', GRC: '300', SRB: '688', HRV: '191', SVN: '705', BIH: '070',
  MNE: '499', ALB: '008', MKD: '807', CHE: '756', IRL: '372', ISL: '352', USA: '840', CAN: '124', CHN: '156',
  IRN: '364', ISR: '376', SYR: '760', IRQ: '368', PRK: '408', KOR: '410', JPN: '392', IND: '356', PAK: '586',
  TWN: '158', SAU: '682', EGY: '818', UZB: '860', TKM: '795', KGZ: '417', TJK: '762', MNG: '496', AFG: '004',
};

/** Build the reusable data object from a world-atlas TopoJSON (+ optional Natural Earth rivers/lakes). */
export function prepareData(topo, rivers = null, lakes = null) {
  topo = JSON.parse(JSON.stringify(topo));
  fixCrimea(topo);
  const col = topo.objects.countries;
  const countries = col.geometries.map((g) => {
    const f = feature(topo, g);
    const polys = !f.geometry ? [] : f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [];
    // planar copies with per-polygon boxes, for fast label placement tests
    const flat = polys.map((rings) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const [x, y] of rings[0]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      return { rings, box: [x0, y0, x1, y1] };
    });
    return { id: String(g.id), name: String(g.properties?.name || ''), f, bounds: geoBounds(f), flat };
  });
  return {
    countries,
    byName: new Map(countries.map((c) => [c.name.toLowerCase(), c.id])),
    borders: mesh(topo, col, (x, y) => x !== y),
    coast: mesh(topo, col, (x, y) => x === y),
    ruua: mesh(topo, col, (x, y) => (x.id === '643' && y.id === '804') || (x.id === '804' && y.id === '643')),
    rivers,
    lakes,
  };
}

/** Planar point-in-country test (even-odd over all rings); fine for picking label positions. */
function inside(c, lon, lat) {
  for (const { rings, box } of c.flat) {
    if (lon < box[0] || lon > box[2] || lat < box[1] || lat > box[3]) continue;
    let inPoly = false;
    for (const ring of rings) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [xi, yi] = ring[i];
        const [xj, yj] = ring[j];
        if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inPoly = !inPoly;
      }
    }
    if (inPoly) return true;
  }
  return false;
}

/** Move the Crimea polygon from Russia's geometry to Ukraine's (Natural Earth draws the de facto line). */
function fixCrimea(topo) {
  const col = topo.objects.countries;
  const ru = col.geometries.find((g) => g.id === '643');
  const ua = col.geometries.find((g) => g.id === '804');
  if (!ru || !ua || ru.type !== 'MultiPolygon') return;
  const keep = [];
  for (const poly of ru.arcs) {
    const f = feature(topo, { type: 'Polygon', arcs: poly });
    const [lon, lat] = geoCentroid(f);
    if (lon > 32 && lon < 36.8 && lat > 44.2 && lat < 46.3) {
      if (ua.type === 'Polygon') {
        ua.type = 'MultiPolygon';
        ua.arcs = [ua.arcs, poly];
      } else ua.arcs.push(poly);
    } else keep.push(poly);
  }
  ru.arcs = keep;
}

/** Resolve "Ukraine", "UKR" or "804" to a world-atlas id. */
export function countryId(data, v) {
  const s = String(v).trim();
  if (/^\d+$/.test(s)) return s.padStart(3, '0');
  if (ISO3[s.toUpperCase()]) return ISO3[s.toUpperCase()];
  return data.byName.get(s.toLowerCase()) || s;
}

/** Parse "lon,lat,Label,type" strings (the format the CLI and the site's map tool use). */
export function parseMarker(s) {
  const parts = s.split(',');
  const [lon, lat] = parts;
  let rest = parts.slice(2);
  let type = 'hit';
  if (rest.length > 1 && MARKER_TYPES.includes(rest[rest.length - 1].trim())) {
    type = rest[rest.length - 1].trim();
    rest = rest.slice(0, -1);
  }
  return { lon: +lon, lat: +lat, label: rest.join(',').trim(), type };
}

const smooth = (a, b, t) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/**
 * Bounding box for frame t (0..1) of a zoom from box `a` to box `b`.
 * The centre moves smoothly and the span shrinks geometrically, which reads as a steady camera push-in.
 */
export function zoomBox(a, b, t) {
  const e = easeInOut(Math.min(1, Math.max(0, t)));
  const ca = [(a[0] + a[2]) / 2, (a[1] + a[3]) / 2];
  const cb = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const wa = a[2] - a[0], wb = b[2] - b[0];
  const ha = a[3] - a[1], hb = b[3] - b[1];
  const w = wa * Math.pow(wb / wa, e);
  const h = ha * Math.pow(hb / ha, e);
  // centre follows the span (not the clock) so the target never drifts off screen mid-zoom
  const k = wa === wb ? e : (wa - w) / (wa - wb);
  const cx = ca[0] + (cb[0] - ca[0]) * k;
  const cy = ca[1] + (cb[1] - ca[1]) * k;
  return [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function spaced(ctx, text, x, y, track) {
  let cx = x;
  for (const ch of text) {
    ctx.fillText(ch, cx, y);
    cx += ctx.measureText(ch).width + track;
  }
}
const spacedWidth = (ctx, text, track) => ctx.measureText(text).width + track * Math.max(0, text.length - 1);
const overlaps = (r, list) => list.some((q) => r.x < q.x + q.w && r.x + r.w > q.x && r.y < q.y + q.h && r.y + r.h > q.y);

function shade(hex, p) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.round(Math.min(255, Math.max(0, p < 0 ? c * (1 + p) : c + (255 - c) * p)));
  return `#${((f((n >> 16) & 255) << 16) | (f((n >> 8) & 255) << 8) | f(n & 255)).toString(16).padStart(6, '0')}`;
}

/** Patterns are built once per environment and reused across frames. */
const patternCache = new WeakMap();
function patterns(env) {
  if (patternCache.has(env)) return patternCache.get(env);
  const g = env.createCanvas(160, 160);
  const gx = g.getContext('2d');
  const img = gx.createImageData(160, 160);
  let seed = 1234567;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = rnd() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = rnd() * 255 * 0.11;
  }
  gx.putImageData(img, 0, 0);
  const h = env.createCanvas(14, 14);
  const hx = h.getContext('2d');
  hx.strokeStyle = 'rgba(255,160,170,.10)';
  hx.lineWidth = 1.4;
  hx.beginPath();
  hx.moveTo(-2, 16);
  hx.lineTo(16, -2);
  hx.stroke();
  const p = { grain: g, hatch: h };
  patternCache.set(env, p);
  return p;
}

/**
 * Draw a map.
 *
 * options:
 *   width, height     output size in px (default 1920×1080)
 *   bbox              [minLon, minLat, maxLon, maxLat] area to show (required)
 *   highlight         countries to tint: names, ISO3 or numeric codes (default ['UKR'])
 *   tint              hex colour for highlighted countries other than Ukraine/Russia
 *   markers           [{lon, lat, label, type}] type: hit · city · base · front · label (text only)
 *                     labels may carry a second line after "~": "Kyiv~Capital"
 *   arrows            [[[lon,lat],[lon,lat]], …] curved arrows
 *   title             title card (top right), holds the legend
 *   legendNames       { hit: 'Reported strike', … } custom legend wording
 *   countryLabels     automatic country names (default true)
 *   legend            legend strip when there is no title card (default true)
 *   rivers            rivers and lakes (default true, needs data.rivers/lakes)
 *   reveal            0..1 — how far markers, labels and the title card have faded in (animation; default 1)
 *
 * env: { createCanvas(w, h) } — used once to build texture patterns.
 */
export function drawMap(ctx, data, opt, env) {
  const W = opt.width || 1920;
  const H = opt.height || 1080;
  const s = Math.min(W, H) / 900; // text and strokes follow the short side, so vertical shorts stay readable
  const b = opt.bbox;
  if (!b || b.length !== 4) throw new Error('bbox [minLon, minLat, maxLon, maxLat] is required');
  const hl = new Set((opt.highlight ?? ['UKR']).map((v) => countryId(data, v)));
  const m = (opt.markers || []).map((k) => (typeof k === 'string' ? parseMarker(k) : { type: 'hit', label: '', ...k }));
  const a = opt.arrows || [];
  const ln = opt.legendNames || {};
  const cl = opt.countryLabels !== false;
  const lg = opt.legend !== false;
  const lt = opt.title || '';
  const reveal = opt.reveal ?? 1;
  const ht = opt.tint && /^#?[0-9a-f]{6}$/i.test(opt.tint) ? '#' + opt.tint.replace('#', '') : '';
  const P = patterns(env);

  const boxGeo = { type: 'Feature', properties: {}, geometry: { type: 'MultiPoint', coordinates: [[b[0], b[1]], [b[2], b[3]]] } };
  const pad = 30 * s;
  const proj = geoMercator().fitExtent([[pad, pad], [W - pad, H - pad]], boxGeo);
  const projClip = geoMercator().scale(proj.scale()).translate(proj.translate()).clipExtent([[-60 * s, -60 * s], [W + 60 * s, H + 60 * s]]);
  const path = geoPath(projClip, ctx);
  // only countries that can touch the view are drawn (big speed-up for zoomed-in maps and video frames)
  const tl = proj.invert([0, 0]);
  const br = proj.invert([W, H]);
  const vx0 = tl[0] - 2, vx1 = br[0] + 2, vy0 = br[1] - 2, vy1 = tl[1] + 2;
  const countries = data.countries.filter(({ bounds: [[x0, y0], [x1, y1]] }) => (x0 > x1 || (x1 >= vx0 && x0 <= vx1)) && y1 >= vy0 && y0 <= vy1);

  ctx.save();
  ctx.textAlign = 'left';

  // ---------- sea ----------
  const sea = ctx.createLinearGradient(0, 0, 0, H);
  sea.addColorStop(0, C.seaTop);
  sea.addColorStop(1, C.seaBottom);
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, W, H);
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.42, 60 * s, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
  glow.addColorStop(0, 'rgba(60,120,190,.16)');
  glow.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  const span = Math.max(b[2] - b[0], b[3] - b[1]);
  ctx.beginPath();
  path(geoGraticule().step(span > 40 ? [10, 10] : [2, 2])());
  ctx.strokeStyle = C.grat;
  ctx.lineWidth = 1 * s;
  ctx.stroke();

  // coastal shelf
  ctx.save();
  ctx.beginPath();
  path(data.coast);
  ctx.strokeStyle = C.shelf;
  ctx.lineWidth = 22 * s;
  if ('filter' in ctx) ctx.filter = `blur(${10 * s}px)`;
  ctx.stroke();
  ctx.restore();

  // ---------- land ----------
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)';
  ctx.shadowBlur = 26 * s;
  ctx.shadowOffsetY = 8 * s;
  ctx.fillStyle = C.land;
  ctx.beginPath();
  for (const c of countries) path(c.f);
  ctx.fill();
  ctx.restore();

  const hatchRu = ctx.createPattern(P.hatch, 'repeat');
  for (const c of countries) {
    const fill = c.id === '804' && hl.has('804') ? C.ua : c.id === '643' && hl.has('643') ? C.ru : hl.has(c.id) ? ht || C.tint : C.land;
    if (fill === C.land) continue;
    ctx.beginPath();
    path(c.f);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, fill);
    g.addColorStop(1, shade(fill, -0.18));
    ctx.fillStyle = g;
    ctx.fill();
    if (c.id === '643' && hl.has('643')) {
      ctx.fillStyle = hatchRu;
      ctx.fill();
    }
  }

  if (opt.rivers !== false && data.lakes) {
    ctx.beginPath();
    path(data.lakes);
    ctx.fillStyle = '#0d2748';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,175,230,.35)';
    ctx.lineWidth = 1 * s;
    ctx.stroke();
  }
  if (opt.rivers !== false && data.rivers && span < 45) {
    ctx.save();
    ctx.strokeStyle = C.river;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const [lo, hi, w] of [[0, 2, 2.6], [3, 4, 1.8], [5, 99, 1.1]]) {
      ctx.beginPath();
      for (const r of data.rivers.features) {
        const rank = Number(r.properties?.scalerank ?? 6);
        if (rank >= lo && rank <= hi) path(r);
      }
      ctx.lineWidth = w * s;
      ctx.stroke();
    }
    ctx.restore();
  }

  // grain over the land
  ctx.save();
  ctx.beginPath();
  for (const c of countries) path(c.f);
  ctx.clip();
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = ctx.createPattern(P.grain, 'repeat');
  ctx.fillRect(0, 0, W, H);
  ctx.restore();

  ctx.beginPath();
  path(data.coast);
  ctx.strokeStyle = C.coast;
  ctx.lineWidth = 1.2 * s;
  ctx.stroke();

  ctx.beginPath();
  path(data.borders);
  ctx.strokeStyle = C.borderShadow;
  ctx.lineWidth = 4.5 * s;
  ctx.stroke();
  ctx.strokeStyle = C.border;
  ctx.lineWidth = 1.6 * s;
  ctx.stroke();
  if (hl.has('804') && hl.has('643')) {
    ctx.beginPath();
    path(data.ruua);
    ctx.strokeStyle = 'rgba(255,205,120,.85)';
    ctx.lineWidth = 2.4 * s;
    ctx.setLineDash([10 * s, 6 * s]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // ---------- labels ----------
  const placed = m
    .filter((k) => k.type !== 'label')
    .map((k) => {
      const [x, y] = proj([k.lon, k.lat]);
      return { x: x - 20 * s, y: y - 20 * s, w: 40 * s, h: 40 * s };
    });
  const manualLabels = m.filter((k) => k.type === 'label');
  const kinds = ['hit', 'front', 'base', 'city'].filter((t) => m.some((k) => k.type === t));
  const names = { hit: 'Strike / incident', front: 'Front line / clash', base: 'Military site', city: 'City', ...ln };
  const titleRows = kinds.filter((t) => t !== 'city' || ln.city);
  if (lt) placed.push({ x: Math.max(0, W - 640 * s), y: 16 * s, w: Math.min(W, 624 * s), h: (90 + titleRows.length * 32) * s });

  if (cl) {
    ctx.textBaseline = 'middle';
    const GX = 28, GY = 16;
    const grid = [];
    for (let i = 0; i < GX; i++)
      for (let j = 0; j < GY; j++) {
        const ll = proj.invert([60 * s + (i * (W - 120 * s)) / (GX - 1), 60 * s + (j * (H - 160 * s)) / (GY - 1)]);
        if (ll) grid.push(ll);
      }
    const cand = countries
      .filter((c) => c.name)
      .map((c) => {
        const [[x0, y0], [x1, y1]] = c.bounds;
        const wraps = x0 > x1;
        const pts = grid.filter(([lon, lat]) => (wraps || (lon >= x0 - 0.01 && lon <= x1 + 0.01)) && lat >= y0 - 0.01 && lat <= y1 + 0.01 && inside(c, lon, lat));
        if (pts.length < 3) return null;
        const mx = pts.reduce((t, p) => t + p[0], 0) / pts.length;
        const my = pts.reduce((t, p) => t + p[1], 0) / pts.length;
        // inside points nearest the middle first; the label falls back to the next one if something is in the way
        const order = pts.slice().sort((p, q) => Math.hypot(p[0] - mx, p[1] - my) - Math.hypot(q[0] - mx, q[1] - my)).slice(0, 8);
        return { c, order, n: pts.length };
      })
      .filter(Boolean)
      .sort((p, q) => q.n - p.n);
    for (const { c, order } of cand) {
      if (manualLabels.some((k) => k.label.trim().toLowerCase() === c.name.toLowerCase())) continue;
      const big = hl.has(c.id);
      const name = c.name.replace('Bosnia and Herz.', 'Bosnia').toUpperCase();
      ctx.font = `${big ? 800 : 700} ${(big ? 30 : 21) * s}px ${FONT_HEAD}`;
      const track = (big ? 6 : 4) * s;
      const tw = spacedWidth(ctx, name, track);
      for (const ll of order) {
        const [x, y] = proj(ll);
        const r = { x: x - tw / 2 - 6 * s, y: y - 18 * s, w: tw + 12 * s, h: 36 * s };
        if (r.x < 20 * s || r.x + r.w > W - 20 * s || overlaps(r, placed)) continue;
        placed.push(r);
        ctx.fillStyle = big ? 'rgba(235,242,250,.55)' : 'rgba(205,220,238,.34)';
        spaced(ctx, name, x - tw / 2, y, track);
        break;
      }
    }
  }

  ctx.globalAlpha = smooth(0, 0.6, reveal);
  for (const k of manualLabels) {
    const [x, y] = proj([k.lon, k.lat]);
    const t = k.label.toUpperCase();
    ctx.font = `600 ${22 * s}px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    const tw = spacedWidth(ctx, t, 3 * s);
    ctx.fillStyle = 'rgba(205,224,244,.72)';
    spaced(ctx, t, x - tw / 2, y, 3 * s);
    placed.push({ x: x - tw / 2 - 6 * s, y: y - 16 * s, w: tw + 12 * s, h: 32 * s });
  }

  // ---------- arrows: drawn progressively during the reveal ----------
  const grow = smooth(0.1, 0.9, reveal);
  ctx.globalAlpha = 1;
  for (const [from, to] of a) {
    if (grow <= 0) break;
    const p0 = proj(from);
    const p1f = proj(to);
    const dx = p1f[0] - p0[0];
    const dy = p1f[1] - p0[1];
    const len = Math.hypot(dx, dy) || 1;
    const cx = (p0[0] + p1f[0]) / 2 - (dy / len) * len * 0.18;
    const cy = (p0[1] + p1f[1]) / 2 + (dx / len) * len * 0.18;
    const q = (t) => [
      (1 - t) * (1 - t) * p0[0] + 2 * (1 - t) * t * cx + t * t * p1f[0],
      (1 - t) * (1 - t) * p0[1] + 2 * (1 - t) * t * cy + t * t * p1f[1],
    ];
    const p1 = q(grow);
    const ctl = [(1 - grow) * p0[0] + grow * cx, (1 - grow) * p0[1] + grow * cy];
    ctx.save();
    ctx.lineCap = 'round';
    ctx.shadowColor = 'rgba(255,176,32,.6)';
    ctx.shadowBlur = 14 * s;
    const gr = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
    gr.addColorStop(0, 'rgba(255,176,32,.15)');
    gr.addColorStop(1, 'rgba(255,196,64,1)');
    ctx.strokeStyle = gr;
    ctx.lineWidth = 5 * s;
    ctx.setLineDash([2 * s, 12 * s]);
    ctx.beginPath();
    ctx.moveTo(p0[0], p0[1]);
    ctx.quadraticCurveTo(ctl[0], ctl[1], p1[0], p1[1]);
    ctx.stroke();
    ctx.setLineDash([]);
    const ang = Math.atan2(p1[1] - ctl[1], p1[0] - ctl[0]);
    ctx.fillStyle = '#ffc440';
    ctx.beginPath();
    ctx.moveTo(p1[0], p1[1]);
    ctx.lineTo(p1[0] - 24 * s * Math.cos(ang - 0.42), p1[1] - 24 * s * Math.sin(ang - 0.42));
    ctx.lineTo(p1[0] - 16 * s * Math.cos(ang), p1[1] - 16 * s * Math.sin(ang));
    ctx.lineTo(p1[0] - 24 * s * Math.cos(ang + 0.42), p1[1] - 24 * s * Math.sin(ang + 0.42));
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // ---------- markers: pop in one after another ----------
  const colorOf = (t) => (t === 'city' ? C.city : t === 'base' ? C.base : t === 'front' ? C.front : C.hit);
  const pts = m.filter((k) => k.type !== 'label');
  pts.forEach((k, i) => {
    const start = pts.length > 1 ? (i / pts.length) * 0.5 : 0;
    const al = smooth(start, start + 0.35, reveal);
    if (al <= 0) return;
    const pop = 0.6 + 0.4 * al;
    const [x, y] = proj([k.lon, k.lat]);
    const col = colorOf(k.type);
    ctx.save();
    ctx.globalAlpha = al;
    if (k.type === 'hit' || k.type === 'front') {
      const g = ctx.createRadialGradient(x, y, 0, x, y, 70 * s);
      g.addColorStop(0, k.type === 'hit' ? 'rgba(255,59,48,.55)' : 'rgba(255,176,32,.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 70 * s, 0, Math.PI * 2);
      ctx.fill();
      for (const [rad, ra] of [[34, 0.35], [22, 0.7]]) {
        ctx.strokeStyle = k.type === 'hit' ? `rgba(255,90,80,${ra})` : `rgba(255,190,70,${ra})`;
        ctx.lineWidth = 2 * s;
        ctx.beginPath();
        ctx.arc(x, y, rad * s * pop, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = col;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3.5 * s;
      ctx.beginPath();
      ctx.arc(x, y, 11 * s * pop, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (k.type === 'base') {
      ctx.shadowColor = 'rgba(61,155,255,.7)';
      ctx.shadowBlur = 18 * s;
      ctx.fillStyle = col;
      ctx.strokeStyle = '#eaf4ff';
      ctx.lineWidth = 3 * s;
      const r = 14 * s * pop;
      ctx.beginPath();
      ctx.moveTo(x, y - r);
      ctx.lineTo(x + r, y);
      ctx.lineTo(x, y + r);
      ctx.lineTo(x - r, y);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = '#0a1426';
      ctx.beginPath();
      ctx.arc(x, y, 10 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, y, 6.5 * s * pop, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  });

  // marker labels
  pts.forEach((k, i) => {
    if (!k.label) return;
    const start = pts.length > 1 ? (i / pts.length) * 0.5 + 0.15 : 0.15;
    const al = smooth(start, start + 0.35, reveal);
    const [x, y] = proj([k.lon, k.lat]);
    const [t, sub = ''] = k.label.split('~');
    const strong = k.type === 'hit' || k.type === 'front';
    const f1 = `${strong ? 800 : 700} ${(strong ? 26 : 23) * s}px ${FONT_SANS}`;
    const f2 = `500 ${17 * s}px ${FONT_SANS}`;
    ctx.font = f1;
    const tw = ctx.measureText(t).width;
    ctx.font = f2;
    const sw = sub ? ctx.measureText(sub).width : 0;
    const ph = (sub ? 66 : strong ? 46 : 40) * s;
    const pw = Math.max(tw, sw) + 36 * s;
    const off = (strong ? 30 : 20) * s;
    const tries = [
      [x + off, y - ph / 2], [x - pw - off, y - ph / 2], [x + off, y - ph - 6 * s], [x + off, y + 6 * s],
      [x - pw - off, y - ph - 6 * s], [x - pw - off, y + 6 * s], [x - pw / 2, y - ph - off], [x - pw / 2, y + off],
    ];
    let pick = tries[0];
    for (const [lx, ly] of tries) {
      const r = { x: lx, y: ly, w: pw, h: ph };
      if (r.x < 14 * s || r.x + r.w > W - 14 * s || r.y < 14 * s || r.y + r.h > H - 70 * s) continue;
      if (!overlaps(r, placed)) { pick = [lx, ly]; break; }
    }
    const [lx, ly] = pick;
    placed.push({ x: lx, y: ly, w: pw, h: ph });
    if (al <= 0) return;
    ctx.save();
    ctx.globalAlpha = al;
    ctx.strokeStyle = 'rgba(235,242,250,.45)';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(Math.max(lx, Math.min(x, lx + pw)), Math.max(ly, Math.min(y, ly + ph)));
    ctx.stroke();
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.45)';
    ctx.shadowBlur = 16 * s;
    ctx.shadowOffsetY = 4 * s;
    roundRect(ctx, lx, ly, pw, ph, 9 * s);
    ctx.fillStyle = strong ? 'rgba(16,10,14,.9)' : 'rgba(7,14,28,.86)';
    ctx.fill();
    ctx.restore();
    roundRect(ctx, lx, ly, pw, ph, 9 * s);
    ctx.strokeStyle = 'rgba(255,255,255,.10)';
    ctx.lineWidth = 1 * s;
    ctx.stroke();
    ctx.fillStyle = colorOf(k.type);
    roundRect(ctx, lx + 8 * s, ly + 9 * s, 5 * s, ph - 18 * s, 2.5 * s);
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.fillStyle = C.ink;
    ctx.font = f1;
    ctx.fillText(t, lx + 22 * s, sub ? ly + 23 * s : ly + ph / 2 + 1 * s);
    if (sub) {
      ctx.font = f2;
      ctx.fillStyle = 'rgba(215,228,243,.82)';
      ctx.fillText(sub, lx + 22 * s, ly + 47 * s);
    }
    ctx.restore();
  });

  // ---------- vignette ----------
  const v = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.45, W / 2, H / 2, Math.max(W, H) * 0.72);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(0,4,12,.55)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, W, H);

  // ---------- title card or legend ----------
  let lx = 26 * s;
  const ly = H - 34 * s;
  if (lt) {
    const al = smooth(0.2, 0.7, reveal);
    ctx.save();
    ctx.globalAlpha = al;
    ctx.translate(0, (1 - al) * -12 * s);
    ctx.font = `800 ${30 * s}px ${FONT_HEAD}`;
    const tW = ctx.measureText(lt).width;
    ctx.font = `500 ${18 * s}px ${FONT_SANS}`;
    const iW = Math.max(0, ...titleRows.map((t) => ctx.measureText(names[t]).width + 34 * s));
    const cw = Math.max(tW, iW) + 48 * s;
    const ch = (70 + titleRows.length * 32 + 10) * s;
    const cx0 = W - cw - 26 * s;
    const cy0 = 26 * s;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.5)';
    ctx.shadowBlur = 24 * s;
    ctx.shadowOffsetY = 6 * s;
    roundRect(ctx, cx0, cy0, cw, ch, 12 * s);
    ctx.fillStyle = 'rgba(7,13,26,.9)';
    ctx.fill();
    ctx.restore();
    roundRect(ctx, cx0, cy0, cw, ch, 12 * s);
    ctx.strokeStyle = 'rgba(255,255,255,.10)';
    ctx.lineWidth = 1 * s;
    ctx.stroke();
    ctx.fillStyle = C.hit;
    roundRect(ctx, cx0 + 24 * s, cy0 + 20 * s, 40 * s, 4 * s, 2 * s);
    ctx.fill();
    ctx.font = `800 ${30 * s}px ${FONT_HEAD}`;
    ctx.fillStyle = C.ink;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(lt, cx0 + 24 * s, cy0 + 58 * s);
    ctx.font = `500 ${18 * s}px ${FONT_SANS}`;
    ctx.textBaseline = 'middle';
    titleRows.forEach((t, i) => {
      const yy = cy0 + (86 + i * 32) * s;
      ctx.fillStyle = colorOf(t);
      ctx.beginPath();
      if (t === 'base') {
        ctx.moveTo(cx0 + 32 * s, yy - 8 * s);
        ctx.lineTo(cx0 + 40 * s, yy);
        ctx.lineTo(cx0 + 32 * s, yy + 8 * s);
        ctx.lineTo(cx0 + 24 * s, yy);
        ctx.closePath();
      } else ctx.arc(cx0 + 32 * s, yy, 7 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(220,232,246,.86)';
      ctx.fillText(names[t], cx0 + 50 * s, yy + 1 * s);
    });
    ctx.restore();
  }
  if (lg && kinds.length && !lt) {
    ctx.save();
    ctx.globalAlpha = smooth(0.3, 0.8, reveal);
    ctx.font = `600 ${17 * s}px ${FONT_SANS}`;
    const items = kinds.map((t) => ({ t, w: ctx.measureText(names[t]).width + 34 * s }));
    if (hl.has('643') && hl.has('804')) items.push({ t: 'ruua', w: ctx.measureText('RU–UA border').width + 44 * s });
    const total = items.reduce((t, i) => t + i.w + 14 * s, 10 * s);
    roundRect(ctx, 16 * s, ly - 20 * s, total, 40 * s, 20 * s);
    ctx.fillStyle = 'rgba(6,12,24,.72)';
    ctx.fill();
    lx = 30 * s;
    ctx.textBaseline = 'middle';
    for (const it of items) {
      if (it.t === 'ruua') {
        ctx.strokeStyle = 'rgba(255,205,120,.9)';
        ctx.lineWidth = 2.4 * s;
        ctx.setLineDash([7 * s, 4 * s]);
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(lx + 26 * s, ly);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = C.muted;
        ctx.fillText('RU–UA border', lx + 34 * s, ly + 1 * s);
      } else {
        ctx.fillStyle = colorOf(it.t);
        ctx.beginPath();
        if (it.t === 'base') {
          ctx.moveTo(lx + 8 * s, ly - 8 * s);
          ctx.lineTo(lx + 16 * s, ly);
          ctx.lineTo(lx + 8 * s, ly + 8 * s);
          ctx.lineTo(lx, ly);
          ctx.closePath();
        } else ctx.arc(lx + 8 * s, ly, (it.t === 'city' ? 5.5 : 7) * s, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = C.muted;
        ctx.fillText(names[it.t], lx + 24 * s, ly + 1 * s);
      }
      lx += it.w + 14 * s;
    }
    lx += 14 * s;
    ctx.restore();
  }

  // ---------- scale bar ----------
  {
    const y0 = H / 2;
    const xA = W / 2 - 100 * s;
    const xB = W / 2 + 100 * s;
    const km = geoDistance(proj.invert([xA, y0]), proj.invert([xB, y0])) * 6371;
    const nice = [10, 20, 25, 50, 100, 150, 200, 250, 500, 1000, 2000].reduce((q, n) => (Math.abs(n - km) < Math.abs(q - km) ? n : q), 100);
    const px = (nice / km) * 200 * s;
    const sx = Math.max(lx, 26 * s);
    const sy = H - 34 * s;
    ctx.strokeStyle = 'rgba(230,238,248,.8)';
    ctx.lineWidth = 2 * s;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 6 * s);
    ctx.lineTo(sx, sy + 4 * s);
    ctx.lineTo(sx + px, sy + 4 * s);
    ctx.lineTo(sx + px, sy - 6 * s);
    ctx.stroke();
    ctx.font = `600 ${16 * s}px ${FONT_SANS}`;
    ctx.fillStyle = C.muted;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(`${nice.toLocaleString('en-US')} km`, sx + px + 10 * s, sy + 5 * s);
  }

  // ---------- compass ----------
  if (!lt) {
    const cx = W - 58 * s;
    const cy = 62 * s;
    ctx.save();
    ctx.fillStyle = 'rgba(6,12,24,.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, 30 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(230,238,248,.35)';
    ctx.lineWidth = 1.2 * s;
    ctx.stroke();
    ctx.fillStyle = C.hit;
    ctx.beginPath();
    ctx.moveTo(cx, cy - 22 * s);
    ctx.lineTo(cx + 7 * s, cy);
    ctx.lineTo(cx - 7 * s, cy);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(230,238,248,.75)';
    ctx.beginPath();
    ctx.moveTo(cx, cy + 22 * s);
    ctx.lineTo(cx + 7 * s, cy);
    ctx.lineTo(cx - 7 * s, cy);
    ctx.closePath();
    ctx.fill();
    ctx.font = `800 ${13 * s}px ${FONT_HEAD}`;
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('N', cx, cy - 40 * s);
    ctx.restore();
  }

  // ---------- credit (always drawn; required by the licence) ----------
  drawCredit(ctx, W, H, s);

  ctx.strokeStyle = 'rgba(255,255,255,.06)';
  ctx.lineWidth = 2 * s;
  ctx.strokeRect(1, 1, W - 2, H - 2);
  ctx.restore();
  return { projection: proj };
}

export function drawCredit(ctx, W, H, s = Math.min(W, H) / 900) {
  ctx.save();
  ctx.font = `600 ${16 * s}px ${FONT_SANS}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  const tw = ctx.measureText(CREDIT).width;
  roundRect(ctx, W - tw - 34 * s, H - 46 * s, tw + 22 * s, 32 * s, 16 * s);
  ctx.fillStyle = 'rgba(4,10,22,.62)';
  ctx.fill();
  ctx.fillStyle = 'rgba(232,240,250,.9)';
  ctx.fillText(CREDIT, W - 23 * s, H - 24 * s);
  ctx.restore();
}
