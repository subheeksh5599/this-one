// The engine with its photos held in memory. Runs in a worker, or on the page if workers are blocked.
import { createLock } from '../engine/lock.js';
import { describe, follow, inspect, locate, release } from '../engine/locate.js';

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

function read(cv, image, quick) {
  const rgba = cv.matFromImageData(image);
  const gray = new cv.Mat();
  cv.cvtColor(rgba, gray, cv.COLOR_RGBA2GRAY);
  rgba.delete();
  return describe(cv, gray, quick);
}

let reference;
let spot;
let lock;
let held = [];

const middleOf = (photo) => ({ x: photo.gray.cols / 2, y: photo.gray.rows / 2 });

export const matcher = {
  /** Loads OpenCV ahead of time. Must not return it: see the note on `then` above. */
  async warm() {
    await opencv();
  },

  /** Sets the marked photo and starts a new live run. */
  async begin({ image, mark, live }) {
    const { cv } = await opencv();
    matcher.end();
    reference = read(cv, image, live);
    spot = mark;
    lock = createLock({ follow: (a, b, point) => follow(cv, a, b, point) });
  },

  /** What the photo offers around a mark, before it is saved. */
  async inspect({ image, mark }) {
    const { cv } = await opencv();
    const photo = read(cv, image);
    try {
      return inspect(cv, photo, mark);
    } finally {
      release(photo);
    }
  },

  async compare({ image }) {
    const { cv } = await opencv();
    const view = read(cv, image);
    try {
      return locate(cv, reference, view, spot);
    } finally {
      release(view);
    }
  },

  /** One live frame. `dwelt` means the worker kept aiming at the same thing for the whole lock. */
  async track({ image }) {
    const { cv } = await opencv();
    const frame = read(cv, image, true);
    const result = locate(cv, reference, frame, spot);
    const step = lock.add(frame, result);
    const keep = lock.frames();
    let dwelt = false;
    if (step.state === 'locked') {
      const now = middleOf(frame);
      dwelt = keep.slice(0, -1).every((old) => {
        const then = follow(cv, old, frame, middleOf(old));
        return then && Math.hypot(then.point.x - now.x, then.point.y - now.y) <= Math.max(60, result.found.r);
      });
    }
    for (const old of [...held, frame]) if (!keep.includes(old)) release(old);
    held = keep;
    return { ...step, dwelt, evidence: result.evidence, details: [reference.count, frame.count] };
  },

  end() {
    held.forEach(release);
    held = [];
    if (reference) release(reference);
    reference = undefined;
    lock = undefined;
  },
};
