import assert from 'node:assert/strict';
import { test } from 'node:test';
import { farAgreement, widestGap } from '../engine/locate.js';

const spot = { x: 640, y: 400 };
const around = [[-400, 0], [400, 0], [0, 300], [-300, 200], [300, -200]];
const shifted = (dx) => around.map(([x, y]) => [spot.x + x, spot.y + y, spot.x + x + dx, spot.y + y]);
const answer = (dx) => ({ m: [1, 0, dx, 0, 1, 0], scale: 1 });

test('distant things that moved with the part support the answer', () => {
  assert.deepEqual(farAgreement(shifted(50), spot, answer(50)), { far: 5, share: 1 });
});

test('an answer that lands on an identical neighbour loses distant support', () => {
  assert.deepEqual(farAgreement(shifted(50), spot, answer(370)), { far: 0, share: 0 });
});

test('nearby matches do not count as distant support', () => {
  const near = [[spot.x + 50, spot.y, spot.x + 100, spot.y]];
  assert.deepEqual(farAgreement(near, spot, answer(50)), { far: 0, share: 0 });
});

test('the widest gap shows when a part hangs off the edge of the evidence', () => {
  assert.equal(Math.round(widestGap([[1, 0], [0, 1], [-1, 0], [0, -1]])), 90);
  assert.equal(Math.round(widestGap([[1, 0], [0, 1]])), 270);
});
