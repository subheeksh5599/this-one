// Runs the engine in the browser. OpenCV is large, so it loads only when a photo is compared.
import { describe, locate, release } from '../engine/locate.js';

let loading;
function opencv() {
  loading ??= import('@techstark/opencv-js').then(async ({ default: cv }) => {
    // This module has its own `then` that resolves to itself, so awaiting or returning it never ends.
    if (!cv.Mat) await new Promise((done) => { cv.onRuntimeInitialized = () => done(); });
    return { cv };
  });
  loading.catch(() => { loading = undefined; });
  return loading;
}

function grayscale(cv, canvas) {
  const { width, height } = canvas;
  const rgba = cv.matFromImageData(canvas.getContext('2d').getImageData(0, 0, width, height));
  const gray = new cv.Mat();
  cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
  rgba.delete();
  return gray;
}

export async function compare(reference, view, spot) {
  const { cv } = await opencv();
  const a = describe(cv, grayscale(cv, reference));
  const b = describe(cv, grayscale(cv, view));
  try {
    return locate(cv, a, b, spot);
  } finally {
    release(a);
    release(b);
  }
}
