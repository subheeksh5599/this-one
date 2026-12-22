// Every random choice in the scene comes from here, so one seed always gives the same room.

export function random(seed) {
  let a = 2166136261;
  for (const ch of String(seed)) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cloudy noise in 0..1 that tiles at the edges. `cells` is how many blobs fit across the width. */
export function clouds(width, height, cells, octaves, seed, stretch = 1) {
  const out = new Float32Array(width * height);
  const next = random(seed);
  let weight = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    const nx = Math.max(1, Math.round(cells * 2 ** o));
    const ny = Math.max(1, Math.round((nx * height * stretch) / width));
    if (nx > width) break;
    const grid = Float32Array.from({ length: nx * ny }, next);
    const xs = new Int32Array(width);
    const xn = new Int32Array(width);
    const xf = new Float32Array(width);
    for (let x = 0; x < width; x++) {
      const gx = (x / width) * nx;
      xs[x] = Math.floor(gx);
      xn[x] = (xs[x] + 1) % nx;
      const f = gx - xs[x];
      xf[x] = f * f * (3 - 2 * f);
    }
    for (let y = 0; y < height; y++) {
      const gy = (y / height) * ny;
      const y0 = Math.floor(gy);
      const y1 = (y0 + 1) % ny;
      let f = gy - y0;
      f = f * f * (3 - 2 * f);
      for (let x = 0; x < width; x++) {
        const top = grid[y0 * nx + xs[x]] * (1 - xf[x]) + grid[y0 * nx + xn[x]] * xf[x];
        const low = grid[y1 * nx + xs[x]] * (1 - xf[x]) + grid[y1 * nx + xn[x]] * xf[x];
        out[y * width + x] += weight * (top * (1 - f) + low * f);
      }
    }
    total += weight;
    weight *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

export const step = (low, high, v) => {
  const t = Math.min(1, Math.max(0, (v - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
