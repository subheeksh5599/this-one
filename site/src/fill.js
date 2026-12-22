// Fills {{names}} in index.html from the sample scene and the engine's own wording, at build time.
import { ADVICE } from '../../engine/rules.js';
import { crossMarkup, ringMarkup } from './ring.js';

// What a job says while it waits for a check. Same words as gate() in src/service.js.
const BLOCKED = 'Check the part with your phone before starting this job.';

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

// The real circle is tight. In the pictures it is drawn wider, so the valve inside stays visible.
const ROOMY = 1.45;

const pct = (v) => `${Math.round(v * 1000) / 10}%`;

/** One photo, both parts, and each answer set under the part it is about. */
function hero(scene) {
  const [photo] = scene.checks;
  const { right, wrong } = photo;
  const middle = { x: (right.x + wrong.x) / 2, y: (right.y + wrong.y) / 2 };
  const apart = Math.abs(right.x - wrong.x);
  const inside = image(photo)
    + crossMarkup(wrong, 1.7).replace('class="cross"', 'class="cross is-wrong"')
    + ringMarkup({ ...right, r: scene.mark.spot.r * ROOMY });
  const label = 'A wall of pipes with two identical red valves. One has a red cross, the other a hand-drawn yellow ring.';
  const wide = frame(photo, middle, WIDE, 2.55);
  const narrow = frame(photo, middle, Math.max(apart * 1.75, 640), 1.12);
  const split = (box) => pct((middle.x - box[0]) / box[2]);
  const words = [
    { x: right.x, html: '<span class="yes">This one</span>' },
    { x: wrong.x, html: '<span class="no">Not this one</span>' },
  ].sort((a, b) => a.x - b.x).map((w) => w.html).join(' ');
  return {
    heroStyle: `--split:${split(wide)};--split-narrow:${split(narrow)}`,
    heroWide: svg(wide, label, inside),
    heroNarrow: svg(narrow, label, inside),
    heroWords: words,
  };
}

const PAIR = 1.25; // width to height of the two close-ups

/** The same two parts, side by side, each with a near and a far framing for the slider to move between. */
function pair(scene) {
  const [photo] = scene.checks;
  const r = scene.mark.spot.r;
  const far = Math.min(WIDE * 0.62, photo.height * PAIR);
  return [
    { spot: photo.wrong, marks: crossMarkup(photo.wrong, 1.7).replace('class="cross"', 'class="cross is-wrong"'), label: 'The wrong valve and what is around it' },
    { spot: photo.right, marks: ringMarkup({ ...photo.right, r: r * ROOMY }), label: 'The right valve and what is around it' },
  ].sort((a, b) => a.spot.x - b.spot.x).map(({ spot, marks, label }) => {
    const near = frame(photo, spot, r * 2.3 * PAIR, PAIR);
    const wide = frame(photo, spot, far, PAIR);
    return `<div class="photo">${svg(wide, label, `${image(photo)}<g class="marks">${marks}</g>`)
      .replace('<svg', `<svg data-near="${near.join(' ')}" data-far="${wide.join(' ')}"`)}</div>`;
  }).join('\n        ');
}

/** check-left.jpg becomes "Left", other-place.jpg becomes "Other place". */
const name = (file) => {
  const words = file.replace(/^check-|\.jpg$/g, '').replaceAll('-', ' ');
  return words[0].toUpperCase() + words.slice(1);
};

/** Upright crop, as if held in one hand, with the cross on the part the worker chose. */
const checkPhoto = (photo) =>
  svg(frame(photo, photo.right, WIDE, 0.8), 'A second photo of the same wall, with a cross on one valve', image(photo) + crossMarkup(photo.right, 1.5));

export function fill(html, scene) {
  const { mark, checks } = scene;
  if (!checks[0]?.right) throw new Error('scene.json has no worker photos yet. Render the samples first.');
  const elsewhere = checks.find((c) => !c.right);
  if (!elsewhere) throw new Error('scene.json needs a photo of another place, without a right part');
  const values = {
    ...hero(scene),
    pair: pair(scene),
    heroFile: checks[0].file,
    markPhoto: svg([0, 0, WIDE, mark.height], 'The marked photo, with one valve circled in yellow', image(mark) + ringMarkup(mark.spot)),
    checkPhoto: checkPhoto(checks.filter((c) => c.right).at(1) ?? checks[0]),
    elsewherePhoto: svg([0, 0, WIDE, elsewhere.height], 'A different room with the same kind of red valve', image(elsewhere)),
    markBox: `0 0 ${WIDE} ${mark.height}`,
    markInside: image(mark) + ringMarkup(mark.spot),
    blocked: BLOCKED,
    choices: checks.map((_, i) =>
      `<label class="pick"><input type="radio" name="photo" value="${i}"${i ? '' : ' checked'}><span>${name(checks[i].file)}</span></label>`).join(''),
    engineSize: scene.engineSize,
    refusals: Object.values(ADVICE).map((words) => `<li>${words}</li>`).join('\n            '),
  };
  return html.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (!(name in values)) throw new Error(`index.html asks for {{${name}}}, which fill.js does not provide`);
    return values[name];
  });
}
