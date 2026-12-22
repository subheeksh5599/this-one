// What the dashboard says about each job. Pure, so it can be tested without a browser.

/** Most urgent first. */
export const GROUPS = ['wrong', 'unsure', 'waiting', 'ready'];

/** Newest check against the current mark, and which list the job belongs in. */
export function sort(job) {
  const last = job.checks.find((c) => c.markId === job.mark.id) ?? null;
  const group = job.gate.open ? 'ready' : last ? last.verdict : 'waiting';
  return { ...job, last, group };
}

const rank = (job) => GROUPS.indexOf(job.group);
const latest = (job) => job.last?.at ?? job.mark.at;

export const arrange = (jobs) =>
  jobs.map(sort).sort((a, b) => rank(a) - rank(b) || latest(b).localeCompare(latest(a)));
