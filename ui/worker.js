import { matcher } from './matcher.js';

// One message at a time: the engine keeps state between frames.
let queue = Promise.resolve();
self.onmessage = ({ data: { id, method, payload } }) => {
  queue = queue.then(async () => {
    try {
      self.postMessage({ id, value: await matcher[method](payload) });
    } catch (error) {
      self.postMessage({ id, error: `${error?.name ?? typeof error}: ${error?.message ?? error}` });
    }
  });
};
self.postMessage({ ready: true });
