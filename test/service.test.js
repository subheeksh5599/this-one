import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Refused, createService } from '../src/service.js';

const good = { votes: 20, gap: 90, drift: 1, likeness: 0.95, far: 30, share: 0.9 };
const markPhoto = { key: '10/mark/a', width: 1280, height: 960 };
const checkPhoto = { key: '10/check/a', width: 1280, height: 960 };
const spot = { x: 400, y: 300, r: 40 };

function setup() {
  const data = new Map();
  let n = 0;
  const store = { get: async (k) => structuredClone(data.get(k)), set: async (k, v) => void data.set(k, structuredClone(v)) };
  const service = createService({ store, newId: () => `id${++n}`, now: () => '2026-12-22T00:00:00.000Z' });
  const mark = () => service.setMark({ issueId: '10', accountId: 'boss', photo: markPhoto, spot });
  const check = (markId, change = {}) =>
    service.addCheck({
      issueId: '10', accountId: 'worker', markId, photo: checkPhoto,
      aim: { x: 500, y: 300 }, found: { x: 500, y: 300, r: 40 }, evidence: good, ...change,
    });
  return { service, mark, check };
}

test('a job stays blocked until the right part is confirmed', async () => {
  const { service, mark, check } = setup();
  assert.equal((await service.gate('10')).open, false);
  const m = await mark();
  assert.equal((await service.gate('10')).open, false);
  await check(m.id);
  assert.equal((await service.gate('10')).open, true);
});

test('a wrong or unclear check keeps the job blocked', async () => {
  const { service, mark, check } = setup();
  const m = await mark();
  assert.equal((await check(m.id, { aim: { x: 900, y: 300 } })).direction, 'left');
  assert.equal((await service.gate('10')).open, false);
  assert.equal((await check(m.id, { evidence: { ...good, votes: 5 } })).verdict, 'unsure');
  assert.equal((await service.gate('10')).open, false);
});

test('a later wrong check locks the job again', async () => {
  const { service, mark, check } = setup();
  const m = await mark();
  await check(m.id);
  await check(m.id, { aim: { x: 900, y: 300 } });
  assert.equal((await service.gate('10')).open, false);
});

test('changing the mark cancels the confirmation', async () => {
  const { service, mark, check } = setup();
  const first = await mark();
  await check(first.id);
  await mark();
  assert.equal((await service.gate('10')).open, false);
  await assert.rejects(check(first.id), Refused);
});

test('a verdict sent by the client is ignored', async () => {
  const { mark, check } = setup();
  const m = await mark();
  const saved = await check(m.id, { verdict: 'match', evidence: undefined });
  assert.equal(saved.verdict, 'unsure');
});

test('tall and wide photos are accepted only at the engine size', async () => {
  const { service } = setup();
  const save = (width, height) => service.setMark({ issueId: '10', accountId: 'boss', photo: { key: '10/mark/a', width, height }, spot });
  await save(720, 1280);
  await save(1280, 720);
  await assert.rejects(save(1280, 2276), Refused);
  await assert.rejects(save(640, 480), Refused);
});

test('photos from another job and impossible positions are refused', async () => {
  const { service, mark, check } = setup();
  const m = await mark();
  await assert.rejects(check(m.id, { photo: { ...checkPhoto, key: '11/check/a' } }), Refused);
  await assert.rejects(check(m.id, { photo: { ...checkPhoto, key: '10/mark/a' } }), Refused);
  await assert.rejects(check(m.id, { aim: { x: -1, y: 5 } }), Refused);
  const outside = await check(m.id, { found: { x: 5000, y: 300, r: 40 } });
  assert.deepEqual([outside.verdict, outside.reason], ['unsure', 'out-of-view']);
  await assert.rejects(
    service.setMark({ issueId: '10', accountId: 'boss', photo: markPhoto, spot: { ...spot, r: NaN } }),
    Refused,
  );
});

test('repeated wrong aims count as one near miss until two minutes pass', async () => {
  const data = new Map();
  let clock = Date.parse('2026-12-22T00:00:00.000Z');
  let n = 0;
  const service = createService({
    store: { get: async (k) => data.get(k), set: async (k, v) => void data.set(k, v) },
    newId: () => `id${++n}`,
    now: () => new Date(clock).toISOString(),
  });
  const mark = await service.setMark({ issueId: '10', accountId: 'boss', photo: markPhoto, spot });
  const aimAt = async (x, seconds) => {
    clock += seconds * 1000;
    const { nearMiss } = await service.addCheck({
      issueId: '10', accountId: 'worker', markId: mark.id, photo: checkPhoto,
      aim: { x, y: 300 }, found: { x: 500, y: 300, r: 40 }, evidence: good,
    });
    return nearMiss;
  };
  assert.equal(await aimAt(500, 0), false);
  assert.equal(await aimAt(900, 10), true);
  assert.equal(await aimAt(900, 30), false);
  assert.equal(await aimAt(900, 121), true);
  // Wrong aims every 100 seconds must not keep pushing the quiet period back.
  assert.deepEqual([await aimAt(900, 100), await aimAt(900, 100), await aimAt(900, 100)], [false, true, false]);
});

test('history is capped and newest first', async () => {
  const { service, mark, check } = setup();
  const m = await mark();
  let last;
  for (let i = 0; i < 25; i++) last = await check(m.id);
  const { checks } = await service.read('10');
  assert.equal(checks.length, 20);
  assert.equal(checks[0].id, last.id);
});

test('a mark is only called a sample when it was set as one', async () => {
  const data = new Map();
  const store = { get: async (k) => data.get(k), set: async (k, v) => void data.set(k, v) };
  const service = createService({ store, newId: () => 'm' });
  const photo = { key: '10/mark/a', width: 1280, height: 960 };
  const mark = (sample) => service.setMark({ issueId: '10', accountId: 'a', photo, spot: { x: 9, y: 9, r: 30 }, sample });
  assert.deepEqual([(await mark(true)).sample, (await mark('yes')).sample, (await mark()).sample], [true, false, false]);
  assert.equal((await service.gate('10')).open, false); // a sample still needs a check
});

test('an admin can let a job start only when the last check could not tell', async () => {
  const { service, mark, check } = setup();
  const said = [];
  const approve = (checkId, change = {}) => service.approve({ issueId: '10', checkId, reason: 'dirt', announce: async (a) => void said.push(a.reason), ...change });
  await assert.rejects(approve('none'), Refused);
  const m = await mark();
  await assert.rejects(approve('none'), Refused);
  const wrong = await check(m.id, { aim: { x: 900, y: 300 } });
  await assert.rejects(approve(wrong.id), /wrong part/);
  const unclear = { evidence: { ...good, votes: 5 } };
  const unsure = await check(m.id, unclear);
  await assert.rejects(approve(wrong.id), Refused);
  await assert.rejects(approve(unsure.id, { reason: 'toString' }), Refused);
  await assert.rejects(approve(unsure.id, { announce: async () => { throw new Error('Jira is down'); } }));
  assert.equal((await service.gate('10')).open, false);
  await approve(unsure.id, { note: ' label read ' });
  const gate = await service.gate('10');
  assert.deepEqual([gate.open, gate.confirmed, gate.approved, gate.note, said], [true, false, true, 'label read', ['dirt']]);
  await check(m.id, unclear); // a later check cancels it
  assert.equal((await service.gate('10')).open, false);
});

test('a new mark cancels an approval, and only a match counts as confirmed', async () => {
  const { service, mark, check } = setup();
  const m = await mark();
  const unsure = await check(m.id, { evidence: { ...good, votes: 5 } });
  await service.approve({ issueId: '10', checkId: unsure.id, reason: 'light', announce: async () => {} });
  const next = await mark();
  assert.equal((await service.gate('10')).open, false);
  await check(next.id);
  assert.equal((await service.gate('10')).confirmed, true);
});
