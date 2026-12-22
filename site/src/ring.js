// The same two loose passes as ring() in ui/photo.js, as SVG paths so they can draw themselves.
const PASSES = [
  { rx: 1.04, ry: 0.97, tilt: -0.3, from: -1.9, to: 4.15 },
  { rx: 1.1, ry: 1.04, tilt: 0.2, from: -2.3, to: -0.6 },
];

const n = (v) => Math.round(v * 10) / 10;

export function ringPaths({ x, y, r }) {
  return PASSES.map(({ rx, ry, tilt, from, to }) => {
    const at = (t) => {
      const [u, v] = [r * rx * Math.cos(t), r * ry * Math.sin(t)];
      return `${n(x + u * Math.cos(tilt) - v * Math.sin(tilt))} ${n(y + u * Math.sin(tilt) + v * Math.cos(tilt))}`;
    };
    const large = to - from > Math.PI ? 1 : 0;
    return `M${at(from)}A${n(r * rx)} ${n(r * ry)} ${n((tilt * 180) / Math.PI)} ${large} 1 ${at(to)}`;
  });
}

const stroke = (d, extra = '') => `<path d="${d}" pathLength="1"${extra}/>`;

/** Yellow paint over a dark edge, so it reads on light and dark metal alike. */
export function ringMarkup(spot) {
  const paths = ringPaths(spot).map((d, i) => stroke(d, ` style="--pass:${i}"`)).join('');
  return `<g class="ring"><g class="ring-edge">${paths}</g><g class="ring-paint">${paths}</g></g>`;
}

/** Where the worker is pointing: the same open cross as cross() in ui/photo.js, at any size. */
export function crossMarkup({ x, y }, size = 1) {
  const d = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([a, b]) => `M${n(x + a * 14 * size)} ${n(y + b * 14 * size)}L${n(x + a * 42 * size)} ${n(y + b * 42 * size)}`).join('');
  return `<g class="cross" style="--size:${size}"><path class="cross-edge" d="${d}"/><path class="cross-paint" d="${d}"/></g>`;
}
