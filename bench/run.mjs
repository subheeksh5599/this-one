// Measures the shipped engine on real photos, using points the ETH3D authors matched across photos with
// COLMAP. Those are reliable but not surveyed ground truth. The photos are not redistributed here.
// Usage: node bench/run.mjs <folder containing the unpacked scenes> <scene> [scene...]
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, locate, pair, release } from '../engine/locate.js';
import { LIMITS, SIDE, doubt } from '../engine/rules.js';

const require = createRequire(import.meta.url);
let cv = require('@techstark/opencv-js');
if (cv instanceof Promise) cv = await cv;
else if (!cv.Mat) await new Promise((done) => { cv.onRuntimeInitialized = done; });

const [root, ...scenes] = process.argv.slice(2);
if (!root || !scenes.length) {
  console.error('usage: node bench/run.mjs <root> <scene> [scene...]');
  process.exit(2);
}
const PER_PAIR = 12;
const report = { measuredAt: new Date().toISOString(), limits: LIMITS, side: SIDE, scenes: {} };

for (const scene of scenes) {
  const images = join(root, scene, 'images/dslr_images_undistorted');
  const lines = readFileSync(join(root, scene, 'dslr_calibration_undistorted/images.txt'), 'utf8')
    .split('\n').filter((l) => !l.startsWith('#'));
  const photos = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const name = lines[i].trim().split(' ').at(-1)?.split('/').at(-1);
    if (!name || !readdirSync(images).includes(name)) continue;
    const source = sharp(join(images, name));
    const { width, height } = await source.metadata();
    const scale = SIDE / Math.max(width, height);
    const { data, info } = await source.resize({ width: Math.round(width * scale), height: Math.round(height * scale) }).grayscale().raw().toBuffer({ resolveWithObject: true });
    const gray = new cv.Mat(info.height, info.width, cv.CV_8UC1);
    for (let p = 0; p < gray.data.length; p++) gray.data[p] = data[p * info.channels];
    const q = lines[i + 1].trim().split(' ');
    const points = new Map();
    for (let k = 0; k + 2 < q.length; k += 3) {
      if (q[k + 2] !== '-1') points.set(+q[k + 2], { x: q[k] * scale, y: q[k + 1] * scale });
    }
    photos.push({ name, points, d: describe(cv, gray) });
  }
  const tally = { photos: photos.length, trials: 0, right: 0, close: 0, wrong: 0, refused: 0, reasons: {} };
  const errors = [];
  const times = [];
  const pairTimes = [];
  for (const a of photos) for (const b of photos) {
    if (a === b) continue;
    const shared = [...a.points.keys()].filter((id) => b.points.has(id)).sort((x, y) => x - y);
    if (shared.length < 40) continue;
    const pairing = performance.now();
    const pairs = pair(cv, a.d, b.d);
    pairTimes.push(performance.now() - pairing);
    const step = Math.max(1, Math.floor(shared.length / PER_PAIR));
    for (const id of shared.filter((_, i) => i % step === 0).slice(0, PER_PAIR)) {
      const started = performance.now();
      const { found, evidence } = locate(cv, a.d, b.d, { ...a.points.get(id), r: 30 }, pairs);
      times.push(performance.now() - started);
      tally.trials++;
      const why = found ? doubt(evidence) : 'different-place';
      if (why) {
        tally.refused++;
        tally.reasons[why] = (tally.reasons[why] ?? 0) + 1;
        continue;
      }
      const truth = b.points.get(id);
      const error = Math.hypot(found.x - truth.x, found.y - truth.y);
      errors.push(error);
      tally[error <= 20 ? 'right' : error <= 40 ? 'close' : 'wrong']++;
    }
  }
  const mid = (list) => list.sort((x, y) => x - y)[Math.floor(list.length / 2)];
  tally.medianErrorPx = errors.length ? +mid(errors).toFixed(2) : null;
  tally.medianPairMs = Math.round(mid(pairTimes));
  tally.medianLocateMs = Math.round(mid(times));
  report.scenes[scene] = tally;
  photos.forEach((p) => release(p.d));
  console.log(scene, tally);
}
mkdirSync('bench/results', { recursive: true });
writeFileSync('bench/results/latest.json', `${JSON.stringify(report, null, 2)}\n`);
