import { invoke, objectStore } from '@forge/bridge';

export async function call(name, payload) {
  const result = await invoke(name, payload);
  if (!result?.ok) throw new Error(result?.message ?? 'Something went wrong. Try again.');
  return result.value;
}

export async function upload(functionKey, blob) {
  const [result] = await objectStore.upload({ functionKey, objects: [blob] });
  if (!result?.success) throw new Error('The photo did not upload. Try again.');
  return result.key;
}

const cache = new Map();

/** Loads stored photos as bitmaps. A photo that fails is left out of the result. */
export async function photos(keys) {
  const missing = [...new Set(keys)].filter((k) => !cache.has(k));
  for (let i = 0; i < missing.length; i += 40) {
    const results = await objectStore.download({ functionKey: 'photos', keys: missing.slice(i, i + 40) });
    await Promise.all(results.map(async (r) => {
      if (r.success) cache.set(r.key, await createImageBitmap(r.blob));
    }));
  }
  return new Map(keys.filter((k) => cache.has(k)).map((k) => [k, cache.get(k)]));
}

/** Sends a browser failure to the app's own log, because nothing else records it. */
export const report = (text) => {
  console.error(text);
  invoke('report', { text: String(text).slice(0, 500) }).catch(() => {});
};
