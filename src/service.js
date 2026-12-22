// What may be recorded, and when a job may start. Storage is passed in so this can be tested alone.
//
// The mark and the checks live under separate keys. A confirmation names the mark it was made
// against, so replacing the mark cancels it even if both are saved at the same moment.

import { ADVICE, WIDTH, judge } from '../engine/rules.js';

const HISTORY = 20;
const QUIET_MS = 2 * 60 * 1000; // repeat wrong aims inside this window are one near miss
const MAX_HEIGHT = WIDTH * 3; // tall phone photos, resized to the working width

export class Refused extends Error {}

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const inside = (p, size) =>
  finite(p?.x) && finite(p?.y) && p.x >= 0 && p.y >= 0 && p.x <= size.width && p.y <= size.height;

function photoFor(issueId, photo, kind) {
  const ok =
    typeof photo?.key === 'string' &&
    photo.key.startsWith(`${issueId}/${kind}/`) &&
    photo.width === WIDTH &&
    finite(photo.height) &&
    photo.height > 0 &&
    photo.height <= MAX_HEIGHT;
  if (!ok) throw new Refused('That photo does not belong to this job.');
  return { key: photo.key, width: photo.width, height: photo.height };
}

export function createService({ store, now = () => new Date().toISOString(), newId }) {
  const markKey = (id) => `mark:${id}`;
  const checksKey = (id) => `checks:${id}`;

  async function read(issueId) {
    const [mark, checks] = await Promise.all([store.get(markKey(issueId)), store.get(checksKey(issueId))]);
    return { mark: mark ?? null, checks: checks ?? [] };
  }

  return {
    async setMark({ issueId, accountId, photo, spot, note }) {
      const saved = photoFor(issueId, photo, 'mark');
      if (!inside(spot, saved) || !finite(spot.r) || spot.r < 8 || spot.r > WIDTH / 2) {
        throw new Refused('Draw the circle on the part first.');
      }
      const mark = {
        id: newId(),
        issueId,
        photo: saved,
        spot: { x: spot.x, y: spot.y, r: spot.r },
        note: typeof note === 'string' ? note.trim().slice(0, 200) : '',
        by: accountId,
        at: now(),
      };
      await store.set(markKey(issueId), mark);
      return mark;
    },

    async addCheck({ issueId, accountId, markId, photo, aim, found, evidence }) {
      const { mark, checks } = await read(issueId);
      if (!mark) throw new Refused('Nobody has marked the part on this job yet.');
      if (mark.id !== markId) throw new Refused('The mark changed while you were checking. Check again.');
      const saved = photoFor(issueId, photo, 'check');
      if (!inside(aim, saved)) throw new Refused('Point at the part you are about to touch.');
      // A location outside the photo cannot be pointed at, so it counts as not found.
      const answer = judge({ found: inside(found, saved) ? found : null, aim, evidence });
      const check = {
        id: newId(),
        markId,
        photo: saved,
        aim: { x: aim.x, y: aim.y },
        found: answer.verdict === 'unsure' ? null : { x: found.x, y: found.y, r: found.r },
        ...answer,
        by: accountId,
        at: now(),
      };
      await store.set(checksKey(issueId), [check, ...checks].slice(0, HISTORY));
      return check;
    },

    read,

    /** True when this wrong aim should be written on the job, false when it repeats a recent one. */
    async isNewNearMiss(issueId, check) {
      if (check.verdict !== 'wrong') return false;
      const { checks } = await read(issueId);
      return !checks.some((c) => {
        const gap = Date.parse(check.at) - Date.parse(c.at);
        return c.id !== check.id && c.markId === check.markId && c.verdict === 'wrong' && gap >= 0 && gap < QUIET_MS;
      });
    },

    /** The newest check decides, so aiming at the wrong part later locks the job again. */
    async gate(issueId) {
      const { mark, checks } = await read(issueId);
      if (!mark) return { open: false, message: 'Mark the right part on this job before starting it.' };
      const last = checks.find((c) => c.markId === mark.id);
      if (!last) return { open: false, message: 'Check the part with your phone before starting this job.' };
      if (last.verdict === 'match') return { open: true, by: last.by, at: last.at };
      if (last.verdict === 'wrong') {
        return { open: false, message: 'The last check was on the wrong part. Check again before starting.' };
      }
      return { open: false, message: `The last check was not clear. ${ADVICE[last.reason] ?? ''}`.trim() };
    },
  };
}
