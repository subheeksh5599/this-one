// What may be recorded, and when a job may start. Storage is passed in so this can be tested alone.
//
// The mark and the checks live under separate keys. A confirmation names the mark it was made
// against, so replacing the mark cancels it even if both are saved at the same moment.

import { ADVICE, SIDE, doubt, judge } from '../engine/rules.js';

/** Why a project admin may let a job start although no check could confirm the part. */
export const REASONS = Object.freeze({
  dirt: 'Dirt, steam or frost on the equipment',
  light: 'Bad light',
  access: 'The marked viewpoint cannot be reached',
  changed: 'The equipment looks different since it was marked',
});

const HISTORY = 20;
const QUIET_MS = 2 * 60 * 1000; // repeat wrong aims inside this window are one near miss

export class Refused extends Error {}

const finite = (v) => typeof v === 'number' && Number.isFinite(v);
const inside = (p, size) =>
  finite(p?.x) && finite(p?.y) && p.x >= 0 && p.y >= 0 && p.x <= size.width && p.y <= size.height;

function photoFor(issueId, photo, kind) {
  const ok =
    typeof photo?.key === 'string' &&
    photo.key.startsWith(`${issueId}/${kind}/`) &&
    [photo.width, photo.height].every((n) => Number.isInteger(n) && n > 0) &&
    Math.max(photo.width, photo.height) === SIDE;
  if (!ok) throw new Refused('That photo does not belong to this job.');
  return { key: photo.key, width: photo.width, height: photo.height };
}

/** Counts from the last near miss that was logged, so steady repeats cannot hide later ones. */
const recentNearMiss = (checks, markId, at) =>
  checks.some((c) => c.nearMiss && c.markId === markId && Date.parse(at) - Date.parse(c.at) < QUIET_MS);

export function createService({ store, now = () => new Date().toISOString(), newId }) {
  const markKey = (id) => `mark:${id}`;
  const checksKey = (id) => `checks:${id}`;
  const approvalKey = (id) => `approval:${id}`;

  async function read(issueId) {
    const [mark, checks, approval] = await Promise.all([markKey, checksKey, approvalKey].map((key) => store.get(key(issueId))));
    return { mark: mark ?? null, checks: checks ?? [], approval: approval ?? null };
  }

  return {
    async setMark({ issueId, photo, spot, note, sample }) {
      const saved = photoFor(issueId, photo, 'mark');
      if (!inside(spot, saved) || !finite(spot.r) || spot.r < 8 || spot.r > SIDE / 2) {
        throw new Refused('Draw the circle on the part first.');
      }
      const mark = {
        id: newId(),
        issueId,
        photo: saved,
        spot: { x: spot.x, y: spot.y, r: spot.r },
        note: typeof note === 'string' ? note.trim().slice(0, 200) : '',
        sample: sample === true, // marked with the built-in sample photo, not real equipment
        at: now(),
      };
      await store.set(markKey(issueId), mark);
      return mark;
    },

    async addCheck({ issueId, markId, photo, aim, found, evidence }) {
      const { mark, checks } = await read(issueId);
      if (!mark) throw new Refused('Nobody has marked the part on this job yet.');
      if (mark.id !== markId) throw new Refused('The mark changed while you were checking. Check again.');
      const saved = photoFor(issueId, photo, 'check');
      if (!inside(aim, saved)) throw new Refused('Point at the part you are about to touch.');
      // A location outside the photo cannot be pointed at, so it is never a match or a wrong aim.
      const answer = judge({ found: inside(found, saved) ? found : null, aim, evidence });
      if (found && !inside(found, saved) && !doubt(evidence)) answer.reason = 'out-of-view';
      const at = now();
      const check = {
        id: newId(),
        markId,
        photo: saved,
        aim: { x: aim.x, y: aim.y },
        found: answer.verdict === 'unsure' ? null : { x: found.x, y: found.y, r: found.r },
        ...answer,
        nearMiss: answer.verdict === 'wrong' && !recentNearMiss(checks, markId, at),
        at,
      };
      await store.set(checksKey(issueId), [check, ...checks].slice(0, HISTORY));
      return check;
    },

    /**
     * Lets a job start when the app cannot tell. It names one unclear check, so any later check, or a
     * new mark, cancels it. A check that found the wrong part can never be approved.
     * @param announce writes the public record. If it fails, nothing is approved.
     */
    async approve({ issueId, checkId, reason, note, announce }) {
      const { mark, checks } = await read(issueId);
      const last = checks.find((c) => c.markId === mark?.id);
      if (last?.verdict === 'wrong') throw new Refused('The last check was on the wrong part, so this cannot be approved. Check again.');
      if (last?.verdict !== 'unsure') throw new Refused('Only a check that could not tell can be approved.');
      if (last.id !== checkId) throw new Refused('Somebody checked again in the meantime. Look at the newest photo first.');
      if (!Object.hasOwn(REASONS, reason ?? '')) throw new Refused('Choose a reason.');
      const approval = { checkId, reason, note: typeof note === 'string' ? note.trim().slice(0, 200) : '', at: now() };
      await announce(approval);
      await store.set(approvalKey(issueId), approval);
      return approval;
    },

    read,

    /**
     * The newest check decides, so aiming at the wrong part later locks the job again. `open` means the
     * job may start. Only `confirmed` means the part was matched: an approval opens the job without it.
     */
    async gate(issueId) {
      const { mark, checks, approval } = await read(issueId);
      if (!mark) return { open: false, message: 'Mark the right part on this job before starting it.' };
      const last = checks.find((c) => c.markId === mark.id);
      if (!last) return { open: false, message: 'Check the part with your phone before starting this job.' };
      if (last.verdict === 'match') return { open: true, confirmed: true, at: last.at };
      if (last.verdict === 'wrong') {
        return { open: false, message: 'The last check was on the wrong part. Check again before starting.' };
      }
      if (approval?.checkId === last.id) {
        return { open: true, confirmed: false, approved: true, reason: REASONS[approval.reason], note: approval.note, at: approval.at };
      }
      return { open: false, message: `The last check was not clear. ${ADVICE[last.reason] ?? ''}`.trim() };
    },
  };
}
