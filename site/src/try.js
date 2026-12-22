import scene from 'virtual:scene';
import { judge, ADVICE } from '../../engine/rules.js';
import { compare } from './engine.js';
import { crossMarkup, ringMarkup } from './ring.js';

const WIDE = 1280;
const CLOSE = 5; // how far "too close" zooms in

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const go = $('go');
const answer = $('answer');
const close = $('close');
const choices = [...document.querySelectorAll('input[name="photo"]')];
const clamp = (v, max) => Math.min(max, Math.max(0, v));

const load = (() => {
  const images = new Map();
  return (file) => {
    if (!images.has(file)) {
      const image = new Image();
      image.src = `./sample/${file}`;
      images.set(file, image.decode().then(() => image, () => {
        images.delete(file);
        throw new Error('The sample photo could not be loaded. Try again.');
      }));
    }
    return images.get(file);
  };
})();

/** Pixels of a photo, or of a small part of it blown up to full size, at the engine's working width. */
async function pixels(file, height, box = [0, 0, WIDE, height]) {
  const image = await load(file);
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const scale = image.naturalWidth / WIDE;
  ctx.drawImage(image, ...box.map((v) => v * scale), 0, 0, WIDE, height);
  return ctx.getImageData(0, 0, WIDE, height);
}

let photo;
let box; // the part of the photo in view
let aim; // in stage pixels
let busy = false;

const svg = (id, markup) => { $(id).innerHTML = markup; };
/** Details the engine found in both photos. Drawn thinned out, or they would hide the photo. */
function specks(points) {
  const every = Math.ceil(points.length / 400);
  const d = points.filter((_, i) => i % every === 0).map(([x, y]) => `M${Math.round(x)} ${Math.round(y)}h0`).join('');
  return d && `<path class="speck-edge" d="${d}"/><path class="speck" d="${d}"/>`;
}

function clear() {
  svg('stage-found', '');
  svg('stage-points', '');
  svg('mark-points', '');
  answer.dataset.verdict = '';
  $('verdict').textContent = 'Which one would you touch?';
  $('detail').textContent = 'Tap a part in the photo to move the cross, then check it.';
  $('proof').textContent = '';
}

function point() {
  svg('stage-aim', crossMarkup(aim));
  $('stage-aim').classList.toggle('is-wrong', answer.dataset.verdict === 'wrong');
}

/** Shows the chosen photo, whole or zoomed in on one part. */
function show() {
  photo = scene.checks[Number(choices.find((c) => c.checked).value)];
  const zoom = close.checked ? CLOSE : 1;
  const w = WIDE / zoom;
  const h = photo.height / zoom;
  box = [clamp(photo.right.x - w / 2, WIDE - w), clamp(photo.right.y - h / 2, photo.height - h), w, h];
  stage.setAttribute('viewBox', `0 0 ${WIDE} ${photo.height}`);
  const image = $('stage-photo');
  image.setAttribute('href', `./sample/${photo.file}`);
  image.setAttribute('width', WIDE * zoom);
  image.setAttribute('height', photo.height * zoom);
  image.setAttribute('x', -box[0] * zoom);
  image.setAttribute('y', -box[1] * zoom);
  const start = close.checked ? photo.right : photo.wrong;
  aim = { x: (start.x - box[0]) * zoom, y: (start.y - box[1]) * zoom };
  clear();
  point();
}

function move(x, y) {
  if (busy) return;
  aim = { x: clamp(x, WIDE), y: clamp(y, photo.height) };
  clear();
  point();
}

const inside = (p) => p && p.x >= 0 && p.y >= 0 && p.x <= WIDE && p.y <= photo.height;

const SAY = {
  match: () => ['This one', 'On a real job, the part would now be confirmed.'],
  wrong: ({ direction }) => ['Not this one', `The right part is ${direction} from where you pointed.`],
  unsure: ({ reason }) => ["I can't tell from here", ADVICE[reason]],
};

async function check() {
  if (busy) return;
  busy = true;
  go.disabled = true;
  $('oops').hidden = true;
  go.textContent = go.dataset.loaded ? 'Comparing' : 'Loading the checker';
  try {
    const { mark } = scene;
    const [a, b] = await Promise.all([pixels(mark.file, mark.height), pixels(photo.file, photo.height, box)]);
    const { found, evidence, pairs, ms } = await compare(
      { key: mark.file, pixels: a }, { key: `${photo.file}@${box}`, pixels: b }, mark.spot,
    );
    go.dataset.loaded = 'yes';
    $('size').hidden = true;
    // As on a real job, a place outside the photo counts as not found.
    const result = judge({ found: inside(found) ? found : null, aim, evidence });
    const [title, detail] = SAY[result.verdict](result);
    answer.dataset.verdict = result.verdict;
    $('verdict').textContent = title;
    $('detail').textContent = detail;
    svg('mark-points', specks(pairs.map((p) => [p[0], p[1]])));
    svg('stage-points', specks(pairs.map((p) => [p[2], p[3]])));
    if (result.verdict !== 'unsure') svg('stage-found', ringMarkup(found));
    point();
    const time = ms < 100 ? '' : ` Compared on this device in ${(ms / 1000).toFixed(1)}\u00a0s.`;
    const drawn = pairs.length > 400 ? 'Some are shown' : 'They are shown';
    $('proof').textContent = `${pairs.length.toLocaleString('en')} details found in both photos. ${drawn} as dots.${time}`;
  } catch (error) {
    $('oops').textContent = error.message;
    $('oops').hidden = false;
  } finally {
    busy = false;
    go.disabled = false;
    go.textContent = 'Check this part';
  }
}

stage.addEventListener('pointerdown', (event) => {
  const edge = stage.getBoundingClientRect();
  move(((event.clientX - edge.left) * WIDE) / edge.width, ((event.clientY - edge.top) * photo.height) / edge.height);
});
stage.addEventListener('keydown', (event) => {
  const step = event.shiftKey ? 60 : 15;
  const by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[event.key];
  if (by) move(aim.x + by[0], aim.y + by[1]);
  else if (event.key === 'Enter') check();
  else return;
  event.preventDefault();
});
go.addEventListener('click', check);
close.addEventListener('change', show);
choices.forEach((c) => c.addEventListener('change', show));
$('show-refusal')?.addEventListener('click', () => {
  close.checked = true;
  show();
});
show();
