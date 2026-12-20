/**
 * frontline-maps for Remotion.
 *
 *   import { FrontlineMap, ZoomToRegion } from 'frontline-maps/remotion';
 *
 *   <ZoomToRegion from="europe" to="black-sea" title="Black Sea shipping"
 *     markers={['30.73,46.48,Odesa,city', '33.52,44.6,Sevastopol,base']} />
 *
 * Both components keep the credit "Map: Frontline Compass · thefrontlinecompass.com" on screen.
 * The CC BY 4.0 licence also asks you to credit "Map: Frontline Compass (https://thefrontlinecompass.com)"
 * with a link in your video description or end credits.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { continueRender, delayRender, interpolate, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import { drawMap, prepareData, zoomBox } from '../src/core.js';
import topo from '../data/countries-50m.json';
import rivers from '../data/rivers-50m.json';
import lakes from '../data/lakes-50m.json';
import presets from '../presets/regions.json';
import archivo700 from '../fonts/archivo-700.ttf';
import archivo800 from '../fonts/archivo-800.ttf';
import geist500 from '../fonts/geist-sans-500.ttf';
import geist600 from '../fonts/geist-sans-600.ttf';
import geist700 from '../fonts/geist-sans-700.ttf';
import geist800 from '../fonts/geist-sans-800.ttf';

type Box = [number, number, number, number];
type Region = keyof typeof presets | (string & {});
export type Marker = string | { lon: number; lat: number; label?: string; type?: 'hit' | 'city' | 'base' | 'front' | 'label' };

export type MapProps = {
  /** preset area name, e.g. "ukraine", "black-sea", "baltics" */
  region?: Region;
  /** [minLon, minLat, maxLon, maxLat]; overrides region */
  bbox?: Box;
  highlight?: string[];
  tint?: string;
  markers?: Marker[];
  arrows?: [[number, number], [number, number]][];
  title?: string;
  legendNames?: Record<string, string>;
  countryLabels?: boolean;
  legend?: boolean;
  rivers?: boolean;
};

let data: ReturnType<typeof prepareData> | null = null;
const getData = () => (data ??= prepareData(topo, rivers, lakes));
const env = { createCanvas: (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h }) };

let fontPromise: Promise<unknown> | null = null;
function loadFonts() {
  fontPromise ??= Promise.all(
    ([
      ['Archivo', archivo700, '700'], ['Archivo', archivo800, '800'],
      ['Geist Sans', geist500, '500'], ['Geist Sans', geist600, '600'],
      ['Geist Sans', geist700, '700'], ['Geist Sans', geist800, '800'],
    ] as const).map(async ([family, url, weight]) => {
      const f = new FontFace(family, `url(${url})`, { weight });
      await f.load();
      document.fonts.add(f);
    }),
  );
  return fontPromise;
}

function resolve(p: MapProps) {
  const pre = p.region ? (presets as Record<string, { bbox: number[]; highlight: string[] }>)[p.region] : undefined;
  if (p.region && !pre) throw new Error(`Unknown region "${p.region}"`);
  const bbox = (p.bbox ?? pre?.bbox) as Box | undefined;
  if (!bbox) throw new Error('Pass region or bbox');
  return { ...p, bbox, highlight: p.highlight ?? pre?.highlight };
}

function useFonts() {
  const [handle] = useState(() => delayRender('frontline-maps fonts'));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    loadFonts().then(() => { setReady(true); continueRender(handle); }, (e) => { console.error(e); setReady(true); continueRender(handle); });
  }, [handle]);
  return ready;
}

function Canvas({ draw }: { draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { width, height } = useVideoConfig();
  const ready = useFonts();
  useEffect(() => {
    if (!ready || !ref.current) return;
    draw(ref.current.getContext('2d')!, width, height);
  });
  return <canvas ref={ref} width={width} height={height} style={{ width: '100%', height: '100%', display: 'block' }} />;
}

/**
 * A still map. Markers, arrows and the title card animate in over `revealDurationInFrames`
 * (set it to 0 for a fully drawn map from the first frame).
 */
export const FrontlineMap: React.FC<MapProps & { revealStartFrame?: number; revealDurationInFrames?: number }> = ({
  revealStartFrame = 0,
  revealDurationInFrames = 45,
  ...props
}) => {
  const frame = useCurrentFrame();
  const opt = useMemo(() => resolve(props), [JSON.stringify(props)]);
  const reveal = revealDurationInFrames > 0 ? interpolate(frame, [revealStartFrame, revealStartFrame + revealDurationInFrames], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) : 1;
  return <Canvas draw={(ctx, width, height) => drawMap(ctx, getData(), { ...opt, width, height, reveal }, env)} />;
};

/**
 * A camera zoom from `from` (region name or bbox, default "europe") into the target area,
 * followed by the markers, arrows and title card animating in.
 */
export const ZoomToRegion: React.FC<
  Omit<MapProps, 'region'> & { from?: Region | Box; to?: Region; zoomDurationInFrames?: number; revealDurationInFrames?: number; startFrame?: number }
> = ({ from = 'europe', to, bbox, zoomDurationInFrames = 90, revealDurationInFrames = 45, startFrame = 0, ...props }) => {
  const frame = useCurrentFrame();
  const opt = useMemo(() => resolve({ ...props, region: to, bbox }), [JSON.stringify(props), to, JSON.stringify(bbox)]);
  const start = (Array.isArray(from) ? from : (presets as Record<string, { bbox: number[] }>)[from]?.bbox ?? presets.europe.bbox) as Box;
  const zt = interpolate(frame, [startFrame, startFrame + zoomDurationInFrames], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.linear });
  const reveal = interpolate(frame, [startFrame + zoomDurationInFrames, startFrame + zoomDurationInFrames + revealDurationInFrames], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <Canvas draw={(ctx, width, height) => drawMap(ctx, getData(), { ...opt, bbox: zoomBox(start, opt.bbox, zt), width, height, reveal }, env)} />;
};

export { presets };
