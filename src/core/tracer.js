import { clamp } from './paths.js';
import { APPEAR_DURATION } from './appear.js';

const START_RADIUS = 52; // CSS px; badges are 64–76px
const SLACK = 78; // CSS px corridor around the path
const COMPLETE_T = 0.9;
const EASE_BACK = 6.5; // units / sec toward a lower target
const FOLLOW = 18; // units / sec when advancing or catching the finger
const MAX_JUMP = 0.18; // cannot skip ahead along the letter in one move

export function createTracer({
  strokes,
  mode,
  reducedMotion,
  onStrokeComplete,
  onAllComplete,
  onChange,
}) {
  const n = strokes.length;
  const progress = new Array(n).fill(0);
  const target = new Array(n).fill(0);
  let active = 0;
  let tracking = false;
  let allComplete = false;
  let pulse = 0;
  let easingBack = false;
  let grow = 0; // 0..1 apple scale factor, option 3
  let auto = false; // "show me" playback: strokes draw themselves in order
  const AUTO_SPEED = 0.9; // stroke lengths per second

  function emit() {
    onChange?.();
  }

  function completeActive() {
    progress[active] = 1;
    target[active] = 1;
    tracking = false;
    easingBack = false;
    pulse = 1;
    const doneIndex = active;
    if (active < n - 1) {
      active += 1;
    } else {
      allComplete = true;
    }
    onStrokeComplete?.(doneIndex);
    if (allComplete) {
      if (mode !== 'reveal' || reducedMotion) grow = 1;
      onAllComplete?.();
    }
    emit();
  }

  function completeAll() {
    for (let i = 0; i < n; i++) {
      progress[i] = 1;
      target[i] = 1;
    }
    active = n - 1;
    tracking = false;
    allComplete = true;
    pulse = 1;
    grow = 1;
    onAllComplete?.();
    emit();
  }

  function tryStart(sx, sy, project, startRadius = START_RADIUS) {
    if (allComplete) return { action: 'idle' };
    const stroke = strokes[active];
    const start = project(stroke.path.start);
    const d = Math.hypot(sx - start.x, sy - start.y);
    if (d > startRadius) return { action: 'miss' };

    if (reducedMotion) {
      if (mode === 'reveal') completeAll();
      else completeActive();
      return { action: 'reduced' };
    }

    // A dot is a tap, not a path.
    if (stroke.dot) {
      completeActive();
      return { action: 'dot' };
    }

    tracking = true;
    easingBack = false;
    emit();
    return { action: 'start' };
  }

  function move(sx, sy, project) {
    if (!tracking || allComplete || reducedMotion) return;
    const hit = strokes[active].path.closestTFromScreen(sx, sy, project);
    if (hit.dist > SLACK) {
      // Off the path: stop advancing; leave a little ease if they were going back.
      return;
    }
    const t = hit.t;
    const cur = progress[active];
    if (t < cur - 0.04) {
      target[active] = t;
      easingBack = true;
    } else {
      target[active] = Math.min(t, cur + MAX_JUMP);
      easingBack = false;
    }
    emit();
  }

  function end() {
    if (!tracking) return;
    tracking = false;
    if (progress[active] >= COMPLETE_T) completeActive();
    else {
      // Park at current progress; trail stays for a retry from the start or from here.
      target[active] = progress[active];
      easingBack = false;
    }
    emit();
  }

  function step(dt) {
    const sec = Math.min(0.05, Math.max(0, dt / 1000));
    if (pulse > 0) pulse = Math.max(0, pulse - sec * 2.2);

    if (auto && !allComplete) {
      const cur = progress[active];
      const next = Math.min(1, cur + sec * AUTO_SPEED * (strokes[active].dot ? 4 : 1));
      progress[active] = next;
      target[active] = next;
      if (next >= 1) completeActive();
      if (allComplete) auto = false;
      return;
    }

    if (mode === 'reveal' && allComplete && !reducedMotion && grow < 1) {
      grow = clamp(grow + sec / APPEAR_DURATION, 0, 1);
    }

    if (!allComplete || tracking) {
      const rate = easingBack ? EASE_BACK : FOLLOW;
      const cur = progress[active];
      const tgt = target[active];
      const diff = tgt - cur;
      if (Math.abs(diff) < 0.001) progress[active] = tgt;
      else {
        const stepAmt = Math.sign(diff) * Math.min(Math.abs(diff), rate * sec);
        progress[active] = clamp(cur + stepAmt, 0, 1);
      }
      if (tracking && progress[active] >= COMPLETE_T && tgt >= COMPLETE_T) {
        completeActive();
      }
    }
  }

  function startAuto() {
    if (reducedMotion) {
      completeAll();
      return;
    }
    replay();
    auto = true;
    emit();
  }

  function replay() {
    for (let i = 0; i < n; i++) {
      progress[i] = 0;
      target[i] = 0;
    }
    active = 0;
    tracking = false;
    allComplete = false;
    pulse = 0;
    easingBack = false;
    grow = 0;
    auto = false;
    emit();
  }

  return {
    startAuto,
    startRadius: START_RADIUS,
    slack: SLACK,
    tryStart,
    move,
    end,
    step,
    replay,
    completeAll,
    get state() {
      return {
        active,
        progress: progress.slice(),
        tracking,
        allComplete,
        pulse,
        grow,
        easingBack,
        auto,
        reducedMotion,
        mode,
      };
    },
  };
}

export function easeOutBack(t) {
  const c1 = 1.4;
  const c3 = c1 + 1;
  const u = clamp(t, 0, 1);
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
}
