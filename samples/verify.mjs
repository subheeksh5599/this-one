// Runs the real engine on every sample photo and compares it with where the valves really are.
// Usage: node samples/verify.mjs [folder]
// Fails if the right valve is called wrong, the wrong valve is called a match, or any other place
// gets an answer. A refusal ("unsure") is allowed and is listed at the end.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { describe, locate, release } from '../engine/locate.js';
import { LIMITS, SIDE, judge } from '../engine/rules.js';

const require = createRequire(import.meta.url);
let cv = require('@techstark/opencv-js');
if (cv instanceof Promise) cv = await cv;
else if (!cv.Mat) await new Promise((done) => { cv.onRuntimeInitialized = done; });

const folder = resolve(process.argv[2] ?? dirname(fileURLToPath(import.meta.url)));
const scene = JSON.parse(readFileSync(join(folder, 'scene.json'), 'utf8'));
const failures = [];
const refusals = [];

async function load(file) {
  const { data, info } = await sharp(join(folder, file)).grayscale().raw().toBuffer({ resolveWithObject: true });
  if (Math.max(info.width, info.height) !== SIDE) failures.push(`${file} is ${info.width}x${info.height}, longer side should be ${SIDE}`);
  const gray = new cv.Mat(info.height, info.width, cv.CV_8UC1);
  for (let p = 0; p < gray.data.length; p++) gray.data[p] = data[p * info.channels];
  return { ...describe(cv, gray), width: info.width, height: info.height };
}

const say = (r) => (r.verdict === 'wrong' ? `wrong, go ${r.direction}` : r.verdict === 'unsure' ? `unsure (${r.reason})` : 'match');

console.log('limits', JSON.stringify(LIMITS));
const mark = await load(scene.mark.file);
console.log(`${scene.mark.file}  spot ${JSON.stringify(scene.mark.spot)}  ${mark.count} features\n`);

for (const check of scene.checks) {
  const view = await load(check.file);
  const { found, evidence } = locate(cv, mark, view, scene.mark.spot);
  const e = evidence;
  console.log(check.file);
  console.log(`  evidence   ${e.matches} matches, ${e.votes} votes, gap ${e.gap.toFixed(0)}, drift ${e.drift.toFixed(2)} px, likeness ${e.likeness.toFixed(2)}, far ${e.far}, share ${e.share.toFixed(2)}`);
  if (check.right) {
    const right = judge({ found, evidence, aim: check.right });
    const wrong = judge({ found, evidence, aim: check.wrong });
    const error = found ? Math.hypot(found.x - check.right.x, found.y - check.right.y) : null;
    console.log(`  right aim  ${say(right)}`);
    console.log(`  wrong aim  ${say(wrong)}`);
    console.log(`  position   ${error === null ? 'none computed' : `${error.toFixed(1)} px from the true point (circle radius ${found.r.toFixed(1)} px)`}`);
    if (right.verdict === 'wrong') failures.push(`${check.file}: the right valve was called wrong`);
    if (wrong.verdict === 'match') failures.push(`${check.file}: the wrong valve was called a match`);
    if (right.verdict === 'unsure') refusals.push(`${check.file}: ${right.reason}`);
  } else {
    // No valve here is the marked one, so an answer anywhere in the photo is a mistake.
    const result = judge({ found, evidence, aim: found ?? { x: view.width / 2, y: view.height / 2 } });
    console.log(`  any aim    ${say(result)}   (a different place, should be refused)`);
    if (result.verdict !== 'unsure') failures.push(`${check.file}: a different place was accepted`);
  }
  console.log();
  release(view);
}
release(mark);

console.log(refusals.length ? `Refused at the marked place:\n  ${refusals.join('\n  ')}` : 'Refused at the marked place: none');
console.log(failures.length ? `FAILED\n  ${failures.join('\n  ')}` : 'PASSED: no wrong answers');
process.exitCode = failures.length ? 1 : 0;
