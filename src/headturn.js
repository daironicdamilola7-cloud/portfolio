import {
  blendFrames,
  blinkFrameAt,
  blinkSteps,
  isSettled,
  pointerToPosition,
  springStep,
} from './headturn-core.js';

const NEAR_IDLE = 0.35;          // blink only once the head is this close to centre
const IDLE_BLINK_MIN_MS = 3500;  // occasional blinks in still mode
const IDLE_BLINK_MAX_MS = 7500;

/**
 * Turn a <canvas> into the head-turn hero.
 *
 * With a mouse or trackpad, the head follows the cursor across the viewport,
 * springs smoothly between frames and crossfades neighbouring frames. When the
 * cursor leaves the window it returns to centre and blinks.
 * On touch screens, or with "reduce motion" on, it shows the still centre frame
 * and blinks now and then.
 *
 * Options: sprite (WebP URL), meta (JSON URL), forceStill (bool, for testing),
 * still ({ sprite, meta }: optional small strip with only the centre and blink
 * frames; used in still mode so phones skip the full strip).
 */
export async function mountHeadTurn(canvas, { sprite, meta, still = null, forceStill = false }) {
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const wantsTracking = () => !forceStill && finePointer.matches && !reduceMotion.matches;

  const full = { sprite, meta };
  let m, img, fw, fh, idle, last, steps, loaded = null, loading = null;
  const ctx = canvas.getContext('2d');

  async function load(set) {
    const mm = await fetch(set.meta).then((r) => r.json());
    const im = new Image();
    im.src = set.sprite;
    await im.decode();
    m = mm;
    img = im;
    fw = m.frameWidth;
    fh = m.frameHeight;
    idle = m.idleIndex;
    last = m.turnCount - 1;
    steps = blinkSteps(m.blinkIndices);
    canvas.width = fw;
    canvas.height = fh;
    loaded = set;
  }

  await load(still && !wantsTracking() ? still : full);
  let interactive = false;

  let state = { x: idle, v: 0 };
  let target = idle;
  let blinkStart = null;      // time the current blink started
  let blinkPending = false;   // blink as soon as the head is back at centre
  let raf = 0;
  let lastTime = 0;
  let idleTimer = 0;

  function drawFrame(i, alpha) {
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, i * fw, 0, fw, fh, 0, 0, fw, fh);
  }

  function render(now) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, fw, fh);

    const nearIdle = Math.abs(state.x - idle) < NEAR_IDLE;
    if (blinkPending && nearIdle) {
      blinkPending = false;
      blinkStart = now;
    }
    if (blinkStart !== null) {
      const frame = nearIdle ? blinkFrameAt(steps, now - blinkStart) : null;
      if (frame !== null) {
        drawFrame(frame, 1);
        canvas.dataset.frame = String(frame);
        return;
      }
      blinkStart = null;
    }

    // Crossfade the two nearest frames. 'lighter' adds them, so
    // (1 - t) * A + t * B is an exact blend, edges and transparency included.
    const { a, b, t } = blendFrames(state.x, last);
    ctx.globalCompositeOperation = 'lighter';
    drawFrame(a, 1 - t);
    if (t > 0.001) drawFrame(b, t);
    canvas.dataset.frame = String(t < 0.5 ? a : b);
    canvas.dataset.position = state.x.toFixed(2);
  }

  function loop(now) {
    const dt = Math.min((now - lastTime) / 1000, 1 / 20);
    lastTime = now;
    if (interactive) state = springStep(state, target, dt);
    render(now);
    const busy = !isSettled(state, target) || blinkStart !== null || blinkPending;
    raf = busy ? requestAnimationFrame(loop) : 0;
  }

  function wake() {
    if (!raf) {
      lastTime = performance.now();
      raf = requestAnimationFrame(loop);
    }
  }

  function blink() {
    blinkPending = true;
    wake();
  }

  function scheduleIdleBlink() {
    clearTimeout(idleTimer);
    if (interactive) return;
    const wait = IDLE_BLINK_MIN_MS + Math.random() * (IDLE_BLINK_MAX_MS - IDLE_BLINK_MIN_MS);
    idleTimer = setTimeout(() => {
      blink();
      scheduleIdleBlink();
    }, wait);
  }

  function onPointerMove(e) {
    if (!interactive || e.pointerType === 'touch') return;
    const rect = canvas.getBoundingClientRect();
    const centre = rect.left + rect.width / 2;
    target = pointerToPosition(e.clientX, window.innerWidth, centre, idle, last);
    blinkPending = false;
    wake();
  }

  function onPointerLeave() {
    if (!interactive) return;
    target = idle;
    blink();
  }

  function updateMode() {
    // Started on the small still strip and now able to track: fetch the full
    // strip first, stay still meanwhile.
    if (wantsTracking() && loaded !== full) {
      loading ??= load(full)
        .then(() => {
          state = { x: idle, v: 0 };
          target = idle;
          updateMode();
        })
        .finally(() => (loading = null));
      return;
    }
    interactive = wantsTracking();
    canvas.dataset.mode = interactive ? 'tracking' : 'still';
    canvas.setAttribute(
      'aria-label',
      interactive
        ? 'Illustrated portrait of Damilola that turns to follow your cursor'
        : 'Illustrated portrait of Damilola',
    );
    if (!interactive) {
      state = { x: idle, v: 0 };     // snap to centre, no movement
      target = idle;
    }
    scheduleIdleBlink();
    wake();
  }

  window.addEventListener('pointermove', onPointerMove, { passive: true });
  document.documentElement.addEventListener('mouseleave', onPointerLeave);
  window.addEventListener('blur', onPointerLeave);
  finePointer.addEventListener('change', updateMode);
  reduceMotion.addEventListener('change', updateMode);
  updateMode();

  return {
    get meta() {
      return m;
    },
    blink,
    destroy() {
      cancelAnimationFrame(raf);
      clearTimeout(idleTimer);
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
      finePointer.removeEventListener('change', updateMode);
      reduceMotion.removeEventListener('change', updateMode);
    },
  };
}
