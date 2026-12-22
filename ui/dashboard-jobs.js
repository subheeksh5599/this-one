// What the dashboard says about each job. Pure, so it can be tested without a browser.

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
