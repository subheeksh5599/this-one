// Talks to the engine. Prefers a worker so the camera stays smooth while photos are compared.
import { report } from './api.js';

const pixels = (canvas) => canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height);

function startWorker() {
  return new Promise((done, fail) => {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    const waiting = new Map();
    let next = 0;
    let ready = false;
    const giveUp = setTimeout(() => stop('The checker did not start.'), 15000);
    const stop = (message) => {
      clearTimeout(giveUp);
      worker.terminate();
      // A worker that ran and then died can be started again. One that never started is not retried.
      if (ready) engine = undefined;
      fail(new Error(message));
      waiting.forEach((call) => call.fail(new Error(message)));
      waiting.clear();
    };
    worker.onerror = () => stop('The checker stopped. Try again.');
    worker.onmessage = ({ data }) => {
      if (data.ready) {
        clearTimeout(giveUp);
        ready = true;
        done((method, payload) => new Promise((ok, bad) => {
          waiting.set(next, { done: ok, fail: bad });
          worker.postMessage({ id: next++, method, payload });
        }));
        return;
      }
      const call = waiting.get(data.id);
      waiting.delete(data.id);
      if (data.error) call?.fail(new Error(data.error));
      else call?.done(data.value);
    };
  });
}

let engine;
const onPage = async () => {
  const { matcher } = await import('./matcher.js');
  return (method, payload) => matcher[method](payload);
};

const run = async (method, payload) => {
  engine ??= startWorker().catch((error) => {
    report(`worker did not start: ${error.message}`);
    return onPage();
  });
  try {
    return await (await engine)(method, payload);
  } catch (error) {
    report(`${method} failed: ${error?.message ?? error}`);
    throw new Error('The photos could not be compared. Try again.');
  }
};

/** Some hosts let the worker start but block OpenCV inside it, so the first call may need the page. */
export async function begin(reference, mark) {
  const payload = { image: pixels(reference), mark };
  try {
    await run('begin', payload);
  } catch {
    engine = onPage();
    await run('begin', payload);
  }
}
export const compare = (view) => run('compare', { image: pixels(view) });
export const track = (frame) => run('track', { image: pixels(frame) });
export const end = () => (engine ? run('end') : undefined);
