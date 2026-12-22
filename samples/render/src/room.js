import { CatmullRomCurve3, Group, Mesh, PlaneGeometry, Scene, TubeGeometry } from 'three';
import * as M from './materials.js';
import {
  GASKET, HUB, WHEEL_RADIUS, bolt, box, cable, clamp, disc, flange, mesh, pipe, resetOffsets, rod, strut, turned, v, valve,
} from './parts.js';

// The back wall is z = 0, the floor is y = 0, the viewer stands at positive z.
const WIDE = 5.2;
const HIGH = 3;
export const RIGHT_VALVE = v(-0.4, 1.33, 0.092);
export const WRONG_VALVE = v(0.44, 1.27, 0.092);

let kit;
/** Materials take a few seconds to paint, so both places share them. */
function materials() {
  if (kit) return kit;
  kit = {
    red: M.paintedSteel('wheel', 0xb3140f, { wear: 0.35, rough: 0.32, grime: 0.25 }),
    body: M.castIron('body', 0x2c4a66),
    grey: M.paintedSteel('grey', 0x8f9a9c, { wear: 0.6 }),
    green: M.paintedSteel('green', 0x3f7355, { wear: 0.75 }),
    yellow: M.paintedSteel('yellow', 0xd39a1c, { wear: 0.5 }),
    cabinet: M.paintedSteel('cabinet', 0xb9bdb6, { wear: 0.25, rough: 0.45, grime: 0.35 }),
    motor: M.castIron('motor', 0x2f6f73),
    cream: M.paintedSteel('tank', 0xc9bd9a, { wear: 0.7, grime: 0.8 }),
    zinc: M.galvanised('zinc'),
    sheet: M.sheetMetal('jacket'),
    copper: M.copper('copper'),
    concrete: M.concreteFloor('floor'),
    steel: M.plain(0x9a9c9c, 0.36, 1),
    brass: M.plain(0xb08d45, 0.3, 1),
    chrome: M.plain(0xd9dbdc, 0.12, 1),
    black: M.plain(0x15171a, 0.45),
    rubber: M.plain(0x1b1c1e, 0.75),
    orange: M.plain(0xc4500f, 0.5),
    blue: M.plain(0x1d4c86, 0.5),
    hose: M.plain(0x2f6b45, 0.42),
    board: M.plain(0x6b4a2c, 0.6),
    dark: M.plain(0x0a0a0a, 0.9),
  };
  GASKET.material = kit.rubber;
  return kit;
}

const text = (c, s, x, y, size, weight = 'bold', align = 'left') => {
  c.font = `${weight} ${size}px Arial, sans-serif`;
  c.textAlign = align;
  c.fillText(s, x, y);
};

/** A thin printed plate. */
function plate(w, h, seed, paint, options) {
  const material = M.printed(seed, paint, { aspect: w / h, ...options });
  return mesh(new PlaneGeometry(w, h), material);
}

/** Coloured band round a pipe naming what flows in it. Text faces the viewer. */
function band(r, long, seed, color, ink, words) {
  const material = M.printed(seed, (c, w, h) => {
    c.fillStyle = color;
    c.fillRect(0, 0, w, h);
    c.fillStyle = ink;
    c.save();
    c.translate(w * 0.5, h * 0.5);
    c.rotate(-Math.PI / 2);
    text(c, words, 0, h * 0.02, w * 0.105, 'bold', 'center');
    c.restore();
  }, { aspect: (2 * Math.PI * r) / long, rough: 0.4 });
  const b = turned([[r, -long / 2], [r, long / 2]], material, 48, [1, 1], [0.5, 0]);
  return b;
}

function gauge(k, seed, reading) {
  const group = new Group();
  const shell = turned([[0, 0], [0.05, 0], [0.056, 0.004], [0.056, 0.03], [0.061, 0.031], [0.061, 0.038], [0.053, 0.04], [0.052, 0.034]], k.black, 64);
  shell.rotation.x = Math.PI / 2;
  const face = plate(0.108, 0.108, seed, (c, w) => {
    c.fillStyle = '#f7f5ec';
    c.fillRect(0, 0, w, w);
    c.translate(w / 2, w / 2);
    c.fillStyle = '#15181a';
    for (let i = 0; i <= 50; i++) {
      const a = Math.PI * 0.75 + (i / 50) * Math.PI * 1.5;
      const big = i % 10 === 0;
      c.save();
      c.rotate(a);
      c.fillRect(w * (big ? 0.35 : 0.385), -w * 0.004, w * (big ? 0.085 : 0.05), w * (big ? 0.012 : 0.006));
      c.restore();
      if (big) text(c, String(i / 5), Math.cos(a) * w * 0.28, Math.sin(a) * w * 0.28 + w * 0.025, w * 0.075, 'bold', 'center');
    }
    text(c, 'bar', 0, w * 0.2, w * 0.07, 'normal', 'center');
    c.strokeStyle = '#b3261e';
    c.lineWidth = w * 0.02;
    c.beginPath();
    c.arc(0, 0, w * 0.44, Math.PI * 1.95, Math.PI * 2.25);
    c.stroke();
    c.rotate(Math.PI * 0.75 + (reading / 10) * Math.PI * 1.5);
    c.fillRect(-w * 0.08, -w * 0.009, w * 0.44, w * 0.018);
    c.beginPath();
    c.arc(0, 0, w * 0.035, 0, 7);
    c.fill();
  }, { dirt: 0.25 });
  face.geometry = new PlaneGeometry(0.076, 0.076);
  const { uv } = face.geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * 0.98, 0.5 + (uv.getY(i) - 0.5) * 0.98);
  const round = disc(0.0535, 0.002, face.material, 0.0004, 64);
  const g = round.geometry;
  for (let i = 0; i < g.attributes.uv.count; i++) {
    g.attributes.uv.setXY(i, 0.5 + g.attributes.position.getX(i) / 0.108, 0.5 - g.attributes.position.getZ(i) / 0.108);
  }
  round.rotation.x = Math.PI / 2;
  round.position.z = 0.034;
  const foot = disc(0.011, 0.05, k.brass, 0.001, 6);
  foot.position.set(0, -0.075, 0.018);
  group.add(shell, round, foot);
  return group;
}

/** Grey steel box with door, hinges, latch, lamps and warning label. */
function cabinet(k, w, h, d) {
  const group = new Group();
  const shell = box(w, h, d, k.cabinet, 0.008);
  shell.position.z = d / 2;
  const door = box(w - 0.05, h - 0.05, 0.018, k.cabinet, 0.006);
  door.position.z = d + 0.011;
  group.add(shell, door);
  const front = d + 0.021;
  for (const y of [-0.36, 0, 0.36]) {
    const hinge = rod(v(-w / 2 + 0.018, y * h - 0.03, front), v(-w / 2 + 0.018, y * h + 0.03, front), 0.007, k.steel);
    group.add(hinge);
  }
  const lock = disc(0.017, 0.014, k.chrome, 0.002);
  lock.rotation.x = Math.PI / 2;
  lock.position.set(w / 2 - 0.06, -0.02, front + 0.004);
  const lever = box(0.018, 0.12, 0.014, k.black, 0.005);
  lever.position.set(w / 2 - 0.06, -0.06, front + 0.014);
  group.add(lock, lever);
  [[0x1f9d4a, 'green'], [0xd3a313, 'amber'], [0xc22a1c, 'red']].forEach(([color], i) => {
    const collar = disc(0.019, 0.01, k.chrome, 0.002);
    const lamp = turned([[0.0145, 0], [0.0145, 0.012], [0.011, 0.018], [0, 0.02]], M.plain(color, 0.18, 0), 32);
    collar.rotation.x = lamp.rotation.x = Math.PI / 2;
    collar.position.set(-0.16 + i * 0.075, h / 2 - 0.13, front + 0.003);
    lamp.position.set(-0.16 + i * 0.075, h / 2 - 0.13, front + 0.006);
    group.add(collar, lamp);
  });
  const meter = box(0.11, 0.11, 0.02, k.black, 0.004);
  meter.position.set(0.16, h / 2 - 0.14, front + 0.006);
  const dial = plate(0.092, 0.092, 'meter', (c, W) => {
    c.fillStyle = '#f4f1e6';
    c.fillRect(0, 0, W, W);
    c.strokeStyle = '#111';
    c.lineWidth = 8;
    c.beginPath();
    c.arc(W * 0.5, W * 0.82, W * 0.56, Math.PI * 1.22, Math.PI * 1.78);
    c.stroke();
    c.fillStyle = '#111';
    text(c, '0   20   40   60', W * 0.5, W * 0.2, W * 0.08, 'bold', 'center');
    text(c, 'A', W * 0.5, W * 0.62, W * 0.16, 'bold', 'center');
    c.beginPath();
    c.moveTo(W * 0.5, W * 0.84);
    c.lineTo(W * 0.35, W * 0.32);
    c.stroke();
  }, { dirt: 0.2 });
  dial.position.set(0.16, h / 2 - 0.14, front + 0.0175);
  const warn = plate(0.15, 0.132, 'warning', (c, W, H) => {
    c.fillStyle = '#e8b414';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#121212';
    c.beginPath();
    c.moveTo(W * 0.5, H * 0.07);
    c.lineTo(W * 0.93, H * 0.9);
    c.lineTo(W * 0.07, H * 0.9);
    c.fill();
    c.fillStyle = '#e8b414';
    c.beginPath();
    c.moveTo(W * 0.5, H * 0.2);
    c.lineTo(W * 0.83, H * 0.83);
    c.lineTo(W * 0.17, H * 0.83);
    c.fill();
    c.fillStyle = '#121212';
    c.beginPath();
    for (const [x, y] of [[0.55, 0.32], [0.42, 0.6], [0.5, 0.6], [0.45, 0.79], [0.6, 0.53], [0.52, 0.53]]) c.lineTo(W * x, H * y);
    c.fill();
  }, { dirt: 0.5 });
  warn.position.set(-0.08, 0.1, front + 0.0006);
  const name = plate(0.3, 0.06, 'cabinet-name', (c, W, H) => {
    c.fillStyle = '#20262b';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#f3f1ea';
    text(c, 'PUMP PANEL 2', W / 2, H * 0.68, H * 0.5, 'bold', 'center');
  }, { dirt: 0.3 });
  name.position.set(-0.13, 0.225, front + 0.0006);
  const card = plate(0.16, 0.21, 'inspection', (c, W, H, next) => {
    c.fillStyle = '#efe9d6';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#222';
    text(c, 'INSPECTION', W * 0.08, H * 0.1, W * 0.1);
    c.strokeStyle = '#555';
    c.lineWidth = 3;
    for (let i = 0; i < 11; i++) {
      const y = H * (0.17 + i * 0.075);
      c.strokeRect(W * 0.08, y, W * 0.84, H * 0.075);
      if (i < 8) {
        c.beginPath();
        for (let q = 0; q < 26; q++) c.lineTo(W * (0.12 + q * 0.028), y + H * 0.038 + (next() - 0.5) * H * 0.045);
        c.strokeStyle = i % 3 ? '#1d3e8a' : '#202020';
        c.stroke();
        c.strokeStyle = '#555';
      }
    }
  }, { dirt: 0.7 });
  card.position.set(-0.13, -0.24, front + 0.0006);
  card.rotation.z = 0.025;
  group.add(meter, dial, warn, name, card);
  for (const [i, x] of [-0.2, -0.06, 0.1].entries()) {
    const gland = disc(0.021, 0.035, i === 1 ? k.black : k.brass, 0.003, 6);
    gland.position.set(x, h / 2 + 0.014, d * 0.5);
    const low = disc(0.021, 0.035, k.black, 0.003, 6);
    low.position.set(x + 0.02, -h / 2 - 0.014, d * 0.5);
    group.add(gland, low);
  }
  return group;
}

function junctionBox(k, words) {
  const group = new Group();
  const shell = box(0.17, 0.13, 0.075, k.zinc, 0.006);
  shell.position.z = 0.0375;
  const lid = box(0.176, 0.136, 0.007, k.zinc, 0.002);
  lid.position.z = 0.078;
  group.add(shell, lid);
  for (const x of [-0.073, 0.073]) for (const y of [-0.053, 0.053]) {
    const b = bolt(0.005, 0.001, k.steel);
    b.rotation.x = Math.PI / 2;
    b.position.set(x, y, 0.081);
    group.add(b);
  }
  const label = plate(0.09, 0.034, words, (c, W, H) => {
    c.fillStyle = '#f0efe8';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#14181b';
    text(c, words, W / 2, H * 0.72, H * 0.62, 'bold', 'center');
  });
  label.position.set(-0.012, 0.015, 0.0822);
  group.add(label);
  return group;
}

/** Framed valve list, the sort of sheet that really hangs in these rooms. */
function chart(k) {
  const group = new Group();
  const frame = box(0.25, 0.32, 0.014, k.black, 0.003);
  frame.position.z = 0.007;
  const sheet = plate(0.228, 0.298, 'chart', (c, W, H, next) => {
    c.fillStyle = '#f2eedf';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#17242e';
    c.fillRect(0, 0, W, H * 0.1);
    c.fillStyle = '#fff';
    text(c, 'WATER CIRCUIT B', W * 0.05, H * 0.07, W * 0.085);
    c.strokeStyle = '#26323a';
    c.lineWidth = 6;
    const y = H * 0.32;
    c.beginPath();
    c.moveTo(W * 0.08, y); c.lineTo(W * 0.92, y);
    c.moveTo(W * 0.3, y); c.lineTo(W * 0.3, H * 0.5); c.lineTo(W * 0.7, H * 0.5); c.lineTo(W * 0.7, y);
    c.moveTo(W * 0.5, H * 0.5); c.lineTo(W * 0.5, H * 0.17); c.lineTo(W * 0.85, H * 0.17);
    c.stroke();
    c.fillStyle = '#c2281d';
    for (const [x, q] of [[0.2, 0.32], [0.42, 0.32], [0.58, 0.32], [0.8, 0.32], [0.5, 0.42], [0.66, 0.17]]) {
      c.beginPath();
      c.moveTo(W * (x - 0.035), H * (q - 0.02)); c.lineTo(W * (x + 0.035), H * (q + 0.02));
      c.lineTo(W * (x + 0.035), H * (q - 0.02)); c.lineTo(W * (x - 0.035), H * (q + 0.02));
      c.fill();
    }
    c.fillStyle = '#222';
    for (let i = 0; i < 12; i++) {
      const at = H * (0.57 + i * 0.033);
      text(c, String(i + 1), W * 0.07, at, W * 0.042);
      let x = 0.16;
      while (x < 0.86) {
        const long = 0.03 + next() * 0.09;
        c.fillRect(W * x, at - H * 0.014, W * long, H * 0.011);
        x += long + 0.02;
      }
    }
  }, { dirt: 0.8 });
  sheet.position.z = 0.0145;
  group.add(frame, sheet);
  return group;
}

/** Ladder tray with a loose bundle of cables lying in it. */
function cableTray(k, long) {
  const group = new Group();
  for (const z of [0.02, 0.2]) {
    const rail = box(long, 0.05, 0.004, k.zinc, 0.001);
    rail.position.z = z;
    group.add(rail);
  }
  for (let x = -long / 2 + 0.1; x < long / 2; x += 0.25) {
    const rung = box(0.03, 0.006, 0.18, k.zinc, 0.001);
    rung.position.set(x, -0.018, 0.11);
    group.add(rung);
  }
  [k.rubber, k.orange, k.blue, k.rubber, k.black, k.rubber].forEach((coat, i) => {
    const points = [];
    for (let q = 0; q <= 14; q++) {
      const x = -long / 2 + (q / 14) * long;
      points.push(v(x, 0.004 + 0.012 * (1 + Math.sin(q * 1.7 + i * 2.1)), 0.05 + i * 0.024 + 0.012 * Math.sin(q * 0.9 + i)));
    }
    group.add(cable(points, 0.008 + (i % 3) * 0.0015, coat));
  });
  return group;
}

/** Coiled hose on a wall hook. */
function hoseReel(k) {
  const group = new Group();
  const back = box(0.12, 0.16, 0.01, k.zinc, 0.002);
  back.position.set(0, 0.12, 0.006);
  const arm = rod(v(0, 0.15, 0), v(0, 0.15, 0.15), 0.035, k.grey);
  const stop = disc(0.055, 0.008, k.grey);
  stop.rotation.x = Math.PI / 2;
  stop.position.set(0, 0.15, 0.152);
  group.add(back, arm, stop);
  const points = [];
  const turns = 5;
  for (let q = 0; q <= turns * 20; q++) {
    const a = (q / 20) * Math.PI * 2 + Math.PI / 2;
    const r = 0.165 + 0.012 * Math.sin(q * 0.37) + 0.006 * Math.sin(q * 1.13);
    points.push(v(Math.cos(a) * r, Math.sin(a) * r * 1.12, 0.03 + (q / (turns * 20)) * 0.1));
  }
  points.push(v(0.1, 0.0, 0.14), v(0.13, -0.35, 0.1), v(0.1, -0.62, 0.08));
  const hose = new CatmullRomCurve3(points);
  group.add(new Mesh(new TubeGeometry(hose, 700, 0.0115, 12), k.hose));
  const tip = turned([[0, 0], [0.011, 0], [0.014, 0.05], [0.017, 0.06], [0.017, 0.1], [0, 0.1]], k.brass, 24);
  tip.position.set(0.1, -0.71, 0.08);
  group.add(tip);
  return group;
}

/** Yellow box with a black rotary switch. */
function isolator(k) {
  const group = new Group();
  const shell = box(0.16, 0.22, 0.1, k.yellow, 0.01);
  shell.position.z = 0.05;
  const base = disc(0.046, 0.012, k.black, 0.002);
  base.rotation.x = Math.PI / 2;
  base.position.set(0, 0.01, 0.106);
  const grip = box(0.024, 0.088, 0.024, k.black, 0.006);
  grip.position.set(0, 0.01, 0.122);
  grip.rotation.z = 0.35;
  const words = plate(0.11, 0.03, 'isolator', (c, W, H) => {
    c.fillStyle = '#17191b';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#f6f3e8';
    text(c, 'FAN 4', W / 2, H * 0.74, H * 0.66, 'bold', 'center');
  });
  words.position.set(0, 0.085, 0.1006);
  group.add(shell, base, grip, words);
  return group;
}

const earSign = () => plate(0.17, 0.23, 'ears', (c, W, H) => {
  c.fillStyle = '#f5f3ec';
  c.fillRect(0, 0, W, H);
  c.fillStyle = '#1c55a0';
  c.beginPath();
  c.arc(W / 2, H * 0.37, W * 0.41, 0, 7);
  c.fill();
  c.fillStyle = c.strokeStyle = '#ffffff';
  c.beginPath();
  c.arc(W / 2, H * 0.38, W * 0.19, 0, 7);
  c.fill();
  c.lineWidth = W * 0.045;
  c.beginPath();
  c.arc(W / 2, H * 0.36, W * 0.25, Math.PI, 0);
  c.stroke();
  for (const x of [0.25, 0.75]) c.fillRect(W * (x - 0.055), H * 0.33, W * 0.11, H * 0.13);
  c.fillStyle = '#14181c';
  text(c, 'WEAR EAR', W / 2, H * 0.83, W * 0.13, 'bold', 'center');
  text(c, 'PROTECTION', W / 2, H * 0.93, W * 0.13, 'bold', 'center');
}, { dirt: 0.5 });

const notice = (seed, color, title, line) => plate(0.27, 0.15, seed, (c, W, H) => {
  c.fillStyle = color;
  c.fillRect(0, 0, W, H);
  c.strokeStyle = c.fillStyle = '#f7f4ea';
  c.lineWidth = 12;
  c.strokeRect(24, 24, W - 48, H - 48);
  text(c, title, W / 2, H * 0.47, W * 0.14, 'bold', 'center');
  text(c, line, W / 2, H * 0.76, W * 0.095, 'bold', 'center');
}, { dirt: 0.6 });

/** Round sheet on a clip, written on by hand. */
function clipboard(k) {
  const group = new Group();
  const board = box(0.17, 0.25, 0.006, k.board, 0.002);
  const sheet = plate(0.15, 0.21, 'rounds', (c, W, H, next) => {
    c.fillStyle = '#f4f1e8';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#23282c';
    text(c, 'DAILY ROUND', W * 0.07, H * 0.09, W * 0.1);
    c.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const y = H * (0.14 + i * 0.058);
      c.strokeStyle = '#8a8f92';
      for (const [x, wide] of [[0.06, 0.24], [0.3, 0.42], [0.72, 0.22]]) c.strokeRect(W * x, y, W * wide, H * 0.058);
      if (i > 10) continue;
      c.strokeStyle = i % 4 === 2 ? '#a3231d' : '#22367c';
      c.lineWidth = 5;
      for (const [x, count] of [[0.09, 8], [0.33, 17], [0.75, 6]]) {
        c.beginPath();
        for (let q = 0; q < count; q++) c.lineTo(W * (x + q * 0.021), y + H * 0.03 + (next() - 0.5) * H * 0.034);
        c.stroke();
      }
      c.lineWidth = 3;
    }
  }, { dirt: 0.4 });
  sheet.position.set(0, -0.008, 0.0035);
  const clip = box(0.07, 0.024, 0.012, k.steel, 0.003);
  clip.position.set(0, 0.113, 0.007);
  group.add(board, sheet, clip);
  return group;
}

function bucket(k) {
  const group = new Group();
  const side = turned([[0.105, 0], [0.11, 0.004], [0.142, 0.25], [0.148, 0.255], [0.148, 0.265], [0.139, 0.265], [0.107, 0.01], [0, 0.01]], k.zinc, 64);
  const arc = [];
  for (let q = 0; q <= 12; q++) {
    const a = (q / 12) * Math.PI;
    arc.push(v(Math.cos(a) * 0.147, 0.24 - Math.sin(a) * 0.05, Math.sin(a) * 0.15));
  }
  group.add(side, cable(arc, 0.004, k.steel));
  return group;
}

function toolbox(k) {
  const group = new Group();
  const base = box(0.44, 0.17, 0.2, k.red, 0.01);
  base.position.y = 0.086;
  const lid = box(0.45, 0.05, 0.21, k.red, 0.012);
  lid.position.y = 0.198;
  const grip = pipe([v(-0.09, 0.22, 0), v(-0.09, 0.27, 0), v(0.09, 0.27, 0), v(0.09, 0.22, 0)], 0.008, k.black, 0.02);
  group.add(base, lid, grip);
  for (const x of [-0.14, 0.14]) {
    const latch = box(0.035, 0.055, 0.01, k.steel, 0.003);
    latch.position.set(x, 0.165, 0.106);
    group.add(latch);
  }
  return group;
}

/** Water pump and finned motor on a plinth. */
function pump(k) {
  const group = new Group();
  const add = (part, x, y, z) => { part.position.set(x, y, z); group.add(part); return part; };
  add(box(0.95, 0.12, 0.42, k.concrete, 0.01), 0, 0.06, 0);
  add(box(0.86, 0.03, 0.3, k.grey, 0.003), 0, 0.135, 0);
  const across = (part) => { part.rotation.z = Math.PI / 2; return part; };
  add(across(turned([[0, -0.2], [0.1, -0.2], [0.115, -0.185], [0.115, 0.17], [0.105, 0.2], [0, 0.2]], k.motor)), 0.17, 0.32, 0);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const fin = box(0.32, 0.018, 0.004, k.motor, 0.0015);
    fin.position.set(0.17, 0.32 + Math.sin(a) * 0.121, Math.cos(a) * 0.121);
    fin.rotation.x = Math.PI / 2 - a;
    group.add(fin);
  }
  add(across(turned([[0, -0.05], [0.09, -0.05], [0.126, -0.03], [0.128, 0.05], [0, 0.05]], k.motor)), 0.4, 0.32, 0);
  add(box(0.13, 0.08, 0.11, k.motor, 0.008), 0.17, 0.47, 0);
  add(across(disc(0.034, 0.17, k.steel, 0.002)), -0.09, 0.32, 0);
  add(across(turned([[0, -0.06], [0.11, -0.06], [0.145, -0.04], [0.15, 0], [0.145, 0.04], [0.11, 0.06], [0, 0.06]], k.body)), -0.25, 0.32, 0);
  // Suction line running off to the left.
  add(across(disc(0.09, 0.016, k.grey)), -0.32, 0.32, 0);
  group.add(rod(v(-2.5, 0.32, 0), v(-0.32, 0.32, 0), 0.05, k.grey, 48));
  for (const x of [0.05, 0.29]) for (const z of [-0.09, 0.09]) add(box(0.05, 0.08, 0.04, k.motor, 0.004), x, 0.185, z);
  return group;
}

function shell(scene, k, options) {
  const [left, right] = M.wall(options.seed, { metresWide: WIDE, metresHigh: HIGH, ...options });
  scene.add(mesh(new PlaneGeometry(WIDE / 2, HIGH), left, -WIDE / 4, HIGH / 2, 0));
  scene.add(mesh(new PlaneGeometry(WIDE / 2, HIGH), right, WIDE / 4, HIGH / 2, 0));
  for (const side of [-1, 1]) {
    const w = mesh(new PlaneGeometry(5, HIGH), M.plain(0xb9b4a5, 0.8), (side * WIDE) / 2, HIGH / 2, 2.5);
    w.rotation.y = (-side * Math.PI) / 2;
    scene.add(w);
  }
  const floor = new PlaneGeometry(WIDE, 5);
  const { uv } = floor.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.6, uv.getY(i) * 2.5);
  const ground = mesh(floor, k.concrete, 0, 0, 2.5);
  ground.rotation.x = -Math.PI / 2;
  const roof = mesh(new PlaneGeometry(WIDE, 5), M.plain(0xa8a59b, 0.9), 0, HIGH, 2.5);
  roof.rotation.x = Math.PI / 2;
  scene.add(ground, roof);
}

/** The place the job is about. */
export function plantRoom() {
  resetOffsets();
  const k = materials();
  const scene = new Scene();
  const put = (part, x = 0, y = 0, z = 0) => { part.position.set(x, y, z); scene.add(part); return part; };
  shell(scene, k, {
    seed: 'room-b', upper: 0xd8d2c0, lower: 0x55766f, split: 1.13,
    marks: [
      { text: 'B2', x: 3.52, y: 1.62, size: 0.17 },
      { text: 'KEEP CLEAR', x: 3.31, y: 0.96, size: 0.05, color: 'rgba(236,230,212,.85)' },
    ],
  });
  const Z = RIGHT_VALVE.z;
  const [a, b] = [RIGHT_VALVE, WRONG_VALVE];

  // Header above, return below, two branches between them.
  scene.add(rod(v(-2.6, 2.12, Z), v(2.6, 2.12, Z), 0.075, k.green, 64));
  scene.add(rod(v(-2.6, 0.56, Z), v(2.6, 0.56, Z), 0.06, k.grey, 64));
  for (const at of [a, b]) {
    scene.add(rod(v(at.x, 0.56, Z), v(at.x, at.y - 0.13, Z), 0.042, k.grey, 48));
    scene.add(rod(v(at.x, at.y + 0.13, Z), v(at.x, 2.12, Z), 0.042, k.grey, 48));
    put(turned([[0.07, 0], [0.062, 0.02], [0.05, 0.05], [0.044, 0.055]], k.grey), at.x, 0.6, Z);
    const top = put(turned([[0.08, 0], [0.066, 0.025], [0.05, 0.06], [0.044, 0.065]], k.green), at.x, 2.07, Z);
    top.rotation.x = Math.PI;
    put(valve(k), at.x, at.y, at.z);
  }
  const joint = put(flange(0.125, k.green, k.steel, { bolts: 12 }), -0.78, 2.12, Z);
  joint.rotation.z = Math.PI / 2;
  const joint2 = put(flange(0.105, k.grey, k.steel), 0.86, 0.56, Z);
  joint2.rotation.z = Math.PI / 2;

  // Supports.
  put(strut(1.5, k.zinc, k.dark), 0.02, 1.79, 0.016);
  put(strut(1.24, k.zinc, k.dark), -0.02, 0.86, 0.016);
  for (const [x, y] of [[a.x, 1.79], [b.x, 1.79], [a.x, 0.86], [b.x, 0.86]]) put(clamp(0.042, k.zinc), x, y, Z);
  for (const [x, y] of [[-0.62, 1.79], [0.7, 1.79], [0.1, 1.79], [-0.55, 0.86], [0.52, 0.86], [0.16, 0.86]]) {
    put(box(0.06, 0.07, 0.014, k.zinc, 0.002), x, y, 0.008);
    const fix = put(bolt(0.009, 0.012, k.steel), x, y, 0.02);
    fix.rotation.x = Math.PI / 2;
  }

  // Labels wrapped round the pipes.
  put(band(0.0428, 0.2, 'band-a', '#2b6fa8', '#ffffff', 'WATER  ➔'), a.x, 1.6, Z);
  put(band(0.0428, 0.2, 'band-b', '#e6e0cb', '#1d2428', 'RETURN'), b.x, 1.01, Z);

  // Gauge fed from the left branch.
  scene.add(pipe([v(a.x + 0.02, 1.7, Z), v(-0.13, 1.7, Z), v(-0.13, 1.735, Z)], 0.008, k.copper, 0.018));
  put(disc(0.016, 0.03, k.brass, 0.002, 6), -0.24, 1.7, Z).rotation.z = Math.PI / 2;
  put(gauge(k, 'gauge', 4.2), -0.13, 1.835, Z - 0.018);

  put(chart(k), 0.035, 1.42, 0);
  put(junctionBox(k, 'JB 07'), 0.05, 1.06, 0);
  scene.add(rod(v(0.05, 1.12, 0.03), v(0.05, 1.24, 0.03), 0.0105, k.zinc));
  scene.add(pipe([v(0.05, 0.995, 0.03), v(0.05, 0.7, 0.03), v(0.72, 0.7, 0.03), v(0.72, 0, 0.03)], 0.0105, k.zinc, 0.05));

  // Electrical panel and its cables.
  put(cabinet(k, 0.64, 0.92, 0.2), -1.17, 1.42, 0);
  const coats = [k.rubber, k.orange, k.blue];
  [-1.37, -1.23, -1.07].forEach((x, i) => scene.add(cable([
    v(x, 1.9, 0.1), v(x + 0.01, 1.98, 0.1), v(x + 0.04 + i * 0.012, 2.2, 0.03), v(x + 0.05, 2.5, 0.05), v(x + 0.12, 3, 0.08),
  ], 0.009, coats[i])));
  scene.add(cable([v(-1.19, 0.93, 0.1), v(-1.17, 0.78, 0.09), v(-0.9, 0.7, 0.045), v(-0.62, 0.76, 0.04), v(-0.25, 0.98, 0.03), v(-0.12, 1.05, 0.03), v(-0.035, 1.06, 0.035)], 0.0085, k.rubber));
  scene.add(cable([v(-1.05, 0.93, 0.1), v(-1.03, 0.7, 0.1), v(-0.86, 0.45, 0.24), v(-0.45, 0.52, 0.42), v(-0.05, 0.53, 0.5), v(0.05, 0.47, 0.5)], 0.0095, k.orange));

  // Insulated riser, copper lines and gas pipe on the right.
  scene.add(rod(v(1.02, 0, 0.17), v(1.02, 3, 0.17), 0.105, k.sheet, 64));
  for (const y of [0.42, 1.02, 1.62, 2.4]) {
    put(turned([[0.1055, -0.012], [0.108, -0.012], [0.108, 0.012], [0.1055, 0.012]], k.steel), 1.02, y, 0.17);
    put(box(0.03, 0.02, 0.012, k.steel, 0.002), 1.06, y, 0.274);
  }
  put(band(0.1065, 0.2, 'band-c', '#c9382c', '#ffffff', 'HOT  ➔'), 1.02, 1.36, 0.17);
  for (const [i, x] of [1.24, 1.3].entries()) {
    scene.add(pipe([v(x, 0, 0.05), v(x, 1.95 - i * 0.06, 0.05), v(2.6, 1.95 - i * 0.06, 0.05)], 0.011, k.copper, 0.04));
    for (const y of [0.7, 1.25, 1.7]) put(box(0.034, 0.02, 0.05, k.black, 0.003), x, y, 0.026);
  }
  scene.add(pipe([v(1.55, 3, 0.07), v(1.55, 1.05, 0.07), v(2.6, 1.05, 0.07)], 0.026, k.yellow));
  put(clamp(0.026, k.zinc), 1.55, 1.5, 0.07);
  put(clamp(0.026, k.zinc), 1.55, 2.3, 0.07);

  put(pump(k), -0.05, 0, 0.5);

  // Everything further out, so the photo shows which part of the room this is.
  put(cableTray(k, 5.2), 0, 2.45, 0.02);
  put(hoseReel(k), -1.86, 1.22, 0);
  put(isolator(k), 1.86, 1.42, 0);
  scene.add(pipe([v(1.86, 1.53, 0.035), v(1.86, 2.45, 0.035)], 0.0105, k.zinc));
  scene.add(cable([v(1.83, 1.3, 0.05), v(1.8, 1.12, 0.05), v(1.7, 0.9, 0.05), v(1.76, 0.5, 0.05), v(1.7, 0, 0.06)], 0.008, k.rubber));
  put(earSign(), 0.74, 1.52, 0.002);
  put(notice('notice-left', '#1d6b43', 'FIRST AID', 'ROOM B4  →'), -1.86, 1.86, 0.002);
  put(notice('notice-right', '#b3231b', 'HOT PIPES', 'DO NOT TOUCH'), 1.42, 2.22, 0.002);
  put(clipboard(k), 1.42, 1.32, 0.003).rotation.z = -0.03;
  put(bucket(k), 1.38, 0, 0.42);
  put(toolbox(k), -1.42, 0, 0.42).rotation.y = 0.28;
  return {
    scene,
    points: { right: a.clone().add(HUB), wrong: b.clone().add(HUB) },
    wheelRadius: WHEEL_RADIUS,
  };
}

/** Another corner of the same building, with the same model of valve. Nothing marked is here. */
export function otherRoom() {
  resetOffsets();
  const k = materials();
  const scene = new Scene();
  const put = (part, x = 0, y = 0, z = 0) => { part.position.set(x, y, z); scene.add(part); return part; };
  shell(scene, k, {
    seed: 'room-d', upper: 0xc7cdca, lower: 0x8b7a55, split: 0.95,
    marks: [{ text: 'D5', x: 1.95, y: 2.05, size: 0.2 }],
  });
  const Z = 0.13;
  // One pipe crosses the wall at chest height with the valve lying on its side.
  scene.add(rod(v(-2.6, 1.36, Z), v(0.12, 1.36, Z), 0.042, k.green, 48));
  scene.add(pipe([v(0.38, 1.36, Z), v(0.86, 1.36, Z), v(0.86, 0, Z)], 0.042, k.green, 0.1));
  put(valve(k), 0.25, 1.36, Z).rotation.z = Math.PI / 2;
  put(flange(0.084, k.green, k.steel), -0.62, 1.36, Z).rotation.z = Math.PI / 2;
  put(band(0.0428, 0.24, 'band-d', '#d7a11f', '#16191b', 'DRAIN'), -0.28, 1.36, Z).rotation.z = -Math.PI / 2;

  scene.add(rod(v(-2.6, 2.3, 0.2), v(2.6, 2.3, 0.2), 0.11, k.sheet, 64));
  for (const x of [-1.5, -0.5, 0.5, 1.5]) {
    put(turned([[0.1105, -0.012], [0.113, -0.012], [0.113, 0.012], [0.1105, 0.012]], k.steel), x, 2.3, 0.2).rotation.z = Math.PI / 2;
  }
  // Storage tank with a strap and a gauge.
  const tank = put(turned([[0, 0], [0.3, 0], [0.33, 0.03], [0.33, 1.25], [0.31, 1.36], [0.22, 1.45], [0, 1.48]], k.cream, 96, [2, 1.5]), -1.12, 0.12, 0.42);
  const { position, uv } = tank.geometry.attributes;
  for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i) + position.getZ(i) * 0.2);
  for (const y of [0.55, 1.2]) put(turned([[0.331, -0.02], [0.335, -0.02], [0.335, 0.02], [0.331, 0.02]], k.zinc, 96), -1.12, y, 0.42);
  put(gauge(k, 'gauge-tank', 7.1), -0.82, 1.72, 0.05);
  scene.add(rod(v(-0.82, 1.38, 0.068), v(-0.82, 1.64, 0.068), 0.008, k.copper));
  // Uprights, small lines and conduit.
  const post = put(strut(2.6, k.zinc, k.dark), -0.45, 1.3, 0.004);
  post.rotation.z = Math.PI / 2;
  for (const [i, x] of [1.18, 1.25, 1.32].entries()) {
    scene.add(pipe([v(x, 3, 0.05), v(x, 0.8 - i * 0.07, 0.05), v(2.6, 0.8 - i * 0.07, 0.05)], 0.011, k.copper, 0.04));
  }
  put(box(0.3, 0.42, 0.13, k.cabinet, 0.008), 0.52, 1.83, 0.065);
  put(plate(0.2, 0.05, 'sub-name', (c, W, H) => {
    c.fillStyle = '#8f1d18';
    c.fillRect(0, 0, W, H);
    c.fillStyle = '#fff';
    text(c, 'DRAIN ALARM', W / 2, H * 0.68, H * 0.48, 'bold', 'center');
  }), 0.52, 1.95, 0.1308);
  scene.add(rod(v(0.52, 1.62, 0.04), v(0.52, 1.5, 0.04), 0.0105, k.zinc));
  put(junctionBox(k, 'JB 31'), 0.1, 0.86, 0);
  scene.add(rod(v(0.1, 0.925, 0.03), v(0.1, 3, 0.03), 0.0105, k.zinc));
  scene.add(cable([v(0.1, 0.8, 0.04), v(0.16, 0.5, 0.05), v(0.42, 0.42, 0.05), v(0.6, 0.62, 0.04), v(0.62, 0.9, 0.03), v(0.6, 1.2, 0.03), v(0.6, 1.62, 0.05)], 0.0085, k.blue));
  scene.add(rod(v(-2.6, 0.3, 0.042), v(2.6, 0.3, 0.042), 0.036, k.yellow, 48));
  return { scene, points: {}, wheelRadius: WHEEL_RADIUS };
}
