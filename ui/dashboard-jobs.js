// What the dashboard says about each job. Pure, so it can be tested without a browser.

import { ADVICE } from '../engine/rules.js';

// ADVICE speaks to the worker holding the phone. The supervisor needs what happened and what to do.
const UNCLEAR = {
  unreadable: 'The photo could not be read. Ask for another one.',
  'different-place': 'The photo does not look like the marked place. Ask the worker to check the location.',
  'too-little': 'Too little of the surroundings was in the photo. Ask the worker to step back.',
  edge: 'The marked part was near the edge of what could be recognised. Ask the worker to step back a little.',
  unstable: 'The photo gave two different answers. Ask the worker to stand closer to where the marked photo was taken.',
  twin: 'Another part there could look the same. Ask the worker to step back so more of the area is in the photo.',
  'out-of-view': 'The marked part was outside the photo. Ask the worker to step back until it is in view.',
  changed: 'The spot was found, but it looks different from the marked photo. Compare the two photos, and mark the part again if it has changed.',
};
export const unclear = (check) => UNCLEAR[check.reason] ?? ADVICE[check.reason] ?? 'The last check could not be confirmed. Ask for another one.';

/** Most urgent first. */
export const GROUPS = ['wrong', 'unsure', 'waiting', 'ready', 'done'];

/** Newest check against the current mark, and which list the job belongs in. */
export function sort(job) {
  const last = job.checks.find((c) => c.markId === job.mark.id) ?? null;
  let group = last?.verdict ?? 'waiting';
  // The server reads the gate and the checks separately, so a check saved in between can make them
  // disagree. Only a job where both say yes is confirmed.
  if (group === 'match') group = job.gate.open ? 'ready' : 'unsure';
  const confirmed = group === 'ready';
  if (job.stage === 'done') group = 'done';
  return { ...job, last, group, confirmed };
}

const rank = (job) => GROUPS.indexOf(job.group);
const started = (job) => Number(job.stage === 'indeterminate' && !job.confirmed);

/**
 * In each group, work that already started without a confirmed part is first. Then the newest check,
 * because that worker is most likely still at the equipment. Unchecked jobs go longest wait first.
 */
export const arrange = (jobs) => jobs.map(sort).sort((a, b) =>
  rank(a) - rank(b) || started(b) - started(a) ||
  (a.last && b.last ? b.last.at.localeCompare(a.last.at) : a.mark.at.localeCompare(b.mark.at)));

/** The one line a supervisor needs. Finished jobs are left out, because nobody can act on them. */
export function headline(jobs) {
  const open = jobs.filter((j) => j.group !== 'done');
  if (!open.length) return 'Every marked job is finished';
  const missing = open.filter((j) => !j.confirmed).length;
  if (!missing) return open.length === 1 ? 'The part is confirmed on the only open job' : `The part is confirmed on all ${open.length} open jobs`;
  return `${missing} of ${open.length} open ${open.length === 1 ? 'job' : 'jobs'} ${missing === 1 ? 'needs' : 'need'} a confirmed part`;
}

/**
 * Near misses still in the job's history, newest first. The server marks each one when it is saved.
 * Checks from before it did so have no mark: they were wrong, but may repeat one another.
 */
export const nearMisses = (job) =>
  job.checks.filter((c) => c.verdict === 'wrong' && c.nearMiss !== false).map((c) => ({ ...c, known: c.nearMiss === true }));

/** The job to look at before any other, when a check has actually gone wrong. */
export const mostUrgent = (jobs) => (['wrong', 'unsure'].includes(jobs[0]?.group) ? jobs[0].id : null);
