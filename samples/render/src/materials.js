import { MeshPhysicalMaterial } from 'three';
import { clouds, random, step } from './random.js';
import { Surface } from './surface.js';

const SIZE = 2048;
const RUST = 0x6b3516;

/** Fine scratches, mostly short, drawn in two brightnesses. */
function scratches(ctx, w, h, next, count, color, longest = 0.08) {
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = next() * w;
    const y = next() * h;
    const long = next() ** 3 * longest * w + 4;
    const turn = next() * Math.PI;
    ctx.strokeStyle = color;
    ctx.globalAlpha = 0.15 + next() * 0.6;
    ctx.lineWidth = 0.6 + next() ** 3 * 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(turn) * long * 0.5 + (next() - 0.5) * 8, y + Math.sin(turn) * long * 0.5 + (next() - 0.5) * 8,
      x + Math.cos(turn) * long, y + Math.sin(turn) * long,
    );
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Gloss paint over steel: brush texture, grime, knocks through to primer and rust. */
export function paintedSteel(seed, hex, { wear = 0.5, rough = 0.38, grime = 0.5 } = {}) {
  const next = random(`${seed}/steel`);
  const s = new Surface(SIZE);
  const broad = clouds(SIZE, SIZE, 5, 5, `${seed}/broad`);
  const fine = clouds(SIZE, SIZE, 90, 4, `${seed}/fine`);
  const patch = clouds(SIZE, SIZE, 14, 6, `${seed}/patch`);
  s.coat(hex, undefined, { rough, metal: 0 });
  s.shade((i) => 0.86 + broad[i] * 0.28);
  s.raise((i) => fine[i] * 1.6);
  const cut = 0.735 - wear * 0.09;
  const chip = (i) => patch[i] * 0.86 + fine[i] * 0.14;
  s.coat(0x8d8a80, (i) => step(cut - 0.012, cut - 0.004, chip(i)), { rough: 0.7, level: -1.2 });
  s.coat(RUST, (i) => step(cut, cut + 0.012, chip(i)), { rough: 0.92, level: -1.4 });
  s.coat(0x3a1d10, (i) => step(cut + 0.02, cut + 0.07, chip(i)) * fine[i], { rough: 0.95 });
  s.draw((c, w, h) => scratches(c, w, h, next, 420 * wear, '#cfcabd'), { rough: 0.6, level: -0.5 });
  s.draw((c, w, h) => scratches(c, w, h, next, 260 * wear, '#2a221b'), { rough: 0.7, level: -0.6 });
  s.coat(0x2c261f, (i) => step(0.5, 0.8, broad[i]) * fine[i] * grime * 0.75, { rough: 0.8 });
  return s.material({ bump: 0.55 });
}

/** Sand-cast iron under thick paint. */
export function castIron(seed, hex) {
  const s = new Surface(SIZE);
  const grain = clouds(SIZE, SIZE, 170, 4, `${seed}/grain`);
  const broad = clouds(SIZE, SIZE, 8, 5, `${seed}/broad`);
  const patch = clouds(SIZE, SIZE, 26, 5, `${seed}/patch`);
  s.coat(hex, undefined, { rough: 0.5, metal: 0 });
  s.shade((i) => 0.75 + broad[i] * 0.5);
  s.raise((i) => grain[i] * 6);
  s.coat(RUST, (i) => step(0.66, 0.7, patch[i]), { rough: 0.93, level: -1 });
  s.coat(0xa59d8c, (i) => step(0.56, 0.75, broad[i]) * grain[i] * 0.4, { rough: 0.85 });
  return s.material({ bump: 0.6 });
}

/** Hot-dip galvanised steel with its crystal pattern. */
export function galvanised(seed) {
  const next = random(`${seed}/zinc`);
  const s = new Surface(SIZE);
  const broad = clouds(SIZE, SIZE, 7, 5, `${seed}/broad`);
  const fine = clouds(SIZE, SIZE, 120, 3, `${seed}/fine`);
  s.coat(0xa7abab, undefined, { rough: 0.42, metal: 0.85 });
  s.draw((c, w, h) => {
    for (let i = 0; i < 5200; i++) {
      const x = next() * w;
      const y = next() * h;
      const r = 12 + next() * 26;
      const v = 120 + next() * 90;
      c.fillStyle = `rgba(${v},${v + 3},${v + 5},.42)`;
      c.beginPath();
      for (let k = 0; k < 6; k++) c.lineTo(x + Math.cos(k + next()) * r, y + Math.sin(k + next()) * r);
      c.fill();
    }
  });
  s.coat(0xd8d6cc, (i) => step(0.6, 0.72, broad[i]) * fine[i] * 0.7, { rough: 0.85, metal: 0.2 });
  s.coat(0x6e4a2c, (i) => step(0.69, 0.76, broad[i]) * fine[i], { rough: 0.9, metal: 0.1 });
  s.draw((c, w, h) => scratches(c, w, h, next, 260, '#53575a'), { rough: 0.6 });
  return s.material({ bump: 0.3 });
}

/** Thin sheet jacket around insulation: soft dents and long rub marks. */
export function sheetMetal(seed) {
  const next = random(`${seed}/sheet`);
  const s = new Surface(SIZE);
  const dents = clouds(SIZE, SIZE, 9, 3, `${seed}/dents`);
  const fine = clouds(SIZE, SIZE, 160, 3, `${seed}/fine`, 0.08);
  s.coat(0xc4c7c8, undefined, { rough: 0.34, metal: 0.95 });
  s.shade((i) => 0.9 + fine[i] * 0.16);
  s.raise((i) => dents[i] * 46);
  s.draw((c, w, h) => scratches(c, w, h, next, 380, '#70757a', 0.12), { rough: 0.55, level: -0.4 });
  s.coat(0x5d5548, (i) => step(0.6, 0.85, dents[i]) * fine[i] * 0.7, { rough: 0.8, metal: 0.3 });
  return s.material({ bump: 0.5 });
}

export function copper(seed) {
  const s = new Surface(SIZE);
  const broad = clouds(SIZE, SIZE, 10, 6, `${seed}/broad`);
  const fine = clouds(SIZE, SIZE, 100, 3, `${seed}/fine`);
  s.coat(0xb87345, undefined, { rough: 0.33, metal: 0.95 });
  s.coat(0x5c3621, (i) => step(0.45, 0.7, broad[i]) * 0.75, { rough: 0.55 });
  s.coat(0x5f9483, (i) => step(0.66, 0.72, broad[i]) * fine[i], { rough: 0.9, metal: 0.1 });
  return s.material({ bump: 0.3 });
}

/** The long back wall: painted blockwork, two colours, stains, cracks, old fixings, stencils. */
export function wall(seed, { metresWide, metresHigh, upper, lower, split, marks = [] }) {
  const w = 4096;
  const h = 2048;
  const px = w / metresWide;
  const py = h / metresHigh;
  const next = random(`${seed}/wall`);
  const s = new Surface(w, h);
  const broad = clouds(w, h, 7, 6, `${seed}/broad`);
  const roller = clouds(w, h, 260, 3, `${seed}/roller`);
  const patch = clouds(w, h, 34, 6, `${seed}/patch`);
  const streak = clouds(w, h, 150, 3, `${seed}/streak`, 0.035);
  const line = Math.round(h - split * py);
  s.coat(upper, undefined, { rough: 0.62, metal: 0 });
  s.coat(lower, (i, x, y) => step(line - 1.5, line + 1.5, y + (roller[i] - 0.5) * 5), { rough: 0.45 });
  s.shade((i) => 0.88 + broad[i] * 0.24);
  s.raise((i) => roller[i] * 3.2);
  // Mortar joints between the blocks, softened by many coats of paint.
  const row = 0.215 * py;
  const block = 0.44 * px;
  s.raise((i) => {
    const y = Math.floor(i / w);
    const x = i % w;
    const course = Math.floor(y / row);
    const dy = Math.min(y % row, row - (y % row));
    const along = (x + (course % 2) * block * 0.5) % block;
    const dx = Math.min(along, block - along);
    return -5 * (1 - step(0, 6, Math.min(dx, dy) + (roller[i] - 0.5) * 3));
  });
  s.shade((i) => {
    const y = Math.floor(i / w);
    const x = i % w;
    const course = Math.floor(y / row);
    const dy = Math.min(y % row, row - (y % row));
    const along = (x + (course % 2) * block * 0.5) % block;
    return 1 - 0.1 * (1 - step(0, 7, Math.min(along, block - along, dy)));
  });
  // Paint lost to damp, showing plaster and block.
  const lost = (i) => patch[i] * 0.8 + broad[i] * 0.2;
  s.coat(0xc9c0ae, (i) => step(0.665, 0.671, lost(i)), { rough: 0.9, level: -1.6 });
  s.coat(0x8f877a, (i) => step(0.692, 0.704, lost(i)), { rough: 0.95, level: -1.2 });
  // Water runs and dust.
  s.coat(0x5a4a35, (i) => step(0.6, 0.84, streak[i]) * step(0.42, 0.66, broad[i]) * 0.42);
  s.coat(0x39342c, (i, x, y) => step(h * 0.8, h, y) * roller[i] * 0.55);
  s.draw((c) => {
    c.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      let x = next() * w;
      let y = next() * h;
      let turn = next() * Math.PI * 2;
      c.beginPath();
      c.moveTo(x, y);
      for (let k = 0; k < 40; k++) {
        turn += (next() - 0.5) * 1.1;
        x += Math.cos(turn) * 9;
        y += Math.sin(turn) * 9;
        c.lineTo(x, y);
      }
      c.strokeStyle = 'rgba(48,42,34,.7)';
      c.lineWidth = 1.2 + next();
      c.stroke();
    }
    // Filled and unfilled holes from things that used to hang here.
    for (let i = 0; i < 70; i++) {
      const x = next() * w;
      const y = next() * h;
      const r = 2.5 + next() * 4;
      c.fillStyle = next() < 0.5 ? 'rgba(30,26,22,.9)' : 'rgba(236,231,220,.9)';
      c.beginPath();
      c.arc(x, y, r, 0, 7);
      c.fill();
    }
    scratches(c, w, h, next, 420, '#443e36', 0.02);
    scratches(c, w, h, next, 260, '#f0ece2', 0.02);
  }, { rough: 0.85, level: -1.5 });
  s.draw((c) => {
    for (const m of marks) {
      c.save();
      c.translate(m.x * px, h - m.y * py);
      c.scale(px / py, 1);
      c.font = `bold ${m.size * py}px "Arial Narrow", Arial, sans-serif`;
      c.fillStyle = m.color ?? 'rgba(30,34,36,.82)';
      c.textAlign = 'center';
      c.fillText(m.text, 0, 0);
      c.restore();
    }
  });
  return [0, 0.5].map((from) => s.material({ bump: 0.42, from, to: from + 0.5 }));
}

export function concreteFloor(seed) {
  const next = random(`${seed}/floor`);
  const s = new Surface(SIZE);
  const broad = clouds(SIZE, SIZE, 5, 7, `${seed}/broad`);
  const fine = clouds(SIZE, SIZE, 200, 3, `${seed}/fine`);
  s.coat(0x77736b, undefined, { rough: 0.7, metal: 0 });
  s.shade((i) => 0.6 + broad[i] * 0.65 + fine[i] * 0.15);
  s.coat(0x2c2925, (i) => step(0.6, 0.68, broad[i]) * 0.65, { rough: 0.25 });
  s.raise((i) => fine[i] * 3);
  s.draw((c, w, h) => scratches(c, w, h, next, 500, '#37332d', 0.05), { level: -1 });
  return s.material({ bump: 0.4 });
}

/** A flat printed thing: `paint(ctx, w, h)` draws it, dirt is added on top. */
export function printed(seed, paint, { rough = 0.55, dirt = 0.5, aspect = 1, ...options } = {}) {
  const w = 1024;
  const h = Math.round(w / aspect);
  const next = random(`${seed}/print`);
  const s = new Surface(w, h);
  const broad = clouds(w, h, 6, 5, `${seed}/broad`);
  s.coat(0xf1eee4, undefined, { rough, metal: 0 });
  s.draw((c) => paint(c, w, h, next), { rough });
  s.coat(0x6b5a40, (i) => step(0.5, 0.8, broad[i]) * dirt * 0.6, { rough: 0.8 });
  s.draw((c) => scratches(c, w, h, next, 40 * dirt, '#5b5245', 0.1));
  return s.flat(rough, options);
}

export const plain = (color, roughness, metalness = 0, options = {}) =>
  new MeshPhysicalMaterial({ color, roughness, metalness, ...options });
