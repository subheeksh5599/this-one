// Best and second-best match for every descriptor, in both directions at once.
import base64 from './wasm.js';

const PAD = 1024; // leave the start of memory alone

let wasm; // undefined: not tried, null: this browser has no WebAssembly SIMD
function load() {
  if (wasm !== undefined) return wasm;
  try {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    wasm = new WebAssembly.Instance(new WebAssembly.Module(bytes), { env: { abort() {} } }).exports;
  } catch {
    wasm = null;
  }
  return wasm;
}

/** True when the fast path is available. */
export const fast = () => Boolean(load());

/**
 * @param a, b {rows, cols, data} descriptors, one row each, up to 64 bytes wide
 * @returns [resultA, resultB]: Int32Array triples of [index, best, second], or null without SIMD
 */
export function nearest(a, b) {
  const m = load();
  if (!m || a.cols !== b.cols || a.cols > 64) return null;
  const stride = a.cols <= 32 ? 32 : 64;
  const atB = PAD + a.rows * stride;
  const out = atB + b.rows * stride;
  m.memory_need(out + (a.rows + b.rows) * 12);
  const bytes = new Uint8Array(m.memory.buffer);
  for (const [photo, start] of [[a, PAD], [b, atB]]) {
    const { rows, cols, data } = photo;
    if (cols === stride) {
      bytes.set(data.subarray(0, rows * cols), start);
    } else {
      bytes.fill(0, start, start + rows * stride);
      for (let i = 0; i < rows; i++) bytes.set(data.subarray(i * cols, (i + 1) * cols), start + i * stride);
    }
  }
  m.match(PAD, a.rows, atB, b.rows, stride, out);
  return [
    new Int32Array(m.memory.buffer, out, a.rows * 3).slice(),
    new Int32Array(m.memory.buffer, out + a.rows * 12, b.rows * 3).slice(),
  ];
}
