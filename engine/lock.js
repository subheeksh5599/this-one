// Turns a stream of live frames into one steady answer.
//
// One frame can be wrong, and three copies of the same frame are wrong together. So the lock needs
// several frames that agree on the same physical spot AND a camera that moved between them.

import { doubt } from './rules.js';

export const LOCK = Object.freeze({
  frames: 3, // answers in a row that must agree
  near: 18, // px: how far apart they may be once carried into the newest frame
  moved: 12, // px: typical shift of the scene across those frames, so they are not copies
});

const middle = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.length ? sorted[Math.floor(sorted.length / 2)] : 0;
};

/** Typical distance the scene moved between two frames, from their matches. */
export const shift = (pairs) => middle(pairs.map(([ax, ay, bx, by]) => Math.hypot(bx - ax, by - ay)));

/**
 * @param track.follow (older, newer, point) => {point, moved} or null. Carries a spot from an older
 * frame into the newest one, so a moving camera does not look like disagreement.
 */
export function createLock({ follow }) {
  let run = [];
  return {
    /**
     * @param frame anything `follow` understands
     * @param result what `locate` returned for it
     */
    add(frame, { found, evidence }) {
      const reason = found ? doubt(evidence) : 'different-place';
      if (reason) {
        run = [];
        return { state: 'looking', reason, count: 0 };
      }
      const kept = [];
      for (const old of run) {
        const now = follow(old.frame, frame, old.found);
        if (now && Math.hypot(now.point.x - found.x, now.point.y - found.y) <= LOCK.near) {
          kept.push({ ...old, moved: now.moved });
        }
      }
      // One disagreement means at least one of them is wrong, so start again from this frame.
      if (kept.length < run.length) {
        run = [{ frame, found }];
        return { state: 'looking', reason: 'unstable', count: 1 };
      }
      const farthest = (list) => Math.max(0, ...list.map((r) => r.moved ?? 0));
      run = [...kept, { frame, found }];
      // Frames come quickly. Keep the oldest one until the camera has moved, or a slow hand never counts.
      if (run.length > LOCK.frames) run.splice(farthest(run.slice(1)) >= LOCK.moved ? 0 : 1, 1);
      const count = run.length;
      const moved = farthest(run);
      if (count < LOCK.frames) return { state: 'steadying', count, found };
      if (moved < LOCK.moved) return { state: 'move', count, found };
      return { state: 'locked', count, moved, found };
    },
    reset() {
      run = [];
    },
    /** Frames still in use, so the caller can free the others. */
    frames: () => run.map((r) => r.frame),
  };
}
