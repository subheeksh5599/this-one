import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ADVICE } from '../engine/rules.js';
import { arrange, headline, missLine, mostUrgent, nearMisses, sort, toCsv, unclear } from '../ui/dashboard-jobs.js';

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

const miss = (minute) => check('wrong', minute, { nearMiss: true });
const named = (key, checks, extra = {}) => job(key, checks, { key, summary: `Job ${key}`, assignee: null, ...extra });
const practice = { mark: { id: 'm1', at: at(0), sample: true } };

test('the near miss line names the worst job and keeps sample photos apart', () => {
  const real = [named('A-1', [miss(5)]), named('A-2', [miss(9), miss(3)])];
  assert.equal(missLine(arrange([named('A-0', [check('match', 1)])])), null);
  assert.equal(missLine(arrange([real[0]])), '1 near miss on 1 job');
  assert.equal(missLine(arrange(real)), '3 near misses on 2 jobs, most on A-2 (2)');
  assert.equal(missLine(arrange([named('S-1', [miss(4)], practice)])), '1 near miss on 1 job with sample photos');
  assert.equal(missLine(arrange([...real, named('S-1', [miss(4)], practice)])), '3 near misses on 2 jobs, most on A-2 (2). 1 more with sample photos');
});

test('the log has one row per job, with quotes escaped and formulas made harmless', () => {
  const text = toCsv(arrange([
    named('A-1', [check('match', 9), miss(5)], { summary: 'Close "left", valve' }),
    named('S-1', [], { summary: '=HYPERLINK("x")', assignee: '@sam', ...practice }),
  ]));
  const [head, waiting, ready, end] = text.split('\r\n');
  assert.ok(head.startsWith('\uFEFF"Job","Summary"'));
  assert.equal(waiting, `"S-1","'=HYPERLINK(""x"")","'@sam","To Do","No","","Not checked","","0","","Yes"`);
  assert.equal(ready, `"A-1","Close ""left"", valve","Unassigned","To Do","Yes","","Right part","${at(9)}","1","${at(5)}","No"`);
  assert.equal(end, '');
});

test('an approved job is not waiting, and is never called confirmed', () => {
  const gate = { open: true, confirmed: false, approved: true, reason: 'Bad light', note: '', at: at(5) };
  const [approved] = arrange([named('A-1', [check('unsure', 4)], { gate })]);
  assert.deepEqual([approved.group, approved.confirmed, approved.approved], ['approved', false, true]);
  assert.equal(headline([approved]), 'No open job is waiting. 1 was approved without a match');
  assert.ok(toCsv([approved]).includes('"No","Bad light","Not clear"'));
  assert.equal(sort(named('A-2', [check('wrong', 4)], { gate })).group, 'wrong');
});
