import scene from 'virtual:scene';
import { ADVICE, judge, place } from '../../engine/rules.js';
import { compare } from './engine.js';
import { crossMarkup, ringMarkup } from './ring.js';

const WIDE = 1280;

const $ = (id) => document.getElementById(id);
const stage = $('stage');
const go = $('go');
const answer = $('answer');
const choices = [...document.querySelectorAll('input[name="photo"]')];
const clamp = (v, max) => Math.min(max, Math.max(0, v));

const load = (() => {
  const images = new Map();
  return (file) => {
    if (!images.has(file)) {
      // Not image.decode(): browsers can leave that waiting while the tab is in the background.
      images.set(file, new Promise((done, fail) => {
        const image = new Image();
        image.onload = () => done(image);
        image.onerror = () => {
          images.delete(file);
          fail(new Error('The sample photo could not be loaded. Try again.'));
        };
        image.src = `./sample/${file}`;
      }));
    }
    return images.get(file);
  };
})();

/** Pixels of a photo at the engine's working width. */
async function pixels({ file, height }) {
  const image = await load(file);
  const canvas = document.createElement('canvas');
  canvas.width = WIDE;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0, WIDE, height);
  return ctx.getImageData(0, 0, WIDE, height);
}

let photo;
let aim;
let busy = false;
let turn = 0; // goes up when the photo changes, so a late answer is never shown on the wrong photo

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
  $('oops').hidden = true;
  answer.dataset.verdict = '';
  $('verdict').textContent = 'Which one would you touch?';
  $('detail').textContent = `${photo.hint ?? ''} Tap a part in the photo to move the cross, then check it.`.trim();
  $('proof').textContent = '';
}

function point() {
  // Drawn larger on a small screen, where the whole photo is only a few hundred pixels wide.
  const size = Math.min(2.2, Math.max(1, 800 / (stage.clientWidth || 800)));
  svg('stage-aim', crossMarkup(aim, size));
  $('stage-aim').classList.toggle('is-wrong', answer.dataset.verdict === 'wrong');
}

function idle() {
  busy = false;
  go.removeAttribute('aria-disabled');
  go.textContent = 'Check this part';
}

function show() {
  turn++;
  idle();
  photo = scene.checks[Number(choices.find((c) => c.checked).value)];
  stage.setAttribute('viewBox', `0 0 ${WIDE} ${photo.height}`);
  const image = $('stage-photo');
  image.setAttribute('href', `./sample/${photo.file}`);
  image.setAttribute('width', WIDE);
  image.setAttribute('height', photo.height);
  aim = photo.wrong ?? { x: WIDE / 2, y: photo.height / 2 };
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
  match: () => ['This one', 'In the Jira app, the worker would now confirm this part.'],
  wrong: ({ direction }) => ['Not this one', `The marked part is ${place(direction)}. Move the cross there and check again.`],
  unsure: ({ reason }) => ["I can't tell from here", ADVICE[reason]],
};

async function check() {
  if (busy) return;
  const mine = ++turn;
  busy = true;
  go.setAttribute('aria-disabled', 'true'); // not `disabled`, which would drop keyboard focus
  $('oops').hidden = true;
  $('detail').textContent = 'A slower device can take a while.';
  go.textContent = go.dataset.loaded ? 'Comparing photos' : 'Loading and comparing';
  try {
    const { mark } = scene;
    const [a, b] = await Promise.all([pixels(mark), pixels(photo)]);
    const { found, evidence, pairs, ms } = await compare(
      { key: mark.file, pixels: a }, { key: photo.file, pixels: b }, mark.spot,
    );
    go.dataset.loaded = 'yes';
    $('size').hidden = true;
    if (mine !== turn) return;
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
    if (mine !== turn) return;
    clear();
    $('oops').textContent = error.message;
    $('oops').hidden = false;
  } finally {
    if (mine === turn) idle();
  }
}

// A click, not pointerdown, so scrolling past the photo on a phone does not move the cross.
stage.addEventListener('click', (event) => {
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
choices.forEach((c) => c.addEventListener('change', show));
$('show-refusal').addEventListener('click', () => {
  choices.find((c) => !scene.checks[c.value].right).checked = true;
  show();
  check();
});
show();
