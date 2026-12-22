import {
  BoxGeometry, CatmullRomCurve3, CylinderGeometry, Group, LatheGeometry, Mesh,
  TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeVertices, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Sizes are metres. Textures cover one metre unless a part says otherwise.

const UP = new Vector3(0, 1, 0);
export const v = (x, y, z) => new Vector3(x, y, z);

function scaleUV(geometry, u, w, du = 0, dw = 0) {
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * u + du, uv.getY(i) * w + dw);
  return geometry;
}

const crease = (geometry, angle = 0.6) => mergeVertices(toCreasedNormals(geometry, angle));

/** Texture position from the shape itself, so scratches keep their real size on any box. */
export function worldUV(geometry, scale = 1, du = 0, dv = 0) {
  const { position: p, normal: n, uv } = geometry.attributes;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
    const a = x > y && x > z ? p.getZ(i) : p.getX(i);
    const b = y >= x && y > z ? p.getZ(i) : p.getY(i);
    uv.setXY(i, a * scale + du, b * scale + dv);
  }
  return geometry;
}

export function mesh(geometry, material, x = 0, y = 0, z = 0) {
  const m = new Mesh(geometry, material);
  m.position.set(x, y, z);
  return m;
}

/** Each part gets its own stretch of texture, so no two pipes carry the same scratches. */
let used = 0;
const offset = () => [(used = (used + 0.381966) % 1), (used * 7.13) % 1];
export const resetOffsets = () => { used = 0; };

export function box(w, h, d, material, radius = 0.004) {
  const g = mergeVertices(new RoundedBoxGeometry(w, h, d, 3, Math.min(radius, w / 2.1, h / 2.1, d / 2.1)));
  return new Mesh(worldUV(g, 1, ...offset()), material);
}

/** A solid turned on a lathe: [radius, height] pairs, bottom to top. */
export function turned(profile, material, segments = 48, texture = [1, 1], shift = offset()) {
  const g = new LatheGeometry(profile.map(([r, y]) => new Vector2(Math.max(r, 1e-5), y)), segments);
  return new Mesh(scaleUV(crease(g), ...texture, ...shift), material);
}

/** Disc with a small bevel on both edges. */
export function disc(r, h, material, bevel = 0.0025, segments = 48, shift) {
  return turned([
    [0, -h / 2], [r - bevel, -h / 2], [r, -h / 2 + bevel], [r, h / 2 - bevel], [r - bevel, h / 2], [0, h / 2],
  ], material, segments, [r * 6, h * 2 + 0.1], shift);
}

export function rod(a, b, r, material, segments = 32) {
  const long = a.distanceTo(b);
  const g = scaleUV(new CylinderGeometry(r, r, long, segments, 1), 2 * Math.PI * r, long, ...offset());
  const m = new Mesh(g, material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  return m;
}

/** A pipe through several points with swept bends. */
export function pipe(points, r, material, bend = r * 2.4) {
  const group = new Group();
  let from = points[0];
  for (let i = 1; i < points.length; i++) {
    if (i === points.length - 1) {
      group.add(rod(from, points[i], r, material));
      break;
    }
    const corner = points[i];
    const back = from.clone().sub(corner).normalize();
    const on = points[i + 1].clone().sub(corner).normalize();
    const start = corner.clone().addScaledVector(back, bend);
    const end = corner.clone().addScaledVector(on, bend);
    group.add(rod(from, start, r, material));
    // Quarter circle for right angles, built from points so any direction works.
    const centre = start.clone().addScaledVector(on, bend);
    const arc = [];
    for (let k = 0; k <= 16; k++) {
      const t = (k / 16) * Math.PI * 0.5;
      arc.push(centre.clone().addScaledVector(on, -Math.cos(t) * bend).addScaledVector(back, -Math.sin(t) * bend));
    }
    const g = new TubeGeometry(new CatmullRomCurve3(arc), 24, r, 32);
    group.add(new Mesh(scaleUV(g, bend * 1.6, 2 * Math.PI * r, ...offset()), material));
    from = end;
  }
  return group;
}

export function cable(points, r, material) {
  const g = new TubeGeometry(new CatmullRomCurve3(points), 90, r, 12);
  return new Mesh(scaleUV(g, 1.5, 0.1), material);
}

export function ringOf(count, radius, make, turn = 0) {
  const group = new Group();
  for (let i = 0; i < count; i++) {
    const a = turn + (i / count) * Math.PI * 2;
    const item = make(i);
    item.position.x += Math.cos(a) * radius;
    item.position.z += Math.sin(a) * radius;
    item.rotation.y = i * 0.7;
    group.add(item);
  }
  return group;
}

/** Hex bolt standing along +y. */
export function bolt(size, long, material) {
  const group = new Group();
  const head = turned([[0, 0], [size, 0], [size, size * 0.9], [size * 0.8, size * 1.15], [0, size * 1.15]], material, 6, [0.1, 0.1]);
  const washer = disc(size * 1.35, size * 0.3, material, size * 0.05, 20);
  const shank = disc(size * 0.55, long, material, size * 0.08, 14);
  shank.position.y = size * 1.15 + long / 2;
  group.add(head, washer, shank);
  return group;
}

/** Pair of bolted flanges around y = 0. */
export function flange(r, material, steel, { bolts = 8, thick = 0.016, turn = 0.39 } = {}) {
  const group = new Group();
  const gasket = disc(r * 0.8, 0.006, GASKET.material, 0.001);
  for (const side of [1, -1]) {
    const plate = disc(r, thick, material);
    plate.position.y = side * (thick / 2 + 0.002);
    const neck = turned([[r * 0.72, 0], [r * 0.66, r * 0.1], [r * 0.56, r * 0.34], [r * 0.5, r * 0.36]], material);
    neck.position.y = side * (thick + 0.002);
    if (side < 0) neck.rotation.x = Math.PI;
    group.add(plate, neck);
  }
  for (const side of [1, -1]) {
    const set = ringOf(bolts, r * 0.82, () => bolt(r * 0.1, r * 0.1, steel), turn);
    if (side < 0) set.rotation.x = Math.PI;
    set.position.y = side * (thick + 0.002);
    group.add(set);
  }
  group.add(gasket);
  return group;
}
export const GASKET = { material: null };

/**
 * The part this whole demo is about. Both copies are built by this one function with the same
 * materials and the same texture positions, so nothing on the valve itself tells them apart.
 * Origin: centre of the pipe. The stem points to +z. `hub` is where a worker would point.
 */
export const HUB = v(0, 0, 0.262);
export const WHEEL_RADIUS = 0.092;
export function valve({ red, body, steel, brass }) {
  const before = used;
  used = 0.25;
  const group = new Group();
  group.add(turned([
    [0.045, -0.115], [0.046, -0.085], [0.055, -0.066], [0.066, -0.045], [0.072, -0.02], [0.073, 0], [0.072, 0.02],
    [0.066, 0.045], [0.055, 0.066], [0.046, 0.085], [0.045, 0.115],
  ], body, 64, [0.5, 0.4]));
  for (const side of [1, -1]) {
    const f = flange(0.084, body, steel);
    f.position.y = side * 0.128;
    group.add(f);
  }
  const stem = new Group();
  stem.rotation.x = Math.PI / 2;
  const at = (part, y) => { part.position.y = y; stem.add(part); return part; };
  at(turned([[0.056, 0.02], [0.052, 0.07], [0.05, 0.09]], body), 0);
  at(disc(0.066, 0.013, body), 0.094);
  at(disc(0.066, 0.013, body), 0.109);
  at(ringOf(6, 0.054, () => bolt(0.0072, 0.006, steel)), 0.115);
  at(turned([[0.044, 0], [0.034, 0.02], [0.026, 0.035], [0.024, 0.05], [0.03, 0.052], [0.03, 0.062], [0.016, 0.066], [0, 0.066]], body), 0.115);
  at(ringOf(2, 0.024, () => bolt(0.005, 0.012, steel), 0.5), 0.178);
  at(disc(0.0085, 0.1, brass, 0.001, 24), 0.21);

  // Handwheel: dished spokes, thick rim, brass nut.
  const wheel = new Group();
  const rim = scaleUV(new TorusGeometry(WHEEL_RADIUS, 0.0105, 24, 96), 0.6, 0.07);
  rim.rotateX(Math.PI / 2);
  wheel.add(new Mesh(rim, red));
  wheel.add(turned([[0, -0.014], [0.02, -0.014], [0.022, -0.01], [0.022, 0.008], [0.019, 0.013], [0, 0.013]], red));
  for (let i = 0; i < 5; i++) {
    const a = 0.31 + (i / 5) * Math.PI * 2;
    const to = (r, y) => v(Math.cos(a) * r, y, Math.sin(a) * r);
    const curve = new CatmullRomCurve3([to(0.016, -0.002), to(0.045, -0.009), to(0.07, -0.007), to(WHEEL_RADIUS, 0)]);
    wheel.add(new Mesh(scaleUV(new TubeGeometry(curve, 20, 0.0068, 14), 0.1, 0.05, i * 0.17, 0), red));
  }
  const nut = turned([[0, 0], [0.0125, 0], [0.0125, 0.008], [0.0105, 0.0105], [0, 0.0105]], brass, 6);
  nut.position.y = 0.013;
  wheel.add(nut);
  at(wheel, 0.238);
  group.add(stem);
  used = before;
  return group;
}

/** Slotted steel channel along x. */
export function strut(long, steel, dark) {
  const group = new Group();
  const back = box(long, 0.041, 0.003, steel, 0.001);
  const top = box(long, 0.003, 0.03, steel, 0.001);
  const low = box(long, 0.003, 0.03, steel, 0.001);
  top.position.set(0, 0.019, 0.015);
  low.position.set(0, -0.019, 0.015);
  const lipTop = box(long, 0.008, 0.003, steel, 0.001);
  const lipLow = lipTop.clone();
  lipTop.position.set(0, 0.0155, 0.03);
  lipLow.position.set(0, -0.0155, 0.03);
  group.add(back, top, low, lipTop, lipLow);
  for (let x = -long / 2 + 0.04; x < long / 2 - 0.02; x += 0.05) {
    group.add(mesh(new BoxGeometry(0.028, 0.012, 0.0006), dark, x, 0, 0.0019));
  }
  return group;
}

/** Clamp holding a vertical pipe of radius r to a strut behind it. */
export function clamp(r, steel) {
  const group = new Group();
  const band = turned([[r + 0.0005, -0.014], [r + 0.004, -0.014], [r + 0.004, 0.014], [r + 0.0005, 0.014]], steel);
  group.add(band);
  for (const side of [1, -1]) {
    const ear = box(0.028, 0.028, 0.004, steel, 0.001);
    ear.position.set(side * (r + 0.016), 0, 0);
    const b = bolt(0.0065, 0.01, steel);
    b.rotation.x = Math.PI / 2;
    b.position.set(side * (r + 0.018), 0, 0.012);
    group.add(ear, b);
  }
  return group;
}
