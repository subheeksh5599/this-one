// What earlier checks say about a job and the jobs connected to it. No Jira calls here, so it can be tested alone.

import { place } from '../engine/rules.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Older checks have no `nearMiss` value; count those by their verdict. */
const missed = (check) => check.nearMiss ?? check.verdict === 'wrong';

/** Work item ids from one field of a Teamwork Graph answer, without the job itself. */
export function graphIds(answer, field, ownId) {
  const edges = answer?.data?.[field]?.edges ?? [];
  const ids = edges.map(({ node }) => /:issue\/(\d+)$/.exec(node?.id ?? '')?.[1]);
  return [...new Set(ids)].filter((id) => id && id !== String(ownId));
}

/** Work item ids Jira itself records as linked, parent or subtask. */
export function linkedIds({ fields } = {}) {
  const linked = (fields?.issuelinks ?? []).map((link) => (link.inwardIssue ?? link.outwardIssue)?.id);
  return [...linked, fields?.parent?.id, ...(fields?.subtasks ?? []).map((task) => task.id)].filter(Boolean).map(String);
}

/**
 * Other jobs where somebody recently pointed at the wrong part. Connected jobs come first, then newest.
 * Practice with sample photos never warns about real equipment, or the other way round.
 */
export function mixUps(jobs, { connected, sample = false, days = 30, now = Date.now() }) {
  return jobs
    .filter(({ mark }) => (mark?.sample === true) === sample)
    .map(({ id, key, summary, checks }) => {
      const misses = checks.filter((c) => missed(c) && now - Date.parse(c.at) <= days * DAY_MS);
      return { key, summary, connected: connected.includes(String(id)), times: misses.length, at: misses[0]?.at };
    })
    .filter((job) => job.times)
    .sort((a, b) => b.connected - a.connected || Date.parse(b.at) - Date.parse(a.at));
}

/** Every near miss in the last `days` days, newest first, with who the job belongs to. */
export function nearMissesSince(jobs, days, now = Date.now()) {
  return jobs
    .flatMap(({ key, summary, status, assignee, gate, mark, checks }) =>
      checks.filter((c) => missed(c) && now - Date.parse(c.at) <= days * DAY_MS).map((c) => ({
        key, summary, status, assignee,
        at: c.at,
        // A full sentence: given only "left", an agent took it for the part that was pointed at.
        whatHappened: `Pointed at the wrong part. The right part was ${c.direction ? place(c.direction) : 'somewhere else'}.`,
        partConfirmedSince: gate.confirmed === true,
        samplePhotos: mark?.sample === true,
      })))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
