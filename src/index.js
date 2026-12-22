import { randomUUID } from 'node:crypto';
import { WhereConditions, kvs } from '@forge/kvs';
import { Resolver, api, fos, route } from './forge.js';
import { place } from '../engine/rules.js';
import { graphIds, linkedIds, mixUps, nearMissesSince } from './history.js';
import { REASONS, Refused, createService } from './service.js';

const service = createService({ store: kvs, newId: randomUUID });
const MAX_PHOTO_BYTES = 6 * 1024 * 1024;

async function json(response) {
  if (!response.ok) throw new Error(`Jira answered ${response.status}`);
  return response.json();
}

/** Throws unless the person using the app holds this permission on this job. */
async function requirePermission(issueId, permission, refusal = 'You do not have permission to do that on this job.') {
  const query = route`/rest/api/3/mypermissions?issueId=${issueId}&permissions=${permission}`;
  const response = await api.asUser().requestJira(query);
  const body = response.ok ? await response.json() : null;
  if (!body?.permissions?.[permission]?.havePermission) {
    throw new Refused(refusal);
  }
}

/** Resolver wrapper: the job comes from Jira's own context, never from the request body. */
const onJob = (permission, work, refusal) => async ({ payload, context }) => {
  try {
    const issueId = context.extension?.issue?.id;
    if (!issueId) throw new Refused('Open this from a Jira job.');
    await requirePermission(issueId, permission, refusal);
    return { ok: true, value: await work({ payload: payload ?? {}, issueId, cloudId: context.cloudId }) };
  } catch (error) {
    if (error instanceof Refused) return { ok: false, message: error.message };
    console.error(error);
    return { ok: false, message: 'Something went wrong. Nothing was saved. Try again.' };
  }
};

const unwrap = (handler) => async (request) => {
  const result = await handler(request);
  if (!result.ok) throw new Error(result.message);
  return result.value;
};

const uploadUrls = (kind, permission) =>
  unwrap(onJob(permission, async ({ payload, issueId }) => {
    const files = payload.allObjectMetadata ?? [];
    const out = {};
    for (const { length, checksum, checksumType } of files.slice(0, 1)) {
      if (!(length > 0 && length <= MAX_PHOTO_BYTES)) throw new Refused('That photo is too large.');
      const object = { key: `${issueId}/${kind}/${randomUUID()}`, length, checksum, checksumType, overwrite: false };
      const { url } = await fos.createUploadUrl(object);
      out[url] = object;
    }
    return out;
  }));

const jobState = async (issueId) => ({ ...(await service.read(issueId)), gate: await service.gate(issueId) });

// On service desk jobs, keeps the comment away from the customer. Other jobs ignore it.
const INTERNAL = [{ key: 'sd.public.comment', value: { internal: true } }];

async function comment(as, issueId, text) {
  await json(await as.requestJira(route`/rest/api/3/issue/${issueId}/comment`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ properties: INTERNAL, body: { type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] } }),
  }));
}

/** Writes a near miss on the job. The check is already saved, so a failure here must not undo it. */
async function logNearMiss(issueId, check, sample) {
  try {
    if (!check.nearMiss) return false;
    const text = `${sample ? 'Sample photos. ' : ''}Near miss: a check pointed at the wrong part. The marked part was ${place(check.direction)}. Check the marked part before starting.`;
    await comment(api.asApp(), issueId, text);
    return true;
  } catch (error) {
    console.error(error);
    return false;
  }
}

const resolver = new Resolver();
resolver.define('job', onJob('BROWSE_PROJECTS', ({ issueId }) => jobState(issueId)));
resolver.define('related', onJob('BROWSE_PROJECTS', ({ issueId, cloudId }) => relatedMixUps(issueId, cloudId)));
resolver.define('uploadMark', uploadUrls('mark', 'EDIT_ISSUES'));
resolver.define('uploadCheck', uploadUrls('check', 'TRANSITION_ISSUES'));
resolver.define('setMark', onJob('EDIT_ISSUES', async ({ payload, issueId }) => {
  await service.setMark({ issueId, photo: payload.photo, spot: payload.spot, note: payload.note, sample: payload.sample });
  return jobState(issueId);
}));
resolver.define('addCheck', onJob('TRANSITION_ISSUES', async ({ payload, issueId }) => {
  const { markId, photo, aim, found, evidence } = payload;
  const check = await service.addCheck({ issueId, markId, photo, aim, found, evidence });
  const state = await jobState(issueId);
  const logged = await logNearMiss(issueId, check, state.mark?.sample);
  return { check, logged, ...state };
}));
// The comment is written as the admin, so Jira shows who approved. The app itself stores no names.
resolver.define('approve', onJob('ADMINISTER_PROJECTS', async ({ payload, issueId }) => {
  const { mark } = await service.read(issueId);
  await service.approve({
    issueId,
    checkId: payload.checkId,
    reason: payload.reason,
    note: payload.note,
    announce: ({ reason, note }) => comment(api.asUser(), issueId,
      `${mark?.sample ? 'Sample photos. ' : ''}Approved to start without a photo match. This One could not confirm the part. Reason: ${REASONS[reason]}.${note ? ` Note: ${note}` : ''}`),
  });
  return jobState(issueId);
}, 'Only a project admin can approve a job without a match.'));
resolver.define('report', ({ payload }) => {
  console.warn('Browser:', JSON.stringify(String(payload?.text ?? '').slice(0, 500)));
});
resolver.define('photos', async ({ payload }) => {
  // The dashboard has no single job in context, so check every job the keys belong to.
  const keys = (payload?.keys ?? []).filter((k) => typeof k === 'string' && /^\d+\/(mark|check)\//.test(k)).slice(0, 40);
  const seen = new Set((await visibleJobs([...new Set(keys.map((k) => k.split('/')[0]))])).map((j) => j.id));
  const out = {};
  await Promise.all(keys.filter((k) => seen.has(k.split('/')[0])).map(async (key) => {
    out[(await fos.createDownloadUrl(key)).url] = key;
  }));
  return out;
});
resolver.define('dashboard', async () => {
  try {
    return { ok: true, value: await listJobs() };
  } catch (error) {
    console.error(error);
    return { ok: false, message: 'The jobs could not be loaded. Try again.' };
  }
});
export const handler = resolver.getDefinitions();

/** Asks Jira as the user, so jobs they cannot see are left out. */
async function visibleJobs(ids) {
  const jobs = [];
  for (let i = 0; i < ids.length; i += 100) {
    const response = await api.asUser().requestJira(route`/rest/api/3/issue/bulkfetch`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ issueIdsOrKeys: ids.slice(i, i + 100), fields: ['summary', 'status', 'assignee'] }),
    });
    const { issues = [] } = await json(response);
    for (const { id, key, fields } of issues) {
      jobs.push({
        id,
        key,
        summary: fields.summary,
        status: fields.status.name,
        stage: fields.status.statusCategory.key,
        assignee: fields.assignee?.displayName ?? null,
      });
    }
  }
  return jobs;
}

async function listJobs() {
  const ids = [];
  let cursor;
  do {
    let query = kvs.query().where('key', WhereConditions.beginsWith('mark:')).limit(100);
    if (cursor) query = query.cursor(cursor);
    const page = await query.getMany();
    ids.push(...page.results.map((r) => r.key.slice('mark:'.length)));
    cursor = page.nextCursor;
  } while (cursor && ids.length < 500);
  const jobs = await visibleJobs(ids);
  return Promise.all(jobs.map(async (job) => ({ ...job, ...(await jobState(job.id)) })));
}

// Leave out `kinds`: with a list of kinds the graph answers "In evaluation not implemented yet".
const NEARBY = `query thisOne_nearbyJobs($job: ID!, $space: ID!) {
  jiraWorkItemHierarchy(id: $job, first: 25) { edges { node { ... on JiraWorkItem { id } } } }
  jiraSpaceWorkItems(spaceAri: $space, first: 25) { edges { node { ... on JiraWorkItem { id } } } }
}`;

/** Asks Teamwork Graph, as the user, for connected jobs and recent jobs in the same space. */
async function askGraph(issueId, projectId, cloudId) {
  try {
    const site = `ari:cloud:jira:${cloudId}`;
    const response = await api.asUser().requestTeamworkGraph(NEARBY, { job: `${site}:issue/${issueId}`, space: `${site}:project/${projectId}` });
    const answer = await json(response);
    // Error text only, so a graph that refuses can be told apart from one with nothing to say.
    if (answer.errors?.length) console.warn('Teamwork Graph:', JSON.stringify(answer.errors.map((e) => e.message)).slice(0, 300));
    return { linked: graphIds(answer, 'jiraWorkItemHierarchy', issueId), space: graphIds(answer, 'jiraSpaceWorkItems', issueId) };
  } catch (error) {
    console.error(error);
    return { linked: [], space: [] };
  }
}

/**
 * Nearby jobs where somebody recently pointed at the wrong part. The graph can miss new links, so
 * Jira's own are read too. It is a warning only: if this fails, the job works as before.
 */
async function relatedMixUps(issueId, cloudId) {
  try {
    const issue = await json(await api.asUser().requestJira(route`/rest/api/3/issue/${issueId}?fields=project,issuelinks,parent,subtasks`));
    const graph = await askGraph(issueId, issue.fields.project.id, cloudId);
    const connected = [...new Set([...graph.linked, ...linkedIds(issue)])];
    const ids = [...new Set([...connected, ...graph.space])];
    console.info(`Nearby jobs: ${graph.linked.length} linked and ${graph.space.length} in the space from Teamwork Graph, ${connected.length} connected in all`);
    if (!ids.length) return [];
    const { mark } = await service.read(issueId);
    const jobs = await visibleJobs(ids);
    const read = await Promise.all(jobs.map(async (job) => ({ ...job, ...(await service.read(job.id)) })));
    return mixUps(read, { connected, sample: mark?.sample === true }).slice(0, 3);
  } catch (error) {
    console.error(error);
    return [];
  }
}

/** Workflow validator. Any failure keeps the job blocked. */
export async function mayStart({ issue }) {
  try {
    const { id } = await json(await api.asApp().requestJira(route`/rest/api/3/issue/${issue.key}?fields=summary`));
    const gate = await service.gate(id);
    return { result: gate.open, errorMessage: gate.message };
  } catch (error) {
    console.error(error);
    return { result: false, errorMessage: 'This One could not read the check, so the job stays blocked. Try again.' };
  }
}

const brief = ({ key, summary, status, assignee, gate, mark, checks }) => {
  const last = checks.find((c) => c.markId === mark?.id); // checks of a replaced mark no longer count
  return {
    key, summary, status, assignee,
    partConfirmed: gate.confirmed === true,
    approvedWithoutMatch: gate.approved ? { reason: gate.reason, note: gate.note, at: gate.at } : null,
    samplePhotos: mark?.sample === true,
    whyBlocked: gate.open ? null : gate.message,
    lastCheck: last ? { result: last.verdict, at: last.at } : null,
  };
};

/** Agent tool: jobs that have not started and cannot start yet. Read only. */
export async function blockedJobs() {
  return blocked(await listJobs());
}

function blocked(all) {
  const jobs = all.filter((job) => job.stage === 'new' && !job.gate.open);
  const shown = jobs.slice(0, 50).map(brief);
  return { count: jobs.length, shown: shown.length, jobs: shown };
}

/** Agent tool: near misses in a recent period. Read only. */
export async function nearMisses({ days } = {}) {
  const period = Math.min(90, Math.max(1, Math.round(Number(days) || 7)));
  const jobs = await listJobs();
  const all = nearMissesSince(jobs, period);
  // Blocked jobs come along, because "who needs to act?" is also about jobs with no near miss.
  return { days: period, count: all.length, shown: Math.min(50, all.length), nearMisses: all.slice(0, 50), blockedNow: blocked(jobs) };
}

/** Agent tool: one job's status. Read only. */
export async function jobStatus({ issueKey }) {
  if (!/^[A-Z][A-Z0-9_]*-\d+$/i.test(issueKey ?? '')) return { error: 'Give a job key such as OPS-12.' };
  const [job] = await visibleJobs([issueKey]);
  if (!job) return { error: 'That job does not exist, or you cannot see it.' };
  return brief({ ...job, ...(await jobState(job.id)) });
}
