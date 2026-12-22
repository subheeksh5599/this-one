// Jira gives workers a stricter policy than the page and blocks what OpenCV needs. Find out now, before
// the 10 MB download, so the page can do the work instead.
new Function('');

const { matcher } = await import('./matcher.js');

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
