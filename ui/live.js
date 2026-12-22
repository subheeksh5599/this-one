import { ADVICE, judge, place } from '../engine/rules.js';
import { LOCK } from '../engine/lock.js';
import { h } from './dom.js';
import { report } from './api.js';
import { begin, end, track } from './match.js';
import { MARKER, RIGHT, WRONG, paint, toCanvas } from './photo.js';

/** Average brightness and contrast, to tell a dark or blank camera from a real miss. */
function brightness(canvas) {
  const small = document.createElement('canvas');
  small.width = 32;
  small.height = 32;
  const ctx = small.getContext('2d');
  ctx.drawImage(canvas, 0, 0, 32, 32);
  const { data } = ctx.getImageData(0, 0, 32, 32);
  const values = Array.from({ length: 1024 }, (_, i) => (data[i * 4] + data[i * 4 + 1] + data[i * 4 + 2]) / 3);
  const mean = values.reduce((sum, v) => sum + v, 0) / 1024;
  return [Math.round(mean), Math.round(Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / 1024))];
}

const HOLD_MS = 1200; // aiming at the wrong part for less than this is just passing over it

const pause = (ms) => new Promise((done) => { setTimeout(done, ms); });

/**
 * Live check. The worker keeps the part in the ring in the middle of the screen.
 * @param onConfirm (canvas, aim, step) when the worker accepts a locked match
 * @param onWrong (canvas, aim, step) once, if they hold on the wrong part. Resolves to true if it was logged on the job
 */
export function liveCheck({ reference, mark, onConfirm, onWrong, onError }) {
  let stream;
  let open = true;
  let reported = false;
  const video = h('video', { playsinline: true, 'aria-label': 'Live camera' });
  video.muted = true;
  const still = h('canvas', { role: 'img', 'aria-label': 'The frame that was checked', hidden: true });
  const reticle = h('span', { class: 'reticle', 'aria-hidden': 'true' });
  const title = h('strong', {}, 'Starting the camera');
  const detail = h('span');
  const verdict = h('div', { class: 'verdict', role: 'status' }, title, detail);
  const steps = h('div', { class: 'steps', 'aria-hidden': 'true' }, Array.from({ length: LOCK.frames }, () => h('i')));
  const confirm = h('button', { type: 'button', class: 'primary', disabled: true }, 'Confirm this part');
  const again = h('button', { type: 'button', hidden: true, onclick: () => { resume(); loop(); } }, 'Keep looking');
  const root = h('div', { class: 'live' }, verdict, h('div', { class: 'frame' }, video, still, reticle), steps, h('div', { class: 'actions' }, confirm, again));

  const say = (kind, heading, text) => {
    verdict.className = `verdict ${kind}`;
    if (title.textContent !== heading) title.textContent = heading;
    if (detail.textContent !== text) detail.textContent = text;
  };
  const fill = (count) => [...steps.children].forEach((dot, i) => dot.classList.toggle('on', i < count));
  const freeze = (frame, marks) => {
    paint(still, frame, marks);
    still.hidden = false;
    video.hidden = true;
    reticle.hidden = true;
  };
  function resume() {
    still.hidden = true;
    video.hidden = false;
    reticle.hidden = false;
    confirm.disabled = true;
    again.hidden = true;
  }

  let frames = 0;
  let told = false;
  let loading = 0;
  let wrongSince = 0;
  const began = Date.now();
  async function loop() {
    while (open) {
      if (document.hidden || video.readyState < 2) { await pause(200); continue; }
      const frame = toCanvas(video);
      const aim = { x: frame.width / 2, y: frame.height / 2 };
      const step = await track(frame);
      if (!open) return;
      fill(step.count);
      if (step.state !== 'locked') wrongSince = 0;
      frames++;
      if (step.state === 'looking' && !told && frames >= 4 && Date.now() - began - loading > 8000) {
        told = true; // numbers only, never the photo
        report(`still looking: ${JSON.stringify({ why: step.reason, details: step.details, light: brightness(frame), loadSecs: Math.round(loading / 1000), frames, secs: Math.round((Date.now() - began) / 1000), frame: [video.videoWidth, video.videoHeight], mark: [reference.width, reference.height, Math.round(mark.x), Math.round(mark.y), Math.round(mark.r)], ...step.evidence })}`);
      }
      if (step.state === 'looking') {
        say('', 'Looking', ADVICE[step.reason] ?? 'Keep the part in the ring.');
      } else if (step.state === 'steadying') {
        say('', 'Hold on', 'Keep the part in the ring and move slowly to one side.');
      } else if (step.state === 'move') {
        say('', 'Move a little', 'Take a small step to one side so I can be sure.');
      } else {
        const answer = judge({ found: step.found, aim, evidence: step.evidence });
        if (answer.verdict === 'match') {
          freeze(frame, { spot: step.found, spotColor: RIGHT, aim });
          say('match', 'This one', 'Confirm it to let the job start.');
          confirm.disabled = false;
          confirm.onclick = () => onConfirm(confirm, frame, aim, step);
          again.hidden = false;
          return;
        }
        const { x, y } = step.found;
        if (x < 0 || y < 0 || x > frame.width || y > frame.height) {
          // Off screen, the position is only an estimate. Good enough to guide, not to call a near miss.
          say('', 'Not in view yet', `The marked part should be ${place(answer.direction)}. Move that way.`);
          continue;
        }
        say('wrong', 'Not this one', `The marked part is ${place(answer.direction)}.`);
        wrongSince ||= Date.now();
        if (!step.dwelt) wrongSince = Date.now();
        if (Date.now() - wrongSince >= HOLD_MS && !reported) {
          reported = true;
          freeze(frame, { spot: step.found, spotColor: MARKER, aim, aimColor: WRONG });
          const shown = pause(2500);
          if (await onWrong(frame, aim, step) && open) {
            say('wrong', 'Not this one', `The marked part is ${place(answer.direction)}. Near miss logged on this job.`);
            await pause(2000);
          }
          await shown;
          if (open) resume();
        }
      }
      await pause(60);
    }
  }

  (async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 } }, audio: false });
    } catch {
      if (open) onError(new Error('The camera is not available here. Choose a photo instead.'));
      return;
    }
    try {
      if (!open) return stop();
      video.srcObject = stream;
      await video.play();
      say('', 'Getting ready', 'Loading the checker. The first time takes longest.');
      const loadStart = Date.now();
      await begin(reference, mark, true);
      loading = Date.now() - loadStart;
      await loop();
    } catch (error) {
      if (open) onError(error);
    }
  })();

  function stop() {
    open = false;
    stream?.getTracks().forEach((t) => t.stop());
    Promise.resolve(end()).catch(() => {});
  }
  return { root, stop };
}
