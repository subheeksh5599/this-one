import { router } from '@forge/bridge';
import { ADVICE, place } from '../engine/rules.js';
import { call, photos } from './api.js';
import { h, when } from './dom.js';
import { MARKER, RIGHT, WRONG, paint } from './photo.js';

/** Newest check against the current mark, and which list the job belongs in. */
export function sort(job) {
  const last = job.checks.find((c) => c.markId === job.mark.id) ?? null;
  const group = job.gate.open ? 'ready' : last ? last.verdict : 'waiting';
  return { ...job, last, group };
}

const GROUPS = [
  ['wrong', 'Wrong part', (j) => `Pointed at the wrong part. The marked one was ${place(j.last.direction)}.`],
  ['unsure', 'Not clear', (j) => ADVICE[j.last.reason] ?? 'The photo was not clear enough.'],
  ['waiting', 'Not checked', () => 'Nobody has checked the part yet.'],
  ['ready', 'Confirmed', (j) => `Checked ${when(j.gate.at)}`],
];
const ORDER = GROUPS.map(([key]) => key);

export async function dashboardView(root) {
  const load = async () => (await call('dashboard')).map(sort)
    .sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || (b.last?.at ?? b.mark.at).localeCompare(a.last?.at ?? a.mark.at));
  let jobs = await load();
  let filter = 'all';
  let chosen = jobs[0]?.id;

  function draw() {
    const list = jobs.filter((j) => filter === 'all' || j.group === filter);
    const job = list.find((j) => j.id === chosen) ?? list[0];
    const refresh = h('button', { type: 'button', onclick: async () => {
      refresh.disabled = true;
      refresh.textContent = 'Refreshing';
      try { jobs = await load(); draw(); } catch (error) { refresh.disabled = false; refresh.textContent = error.message; }
    } }, 'Refresh');

    if (!jobs.length) {
      root.replaceChildren(h('div', { class: 'board' }, h('header', {}, h('h1', {}, 'Part checks'), refresh),
        h('section', { class: 'empty' }, h('h2', {}, 'No parts marked yet'),
          h('p', {}, 'Open a Jira job, add the This One panel and circle the part. The job will appear here.'))));
      return;
    }

    const blocked = jobs.filter((j) => j.group !== 'ready').length;
    const tabs = [['all', 'All', jobs.length], ...GROUPS.map(([key, label]) => [key, label, jobs.filter((j) => j.group === key).length])];
    root.replaceChildren(h('div', { class: 'board' },
      h('header', {}, h('div', {}, h('h1', {}, 'Part checks'),
        h('p', {}, blocked ? `${blocked} of ${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'} cannot start yet` : 'Every marked job is confirmed')), refresh),
      h('div', { class: 'filters', role: 'group', 'aria-label': 'Show jobs' }, tabs.map(([key, label, count]) =>
        h('button', { type: 'button', 'aria-pressed': String(filter === key), onclick: () => { filter = key; draw(); } }, label, h('span', { class: 'count' }, String(count))))),
      h('div', { class: 'split' },
        h('ul', { class: 'jobs' }, list.length ? list.map((j) => row(j, j === job)) : h('li', { class: 'none' }, 'No jobs here')),
        job && detail(job)),
    ));
  }

  const row = (job, on) => h('li', {}, h('button', {
    type: 'button', class: 'row', 'aria-current': on ? 'true' : undefined, onclick: () => { chosen = job.id; draw(); },
  },
  h('span', { class: `dot ${job.group}` }),
  h('span', { class: 'what' }, h('strong', {}, job.summary), h('span', {}, `${job.key} · ${job.assignee ?? 'Unassigned'}`)),
  h('span', { class: 'state' }, GROUPS.find(([k]) => k === job.group)[1])));

  function detail(job) {
    const { mark, last } = job;
    const canvas = h('canvas', { role: 'img', 'aria-label': last ? 'Photo from the last check' : 'The marked part' });
    const small = last && h('canvas', { role: 'img', 'aria-label': 'The marked part' });
    const failed = h('p', { class: 'notice', hidden: true }, 'A photo could not be loaded.');
    photos([mark.photo.key, last?.photo.key].filter(Boolean)).then((got) => {
      const marked = got.get(mark.photo.key);
      const checked = last && got.get(last.photo.key);
      failed.hidden = Boolean(marked && (!last || checked));
      if (marked) paint(small ?? canvas, marked, { spot: mark.spot });
      if (checked) {
        paint(canvas, checked, {
          spot: last.found ?? undefined, spotColor: last.verdict === 'match' ? RIGHT : MARKER,
          aim: last.aim, aimColor: last.verdict === 'wrong' ? WRONG : '#ffffff',
        });
      }
    }).catch(() => { failed.hidden = false; });
    const [, label, explain] = GROUPS.find(([k]) => k === job.group);
    return h('section', { class: 'detail', 'aria-label': job.key },
      h('div', { class: `verdict ${job.group}` }, h('strong', {}, label), h('span', {}, explain(job))),
      h('div', { class: 'photos' }, h('figure', {}, canvas, h('figcaption', {}, last ? `Last check, ${when(last.at)}` : `Marked ${when(mark.at)}`)),
        small && h('figure', { class: 'small' }, small, h('figcaption', {}, 'Marked part'))),
      failed, mark.note && h('p', {}, mark.note),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: () => router.open(`/browse/${job.key}`) }, `Open ${job.key}`),
        h('span', { class: 'muted' }, job.status)));
  }
  draw();
}
