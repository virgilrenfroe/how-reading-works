/** Screen-space numbered start badges and the word label. Keeps ≥56px targets, margins, no overlap. */

const MARGIN_WIDE = 28;
const MARGIN_NARROW = 52; // keep badge 3 off the 390px left edge
const CAPTION_GAP = 20; // air between the pill and the stepper
const OBJECT_GAP = 14; // clear air under the object and its shadow

const GAP = 22;

const OFFSETS = {
  'up-left': [-70, -76],
  'up-right': [70, -76],
  left: [-82, 0],
  right: [70, 0],
  down: [0, 70],
};

export function createOverlays(stage) {
  const root = stage.querySelector('#overlays');
  const captionEl = stage.querySelector('#caption');
  const finger = stage.querySelector('#finger');
  const badges = [];

  function ensureBadges(n) {
    while (badges.length < n) {
      const el = document.createElement('div');
      el.className = 'badge waiting';
      el.textContent = String(badges.length + 1);
      el.dataset.index = String(badges.length);
      root.appendChild(el);
      badges.push(el);
    }
  }

  function badgeSize(el) {
    return el.classList.contains('active') ? 76 : 64;
  }

  function edgeMargin(w) {
    return w <= 430 ? MARGIN_NARROW : MARGIN_WIDE;
  }

  function clampBadge(p, r, w, h, bottom) {
    const margin = edgeMargin(w);
    return {
      x: Math.min(w - margin - r, Math.max(margin + r, p.x)),
      y: Math.min(h - bottom - r, Math.max(margin + r, p.y)),
    };
  }

  function resolvePositions(preferred, sizes, w, h, letterPts, bottomReserve) {
    // Keep every badge next to its own stroke start. Shorten an offset to
    // stay in-frame, but never slide a badge along the letter (that used
    // to drop badge 3 down the stem on a 390px phone).
    const margin = edgeMargin(w);
    const bottom = Math.max(margin, bottomReserve || margin);
    const pos = preferred.map((p, i) => clampBadge(p, sizes[i] / 2, w, h, bottom));

    for (let pass = 0; pass < 8; pass++) {
      for (let i = 0; i < pos.length; i++) {
        for (let j = 0; j < i; j++) {
          const dx = pos[i].x - pos[j].x;
          const dy = pos[i].y - pos[j].y;
          const min = sizes[i] / 2 + sizes[j] / 2 + GAP;
          const d = Math.hypot(dx, dy) || 0.001;
          if (d < min) {
            const push = (min - d) / 2;
            pos[i].x += (dx / d) * push;
            pos[i].y += (dy / d) * push;
            pos[j].x -= (dx / d) * push;
            pos[j].y -= (dy / d) * push;
          }
        }
      }
      for (let i = 0; i < pos.length; i++) {
        // Spring back toward the designed start offset; stronger on Y so a
        // "left" badge stays at the mid join instead of sliding down.
        pos[i].x += (preferred[i].x - pos[i].x) * 0.35;
        pos[i].y += (preferred[i].y - pos[i].y) * 0.7;
        const clamped = clampBadge(pos[i], sizes[i] / 2, w, h, bottom);
        pos[i].x = clamped.x;
        pos[i].y = clamped.y;
        // Hard cap: never drift more than a badge-and-a-half from preferred,
        // except the in-frame clamp on the offset axis.
        const maxD = sizes[i] + 28;
        const ox = pos[i].x - preferred[i].x;
        const oy = pos[i].y - preferred[i].y;
        const od = Math.hypot(ox, oy);
        if (od > maxD) {
          pos[i].x = preferred[i].x + (ox / od) * maxD;
          pos[i].y = preferred[i].y + (oy / od) * maxD;
          const c2 = clampBadge(pos[i], sizes[i] / 2, w, h, bottom);
          pos[i].x = c2.x;
          pos[i].y = c2.y;
        }
      }
    }
    return pos;
  }

  function update({ strokes, project, state, letterWorldPts, wordAnchor, wordVisible, wordSize, stageSize, bottomReserve, objectBounds }) {
    const { w, h } = stageSize;
    ensureBadges(strokes.length);
    const preferred = [];
    const sizes = [];
    for (let i = 0; i < strokes.length; i++) {
      const el = badges[i];
      el.classList.remove('active', 'done', 'waiting');
      if (state.allComplete || state.progress[i] >= 1) el.classList.add('done');
      else if (i === state.active) el.classList.add('active');
      else el.classList.add('waiting');
      el.style.display = 'block';
      sizes.push(badgeSize(el));
      const start = project(strokes[i].path.start);
      const off = OFFSETS[strokes[i].badge] || OFFSETS['up-left'];
      preferred.push({ x: start.x + off[0], y: start.y + off[1] });
    }
    const letterPts = (letterWorldPts || []).map((p) => project(p));
    const reserve = Math.max(edgeMargin(w), bottomReserve || 0);
    const pos = resolvePositions(preferred, sizes, w, h, letterPts, reserve);
    for (let i = 0; i < badges.length; i++) {
      badges[i].style.left = `${pos[i].x}px`;
      badges[i].style.top = `${pos[i].y}px`;
    }

    if (captionEl) {
      if (wordVisible) {
        captionEl.hidden = false;
        const margin = edgeMargin(w);
        const maxW = Math.max(120, w - margin * 2);
        let size = wordSize || 80;
        // Never cover the object or its shadow. The pill's top stays at or below
        // the lowest on-screen point of the object+shadow, plus a clear gap.
        // If that would run into the stepper, shrink the type to fit the band —
        // do not clamp the pill upward into the object.
        const floorY = h - reserve - CAPTION_GAP;
        const minTop = objectBounds
          ? objectBounds.bottom + OBJECT_GAP
          : (wordAnchor?.y ?? floorY);
        function measure(sz) {
          captionEl.style.fontSize = `${sz}px`;
          for (let i = 0; i < 10; i++) {
            const rw = captionEl.getBoundingClientRect().width;
            if (rw <= maxW) break;
            sz = Math.max(28, sz * (maxW / rw) * 0.98);
            captionEl.style.fontSize = `${sz}px`;
          }
          const rect = captionEl.getBoundingClientRect();
          return {
            size: sz,
            halfW: rect.width / 2 || sz * 3,
            boxH: rect.height || sz * 1.8,
          };
        }
        let m = measure(size);
        const room = floorY - minTop;
        if (m.boxH > room && room > 36) {
          m = measure(Math.max(28, size * (room / m.boxH) * 0.96));
          if (m.boxH > room) m = measure(Math.max(28, m.size * (room / m.boxH) * 0.96));
        }
        let x = wordAnchor?.x ?? w / 2;
        const y = minTop; // do not move up, even if we overflow the stepper
        x = Math.min(w - margin - m.halfW, Math.max(margin + m.halfW, x));
        captionEl.style.left = `${x}px`;
        captionEl.style.top = `${y}px`;
      } else {
        captionEl.hidden = true;
      }
    }
  }

  function setFinger(x, y, visible) {
    if (!finger) return;
    if (!visible) {
      finger.hidden = true;
      return;
    }
    finger.hidden = false;
    finger.style.left = `${x}px`;
    finger.style.top = `${y}px`;
  }

  function hitBadge(sx, sy) {
    for (let i = 0; i < badges.length; i++) {
      const el = badges[i];
      const r = el.getBoundingClientRect();
      const stageBox = el.parentElement.parentElement.getBoundingClientRect();
      const cx = r.left - stageBox.left + r.width / 2;
      const cy = r.top - stageBox.top + r.height / 2;
      if (Math.hypot(sx - cx, sy - cy) <= Math.max(r.width, 64) / 2 + 8) return i;
    }
    return -1;
  }

  return { update, setFinger, hitBadge, badges, captionEl };
}
