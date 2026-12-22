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

/** Starts the engine and loads OpenCV. Safe to call early and often. */
export function warm() {
  engine ??= (async () => {
    try {
      const inWorker = await startWorker();
      await inWorker('warm');
      return inWorker;
    } catch (error) {
      console.warn(`Comparing on the page: ${error?.message ?? error}`);
      const { matcher } = await import('./matcher.js');
      await matcher.warm();
      return (method, payload) => matcher[method](payload);
    }
  })();
  engine.catch(() => { engine = undefined; });
  return engine;
}

const run = async (method, payload) => {
  try {
    return await (await warm())(method, payload);
  } catch (error) {
    report(`${method} failed: ${error?.message ?? error}`);
    throw new Error('The photos could not be compared. Try again.');
  }
};

/** @param live true for the camera, which trades some detail for speed */
export const begin = (reference, mark, live = false) => run('begin', { image: pixels(reference), mark, live });
export const compare = (view) => run('compare', { image: pixels(view) });
export const track = (frame) => run('track', { image: pixels(frame) });
export const inspect = (photo, mark) => run('inspect', { image: pixels(photo), mark });
export const end = () => (engine ? run('end') : undefined);
