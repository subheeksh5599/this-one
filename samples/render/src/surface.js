import { CanvasTexture, MeshPhysicalMaterial, RepeatWrapping, SRGBColorSpace, Vector2 } from 'three';

const rgb = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];

/** A surface being painted: colour, height, roughness and metalness for every texel. */
export class Surface {
  constructor(width, height = width) {
    this.width = width;
    this.height = height;
    this.color = new Float32Array(width * height * 3);
    this.level = new Float32Array(width * height);
    this.rough = new Float32Array(width * height).fill(0.5);
    this.metal = new Float32Array(width * height);
  }

  /** Lay a coat over everything. `amount(i, x, y)` is how much of it covers each texel. */
  coat(hex, amount = () => 1, { rough, metal, level = 0 } = {}) {
    const c = rgb(hex);
    for (let y = 0, i = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++, i++) {
        const a = amount(i, x, y);
        if (a <= 0) continue;
        for (let k = 0; k < 3; k++) this.color[i * 3 + k] += (c[k] - this.color[i * 3 + k]) * a;
        if (rough !== undefined) this.rough[i] += (rough - this.rough[i]) * a;
        if (metal !== undefined) this.metal[i] += (metal - this.metal[i]) * a;
        this.level[i] += level * a;
      }
    }
    return this;
  }

  /** Brighten or darken by a factor per texel. */
  shade(factor) {
    for (let i = 0; i < this.level.length; i++) {
      const f = factor(i);
      for (let k = 0; k < 3; k++) this.color[i * 3 + k] *= f;
    }
    return this;
  }

  raise(amount) {
    for (let i = 0; i < this.level.length; i++) this.level[i] += amount(i);
    return this;
  }

  /** Draw with canvas calls and keep the result as another coat. */
  draw(paint, { rough, metal, level = 0 } = {}) {
    const canvas = new OffscreenCanvas(this.width, this.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    paint(ctx, this.width, this.height);
    const { data } = ctx.getImageData(0, 0, this.width, this.height);
    for (let i = 0; i < this.level.length; i++) {
      const a = data[i * 4 + 3] / 255;
      if (!a) continue;
      for (let k = 0; k < 3; k++) this.color[i * 3 + k] += (data[i * 4 + k] - this.color[i * 3 + k]) * a;
      if (rough !== undefined) this.rough[i] += (rough - this.rough[i]) * a;
      if (metal !== undefined) this.metal[i] += (metal - this.metal[i]) * a;
      this.level[i] += level * a;
    }
    return this;
  }

  #texture(fill, x0, width, color) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = this.height;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(width, this.height);
    for (let y = 0, o = 0; y < this.height; y++) {
      for (let x = 0; x < width; x++, o += 4) {
        fill(image.data, o, y * this.width + x + x0, x + x0, y);
        image.data[o + 3] = 255;
      }
    }
    ctx.putImageData(image, 0, 0);
    const texture = new CanvasTexture(canvas);
    texture.wrapS = texture.wrapT = RepeatWrapping;
    if (color) texture.colorSpace = SRGBColorSpace;
    return texture;
  }

  /** Colour only, for small prints. Keeps the scene inside graphics memory. */
  flat(roughness, options = {}) {
    const map = this.#texture((d, o, i) => {
      for (let k = 0; k < 3; k++) d[o + k] = this.color[i * 3 + k];
    }, 0, this.width, true);
    return new MeshPhysicalMaterial({ map, roughness, metalness: 0, ...options });
  }

  /** `from`/`to` cut out part of the width, so one long wall can be split over several textures. */
  material({ bump = 1, from = 0, to = 1, ...options } = {}) {
    const { width: w, height: h, level } = this;
    const x0 = Math.round(from * w);
    const cut = Math.round(to * w) - x0;
    const map = this.#texture((d, o, i) => {
      for (let k = 0; k < 3; k++) d[o + k] = this.color[i * 3 + k];
    }, x0, cut, true);
    const normalMap = this.#texture((d, o, i, x, y) => {
      const dx = level[y * w + ((x + 1) % w)] - level[y * w + ((x + w - 1) % w)];
      const dy = level[((y + 1) % h) * w + x] - level[((y + h - 1) % h) * w + x];
      const nx = -dx * bump * 2;
      const ny = dy * bump * 2;
      const n = Math.hypot(nx, ny, 1);
      d[o] = (nx / n) * 127 + 128;
      d[o + 1] = (ny / n) * 127 + 128;
      d[o + 2] = (1 / n) * 127 + 128;
    }, x0, cut);
    const packed = this.#texture((d, o, i) => {
      d[o + 1] = this.rough[i] * 255;
      d[o + 2] = this.metal[i] * 255;
    }, x0, cut);
    return new MeshPhysicalMaterial({
      map, normalMap, normalScale: new Vector2(1, 1), roughnessMap: packed, metalnessMap: packed,
      roughness: 1, metalness: 1, ...options,
    });
  }
}
