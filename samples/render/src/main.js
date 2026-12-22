import {
  ACESFilmicToneMapping, Color, MathUtils, PerspectiveCamera, RectAreaLight, Raycaster, Vector2, WebGLRenderer,
} from 'three';
import { GradientEquirectTexture, WebGLPathTracer } from 'three-gpu-pathtracer';
import { random } from './random.js';
import { otherRoom, plantRoom } from './room.js';
import { SHOTS } from './shots.js';

const WIDTH = 1280;
const HEIGHT = 960;
const PLACES = { plantRoom, otherRoom };

function lights(scene, { ceiling = 1, window: daylight = 1, lamp = 1 }) {
  const add = (color, power, w, h, at, to) => {
    if (!power) return;
    const l = new RectAreaLight(color, power, w, h);
    l.position.set(...at);
    l.lookAt(...to);
    scene.add(l);
  };
  add(0xfff1dc, 26 * ceiling, 1.25, 0.14, [-0.75, 2.93, 1.35], [-0.7, 0, 1.1]);
  add(0xfff1dc, 26 * ceiling, 1.25, 0.14, [1.15, 2.93, 1.35], [1.1, 0, 1.1]);
  add(0xcfe2ff, 9 * daylight, 1.0, 1.2, [-2.5, 1.95, 2.3], [0, 1.2, 0]);
  add(0xffc98f, 5 * lamp, 0.5, 0.5, [2.4, 2.2, 2.6], [0.2, 1.1, 0]);
  const sky = new GradientEquirectTexture(64);
  sky.topColor.set(0xdfe6ee);
  sky.bottomColor.set(0x4a4640);
  sky.update();
  scene.environment = sky;
  scene.background = new Color(0x55524c);
  scene.environmentIntensity = 0.28 * Math.max(ceiling, 0.25);
}

/** What a phone adds: darker corners and sensor noise. */
function phone(source, seed, noise) {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(source, 0, 0);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const next = random(`${seed}/sensor`);
  const { data } = image;
  for (let y = 0, i = 0; y < canvas.height; y++) {
    for (let x = 0; x < canvas.width; x++, i += 4) {
      const dx = x / canvas.width - 0.5;
      const dy = y / canvas.height - 0.5;
      const corner = 1 - (dx * dx + dy * dy) * 0.42;
      const grain = (next() + next() + next() - 1.5) * noise;
      for (let k = 0; k < 3; k++) data[i + k] = data[i + k] * corner + grain + (next() - 0.5) * noise * 0.7;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

window.shots = () => Object.keys(SHOTS);

window.shoot = async (name, samples, scale, rest) => {
  // The path tracer asks Math.random for its sample order.
  Math.random = random(`samples/${name}`);
  const shot = SHOTS[name];
  const { scene, points, wheelRadius } = PLACES[shot.place ?? 'plantRoom']();
  lights(scene, shot.light ?? {});
  const width = WIDTH * scale;
  const height = HEIGHT * scale;
  const renderer = new WebGLRenderer({ preserveDrawingBuffer: true, antialias: false });
  renderer.setPixelRatio(1);
  renderer.setSize(width, height);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = shot.exposure ?? 1;
  const camera = new PerspectiveCamera(shot.fov, WIDTH / HEIGHT, 0.05, 30);
  camera.position.set(...shot.eye);
  camera.lookAt(...shot.look);
  camera.rotateZ(MathUtils.degToRad(shot.roll ?? 0));
  camera.updateMatrixWorld(true);
  scene.updateMatrixWorld(true);

  const projected = {};
  for (const [key, at] of Object.entries(points)) {
    const p = at.clone().project(camera);
    const eyeward = camera.position.distanceTo(at);
    const hit = new Raycaster(camera.position, at.clone().sub(camera.position).normalize()).intersectObject(scene, true)[0];
    projected[key] = {
      x: +(((p.x + 1) / 2) * WIDTH).toFixed(2),
      y: +(((1 - p.y) / 2) * HEIGHT).toFixed(2),
      wheel: +((wheelRadius / Math.tan(MathUtils.degToRad(shot.fov / 2)) / eyeward) * (HEIGHT / 2)).toFixed(2),
      hidden: Boolean(hit && hit.distance < eyeward - 0.03),
    };
  }

  const tracer = new WebGLPathTracer(renderer);
  tracer.renderDelay = 0;
  tracer.minSamples = 0;
  tracer.fadeDuration = 0;
  tracer.rasterizeScene = false;
  tracer.dynamicLowRes = false;
  tracer.bounces = 6;
  tracer.filterGlossyFactor = 0.5;
  tracer.tiles.set(3, 3);
  tracer.textureSize = new Vector2(2048, 2048);
  tracer.setScene(scene, camera);
  while (tracer.samples < samples) {
    tracer.renderSample();
    if (renderer.getContext().isContextLost()) throw new Error(`${name}: the graphics card gave up after ${tracer.samples} samples`);
    await new Promise((done) => setTimeout(done, rest));
  }
  const png = phone(renderer.domElement, name, shot.noise ?? 3.5).toDataURL('image/png');
  renderer.dispose();
  renderer.forceContextLoss();
  return { png, points: projected };
};
