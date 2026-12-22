// Fills {{names}} in index.html from the sample scene and the engine's own wording, at build time.
import { ADVICE } from '../../engine/rules.js';
import { crossMarkup, ringMarkup } from './ring.js';

export const WIDE = 1280; // sample photos and the engine both work at this width

const image = (photo) =>
  `<image href="./sample/${photo.file}" width="${WIDE}" height="${photo.height}" preserveAspectRatio="none"/>`;

/** A window of the given shape onto a photo, kept inside its edges. */
export function frame(photo, centre, width, ratio) {
  const w = Math.min(width, WIDE, photo.height * ratio);
  const h = w / ratio;
  const clamp = (v, max) => Math.min(max, Math.max(0, v));
  return [clamp(centre.x - w / 2, WIDE - w), clamp(centre.y - h / 2, photo.height - h), w, h].map(Math.round);
}

const svg = (box, label, inside) =>
  `<svg viewBox="${box.join(' ')}" role="img" aria-label="${label}">${inside}</svg>`;

export function fill(html, scene) {
  const { mark, checks } = scene;
  const values = {
    markFile: mark.file,
    markBox: `0 0 ${WIDE} ${mark.height}`,
    markInside: image(mark) + ringMarkup(mark.spot),
    choices: checks.map((_, i) =>
      `<label class="pick"><input type="radio" name="photo" value="${i}"${i ? '' : ' checked'}><span>Photo ${i + 1}</span></label>`).join(''),
    engineSize: scene.engineSize,
    refusals: ['different-place', 'too-little', 'edge', 'unstable', 'changed'].map((k) => `<li>${ADVICE[k]}</li>`).join('\n          '),
  };
  return html.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (!(name in values)) throw new Error(`index.html asks for {{${name}}}, which fill.js does not provide`);
    return values[name];
  });
}
