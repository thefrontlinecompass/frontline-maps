/**
 * Node renderer: PNG/JPEG stills and MP4 zoom videos (needs ffmpeg on PATH for video).
 */
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { readFileSync, existsSync, mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { prepareData, drawMap, zoomBox } from './core.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

let fontsReady = false;
function loadFonts() {
  if (fontsReady) return;
  for (const [file, family] of [
    ['archivo-700.ttf', 'Archivo'], ['archivo-800.ttf', 'Archivo'],
    ['geist-sans-500.ttf', 'Geist Sans'], ['geist-sans-600.ttf', 'Geist Sans'],
    ['geist-sans-700.ttf', 'Geist Sans'], ['geist-sans-800.ttf', 'Geist Sans'],
  ]) GlobalFonts.registerFromPath(join(ROOT, 'fonts', file), family);
  fontsReady = true;
}

let cached = null;
export function loadData() {
  if (cached) return cached;
  const j = (f) => JSON.parse(readFileSync(join(ROOT, 'data', f), 'utf8'));
  cached = prepareData(j('countries-50m.json'), j('rivers-50m.json'), j('lakes-50m.json'));
  return cached;
}

export const presets = JSON.parse(readFileSync(join(ROOT, 'presets', 'regions.json'), 'utf8'));

const env = { createCanvas: (w, h) => createCanvas(w, h) };

/** Apply a named preset ("ukraine", "black-sea", …) underneath explicit options. */
export function withPreset(opt) {
  if (!opt.region) return opt;
  const p = presets[opt.region];
  if (!p) throw new Error(`Unknown region "${opt.region}". Known: ${Object.keys(presets).join(', ')}`);
  return { bbox: p.bbox, highlight: p.highlight, ...opt };
}

/** Render one still. Returns a Buffer (PNG by default, JPEG when format is 'jpeg'). */
export async function renderMap(options, format = 'png') {
  loadFonts();
  const opt = withPreset({ width: 1920, height: 1080, ...options });
  const canvas = createCanvas(opt.width, opt.height);
  drawMap(canvas.getContext('2d'), loadData(), opt, env);
  return format === 'jpeg' ? canvas.encode('jpeg', 92) : canvas.encode('png');
}

export async function saveMap(options, file) {
  if (dirname(file)) mkdirSync(dirname(file), { recursive: true });
  const buf = await renderMap(options, /\.jpe?g$/i.test(file) ? 'jpeg' : 'png');
  await writeFile(file, buf);
  return file;
}

/**
 * Render an MP4: a camera zoom from `from` (bbox or preset name, default "europe") to the target map,
 * then markers, arrows and the title card animate in, then a hold.
 */
export async function renderZoomVideo(options, file, { fps = 30, zoomSeconds = 3, revealSeconds = 1.5, holdSeconds = 2.5, from = 'europe' } = {}) {
  loadFonts();
  const opt = withPreset({ width: 1920, height: 1080, ...options });
  const start = Array.isArray(from) ? from : (presets[from] || presets.europe).bbox;
  const data = loadData();
  const canvas = createCanvas(opt.width, opt.height);
  const ctx = canvas.getContext('2d');
  const total = Math.round((zoomSeconds + revealSeconds + holdSeconds) * fps);
  if (dirname(file)) mkdirSync(dirname(file), { recursive: true });
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', file], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => { ff.on('error', rej); ff.on('close', (c) => (c === 0 ? res(file) : rej(new Error(`ffmpeg exited ${c}`)))); });
  const write = (buf) => new Promise((res) => (ff.stdin.write(buf) ? res() : ff.stdin.once('drain', res)));
  const zf = Math.round(zoomSeconds * fps);
  const rf = Math.round(revealSeconds * fps);
  for (let f = 0; f < total; f++) {
    const zt = zf ? Math.min(1, f / zf) : 1;
    const reveal = f < zf ? 0 : rf ? Math.min(1, (f - zf) / rf) : 1;
    drawMap(ctx, data, { ...opt, bbox: zoomBox(start, opt.bbox, zt), reveal, countryLabels: opt.countryLabels }, env);
    await write(await canvas.encode('jpeg', 93));
  }
  ff.stdin.end();
  return done;
}

export { existsSync };
