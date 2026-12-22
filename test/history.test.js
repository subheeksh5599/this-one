import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkedIds, mixUps, nearMissesSince, relatedIds } from '../src/history.js';

const now = Date.parse('2026-12-22T12:00:00Z');
const ago = (days) => new Date(now - days * 86400000).toISOString();
const check = (verdict, days, nearMiss) => ({ verdict, at: ago(days), nearMiss, direction: 'left' });
const job = (key, checks) => ({ key, summary: key, status: 'To Do', assignee: 'Asha', gate: { open: false }, mark: {}, checks });

test('ids come out of a Teamwork Graph answer once, without the job itself', () => {
  const node = (id) => ({ node: { id: `ari:cloud:jira:site:issue/${id}` } });
  const answer = { data: { jiraWorkItemHierarchy: { edges: [node(10), node(12), node(12), node(13), { node: null }] } } };
  assert.deepEqual(relatedIds(answer, 10), ['12', '13']);
});

test('an empty, refused or partial answer gives no ids', () => {
  for (const answer of [null, {}, { data: null, errors: [{}] }, { data: { jiraWorkItemHierarchy: null } }]) {
    assert.deepEqual(relatedIds(answer, 10), []);
  }
});

test('links in either direction, the parent and subtasks all count as connected', () => {
  const fields = { issuelinks: [{ inwardIssue: { id: '12' } }, { outwardIssue: { id: '13' } }, {}], parent: { id: '9' }, subtasks: [{ id: 14 }] };
  assert.deepEqual(linkedIds({ fields }), ['12', '13', '9', '14']);
  assert.deepEqual(linkedIds({ fields: {} }), []);
});

test('mix-ups count logged near misses only, newest job first', () => {
  const found = mixUps([
    job('OPS-1', [check('wrong', 5, true), check('match', 6, false)]),
    job('OPS-2', [check('wrong', 1, false), check('wrong', 1, true), check('wrong', 2)]),
    job('OPS-3', [check('match', 1, false), check('unsure', 1, false)]),
  ]);
  assert.deepEqual(found.map((j) => [j.key, j.times]), [['OPS-2', 2], ['OPS-1', 1]]);
});

test('near misses outside the asked period are left out', () => {
  const jobs = [job('OPS-1', [check('wrong', 1, true), check('wrong', 9, true)]), job('OPS-2', [check('wrong', 6, true)])];
  assert.deepEqual(nearMissesSince(jobs, 7, now).map((m) => m.key), ['OPS-1', 'OPS-2']);
  assert.equal(nearMissesSince(jobs, 30, now).length, 3);
  assert.equal(nearMissesSince(jobs, 7, now)[0].whatHappened, 'Pointed at the wrong part. The right part was to the left.');
});
