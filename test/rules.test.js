import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADVICE, LIMITS, direction, doubt, judge } from '../engine/rules.js';

const good = { votes: 20, gap: 90, drift: 1, likeness: 0.95 };
const found = { x: 100, y: 100, r: 20 };

test('strong evidence raises no doubt, including exactly at the limits', () => {
  assert.equal(doubt(good), null);
  assert.equal(doubt({ ...LIMITS }), null);
});

test('each kind of weak evidence has its own reason and advice', () => {
  const cases = {
    'different-place': { votes: 3 },
    'too-little': { votes: 11 },
    edge: { gap: 181 },
    unstable: { drift: 8.1 },
    changed: { likeness: 0.69 },
  };
  for (const [reason, change] of Object.entries(cases)) {
    assert.equal(doubt({ ...good, ...change }), reason);
    assert.ok(ADVICE[reason]);
  }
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
