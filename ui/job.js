import { ADVICE, MARK_ADVICE, looksBlurred, markDoubt, place } from '../engine/rules.js';
import { REASONS } from '../src/service.js';
import { call, photos, upload } from './api.js';
import { h, when } from './dom.js';
import { liveCheck } from './live.js';
import { begin, compare, inspect, warm } from './match.js';
import { MARKER, RIGHT, WRONG, capture, fromFile, paint, pointIn, toBlob, toCanvas } from './photo.js';

// Lets the button label paint before heavy work. A timer still fires if the worker switches apps.
const nextFrame = () => new Promise((done) => { setTimeout(done, 50); });

/** Keeps a tall phone photo short enough that the buttons under it stay on screen. */
const fit = (canvas, photo) => {
  canvas.style.maxWidth = `${Math.round((440 * photo.width) / photo.height)}px`;
};

export async function jobView(root) {
  let state = await call('job');
  let camera;
  let related; // near misses on connected jobs, asked for once

  const show = (...children) => {
    camera?.stop();
    camera = undefined;
    root.replaceChildren(h('div', { class: 'job' }, ...children));
  };
  const notice = h('p', { class: 'notice', role: 'alert', hidden: true });
  const say = (error) => {
    notice.textContent = error?.message ?? '';
    notice.hidden = !error;
  };

  /** Runs one action with its button disabled, and shows any failure in place. */
  const act = async (button, busy, work) => {
    const label = button.textContent;
    button.disabled = true;
    button.textContent = busy;
    say(null);
    try {
      await nextFrame();
      await work();
    } catch (error) {
      say(error);
      button.disabled = false;
      button.textContent = label;
    }
  };

  function home() {
    say(null);
    if (!state.mark) return markStart();
    warm().catch(() => {}); // the first download is slow, so start before the worker taps Check
    const { mark, checks, gate } = state;
    const last = checks.find((c) => c.markId === mark.id);
    const canvas = h('canvas', { role: 'img', 'aria-label': 'The marked part' });
    const before = h('p', { class: 'before', hidden: true });
    show(
      h('div', { class: `status ${gate.confirmed ? 'right' : ''}` },
        h('strong', {}, gate.approved ? 'Approved without a match' : gate.open ? 'Right part confirmed' : 'This job cannot start yet'),
        h('span', {}, gate.approved ? `A project admin let this job start on ${when(gate.at)}. The part was not confirmed. Reason: ${gate.reason}.`
          : gate.open ? `Checked ${when(gate.at)}` : gate.message)),
      before,
      h('figure', {}, canvas, mark.note && h('figcaption', {}, mark.note)),
      notice,
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'primary', onclick: checkNext }, last ? 'Check again' : 'Check the part'),
        h('button', { type: 'button', onclick: markStart }, 'Change the mark'),
        last?.verdict === 'unsure' && !gate.open && approveButton()),
    );
    related ??= call('related').catch(() => []);
    related.then(([job]) => {
      if (!job) return;
      before.textContent = `Mixed up before: on ${job.key}, ${job.connected ? 'a job linked to this one' : 'another recent job in this space'}, someone pointed at the wrong part on ${when(job.at)}. Take extra care.`;
      before.hidden = false;
    });
    photos([mark.photo.key]).then((got) => {
      const image = got.get(mark.photo.key);
      if (image) paint(canvas, image, { spot: mark.spot });
      else say(new Error('The marked photo could not be loaded. Reload the page.'));
    }).catch(say);
  }

  const approveButton = () => h('button', { type: 'button', onclick: approveStart }, 'Approve without a match');

  /** For a project admin, when dirt or light keeps the app from telling. Both photos are shown side by side. */
  function approveStart() {
    say(null);
    camera?.stop();
    const { mark, checks } = state;
    const last = checks.find((c) => c.markId === mark.id);
    const pictures = [[mark.photo.key, { spot: mark.spot }, 'The marked part'], [last.photo.key, { aim: last.aim }, 'The last check. The cross is where the worker pointed.']]
      .map(([key, marks, name]) => ({ key, marks, name, canvas: h('canvas', { role: 'img', 'aria-label': name }) }));
    const reason = h('select', { id: 'reason' }, h('option', { value: '' }, 'Choose a reason'), Object.entries(REASONS).map(([value, label]) => h('option', { value }, label)));
    const note = h('input', { id: 'approve-note', type: 'text', maxlength: '200', autocomplete: 'off' });
    const save = h('button', { type: 'button', class: 'primary' }, 'Approve this start');
    save.addEventListener('click', () => act(save, 'Saving', async () => {
      if (!reason.value) throw new Error('Choose a reason.');
      state = await call('approve', { checkId: last.id, reason: reason.value, note: note.value });
      home();
    }));
    show(
      h('h1', {}, 'Let this job start without a match'),
      h('p', {}, `The app could not tell: ${ADVICE[last.reason] ?? 'the check was not clear.'} Only a project admin can approve. Compare the photos and check the label on the equipment first.`),
      h('div', { class: 'compare' }, pictures.map(({ canvas, name }) => h('figure', {}, canvas, h('figcaption', {}, name)))),
      h('label', { for: 'reason' }, 'Why the app cannot tell'), reason,
      h('label', { for: 'approve-note' }, 'Note (optional)'), note,
      h('p', {}, 'Your approval is added to the job as a comment from you. It does not mark the part as confirmed, and the next check cancels it.'),
      notice,
      h('div', { class: 'actions' }, save, h('button', { type: 'button', onclick: home }, 'Back')),
    );
    photos(pictures.map((p) => p.key)).then((got) => pictures.forEach(({ key, marks, canvas }) => {
      if (got.has(key)) paint(canvas, got.get(key), marks);
      else say(new Error('A photo could not be loaded. Reload the page before you approve.'));
    })).catch(say);
  }

  function markStart() {
    say(null);
    camera = undefined;
    const c = capture({ label: 'Use camera', onPhoto: markDraw, onError: say });
    const trial = h('button', { type: 'button' }, 'Try with sample photos');
    trial.addEventListener('click', () => act(trial, 'Setting up', async () => {
      const { markPhoto, spot } = await import('./samples.js');
      related = undefined; // sample jobs are only compared with sample jobs
      await saveMark(await markPhoto(), { spot, note: 'Sample photo. The valve on the left is the right one.', sample: true });
    }));
    show(
      h('h1', {}, 'Mark the right part'),
      h('p', {}, 'Take a photo from where the worker will stand. Include plenty of what is around the part.'),
      c.root, notice,
      h('div', { class: 'sample' },
        h('p', {}, 'No equipment nearby? Mark this job with a sample photo of two identical valves.'), trial),
      state.mark && h('button', { type: 'button', class: 'quiet', onclick: home }, 'Back'),
    );
    camera = c;
  }

  async function saveMark(photo, details) {
    const key = await upload('uploadMark', await toBlob(photo));
    state = await call('setMark', { photo: { key, width: photo.width, height: photo.height }, ...details });
    home();
  }

  function markDraw(photo) {
    warm().catch(() => {}); // the photo is checked before it is saved
    let spot;
    let from;
    const canvas = h('canvas', { class: 'draw', tabindex: '0', 'aria-label': 'Photo. Drag from the middle of the part outwards, or use arrow keys to move the circle and plus or minus to resize it.' });
    const hint = h('p', { 'aria-live': 'polite' }, 'Tap the part, or drag outwards from its middle for a bigger circle.');
    const save = h('button', { type: 'button', class: 'primary', disabled: true }, 'Save mark');
    fit(canvas, photo);
    const redraw = () => paint(canvas, photo, { spot });
    const settle = () => {
      save.disabled = !spot;
      if (spot) hint.textContent = 'Circle drawn. Tap Save mark below, or draw again to change it.';
    };
    const change = (next) => { spot = next; redraw(); };
    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      from = pointIn(canvas, e);
      change({ ...from, r: 60 });
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!from) return;
      const p = pointIn(canvas, e);
      change({ ...from, r: Math.min(400, Math.max(60, Math.hypot(p.x - from.x, p.y - from.y))) });
    });
    canvas.addEventListener('pointerup', () => { from = undefined; settle(); });
    canvas.addEventListener('pointercancel', () => { from = undefined; settle(); });
    canvas.addEventListener('keydown', (e) => {
      const s = spot ?? { x: photo.width / 2, y: photo.height / 2, r: 60 };
      const move = { ArrowLeft: [-12, 0, 0], ArrowRight: [12, 0, 0], ArrowUp: [0, -12, 0], ArrowDown: [0, 12, 0], '+': [0, 0, 6], '=': [0, 0, 6], '-': [0, 0, -6] }[e.key];
      if (!move) return;
      e.preventDefault();
      change({
        x: Math.min(photo.width, Math.max(0, s.x + move[0])),
        y: Math.min(photo.height, Math.max(0, s.y + move[1])),
        r: Math.min(400, Math.max(24, s.r + move[2])),
      });
      settle();
    });
    const note = h('input', { id: 'note', type: 'text', maxlength: '200', autocomplete: 'off' });
    let warned = false;
    save.addEventListener('click', async () => {
      let blurred = false;
      await act(save, 'Checking the photo', async () => {
        // If the engine cannot load, saving still works. The check itself will refuse a bad photo.
        const quality = await inspect(photo, spot).catch(() => null);
        const doubt = quality && markDoubt(quality);
        if (doubt) throw new Error(MARK_ADVICE[doubt]);
        blurred = !warned && Boolean(quality) && looksBlurred(quality);
        if (blurred) throw new Error(MARK_ADVICE.blurred);
        save.textContent = 'Saving';
        await saveMark(photo, { spot, note: note.value });
      });
      if (!blurred) return;
      warned = true;
      save.textContent = 'Save anyway';
    });
    redraw();
    show(
      h('h1', {}, 'Circle the right part'), hint, canvas, notice,
      h('div', { class: 'actions' }, save, h('button', { type: 'button', onclick: markStart }, 'Use another photo')),
      h('label', { for: 'note' }, 'Note for the worker (optional)'), note,
    );
  }

  const marked = async () => {
    const { mark } = state;
    const image = (await photos([mark.photo.key])).get(mark.photo.key);
    if (!image) throw new Error('The marked photo could not be loaded. Try again.');
    const reference = toCanvas(image);
    const k = reference.width / mark.photo.width;
    return { reference, spot: { x: mark.spot.x * k, y: mark.spot.y * k, r: mark.spot.r * k } };
  };

  /** Saves a check. The server decides the verdict from the evidence. */
  const send = async (photo, aim, { found, evidence }) => {
    const markId = state.mark.id;
    const key = await upload('uploadCheck', await toBlob(photo));
    const result = await call('addCheck', { markId, photo: { key, width: photo.width, height: photo.height }, aim, found, evidence });
    state = { mark: result.mark, checks: result.checks, gate: result.gate };
    return result;
  };

  /** A sample mark is checked with sample photos, starting on the wrong valve on purpose. */
  async function checkNext(event) {
    if (!state.mark.sample) return checkStart();
    await act(event.currentTarget, 'Opening', async () => {
      const samples = await import('./samples.js');
      const last = state.checks.find((c) => c.markId === state.mark.id);
      const other = h('button', { type: 'button' }, 'Try a photo of another room');
      other.addEventListener('click', () => act(other, 'Opening', async () => {
        checkAim(await samples.otherRoom(), {
          hint: 'These valves look similar, but this is a different room.',
          other: h('button', { type: 'button', onclick: checkNext }, 'Back to the marked room'),
        });
      }));
      checkAim(await samples.workerPhoto(), {
        aim: samples.wrongAim,
        hint: last?.verdict === 'wrong'
          ? 'Now tap the valve on the left, then check again.'
          : 'The cross starts on the wrong valve on purpose. Check it and see what happens.',
        other,
      });
    });
  }

  function checkStart() {
    say(null);
    const file = h('input', { type: 'file', accept: 'image/*', class: 'visually-hidden', id: 'check-file', onchange: async () => {
      if (!file.files[0]) return;
      try { checkAim(await fromFile(file.files[0])); } catch (error) { say(error); }
    } });
    const start = h('button', { type: 'button', class: 'primary', onclick: () => act(start, 'Opening', live) }, 'Use camera');
    show(
      h('h1', {}, 'Point at the part you are about to touch'),
      h('p', {}, 'Stand close to where the marked photo was taken and keep the surroundings in view.'),
      h('div', { class: 'actions' }, start, file, h('label', { class: 'button', for: 'check-file' }, 'Choose a photo')), notice,
      h('button', { type: 'button', class: 'quiet', onclick: home }, 'Back'),
    );
  }

  async function live() {
    const { reference, spot } = await marked();
    const c = liveCheck({
      reference,
      mark: spot,
      onError: (error) => { checkStart(); say(error); },
      onWrong: async (photo, aim, step) => {
        try { return (await send(photo, aim, step)).logged; } catch (error) { say(error); return false; }
      },
      onConfirm: (button, photo, aim, step) => act(button, 'Saving', async () => {
        const { check, logged } = await send(photo, aim, step);
        answer(photo, check, logged);
      }),
    });
    show(c.root, notice, h('button', { type: 'button', class: 'quiet', onclick: checkStart }, 'Back'));
    camera = c;
  }

  function checkAim(photo, { aim = { x: photo.width / 2, y: photo.height / 2 }, hint = 'Tap the photo to move it.', other } = {}) {
    const canvas = h('canvas', { class: 'draw', tabindex: '0', 'aria-label': 'Your photo. Tap the part you are about to touch, or move the cross with the arrow keys.' });
    fit(canvas, photo);
    const redraw = () => paint(canvas, photo, { aim });
    canvas.addEventListener('pointerdown', (e) => { aim = pointIn(canvas, e); redraw(); });
    canvas.addEventListener('keydown', (e) => {
      const move = { ArrowLeft: [-12, 0], ArrowRight: [12, 0], ArrowUp: [0, -12], ArrowDown: [0, 12] }[e.key];
      if (!move) return;
      e.preventDefault();
      aim = { x: Math.min(photo.width, Math.max(0, aim.x + move[0])), y: Math.min(photo.height, Math.max(0, aim.y + move[1])) };
      redraw();
    });
    const go = h('button', { type: 'button', class: 'primary' }, 'Check this part');
    go.addEventListener('click', () => act(go, 'Comparing photos', async () => {
      const { reference, spot } = await marked();
      await begin(reference, spot);
      const { check, logged } = await send(photo, aim, await compare(photo));
      answer(photo, check, logged);
    }));
    redraw();
    show(
      h('h1', {}, 'Is the cross on the part you will touch?'),
      h('p', {}, hint), canvas, notice,
      h('div', { class: 'actions' }, go, other ?? h('button', { type: 'button', onclick: checkStart }, 'Retake')),
    );
  }

  function answer(photo, check, logged) {
    const canvas = h('canvas', { role: 'img', 'aria-label': 'Your photo with the result' });
    const text = {
      match: ['This one', 'The job can start.'],
      wrong: ['Not this one', `The marked part is ${place(check.direction)}.`],
      unsure: ["I can't tell from here", ADVICE[check.reason] ?? 'Take another photo.'],
    }[check.verdict];
    paint(canvas, photo, {
      spot: check.found ?? undefined,
      spotColor: check.verdict === 'match' ? RIGHT : MARKER,
      aim: check.aim,
      aimColor: check.verdict === 'wrong' ? WRONG : '#ffffff',
    });
    const done = check.verdict === 'match';
    show(
      h('div', { class: `verdict ${check.verdict}`, role: 'status' }, h('strong', {}, text[0]), h('span', {}, text[1])),
      canvas,
      logged && h('p', {}, 'This near miss was added to the job as a comment.'),
      h('div', { class: 'actions' },
        !done && h('button', { type: 'button', class: 'primary', onclick: checkNext }, 'Check again'),
        h('button', { type: 'button', class: done ? 'primary' : '', onclick: home }, done ? 'Done' : 'Back to the job'),
        check.verdict === 'unsure' && approveButton()),
    );
  }

  home();
}
