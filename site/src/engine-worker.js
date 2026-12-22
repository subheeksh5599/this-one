// Runs the app's own engine off the main thread, so the page stays usable while photos are compared.
import cv from '@techstark/opencv-js';
import { describe, locate, pair } from '../../engine/locate.js';

// This module has its own `then` that resolves to itself, so awaiting or returning it never ends,
// and so does a dynamic import() of it. The whole worker is loaded on demand instead.
const ready = new Promise((done) => {
  if (cv.Mat) done();
  else cv.onRuntimeInitialized = () => done();
});

const photos = new Map(); // features, once per photo
const matches = new Map(); // matched details, once per pair of photos

function read({ key, pixels }) {
  if (photos.has(key)) return photos.get(key);
  const rgba = cv.matFromImageData(pixels);
  const gray = new cv.Mat();
  cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
  rgba.delete();
  photos.set(key, describe(cv, gray));
  return photos.get(key);
}

onmessage = async ({ data: { id, mark, view, spot } }) => {
  try {
    await ready;
    const started = performance.now();
    const a = read(mark);
    const b = read(view);
    const key = `${mark.key} ${view.key}`;
    if (!matches.has(key)) matches.set(key, pair(cv, a, b));
    const pairs = matches.get(key);
    const { found, evidence } = locate(cv, a, b, spot, pairs);
    postMessage({ id, found, evidence, pairs, ms: performance.now() - started });
  } catch (error) {
    postMessage({ id, error: String(error?.message ?? error) });
  }
};
