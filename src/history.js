// What earlier checks say about a job and the jobs connected to it. No Jira calls here, so it can be tested alone.

const DAY_MS = 24 * 60 * 60 * 1000;

/** Older checks have no `nearMiss` value; count those by their verdict. */
const missed = (check) => check.nearMiss ?? check.verdict === 'wrong';

/** Work item ids from a Teamwork Graph answer, without the job itself. */
export function relatedIds(answer, ownId) {
  const edges = answer?.data?.jiraWorkItemHierarchy?.edges ?? [];
  const ids = edges.map(({ node }) => /:issue\/(\d+)$/.exec(node?.id ?? '')?.[1]);
  return [...new Set(ids)].filter((id) => id && id !== String(ownId));
}

/** Connected jobs where somebody pointed at the wrong part, newest first. */
export function mixUps(jobs) {
  return jobs
    .map(({ key, summary, checks }) => {
      const misses = checks.filter(missed);
      return { key, summary, times: misses.length, at: misses[0]?.at };
    })
    .filter((job) => job.times)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}

/** Every near miss in the last `days` days, newest first, with who the job belongs to. */
export function nearMissesSince(jobs, days, now = Date.now()) {
  return jobs
    .flatMap(({ key, summary, status, assignee, gate, mark, checks }) =>
      checks.filter((c) => missed(c) && now - Date.parse(c.at) <= days * DAY_MS).map((c) => ({
        key, summary, status, assignee,
        at: c.at,
        markedPartWas: c.direction ?? null,
        partConfirmedSince: gate.open,
        samplePhotos: mark?.sample === true,
      })))
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
