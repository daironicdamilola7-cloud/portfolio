// Checks the head-turn logic and the packed sprite without a browser.
// Run: node tools/test_headturn.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  blendFrames,
  blinkFrameAt,
  blinkSteps,
  isSettled,
  pointerToPosition,
  springStep,
} from '../src/headturn-core.js';

const root = new URL('..', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('public/hero/headturn.json', root)));
const sprite = readFileSync(new URL('public/hero/headturn.webp', root));
const idle = meta.idleIndex;
const last = meta.turnCount - 1;

// From the full-speed contact sheets: in these clip frames the head is turned
// and looking toward the VIEWER'S right (0.75-2.58 s) or left (5.79-7.54 s).
const VIEWER_RIGHT = [18, 62];
const VIEWER_LEFT = [139, 181];
const within = ([lo, hi]) => (f) => f >= lo && f <= hi;

test('frames right of idle come from the clip where the head looks to the viewer\'s right', () => {
  assert.ok(meta.rightSourceFrames.length > 0);
  assert.ok(meta.rightSourceFrames.every(within(VIEWER_RIGHT)), JSON.stringify(meta.rightSourceFrames));
  assert.ok(meta.leftSourceFrames.every(within(VIEWER_LEFT)), JSON.stringify(meta.leftSourceFrames));
});

test('moving the cursor right makes the head look right', () => {
  const vw = 1600;
  const head = 800;
  let prev = -1;
  for (let x = 0; x <= vw; x += 20) {
    const p = pointerToPosition(x, vw, head, idle, last);
    assert.ok(p >= prev, `position went backwards at x=${x}`);
    prev = p;
  }
  assert.equal(pointerToPosition(0, vw, head, idle, last), 0);
  assert.equal(pointerToPosition(head, vw, head, idle, last), idle);
  assert.equal(pointerToPosition(vw, vw, head, idle, last), last);
  const rightOfHead = Math.round(pointerToPosition(head + 300, vw, head, idle, last));
  assert.ok(meta.rightSourceFrames.includes(meta.sourceFrames[rightOfHead]),
    `cursor right of the head shows clip frame ${meta.sourceFrames[rightOfHead]}, not a right-looking frame`);
});

test('the spring settles on its target within a second', () => {
  let s = { x: idle, v: 0 };
  for (let t = 0; t < 1; t += 1 / 60) s = springStep(s, last, 1 / 60);
  assert.ok(isSettled(s, last), JSON.stringify(s));
});

test('crossfade picks the two neighbouring frames', () => {
  assert.deepEqual(blendFrames(3.25, last), { a: 3, b: 4, t: 0.25 });
  assert.deepEqual(blendFrames(last + 0.4, last), { a: last, b: last, t: 0 });
  assert.deepEqual(blendFrames(-0.3, last), { a: 0, b: 1, t: 0 });
});

test('a blink runs half closed, closed, half closed, then ends', () => {
  const [half, closed] = meta.blinkIndices;
  const steps = blinkSteps(meta.blinkIndices);
  assert.equal(blinkFrameAt(steps, 0), half);
  assert.equal(blinkFrameAt(steps, 80), closed);
  assert.equal(blinkFrameAt(steps, 150), half);
  assert.equal(blinkFrameAt(steps, 1000), null);
});

test('sprite meets the size limits', () => {
  assert.equal(sprite.subarray(8, 12).toString(), 'WEBP');
  assert.ok(sprite.length < 800_000, `${sprite.length} bytes`);
  assert.ok(meta.frameWidth * meta.frameCount < 16_000, `${meta.frameWidth * meta.frameCount}px wide`);
});

test('still sprite holds just the centre frame and the two blink frames', () => {
  const still = JSON.parse(readFileSync(new URL('public/hero/headturn-still.json', root)));
  const stillSprite = readFileSync(new URL('public/hero/headturn-still.webp', root));
  assert.equal(stillSprite.subarray(8, 12).toString(), 'WEBP');
  assert.ok(stillSprite.length < 100_000, `${stillSprite.length} bytes`);
  assert.equal(still.frameCount, 3);
  assert.deepEqual(still.sourceFrames, [
    meta.sourceFrames[meta.idleIndex],
    ...meta.blinkIndices.map((i) => meta.sourceFrames[i]),
  ]);
  assert.equal(still.frameWidth, meta.frameWidth);
});
