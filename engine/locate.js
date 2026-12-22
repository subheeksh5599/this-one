// Finds one marked spot from a reference photo inside a second photo of the same place.
//
// It never classifies the object. Two identical valves look identical, so appearance alone cannot
// tell them apart. What differs is where each one sits among everything around it. So we match the
// surroundings, work out how they moved between the two photos, and carry the marked spot along.
//
// Every step can refuse. A refusal is a normal answer: "I can't tell from here."

import { nearest } from './hamming/index.js';
import { shift } from './lock.js';
import { FLAT, LIMITS } from './rules.js';

export { LIMITS };

const NEAREST = 30; // matches closest to the mark that vote on where it went
const REACH = [190, 380]; // px: matches further away do not vote. The wider ring is for plain surroundings
const MOST = 3000; // strongest features kept from each detector, so a busy photo stays quick on a phone
const FAR = 700; // px: how far out to look for things that confirm the nearby answer
const PATCH = 24; // half-size of the smallest close-up compared at the end
const LARGE = 96; // and of the largest, for parts that fill much of the photo

/** Evens out shadows and harsh lights in small tiles, so both photos show the same detail. */
function evenLight(cv, gray) {
  const clahe = new cv.CLAHE(2.5, new cv.Size(8, 8));
  clahe.apply(gray, gray);
  clahe.delete();
}

/** Keeps only the chosen descriptor rows. */
function rows(cv, all, kept) {
  if (kept.length === all.rows) return all;
  const { cols, data } = all;
  const some = new cv.Mat(kept.length, cols, all.type());
  const target = some.data;
  kept.forEach(({ i }, n) => target.set(data.subarray(i * cols, (i + 1) * cols), n * cols));
  all.delete();
  return some;
}

/**
 * Detect features once per photo. Takes over `gray` and changes it. `quick` halves the time for
 * live frames by looking at fewer sizes. Free the result with `release`. */
export function describe(cv, gray, quick = false) {
  evenLight(cv, gray);
  const sets = [];
  const none = new cv.Mat();
  const orb = new cv.ORB(MOST, 1.2, 8, 31, 0, 2, cv.ORB_HARRIS_SCORE ?? cv.HARRIS_SCORE, 31, 8);
  const akaze = new cv.AKAZE();
  akaze.setThreshold(0.0004);
  if (quick) {
    akaze.setNOctaves(3);
    akaze.setNOctaveLayers(2);
  }
  for (const detector of [orb, akaze]) {
    const points = new cv.KeyPointVector();
    const descriptors = new cv.Mat();
    detector.detectAndCompute(gray, none, points, descriptors);
    const all = Array.from({ length: points.size() }, (_, i) => ({ i, ...points.get(i) }));
    points.delete();
    detector.delete();
    const kept = detector === akaze && all.length > MOST ? all.sort((p, q) => q.response - p.response).slice(0, MOST) : all;
    sets.push({ xy: Float32Array.from(kept.flatMap(({ pt }) => [pt.x, pt.y])), descriptors: rows(cv, descriptors, kept) });
  }
  none.delete();
  return { gray, sets, count: sets.reduce((n, s) => n + s.xy.length / 2, 0) };
}

export function release(photo) {
  photo.sets.forEach((s) => s.descriptors.delete());
  photo.gray.delete();
}

function oneWay(cv, from, to) {
  const best = new Map();
  if (from.rows < 2 || to.rows < 2) return best;
  const matcher = new cv.BFMatcher(cv.NORM_HAMMING, false);
  const found = new cv.DMatchVectorVector();
  matcher.knnMatch(from, to, found, 2);
  for (let i = 0; i < found.size(); i++) {
    const pair = found.get(i);
    if (pair.size() === 2) {
      const a = pair.get(0);
      if (a.distance < 0.8 * pair.get(1).distance) best.set(a.queryIdx, a.trainIdx);
    }
    pair.delete();
  }
  found.delete();
  matcher.delete();
  return best;
}

/** Pairs that pick each other in both directions. */
export function pair(cv, a, b) {
  const pairs = [];
  a.sets.forEach((setA, k) => {
    const setB = b.sets[k];
    const both = nearest(setA.descriptors, setB.descriptors);
    if (both) {
      const [fromA, fromB] = both;
      const clear = (list, i) => list[i * 3 + 1] < 0.8 * list[i * 3 + 2];
      for (let i = 0; i < fromA.length / 3; i++) {
        const j = fromA[i * 3];
        if (j < 0 || !clear(fromA, i) || fromB[j * 3] !== i || !clear(fromB, j)) continue;
        pairs.push([setA.xy[i * 2], setA.xy[i * 2 + 1], setB.xy[j * 2], setB.xy[j * 2 + 1]]);
      }
      return;
    }
    // Older browsers without WebAssembly SIMD: the same matches from OpenCV, about 20 times slower.
    const there = oneWay(cv, setA.descriptors, setB.descriptors);
    const back = oneWay(cv, setB.descriptors, setA.descriptors);
    for (const [i, j] of there) {
      if (back.get(j) !== i) continue;
      pairs.push([setA.xy[i * 2], setA.xy[i * 2 + 1], setB.xy[j * 2], setB.xy[j * 2 + 1]]);
    }
  });
  return pairs;
}

const flip = (pairs) => pairs.map(([ax, ay, bx, by]) => [bx, by, ax, ay]);

/** Largest empty angle around the spot. Above 180 the spot hangs off the edge of the evidence. */
export function widestGap(vectors) {
  const angles = vectors.map(([x, y]) => Math.atan2(y, x)).sort((p, q) => p - q);
  let gap = 0;
  angles.forEach((angle, i) => {
    const next = i + 1 < angles.length ? angles[i + 1] : angles[0] + 2 * Math.PI;
    gap = Math.max(gap, next - angle);
  });
  return (gap * 180) / Math.PI;
}

/** Uses the close surroundings if they go round the part, otherwise a wider ring. */
function carry(cv, pairs, spot) {
  let best = null;
  for (const reach of REACH) {
    const there = carryWithin(cv, pairs, spot, reach);
    if (there && there.votes >= LIMITS.votes && there.gap <= LIMITS.gap) return there;
    best ??= there;
  }
  return best;
}

function carryWithin(cv, pairs, spot, reach) {
  const near = pairs
    .map((p) => ({ p, d: Math.hypot(p[0] - spot.x, p[1] - spot.y) }))
    .filter((m) => m.d < reach)
    .sort((m, n) => m.d - n.d)
    .slice(0, reach === REACH[0] ? NEAREST : NEAREST * 3)
    .map((m) => m.p);
  if (near.length < 6) return null;

  const from = cv.matFromArray(near.length, 1, cv.CV_32FC2, near.flatMap((p) => [p[0], p[1]]));
  const to = cv.matFromArray(near.length, 1, cv.CV_32FC2, near.flatMap((p) => [p[2], p[3]]));
  const mask = new cv.Mat();
  const fit = cv.estimateAffine2D(from, to, mask, cv.RANSAC, 5, 4000, 0.995, 10);
  const m = fit.rows === 2 ? Array.from(fit.data64F) : null;
  const agree = m ? near.filter((_, i) => mask.data[i]) : [];
  [from, to, mask, fit].forEach((x) => x.delete());
  if (!m || agree.length < 6 || agree.length / near.length < 0.3) return null;

  // Reject fits no real camera move could produce: mirrored, squashed, or wildly scaled.
  const [a, b, tx, c, d, ty] = m;
  const det = a * d - b * c;
  const sum = a * a + b * b + c * c + d * d;
  const root = Math.sqrt(Math.max(0, sum * sum - 4 * det * det));
  const big = Math.sqrt((sum + root) / 2);
  const small = Math.sqrt(Math.max(0, (sum - root) / 2));
  if (det <= 0 || small < 0.25 || big > 4 || big / small > 3) return null;

  return {
    m,
    reach,
    x: a * spot.x + b * spot.y + tx,
    y: c * spot.x + d * spot.y + ty,
    scale: Math.sqrt(det),
    votes: agree.length,
    gap: widestGap(agree.map((p) => [p[0] - spot.x, p[1] - spot.y])),
  };
}

/**
 * Two identical doors with identical signs also have identical close surroundings. Things farther
 * away tell them apart, so count how many of those landed where the nearby answer says they should.
 * The allowance grows with distance because the scene is not flat.
 */
export function farAgreement(pairs, spot, { m, scale, reach = REACH[0] }) {
  const [a, b, tx, c, d, ty] = m;
  let seen = 0;
  let agree = 0;
  for (const [ax, ay, bx, by] of pairs) {
    const away = Math.hypot(ax - spot.x, ay - spot.y);
    if (away <= reach || away >= FAR) continue;
    seen++;
    const miss = Math.hypot(bx - (a * ax + b * ay + tx), by - (c * ax + d * ay + ty));
    if (miss < scale * (12 + 0.2 * away)) agree++;
  }
  return { far: agree, share: seen ? agree / seen : 0 };
}

/**
 * Compare the marked close-up with the same close-up in the new photo. 1 is identical. It covers most
 * of the circle, because the middle of a large part is often plain or shiny. Large ones are shrunk to
 * the same small size first, which also evens out reflections.
 */
function lookAlike(cv, a, b, m, spot) {
  const half = Math.round(Math.min(LARGE, Math.max(PATCH, spot.r * 0.8)));
  const wide = half + Math.round((half * 10) / PATCH);
  const flags = cv.INTER_LINEAR | cv.WARP_INVERSE_MAP;
  const [p, q, tx, r, s, ty] = m;
  const cut = (photo, reach, matrix) => {
    const warp = cv.matFromArray(2, 3, cv.CV_64F, matrix);
    const out = new cv.Mat();
    cv.warpAffine(photo, out, warp, new cv.Size(reach * 2, reach * 2), flags);
    warp.delete();
    if (half > PATCH) {
      const side = Math.round((reach * 2 * PATCH) / half);
      cv.resize(out, out, new cv.Size(side, side), 0, 0, cv.INTER_AREA);
    }
    return out;
  };
  const ox = spot.x - wide;
  const oy = spot.y - wide;
  const cutA = cut(a, half, [1, 0, spot.x - half, 0, 1, spot.y - half]);
  const cutB = cut(b, wide, [p, q, p * ox + q * oy + tx, r, s, r * ox + s * oy + ty]);
  const score = new cv.Mat();
  const mean = new cv.Mat();
  const spread = new cv.Mat();
  cv.meanStdDev(cutA, mean, spread);
  let likeness = 0;
  if (spread.data64F[0] >= FLAT) {
    cv.matchTemplate(cutB, cutA, score, cv.TM_CCOEFF_NORMED);
    likeness = Math.max(...score.data32F);
  }
  [cutA, cutB, score, mean, spread].forEach((x) => x.delete());
  return likeness;
}

/** Fine detail around the spot compared with coarser detail. Blur removes the fine part first. */
function fineDetail(cv, gray, spot) {
  const [reach] = REACH;
  const x = Math.max(0, Math.round(spot.x - reach));
  const y = Math.max(0, Math.round(spot.y - reach));
  const area = gray.roi(new cv.Rect(x, y, Math.min(gray.cols - x, 2 * reach), Math.min(gray.rows - y, 2 * reach)));
  const [all, soft, softer, left, mean, spread] = Array.from({ length: 6 }, () => new cv.Mat());
  area.convertTo(all, cv.CV_32F);
  cv.GaussianBlur(all, soft, new cv.Size(0, 0), 2);
  cv.GaussianBlur(all, softer, new cv.Size(0, 0), 8);
  const between = (a, b) => {
    cv.subtract(a, b, left);
    cv.meanStdDev(left, mean, spread);
    return spread.data64F[0];
  };
  const score = between(all, soft) / (between(soft, softer) || 1);
  [area, all, soft, softer, left, mean, spread].forEach((m) => m.delete());
  return score;
}

/** What a marked photo offers around the spot, before anyone relies on it. Judged by `markDoubt`. */
export function inspect(cv, photo, spot) {
  const all = photo.sets.flatMap(({ xy }) => Array.from({ length: xy.length / 2 }, (_, i) => [xy[i * 2] - spot.x, xy[i * 2 + 1] - spot.y]));
  const away = all.map(([x, y]) => Math.hypot(x, y));
  const rings = REACH.map((reach) => {
    const near = all.filter((_, i) => away[i] < reach);
    return { near: near.length, gap: near.length ? widestGap(near) : 360, far: away.filter((d) => d > reach && d < FAR).length };
  });
  const half = Math.round(Math.min(LARGE, Math.max(PATCH, spot.r * 0.8)));
  const cut = new cv.Mat();
  const warp = cv.matFromArray(2, 3, cv.CV_64F, [1, 0, spot.x - half, 0, 1, spot.y - half]);
  cv.warpAffine(photo.gray, cut, warp, new cv.Size(half * 2, half * 2), cv.INTER_LINEAR | cv.WARP_INVERSE_MAP);
  if (half > PATCH) cv.resize(cut, cut, new cv.Size(PATCH * 2, PATCH * 2), 0, 0, cv.INTER_AREA);
  const mean = new cv.Mat();
  const spread = new cv.Mat();
  cv.meanStdDev(cut, mean, spread);
  const contrast = spread.data64F[0];
  [cut, warp, mean, spread].forEach((x) => x.delete());
  return { rings, contrast, fine: fineDetail(cv, photo.gray, spot) };
}

/** Carries any point from one frame into the next, with how far the scene typically moved. */
export function follow(cv, older, newer, point) {
  const pairs = pair(cv, older, newer);
  const there = carry(cv, pairs, point);
  return there ? { point: { x: there.x, y: there.y }, moved: shift(pairs) } : null;
}

/**
 * @param spot {x, y, r} in reference pixels
 * @param pairs optional result of `pair`, to check several spots in the same two photos
 * @returns {found, evidence} where found is null when nothing usable was computed.
 * Whether the evidence is good enough is decided in rules.js, so the server can apply the same test.
 */
export function locate(cv, reference, view, spot, pairs = pair(cv, reference, view)) {
  const evidence = { matches: pairs.length, votes: 0, gap: 360, drift: 999, likeness: 0, far: 0, share: 0 };
  const there = carry(cv, pairs, spot);
  if (!there) return { found: null, evidence };
  evidence.votes = there.votes;
  evidence.gap = there.gap;
  Object.assign(evidence, farAgreement(pairs, spot, there));
  const back = carry(cv, flip(pairs), there);
  if (back) evidence.drift = Math.hypot(back.x - spot.x, back.y - spot.y);
  evidence.likeness = lookAlike(cv, reference.gray, view.gray, there.m, spot);
  return { found: { x: there.x, y: there.y, r: spot.r * there.scale }, evidence };
}
