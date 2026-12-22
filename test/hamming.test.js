import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fast, nearest } from '../engine/hamming/index.js';

let seed = 7;
const byte = () => { seed = (seed * 16807) % 2147483647; return seed & 255; };
const photo = (rows, cols) => ({ rows, cols, data: Uint8Array.from({ length: rows * cols }, byte) });
const bits = (n) => { let c = 0; for (let v = n; v; v &= v - 1) c++; return c; };

/** The slow, obvious way. */
function expected(a, b) {
  return Array.from({ length: a.rows }, (_, i) => {
    let [index, best, second] = [-1, 9999, 9999];
    for (let j = 0; j < b.rows; j++) {
      let d = 0;
      for (let k = 0; k < a.cols; k++) d += bits(a.data[i * a.cols + k] ^ b.data[j * b.cols + k]);
      if (d < best) [index, best, second] = [j, d, best];
      else if (d < second) second = d;
    }
    return [index, best, second];
  }).flat();
}

test('the fast matcher runs here, so the checks below mean something', () => {
  assert.equal(fast(), true);
});

test('both directions equal the slow way for ORB (32 bytes) and AKAZE (61 bytes)', () => {
  for (const cols of [32, 61]) {
    const a = photo(70, cols);
    const b = photo(45, cols);
    a.data.copyWithin(cols * 5, cols * 9, cols * 10); // a repeated detail, to cover ties
    b.data.set(a.data.subarray(0, cols), cols * 3);
    const [fromA, fromB] = nearest(a, b);
    assert.deepEqual([...fromA], expected(a, b));
    assert.deepEqual([...fromB], expected(b, a));
  }
});

test('a smaller photo after a larger one leaves nothing behind', () => {
  nearest(photo(300, 61), photo(300, 61));
  const a = photo(3, 61);
  const b = photo(2, 61);
  assert.deepEqual([...nearest(a, b)[0]], expected(a, b));
});

test('photos with no detail or different kinds of detail are handled', () => {
  assert.deepEqual([...nearest(photo(1, 32), photo(0, 32))[0]], [-1, 9999, 9999]);
  assert.equal(nearest(photo(2, 32), photo(2, 61)), null);
});
