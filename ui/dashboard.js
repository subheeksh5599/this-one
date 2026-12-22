import { router } from '@forge/bridge';
import { place } from '../engine/rules.js';
import { call, photos } from './api.js';
import { arrange, headline, missLine, mostUrgent, nearMisses, toCsv, unclear } from './dashboard-jobs.js';
import { h, when } from './dom.js';
import { MARKER, RIGHT, paint } from './photo.js';

const GROUPS = {
  wrong: ['Wrong part', (j) => `The worker pointed at the wrong part. The marked part was ${place(j.last.direction)}.`],
  unsure: ['Not clear', (j) => unclear(j.last)],
  waiting: ['Not checked', () => 'Nobody has checked the part against this mark yet.'],
  approved: ['Approved', (j) => `A project admin let this job start ${when(j.gate.at)} without a match. The part was not confirmed. Reason: ${j.gate.reason}.${j.gate.note ? ` Note: ${j.gate.note}` : ''}`],
  ready: ['Confirmed', (j) => `The right part was confirmed ${when(j.last.at)}.`],
  done: ['Finished', (j) => {
    if (j.confirmed) return `The right part was confirmed ${when(j.last.at)}.`;
    if (j.approved) return `A project admin approved the start without a match. Reason: ${j.gate.reason}.`;
    return j.last ? 'The last check did not confirm the part.' : 'Nobody checked the part against this mark.';
  }],
};
const phone = matchMedia('(max-width: 700px)');
const clock = () => new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date());

export async function dashboardView(root) {
  let jobs = [];
  let filter = 'all';
  let chosen;
  let seen; // a near miss opened from the list, instead of the last check
  let closed = false; // on a phone, tapping the open job closes it
  let loaded = '';
  let busy = false;

  // The header stays in place, so focus and the spoken status survive every redraw.
  const title = h('h1', {}, 'Part checks');
  const misses = h('p', { class: 'miss-line', hidden: true });
  const status = h('p', { role: 'status' });
  const refresh = h('button', { type: 'button', class: 'refresh', onclick: load }, 'Refresh');
  const body = h('div', { class: 'body' });
  root.replaceChildren(h('div', { class: 'board' }, h('header', {}, h('div', {}, title, misses, status), refresh), body));

  async function load() {
    if (busy) return;
    busy = true;
    refresh.setAttribute('aria-disabled', 'true'); // disabled would drop keyboard focus
    refresh.textContent = loaded ? 'Refreshing' : 'Loading';
    status.classList.remove('notice');
    if (!loaded) status.textContent = 'Loading jobs';
    try {
      jobs = arrange(await call('dashboard'));
      loaded = clock();
      status.textContent = `Updated ${loaded}`;
      draw();
    } catch (error) {
      status.textContent = loaded ? `${error.message} This list is from ${loaded}.` : error.message;
      status.classList.add('notice');
    } finally {
      busy = false;
      refresh.removeAttribute('aria-disabled');
      refresh.textContent = loaded ? 'Refresh' : 'Try again';
    }
  }

  /** Redraws everything under the header and puts keyboard focus back where it was. */
  function draw() {
    const focused = document.activeElement?.dataset.key;
    title.textContent = jobs.length ? headline(jobs) : 'Part checks';
    misses.textContent = missLine(jobs) ?? '';
    misses.hidden = !misses.textContent;
    body.replaceChildren(...(jobs.length ? board() : [empty()]));
    if (!focused || refresh === document.activeElement) return;
    const same = body.querySelector(`[data-key="${CSS.escape(focused)}"]`); // gone if that button no longer applies
    (same ?? body.querySelector('[aria-current]'))?.focus({ preventScroll: true });
  }

  const empty = () => h('section', { class: 'empty' }, h('h2', {}, 'No marked jobs to show'),
    h('p', {}, 'Open a Jira job, add the This One panel and circle the part. The job then appears here.'),
    h('p', {}, 'You only see jobs that you can open in Jira.'));

  function board() {
    const count = (key) => jobs.filter((j) => j.group === key).length;
    if (filter !== 'all' && !count(filter)) filter = 'all';
    const list = jobs.filter((j) => filter === 'all' || j.group === filter);
    const job = list.find((j) => j.id === chosen) ?? list[0];
    const tabs = [['all', 'All', jobs.length], ...Object.entries(GROUPS).map(([key, [label]]) => [key, label, count(key)])];
    return [
      h('div', { class: 'filters', role: 'group', 'aria-label': 'Show jobs' }, tabs.filter(([, , number]) => number).map(([key, label, number]) =>
        h('button', { type: 'button', 'data-key': `filter-${key}`, 'aria-pressed': String(filter === key), onclick: () => { filter = key; closed = false; draw(); } },
          label, ' ', h('span', { class: 'count' }, String(number))))),
      jobList(list, job),
      h('div', { class: 'export' }, h('button', { type: 'button', 'data-key': 'export', onclick: download }, 'Download check log (CSV)'),
        h('p', {}, `One row for every marked job, whichever filter is on. Each job keeps its last 20 checks, so older near misses are not counted.`)),
    ];
  }

  /** Built here from the jobs already on screen, so nothing new is read or sent. */
  function download() {
    const url = URL.createObjectURL(new Blob([toCsv(jobs)], { type: 'text/csv;charset=utf-8' }));
    h('a', { href: url, download: `part-checks-${new Date().toISOString().slice(0, 10)}.csv` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000); // some browsers read the file after the click returns
  }

  /** The details sit right after their row, so tabbing and phone layout follow. Wide screens place them beside the list. */
  function jobList(list, job) {
    const ul = h('ul', { class: 'jobs', role: 'list' }, list.map((j) => h('li', {}, row(j, j === job), j === job && detail(j))));
    ul.style.setProperty('--rows', list.length);
    return ul;
  }

  const row = (job, on) => h('button', {
    type: 'button', class: 'row', 'data-key': `job-${job.id}`, 'aria-current': on ? 'true' : undefined,
    'aria-expanded': on && phone.matches ? String(!closed) : undefined,
    onclick: () => {
      closed = on && phone.matches && !closed;
      chosen = job.id;
      seen = undefined;
      draw();
      body.querySelector('[aria-current]').scrollIntoView({ block: 'nearest' }); // a longer panel above may have closed
    },
  },
  h('span', { class: `dot ${job.group}` }),
  h('span', { class: 'what' }, job.id === mostUrgent(jobs) && h('span', { class: 'first' }, 'Look at this first'), h('strong', {}, job.summary), job.mark.sample && h('span', { class: 'tag' }, 'Sample photos'), h('span', {}, `${job.key} · ${job.assignee ?? 'Unassigned'}`)),
  h('span', { class: 'state' }, h('span', {}, GROUPS[job.group][0]), h('span', {}, when(job.last?.at ?? job.mark.at))));

  function detail(job) {
    const { mark, last } = job;
    const missed = nearMisses(job);
    const old = missed.find((c) => c.id === seen && c.id !== last?.id);
    const shown = old ?? last;
    const main = shown
      ? photo(shown.photo, `Photo from the check. ${shown.found ? 'A ring shows the marked part and a cross' : 'A cross'} shows where the worker pointed.`, {
        spot: shown.found ?? undefined, spotColor: shown.verdict === 'match' ? RIGHT : MARKER, aim: shown.aim,
      }, `${old ? 'Earlier check' : 'Last check'}, ${when(shown.at)}. ${shown.found ? 'Ring: the marked part. ' : ''}Cross: where the worker pointed.`)
      : photo(mark.photo, 'The marked photo. A ring shows the part.', { spot: mark.spot }, `Marked ${when(mark.at)}`);
    const show = (id) => { seen = id; draw(); body.querySelector('.photos').scrollIntoView({ block: 'nearest' }); };
    const [label, explain] = GROUPS[job.group];
    return h('section', { class: closed ? 'detail closed' : 'detail', 'aria-labelledby': 'detail-title' },
      h('h2', { id: 'detail-title' }, `${job.key} ${job.summary}`),
      h('div', { class: `verdict ${job.group}` }, h('strong', {}, label), h('span', {}, explain(job)),
        job.stage === 'indeterminate' && !job.confirmed && !job.approved && h('span', {}, `Work has already started. Jira shows this job as ${job.status}.`)),
      h('div', { class: 'photos' }, main,
        shown && h('div', { class: 'small' }, photo(mark.photo, 'The marked photo. A ring shows the part.', { spot: mark.spot }, 'Marked photo now'))),
      mark.sample && h('p', {}, 'This job uses the built-in sample photos, not real equipment.'),
      mark.note && h('p', {}, `Note on the mark: ${mark.note}`),
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', 'data-key': 'open', onclick: () => router.open(`/browse/${job.key}`) }, `Open ${job.key}`),
        h('span', { class: 'muted' }, job.status)),
      missed.length > 0 && h('div', { class: 'misses' }, h('h3', {}, 'Near misses'),
        h('ul', { role: 'list' }, missed.map((c) => h('li', {}, h('button', {
          type: 'button', 'data-key': `miss-${c.id}`, 'aria-pressed': String(c.id === shown?.id), onclick: () => show(c.id),
        }, h('span', {}, when(c.at)), h('span', {}, `Marked part was ${place(c.direction)}`,
          c.markId !== mark.id && ', on an earlier mark', !c.known && ' (older check, may be a repeat)'))))),
        old && h('button', { type: 'button', 'data-key': 'back', onclick: () => show(undefined) }, last ? 'Show the last check' : 'Show the marked photo'),
        job.checks.length >= 20 && h('p', {}, 'Only the last 20 checks on a job are kept.')));
  }

  /** One stored photo with its markings. Each loads alone, so one that fails does not hide the other. */
  function photo({ key, width, height }, name, marks, caption) {
    const canvas = h('canvas', { role: 'img', 'aria-label': name, width, height });
    const figure = h('figure', {}, canvas, h('figcaption', {}, caption));
    photos([key]).then((got) => {
      if (!got.has(key)) throw new Error('missing');
      paint(canvas, got.get(key), marks);
    }).catch(() => canvas.replaceWith(h('div', { class: 'missing' }, h('p', { role: 'status' }, 'This photo could not be loaded'),
      h('button', { type: 'button', 'data-key': `retry-${key}`, onclick: draw }, 'Try again'))));
    return figure;
  }

  phone.addEventListener('change', () => { if (jobs.length) draw(); });
  await load();
}
