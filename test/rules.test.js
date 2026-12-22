import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADVICE, LIMITS, MARK_ADVICE, direction, doubt, judge, looksBlurred, markDoubt, place } from '../engine/rules.js';

const good = { votes: 20, gap: 90, drift: 1, likeness: 0.95, far: 30, share: 0.9 };
const found = { x: 100, y: 100, r: 20 };

test('a few chance matches in another room are called a different place, not an edge', () => {
  for (const bad of [{ gap: 300 }, { drift: 40 }, { likeness: 0.2 }]) {
    assert.equal(doubt({ ...good, ...bad, far: 0, share: 0 }), 'different-place');
    assert.notEqual(doubt({ ...good, ...bad }), 'different-place');
  }
});

test('strong evidence raises no doubt, including exactly at the limits', () => {
  assert.equal(doubt(good), null);
  assert.equal(doubt({ ...LIMITS }), null);
});

test('each kind of weak evidence has its own reason and advice', () => {
  const cases = {
    'different-place': { votes: 3 },
    'too-little': { votes: 7 },
    edge: { gap: 221 },
    twin: { share: 0.49 },
    unstable: { drift: 8.1 },
    changed: { likeness: 0.69 },
  };
  for (const [reason, change] of Object.entries(cases)) {
    assert.equal(doubt({ ...good, ...change }), reason);
    assert.ok(ADVICE[reason]);
  }
});

test('too few distant matches is refused even when all of them agree', () => {
  assert.equal(doubt({ ...good, far: 9, share: 1 }), 'twin');
});

test('missing or impossible evidence is refused', () => {
  for (const bad of [undefined, null, {}, { ...good, votes: NaN }, { ...good, likeness: Infinity }, { ...good, drift: '1' }]) {
    assert.equal(doubt(bad), 'unreadable');
  }
});

test('aiming inside the mark matches and outside it does not', () => {
  assert.equal(judge({ found, aim: { x: 110, y: 100 }, evidence: good }).verdict, 'match');
  const miss = judge({ found, aim: { x: 200, y: 100 }, evidence: good });
  assert.equal(miss.verdict, 'wrong');
  assert.equal(miss.direction, 'left');
});

test('weak evidence is never a match, even when aimed perfectly', () => {
  const answer = judge({ found, aim: found, evidence: { ...good, votes: 7 } });
  assert.deepEqual(answer, { verdict: 'unsure', reason: 'too-little' });
});

test('a missing location, aim or radius is unsure', () => {
  assert.equal(judge({ found: null, aim: found, evidence: good }).verdict, 'unsure');
  assert.equal(judge({ found, evidence: good }).verdict, 'unsure');
  assert.equal(judge({ found: { ...found, r: 0 }, aim: found, evidence: good }).verdict, 'unsure');
});

test('directions use screen coordinates', () => {
  assert.equal(direction(-50, 0), 'left');
  assert.equal(direction(50, 0), 'right');
  assert.equal(direction(0, -50), 'up');
  assert.equal(direction(0, 50), 'down');
  assert.equal(direction(50, -50), 'up and right');
});

test('directions read as plain words', () => {
  assert.equal(place(undefined), '');
  assert.deepEqual(['left', 'up', 'down', 'up and right'].map((where) => place(where)), ['to the left', 'above', 'below', 'up and to the right']);
});

test('a photo is refused for marking only when no check could ever pass', () => {
  const ring = { near: 8, gap: 220, far: 10 };
  const ask = (rings, contrast = 50) => markDoubt({ rings, contrast });
  assert.equal(ask([ring]), null);
  assert.equal(ask([{ near: 2, gap: 360, far: 0 }, ring]), null); // the wider ring is enough
  assert.equal(ask([{ ...ring, near: 7 }]), 'plain');
  assert.equal(ask([ring], 3), 'flat');
  assert.equal(ask([{ ...ring, gap: 221 }]), 'side');
  assert.equal(ask([{ ...ring, far: 9 }]), 'tight');
  for (const reason of ['plain', 'flat', 'side', 'tight', 'blurred']) assert.ok(MARK_ADVICE[reason]);
  assert.deepEqual([looksBlurred({ fine: 0.3 }), looksBlurred({ fine: 0.64 })], [true, false]);
});
