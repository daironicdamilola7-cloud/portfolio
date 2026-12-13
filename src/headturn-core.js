// Pure helpers for the head-turn hero. No DOM here, so they can be tested in Node.

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/**
 * Map the pointer's x position to a position in the turn frames.
 * Left edge of the viewport -> 0 (far-left look), the head's centre -> idle,
 * right edge -> last (far-right look). Linear on each side of the head.
 */
export function pointerToPosition(x, viewportWidth, headCentreX, idle, last) {
  if (x <= headCentreX) {
    const t = headCentreX > 0 ? clamp(x / headCentreX, 0, 1) : 1;
    return t * idle;
  }
  const span = viewportWidth - headCentreX;
  const t = span > 0 ? clamp((x - headCentreX) / span, 0, 1) : 0;
  return idle + t * (last - idle);
}

/**
 * Advance a damped spring by dt seconds. Small fixed substeps keep it stable
 * even when a frame takes long. Damping a little under critical gives a soft
 * settle with a barely visible overshoot.
 */
export function springStep(state, target, dt, { stiffness = 170, damping = 24 } = {}) {
  let { x, v } = state;
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    const a = stiffness * (target - x) - damping * v;
    v += a * h;
    x += v * h;
  }
  return { x, v };
}

export const isSettled = (state, target) =>
  Math.abs(state.x - target) < 0.005 && Math.abs(state.v) < 0.01;

/** The two neighbouring frames to crossfade between, and how far between them. */
export function blendFrames(position, last) {
  const p = clamp(position, 0, last);
  const a = Math.floor(p);
  const b = Math.min(a + 1, last);
  return { a, b, t: b === a ? 0 : p - a };
}

/** A blink: half closed, closed, half closed, with how long each is shown (ms). */
export function blinkSteps([half, closed]) {
  return [
    { frame: half, ms: 55 },
    { frame: closed, ms: 85 },
    { frame: half, ms: 65 },
  ];
}

/** Which blink frame to show `elapsed` ms into a blink, or null once it's over. */
export function blinkFrameAt(steps, elapsed) {
  let t = elapsed;
  for (const step of steps) {
    if (t < step.ms) return step.frame;
    t -= step.ms;
  }
  return null;
}
