import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLock, shift } from '../engine/lock.js';

const good = { votes: 20, gap: 90, drift: 1, likeness: 0.95, far: 30, share: 0.9 };
// A frame here is just the camera's sideways position; the scene moves with it.
const follow = (older, newer, p) => ({ point: { x: p.x + newer - older, y: p.y }, moved: Math.abs(newer - older) });
const at = (x, evidence = good) => ({ found: { x, y: 300, r: 40 }, evidence });

test('three agreeing frames from a moving camera lock', () => {
  const lock = createLock({ follow });
  assert.equal(lock.add(0, at(500)).state, 'steadying');
  assert.equal(lock.add(10, at(511)).state, 'steadying');
  const last = lock.add(20, at(519));
  assert.equal(last.state, 'locked');
  assert.equal(last.found.x, 519);
});

test('copies of one frame never lock, they ask the worker to move', () => {
  const lock = createLock({ follow });
  for (let i = 0; i < 2; i++) lock.add(0, at(500));
  assert.equal(lock.add(0, at(500)).state, 'move');
  assert.equal(lock.add(0, at(500)).state, 'move');
  assert.equal(lock.add(15, at(515)).state, 'locked');
});

test('a slow hand still locks, however quickly frames arrive', () => {
  const lock = createLock({ follow });
  const states = [0, 2, 4, 6, 8, 10, 12].map((x) => lock.add(x, at(500 + x)).state);
  assert.deepEqual(states, ['steadying', 'steadying', 'move', 'move', 'move', 'move', 'locked']);
  assert.equal(lock.frames().length, 3);
});

test('a jump to another part starts the count again', () => {
  const lock = createLock({ follow });
  lock.add(0, at(500));
  lock.add(10, at(510));
  const jump = lock.add(20, at(840));
  assert.deepEqual([jump.state, jump.reason, jump.count], ['looking', 'unstable', 1]);
  assert.equal(lock.add(30, at(530)).state, 'looking');
});

test('one unclear frame breaks the run', () => {
  const lock = createLock({ follow });
  lock.add(0, at(500));
  lock.add(10, at(510));
  assert.equal(lock.add(20, at(520, { ...good, votes: 3 })).state, 'looking');
  assert.equal(lock.add(30, at(530)).count, 1);
});

test('a frame that cannot be followed is not counted as agreement', () => {
  const lock = createLock({ follow: () => null });
  lock.add(0, at(500));
  lock.add(10, at(510));
  assert.equal(lock.add(20, at(520)).state, 'looking');
});

test('only the frames still needed are kept', () => {
  const lock = createLock({ follow });
  for (let i = 0; i < 6; i++) lock.add(i * 10, at(500 + i * 10));
  assert.deepEqual(lock.frames(), [30, 40, 50]);
  lock.reset();
  assert.deepEqual(lock.frames(), []);
});

test('shift is the typical movement and ignores a stray match', () => {
  assert.equal(shift([[0, 0, 3, 4], [9, 9, 12, 13], [0, 0, 900, 0]]), 5);
  assert.equal(shift([]), 0);
});
