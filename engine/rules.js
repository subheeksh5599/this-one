// The decision, with no image code in it. The live check uses it to guide the worker, and the server
// uses it again before anything is recorded, so the client cannot send a bare "yes".

export const SIDE = 1280; // photos are resized so their longer side is this many pixels

export const LIMITS = Object.freeze({
  votes: 8, // surroundings that must agree on where the mark went
  gap: 220, // degrees: largest empty side allowed around the mark
  drift: 8, // px: carrying the mark there and back must return to the start
  likeness: 0.7, // the close-up must still look like the marked part
  far: 10, // things farther away that must agree, so an identical neighbour is not enough
  share: 0.5, // and how much of everything farther away that must be
});

const number = (v) => typeof v === 'number' && Number.isFinite(v);

/** Why the evidence is not good enough, or null when it is. */
export function doubt(evidence) {
  const e = evidence ?? {};
  if (![e.votes, e.gap, e.drift, e.likeness, e.far, e.share].every(number)) return 'unreadable';
  if (e.votes < 6) return 'different-place';
  if (e.votes < LIMITS.votes) return 'too-little';
  const near = e.gap > LIMITS.gap ? 'edge' : e.drift > LIMITS.drift ? 'unstable' : e.likeness < LIMITS.likeness ? 'changed' : null;
  // A few chance matches near the mark, with the rest of the photo disagreeing: advice to step back would mislead.
  if (near) return e.share < LIMITS.share ? 'different-place' : near;
  if (e.far < LIMITS.far || e.share < LIMITS.share) return 'twin';
  return null;
}

/**
 * Why a photo cannot be used to mark a part, or null if it can. These are the same limits as above,
 * applied to everything the photo contains. A check only ever uses some of it, so a mark that fails
 * here would be refused on every check.
 * @param quality {rings: [{near, gap, far}], contrast, fine} from `inspect`
 */
export function markDoubt({ rings, contrast }) {
  if (!rings.some((r) => r.near >= LIMITS.votes)) return 'plain';
  if (contrast < FLAT) return 'flat';
  const round = rings.filter((r) => r.near >= LIMITS.votes && r.gap <= LIMITS.gap);
  if (!round.length) return 'side';
  return round.some((r) => r.far >= LIMITS.far) ? null : 'tight';
}

/**
 * A blurred mark can still work, so this is a warning and not a refusal. On our test photos sharp ones
 * scored 0.64 or more, and clearly blurred ones nearly always 0.30 or less.
 */
export const looksBlurred = ({ fine }) => fine < 0.35;

export const FLAT = 4; // brightness spread: below this the marked spot has nothing to compare

export const MARK_ADVICE = Object.freeze({
  plain: 'There is too little detail around this part. Step back to show pipes, labels or joints nearby.',
  flat: 'The circled spot is blank in this photo. Circle a part with a visible edge, or take the photo in better light.',
  side: 'Everything recognisable is on one side of the part. Take the photo again with the part nearer the middle.',
  tight: 'This photo is too close. Step back so things farther from the part are in view too.',
  blurred: 'This photo looks blurred, so checks may be refused. Hold still and take it again, or save it anyway.',
});

export const ADVICE = Object.freeze({
  unreadable: 'The photo could not be read. Take another one.',
  'different-place': 'This does not look like the marked place. Check the location on the job.',
  'too-little': 'Not enough of the surroundings are visible. Step back and try again.',
  edge: 'The marked part is near the edge of what I can recognise. Step back a little.',
  unstable: 'I get two different answers from here. Move closer to where the photo was taken.',
  twin: 'Another part here could look the same. Step back so more of the area is in the photo.',
  'out-of-view': 'The marked part is outside this photo. Step back until it is in view.',
  changed: 'The spot is here, but it looks different from the marked photo. Ask whoever marked it.',
});

/**
 * @param found {x, y, r} where the marked part is in the worker's photo
 * @param aim {x, y} what the worker says they are about to touch
 */
export function judge({ found, aim, evidence }) {
  const reason = doubt(evidence);
  if (reason || !found || ![found.x, found.y, found.r, aim?.x, aim?.y].every(number) || found.r <= 0) {
    return { verdict: 'unsure', reason: reason ?? 'unreadable' };
  }
  const dx = found.x - aim.x;
  const dy = found.y - aim.y;
  const away = Math.hypot(dx, dy) / found.r;
  if (away <= 1) return { verdict: 'match', away };
  return { verdict: 'wrong', away, direction: direction(dx, dy) };
}

/** Where the right part is, seen from where the worker is pointing. */
export function direction(dx, dy) {
  const side = Math.abs(dx) > Math.abs(dy) * 0.4 ? (dx < 0 ? 'left' : 'right') : '';
  const height = Math.abs(dy) > Math.abs(dx) * 0.4 ? (dy < 0 ? 'up' : 'down') : '';
  return [height, side].filter(Boolean).join(' and ');
}

/** The same direction as words that follow "the marked part is". */
export function place(where = '') {
  if (where === 'up') return 'above';
  if (where === 'down') return 'below';
  return where.replace(/left|right/, 'to the $&');
}
