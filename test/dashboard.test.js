import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADVICE } from '../engine/rules.js';
import { arrange, headline, mostUrgent, nearMisses, sort, unclear } from '../ui/dashboard-jobs.js';

const at = (minute) => new Date(Date.UTC(2026, 0, 1, 12, minute)).toISOString();
let n = 0;
const check = (verdict, minute, extra = {}) => ({ id: `c${++n}`, markId: 'm1', verdict, at: at(minute), ...extra });
/** A job as the server sends it, with the gate following the newest check on the current mark. */
const job = (id, checks = [], extra = {}) => {
  const last = checks.find((c) => c.markId === 'm1');
  return { id, stage: 'new', status: 'To Do', mark: { id: 'm1', at: at(0) }, checks, gate: { open: last?.verdict === 'match' }, ...extra };
};
const ids = (jobs) => jobs.map((j) => j.id);

test('a job is grouped by its newest check on the current mark', () => {
  assert.equal(sort(job('a')).group, 'waiting');
  assert.equal(sort(job('a', [check('wrong', 2), check('match', 1)])).group, 'wrong');
  assert.equal(sort(job('a', [check('unsure', 2), check('wrong', 1)])).group, 'unsure');
  assert.equal(sort(job('a', [check('match', 2), check('wrong', 1)])).group, 'ready');
});

test('a check on an older mark does not count', () => {
  const moved = sort(job('a', [check('match', 2, { markId: 'old' })]));
  assert.equal(moved.group, 'waiting');
  assert.equal(moved.last, null);
});

test('wrong parts come first and confirmed jobs last', () => {
  const list = [job('ready', [check('match', 9)]), job('waiting'), job('unsure', [check('unsure', 1)]), job('wrong', [check('wrong', 1)])];
  assert.deepEqual(ids(arrange(list)), ['wrong', 'unsure', 'waiting', 'ready']);
});

test('the newest wrong part is above an older one', () => {
  assert.deepEqual(ids(arrange([job('old', [check('wrong', 1)]), job('new', [check('wrong', 5)])])), ['new', 'old']);
});

test('a job is confirmed only when the gate and the newest check agree', () => {
  assert.equal(sort(job('a', [check('match', 2)], { gate: { open: false } })).group, 'unsure');
  assert.equal(sort(job('a', [check('wrong', 2)], { gate: { open: true } })).group, 'wrong');
  assert.equal(sort(job('a', [], { gate: { open: true } })).group, 'waiting');
});

test('finished jobs go last and are not counted as needing a check', () => {
  const jobs = arrange([job('done', [check('wrong', 9)], { stage: 'done' }), job('ready', [check('match', 1)]), job('waiting')]);
  assert.deepEqual(ids(jobs), ['waiting', 'ready', 'done']);
  assert.equal(jobs[2].confirmed, false);
  assert.equal(headline(jobs), '1 of 2 open jobs needs a confirmed part');
});

test('the headline fits one job, all confirmed and all finished', () => {
  assert.equal(headline(arrange([job('a')])), '1 of 1 open job needs a confirmed part');
  assert.equal(headline(arrange([job('a', [check('match', 1)]), job('b', [check('match', 1)])])), 'The part is confirmed on all 2 open jobs');
  assert.equal(headline(arrange([job('a', [], { stage: 'done' })])), 'Every marked job is finished');
});

test('work already started without a confirmed part is above work that has not', () => {
  const jobs = [job('new', [check('wrong', 9)]), job('started', [check('wrong', 1)], { stage: 'indeterminate' })];
  assert.deepEqual(ids(arrange(jobs)), ['started', 'new']);
});

test('unchecked jobs are listed longest wait first', () => {
  const jobs = [job('late', [], { mark: { id: 'm1', at: at(30) } }), job('early', [], { mark: { id: 'm1', at: at(2) } })];
  assert.deepEqual(ids(arrange(jobs)), ['early', 'late']);
});

test('every reason for refusing has its own words for the supervisor', () => {
  for (const reason of Object.keys(ADVICE)) {
    assert.notEqual(unclear({ reason }), ADVICE[reason], reason);
    assert.notEqual(unclear({ reason }), unclear({}), reason);
  }
});

test('near misses are the ones the server marked, and unmarked older ones are kept as unknown', () => {
  const list = nearMisses(job('a', [
    check('match', 9, { nearMiss: false }), check('wrong', 8, { id: 'repeat', nearMiss: false }), check('wrong', 7, { id: 'yes', nearMiss: true }),
    check('unsure', 6, { nearMiss: false }), check('wrong', 1, { id: 'before', markId: 'old' }),
  ]));
  assert.deepEqual(list.map((c) => [c.id, c.known]), [['yes', true], ['before', false]]);
});

test('only a check that went wrong makes a job the one to look at first', () => {
  assert.equal(mostUrgent(arrange([job('waiting'), job('unsure', [check('unsure', 1)])])), 'unsure');
  assert.equal(mostUrgent(arrange([job('waiting')])), null);
  assert.equal(mostUrgent([]), null);
});
