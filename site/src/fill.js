// Fills {{names}} in index.html from the sample scene and the engine's own wording, at build time.
import { ADVICE } from '../../engine/rules.js';
import { crossMarkup, ringMarkup } from './ring.js';

// What a job says while it waits for a check. Same words as gate() in src/service.js.
const BLOCKED = 'Check the part with your phone before starting this job.';

export const WIDE = 1280; // sample photos and the engine both work at this width

// Photos in the order the page offers them, starting with views of the marked wall that are easy to compare.
// Only the order and the words are chosen here. Every answer comes from the engine.
const VIEWS = [
  { file: 'check-dim.jpg', name: 'Low light' }, // first because it passes the engine's limits with the most room
  { file: 'check-low.jpg', name: 'Lower down' },
  { file: 'check-left.jpg', name: 'Left side', hint: 'A harder view, so it may not be able to tell.' },
  { file: 'check-side.jpg', name: 'Far right', hint: 'A much harder view, so it may not be able to tell.' },
  { file: 'other-place.jpg', name: 'Other room', valve: { x: 747, y: 450 }, hint: 'This is a different room. The circled part is not in it.' },
];

/** The scene with its photos in page order, each with a name and a hint for the harder ones. */
export function arrange(scene) {
  const checks = VIEWS.map((view) => {
    const photo = scene.checks.find((c) => c.file === view.file);
    if (!photo) throw new Error(`scene.json has no ${view.file}`);
    return { ...photo, ...view };
  });
  return { ...scene, checks };
}

const pick = (scene, file) => scene.checks.find((c) => c.file === file);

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
export const ROOMY = 1.45;

const pct = (v) => `${Math.round(v * 1000) / 10}%`;

/** One photo, both parts, and each answer set under the part it is about. */
function hero(scene) {
  const photo = pick(scene, 'check-low.jpg');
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
    heroWide: svg(wide, label, inside).replace('<svg', '<svg preserveAspectRatio="xMidYMid slice"'),
    heroNarrow: svg(narrow, label, inside),
    heroWords: words,
  };
}

const PAIR = 1.25; // width to height of the two close-ups

/** The same two parts, side by side, each with a near and a far framing for the slider to move between. */
function pair(scene) {
  const photo = pick(scene, 'check-low.jpg');
  const r = scene.mark.spot.r;
  const far = Math.min(WIDE * 0.62, photo.height * PAIR);
  return [
    { spot: photo.wrong, marks: crossMarkup(photo.wrong, 1.7).replace('class="cross"', 'class="cross is-wrong"'), label: 'The wrong valve and what is around it' },
    { spot: photo.right, marks: ringMarkup({ ...photo.right, r: r * ROOMY }), label: 'The right valve and what is around it' },
  ].sort((a, b) => a.spot.x - b.spot.x).map(({ spot, marks, label }) => {
    const near = frame(photo, spot, r * 2.3 * PAIR, PAIR);
    const wide = frame(photo, spot, far, PAIR);
    return `<div class="photo">${svg(wide, label, `${image(photo)}<g class="marks">${marks}</g>`)
      .replace('<svg', `<svg preserveAspectRatio="xMidYMid slice" data-near="${near.join(' ')}" data-far="${wide.join(' ')}"`)}</div>`;
  }).join('\n        ');
}

/** One group of photo buttons. Both groups share a name, so they act as a single choice. */
const picks = (checks, wanted) => checks.map((photo, i) => (wanted(photo)
  ? `<label class="pick"><input type="radio" name="photo" value="${i}"${i ? '' : ' checked'}><span>${photo.name}</span></label>` : '')).join('');

/** Upright crop, as if held in one hand, with the cross on the part the worker chose. */
const checkPhoto = (photo) =>
  svg(frame(photo, photo.right, WIDE, 0.8), 'A second photo of the same wall, with a cross on one valve', image(photo) + crossMarkup(photo.right, 1.5));

/** Link previews need full addresses, so these use the public address the page is built for. */
function social(address) {
  if (!address) return '<meta property="og:image" content="./social.jpg">';
  const page = address.replace(/\/*$/, '/');
  return [
    `<link rel="canonical" href="${page}">`,
    `<meta property="og:url" content="${page}">`,
    `<meta property="og:image" content="${page}social.jpg">`,
  ].join('\n  ');
}

/** The benchmark in four numbers, added up over every scene in the results file. */
function proof({ scenes }) {
  const sum = (key) => Object.values(scenes).reduce((total, scene) => total + scene[key], 0);
  const trials = sum('trials');
  const answers = trials - sum('refused');
  const count = (n) => n.toLocaleString('en-US');
  const share = (n, of) => `${Math.round((n / of) * 1000) / 10}%`;
  return {
    proofTrials: count(trials),
    proofPhotos: count(sum('photos')),
    proofRefused: `${Math.round((sum('refused') / trials) * 100)}%`,
    proofAnswers: count(answers),
    proofRight: share(sum('right'), answers),
    proofWrong: count(sum('wrong')),
    proofWrongShare: share(sum('wrong'), answers),
  };
}

export function fill(html, scene, results) {
  const { mark, checks } = scene;
  if (!checks[0]?.right) throw new Error('scene.json has no worker photos yet. Render the samples first.');
  const elsewhere = checks.find((c) => !c.right);
  if (!elsewhere) throw new Error('scene.json needs a photo of another place, without a right part');
  const values = {
    ...hero(scene),
    ...proof(results),
    social: social(scene.address),
    pair: pair(scene),
    heroFile: 'check-low.jpg',
    markPhoto: svg(frame(mark, mark.spot, 860, 1.4), 'The marked photo, with one valve circled in yellow', image(mark) + ringMarkup({ ...mark.spot, r: mark.spot.r * ROOMY })),
    checkPhoto: checkPhoto(pick(scene, 'check-dim.jpg')),
    elsewherePhoto: svg([0, 0, WIDE, elsewhere.height], 'A different room with the same kind of red valve', image(elsewhere)),
    markBox: `0 0 ${WIDE} ${mark.height}`,
    markInside: image(mark) + ringMarkup({ ...mark.spot, r: mark.spot.r * ROOMY }),
    blocked: BLOCKED,
    choices: picks(checks, (photo) => !photo.hint),
    harder: picks(checks, (photo) => photo.hint),
    engineSize: scene.engineSize,
    // Each line is the engine's own wording: what is wrong, then what to do. A broken file is not weak evidence.
    refusals: Object.entries(ADVICE).filter(([reason]) => reason !== 'unreadable').map(([, words]) => {
      const [why, next] = words.split(/(?<=\.) /);
      return `<li><strong>${why}</strong> <span>${next}</span></li>`;
    }).join('\n            '),
  };
  return html.replace(/\{\{(\w+)\}\}/g, (_, name) => {
    if (!(name in values)) throw new Error(`index.html asks for {{${name}}}, which fill.js does not provide`);
    return values[name];
  });
}
