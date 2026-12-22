// Starts the engine worker on first use. Nothing here loads until a visitor asks for a check.
let worker;
let next = 0;
const waiting = new Map();

function start() {
  worker = new Worker(new URL('./engine-worker.js', import.meta.url), { type: 'module' });
  const fail = () => {
    waiting.forEach(({ reject }) => reject(new Error('The checker could not be loaded. Check your connection and try again.')));
    waiting.clear();
    worker.terminate();
    worker = undefined;
  };
  worker.onerror = fail;
  worker.onmessage = ({ data }) => {
    const call = waiting.get(data.id);
    waiting.delete(data.id);
    if (!call) return;
    if (data.error) {
      call.reject(new Error('The photos could not be compared. Try again.'));
      if (!waiting.size) fail();
    } else call.resolve(data);
  };
}

export function compare(mark, view, spot) {
  if (!worker) start();
  const id = next++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    worker.postMessage({ id, mark, view, spot });
  });
}
