import assert from 'node:assert/strict';
import { test } from 'node:test';
import { graphIds, linkedIds, mixUps, nearMissesSince } from '../src/history.js';

const now = Date.parse('2026-12-22T12:00:00Z');
const ago = (days) => new Date(now - days * 86400000).toISOString();
const check = (verdict, days, nearMiss) => ({ verdict, at: ago(days), nearMiss, direction: 'left' });
const job = (key, checks) => ({ key, summary: key, status: 'To Do', assignee: 'Asha', gate: { open: false }, mark: {}, checks });

test('ids come out of a Teamwork Graph answer once, without the job itself', () => {
  const node = (id) => ({ node: { id: `ari:cloud:jira:site:issue/${id}` } });
  const answer = { data: { jiraWorkItemHierarchy: { edges: [node(10), node(12), node(12), node(13), { node: null }] } } };
  assert.deepEqual(graphIds(answer, 'jiraWorkItemHierarchy', 10), ['12', '13']);
});

test('an empty, refused or partial answer gives no ids', () => {
  for (const answer of [null, {}, { data: null, errors: [{}] }, { data: { jiraWorkItemHierarchy: null } }]) {
    assert.deepEqual(graphIds(answer, 'jiraWorkItemHierarchy', 10), []);
  }
});

test('links in either direction, the parent and subtasks all count as connected', () => {
  const fields = { issuelinks: [{ inwardIssue: { id: '12' } }, { outwardIssue: { id: '13' } }, {}], parent: { id: '9' }, subtasks: [{ id: 14 }] };
  assert.deepEqual(linkedIds({ fields }), ['12', '13', '9', '14']);
  assert.deepEqual(linkedIds({ fields: {} }), []);
});

test('mix-ups count logged near misses only, connected jobs first, then newest', () => {
  const jobs = [
    { id: '1', ...job('OPS-1', [check('wrong', 5, true), check('match', 6, false)]) },
    { id: '2', ...job('OPS-2', [check('wrong', 1, false), check('wrong', 1, true), check('wrong', 2)]) },
    { id: '3', ...job('OPS-3', [check('match', 1, false), check('unsure', 1, false)]) },
    { id: '4', ...job('OPS-4', [check('wrong', 45, true)]) },
  ];
  assert.deepEqual(mixUps(jobs, { connected: ['1'], now }).map((j) => [j.key, j.times, j.connected]), [['OPS-1', 1, true], ['OPS-2', 2, false]]);
});

test('sample photos and real equipment never warn about each other', () => {
  const jobs = [
    { id: '1', ...job('REAL-1', [check('wrong', 1, true)]) },
    { id: '2', ...job('TRY-1', [check('wrong', 1, true)]), mark: { sample: true } },
  ];
  assert.deepEqual(mixUps(jobs, { connected: [], now }).map((j) => j.key), ['REAL-1']);
  assert.deepEqual(mixUps(jobs, { connected: [], sample: true, now }).map((j) => j.key), ['TRY-1']);
});

test('near misses outside the asked period are left out', () => {
  const jobs = [job('OPS-1', [check('wrong', 1, true), check('wrong', 9, true)]), job('OPS-2', [check('wrong', 6, true)])];
  assert.deepEqual(nearMissesSince(jobs, 7, now).map((m) => m.key), ['OPS-1', 'OPS-2']);
  assert.equal(nearMissesSince(jobs, 30, now).length, 3);
  assert.equal(nearMissesSince(jobs, 7, now)[0].whatHappened, 'Pointed at the wrong part. The right part was to the left.');
});
